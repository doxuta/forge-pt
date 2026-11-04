# Stage 2: the skin envelope, one closed smooth surface over the ecorche: the translucent fat-and-skin shell the fit
# sizes to the tape girths (the muscles are sized to the girth minus the fat, see body3dFit.ts).
# Voxel closing seals the gaps between the muscles; the surface is the zero level of a signed distance to the
# sculpt's own vertices, so it touches the outer muscles to within a millimetre and bridges the grooves between them.
#   python3 build_skin.py   (needs scikit-image)   -> $CACHE/build/skin_raw.{pos,idx}.bin
import os
import sys

import numpy as np
from scipy import ndimage
from scipy.sparse import coo_matrix, diags
from scipy.spatial import cKDTree
from skimage.measure import marching_cubes

CACHE = os.environ.get("FORGE3D_CACHE", os.path.expanduser("~/.cache/forge-3d"))
BUILD = f"{CACHE}/build"
VOX = 0.004  # m
CLOSE = 6  # voxels: per body part, gaps up to ~4.8 cm between muscles are bridged (the skin never dips between them)


def ball(r):
    g = np.mgrid[-r:r + 1, -r:r + 1, -r:r + 1]
    return (g ** 2).sum(0) <= r * r


def taubin(v, f, iters=20, lam=0.5, mu=-0.53):
    """Volume-preserving smoothing: takes the voxel and sculpt grain off without shrinking the body."""
    n = len(v)
    e = np.r_[f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]]
    a = coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), shape=(n, n)).tocsr()
    a = ((a + a.T) > 0).astype(np.float64)
    lap = diags(1.0 / np.maximum(np.asarray(a.sum(1)).ravel(), 1)) @ a
    for _ in range(iters):
        v = v + lam * (lap @ v - v)
        v = v + mu * (lap @ v - v)
    return v


def clear_sculpt(v, f, P, tree, gap=0.001, k=24):
    """Pushes each skin vertex out along its normal until the sculpt's nearby vertices sit at least `gap` inside it:
    smoothing pulls the surface in over sharp folds (the pec's lower border), where muscle then shows through."""
    n = np.zeros_like(v)
    fn = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]])
    for i in range(3):
        np.add.at(n, f[:, i], fn)
    n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)
    c = v.mean(0)
    if (np.einsum("ij,ij->i", n, v - c) < 0).mean() > 0.5:  # marching cubes' winding: make n point out
        n = -n
    d, idx = tree.query(v, k=k, workers=-1)
    out = np.einsum("ikj,ij->ik", P[idx] - v[:, None, :], n)  # how far each neighbour lies outside, along n
    out[d > 0.012] = -np.inf  # only the sculpt right under this point
    push = np.clip(out.max(1) + gap, 0, 0.01)
    print("skin pushed out", int((push > 0).sum()), "verts, max", round(float(push.max()) * 1000, 2), "mm")
    return v + n * push[:, None]


def main():
    m = np.load(f"{BUILD}/model.npz")
    P, T, cls = m["P"], m["T"], m["cls"]
    lo = P.min(0) - 0.06
    shape = np.ceil((P.max(0) + 0.06 - lo) / VOX).astype(int)
    solid = np.zeros(shape, bool)
    # Each body part (trunk with head, each arm, each leg) is closed and filled on its own, so an arm never webs
    # to the flank or a hand to the thigh; the parts overlap at the shoulders and hips, where the union joins them.
    for c in range(5):
        tc = T[(cls[T] == c).all(1)]
        pts = np.concatenate([P[np.unique(tc)], (P[tc[:, 0]] + P[tc[:, 1]]) / 2, (P[tc[:, 1]] + P[tc[:, 2]]) / 2,
                              (P[tc[:, 2]] + P[tc[:, 0]]) / 2, P[tc].mean(1)])
        ijk = np.floor((pts - lo) / VOX).astype(int)
        occ = np.zeros(shape, bool)
        occ[ijk[:, 0], ijk[:, 1], ijk[:, 2]] = True
        big = ndimage.binary_dilation(occ, ball(CLOSE))
        big = ndimage.binary_fill_holes(big)
        for j in range(shape[1]):  # level slices too: a part open at its ends still fills as rings
            big[:, j, :] = ndimage.binary_fill_holes(big[:, j, :])
        solid |= ndimage.binary_erosion(big, ball(CLOSE))
        print("part", c, int(occ.sum()), "->", int(solid.sum()))
    solid = ndimage.binary_fill_holes(ndimage.binary_closing(solid, ball(1)))
    # drop specks (anything but the largest component)
    lab, n = ndimage.label(solid)
    if n > 1:
        sizes = ndimage.sum(solid, lab, range(1, n + 1))
        solid = lab == (1 + int(np.argmax(sizes)))
    print("voxels", shape, "solid", int(solid.sum()))
    # signed distance: + outside, - inside; magnitude = distance to the nearest sculpt vertex near the boundary
    band = ndimage.binary_dilation(solid, ball(3)) & ~ndimage.binary_erosion(solid, ball(3))
    bi = np.argwhere(band)
    tree = cKDTree(P)
    d, _ = tree.query(lo + (bi + 0.5) * VOX, k=1, workers=-1)
    field = np.where(solid, -3.0 * VOX, 3.0 * VOX).astype(np.float32)
    sgn = np.where(solid[bi[:, 0], bi[:, 1], bi[:, 2]], -1.0, 1.0)
    field[bi[:, 0], bi[:, 1], bi[:, 2]] = np.clip(sgn * d, -3 * VOX, 3 * VOX)
    field = ndimage.gaussian_filter(field, 0.8)
    verts, faces, _, _ = marching_cubes(field, level=0.0, spacing=(VOX, VOX, VOX))
    verts = taubin(verts + lo + 0.5 * VOX, faces)
    verts = clear_sculpt(verts, faces, P, tree)
    print("skin raw", len(verts), "verts", len(faces), "tris")
    # raw arrays for simplify_skin.mjs
    verts.astype("<f4").tofile(f"{BUILD}/skin_raw.pos.bin")
    faces.astype("<u4").tofile(f"{BUILD}/skin_raw.idx.bin")


if __name__ == "__main__":
    sys.exit(main())
