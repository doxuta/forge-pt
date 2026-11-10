# Stage 2c: what the sculpt's surface can tell a shader beyond its 1024 px maps, worked out once, per vertex:
#   fibre     two coordinates in metres on every muscle: one across its fibres, one along them. The fibre
#             direction is read from the sculptor's own strokes (the structure tensor of each colour and
#             normal map, carried from texture space onto the surface), smoothed over the muscle, and
#             integrated (a least-squares Poisson solve per shell), so a stripe drawn at a constant "across"
#             runs along the fibres wherever they go. The app draws fine fibres from them at any zoom.
#   occlusion how much of the hemisphere over a point is closed within 3 cm (rays, Embree): the creases
#             between muscles and under their edges
#   groove, ridge   the surface's own relief (mean curvature at two scales): furrows darken, crests catch light
#   mask      how sure the fibre direction is there (0 on tendon, bone and unpainted patches)
#   python3 -I build_detail.py   -> $CACHE/build/detail.npz  (+ layer_detail_*.npz for render_layers.py)
import heapq
import json
import os
import sys

import numpy as np
from PIL import Image
from scipy import ndimage, sparse
from scipy.sparse.csgraph import connected_components
from scipy.sparse.linalg import splu

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import build_model as bm  # noqa: E402

CACHE, BUILD = bm.CACHE, bm.BUILD
AO_RADIUS = 0.03  # m: an occluder farther than this does not darken
AO_RAYS = 96
FIBRE_RANGE = 1.0  # m: the span the two fibre coordinates are stored over (centred per shell)


def log(*a):
    print(*a, flush=True)


# ------------------------------------------------------------------------------------------------ the mesh, welded
subs, rows, lab = bm.load()
m = np.load(f"{BUILD}/model.npz")
P, T, part = m["P"], m["T"], m["part"]
parts = json.load(open(f"{BUILD}/parts.json"))["parts"]
kind = np.array([lab["muscles"][p["code"]]["kind"] for p in parts])
is_muscle_v = kind[part] == "muscle"

# UV seams split vertices: weld them (within a part) so smoothing and the solves see whole shells.
key = np.c_[np.round(P * 2e5).astype(np.int64), part]
_, first, weld = np.unique(key, axis=0, return_index=True, return_inverse=True)
weld = weld.ravel()
WP = P[first]
Wpart = part[first]
WT = weld[T]
WT = WT[(WT[:, 0] != WT[:, 1]) & (WT[:, 1] != WT[:, 2]) & (WT[:, 0] != WT[:, 2])]
nW = len(WP)
log("vertices", len(P), "welded", nW, "triangles", len(T))

fn = np.cross(WP[WT[:, 1]] - WP[WT[:, 0]], WP[WT[:, 2]] - WP[WT[:, 0]])
area = np.linalg.norm(fn, axis=1) / 2
WN = np.zeros_like(WP)
for c in range(3):
    np.add.at(WN, WT[:, c], fn)
WN /= np.maximum(np.linalg.norm(WN, axis=1, keepdims=True), 1e-12)

e = np.r_[WT[:, [0, 1]], WT[:, [1, 2]], WT[:, [2, 0]]]
e = np.unique(np.sort(e, 1), axis=0)
adj = sparse.coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), shape=(nW, nW)).tocsr()
adj = adj + adj.T
deg = np.maximum(np.asarray(adj.sum(1)).ravel(), 1)
avg = sparse.diags(1 / deg) @ adj


# ------------------------------------------------------------------------------------------------ fibre direction
def orientation(path_colour, path_normal):
    """Per texel: the stroke direction (dx, dy; y down) and how one-directional the texture is there."""
    col = np.asarray(Image.open(path_colour).convert("RGB"), np.float32) / 255
    signals = [col @ [0.3, 0.6, 0.1]]
    if path_normal:
        nrm = np.asarray(Image.open(path_normal).convert("RGB"), np.float32) / 255
        signals += [nrm[..., 0] * 2, nrm[..., 1] * 2]
    jxx = jxy = jyy = 0
    for s in signals:
        gx = ndimage.gaussian_filter(s, 1.2, order=(0, 1))
        gy = ndimage.gaussian_filter(s, 1.2, order=(1, 0))
        jxx, jxy, jyy = jxx + gx * gx, jxy + gx * gy, jyy + gy * gy
    jxx, jxy, jyy = (ndimage.gaussian_filter(j, 4) for j in (jxx, jxy, jyy))
    theta = 0.5 * np.arctan2(2 * jxy, jxx - jyy)  # the gradient's direction: across the strokes
    coherence = np.sqrt((jxx - jyy) ** 2 + 4 * jxy**2) / (jxx + jyy + 1e-9)
    strength = np.sqrt(jxx + jyy)
    red = np.clip((col[..., 0] - col[..., 1] - 0.08) / 0.2, 0, 1)  # muscle, not the ivory of tendon
    return -np.sin(theta), np.cos(theta), coherence * red * np.clip(strength / 0.02, 0, 1)


M = np.zeros((nW, 6))  # xx yy zz xy xz yz, summed over the triangles round each welded vertex
for s in subs:
    if "UV" not in s or not s["baseColorTex"]:
        continue
    dx, dy, sure = orientation(f"{CACHE}/src/{s['baseColorTex']}",
                               f"{CACHE}/src/{s['normalTex']}" if s["normalTex"] else None)
    h, w = dx.shape
    tri = s["I"].reshape(-1, 3)
    uv, p = s["UV"][tri], s["P"][tri]
    c = uv.mean(1)
    ix = np.clip((c[:, 0] % 1) * w, 0, w - 1).astype(int)
    iy = np.clip((c[:, 1] % 1) * h, 0, h - 1).astype(int)
    du, dv, sr = dx[iy, ix] / w, dy[iy, ix] / h, sure[iy, ix]
    # The surface's derivatives by u and v on each triangle, then the stroke's direction on the surface.
    e1, e2 = p[:, 1] - p[:, 0], p[:, 2] - p[:, 0]
    a, b, c2, d = uv[:, 1, 0] - uv[:, 0, 0], uv[:, 1, 1] - uv[:, 0, 1], uv[:, 2, 0] - uv[:, 0, 0], uv[:, 2, 1] - uv[:, 0, 1]
    det = a * d - b * c2
    ok = np.abs(det) > 1e-14
    det = np.where(ok, det, 1)
    pu = (d[:, None] * e1 - b[:, None] * e2) / det[:, None]
    pv = (-c2[:, None] * e1 + a[:, None] * e2) / det[:, None]
    f = du[:, None] * pu + dv[:, None] * pv
    ln = np.linalg.norm(f, axis=1)
    ok &= ln > 1e-12
    f = f / np.maximum(ln, 1e-12)[:, None]
    wt = np.where(ok, sr, 0) * np.linalg.norm(np.cross(e1, e2), axis=1)
    six = np.stack([f[:, 0] ** 2, f[:, 1] ** 2, f[:, 2] ** 2, f[:, 0] * f[:, 1], f[:, 0] * f[:, 2], f[:, 1] * f[:, 2]], 1)
    for k in range(3):
        np.add.at(M, weld[tri[:, k] + s["off"]], six * wt[:, None])
log("fibre tensors from", sum(1 for s in subs if "UV" in s and s["baseColorTex"]), "textured meshes")

# Spread over each shell (the mesh never joins two parts), so unpainted patches take their neighbours' flow.
# 150 rounds reach about 3 cm: a muscle's fibres run smoothly at that scale, single strokes do not.
for _ in range(150):
    M = 0.5 * M + 0.5 * (avg @ M)


def principal(M6):
    A = np.zeros((len(M6), 3, 3))
    A[:, 0, 0], A[:, 1, 1], A[:, 2, 2] = M6[:, 0], M6[:, 1], M6[:, 2]
    A[:, 0, 1] = A[:, 1, 0] = M6[:, 3]
    A[:, 0, 2] = A[:, 2, 0] = M6[:, 4]
    A[:, 1, 2] = A[:, 2, 1] = M6[:, 5]
    val, vec = np.linalg.eigh(A)
    return vec[:, :, 2], (val[:, 2] - val[:, 1]) / np.maximum(val[:, 2], 1e-30), val[:, 2]


F, coherent, weight = principal(M)
F -= WN * np.einsum("ij,ij->i", F, WN)[:, None]
F /= np.maximum(np.linalg.norm(F, axis=1, keepdims=True), 1e-12)
has = (weight > 1e-14) & (kind[Wpart] == "muscle")
log("muscle vertices with a fibre direction: %.1f %%" % (100 * has[kind[Wpart] == "muscle"].mean()))

# ------------------------------------------------------------------------------------------------ occlusion
import trimesh  # noqa: E402

mesh = trimesh.Trimesh(P, T, process=False)
caster = trimesh.ray.ray_pyembree.RayMeshIntersector(mesh)
rng = np.random.default_rng(7)
N = WN[weld]
t1 = np.cross(N, np.where(np.abs(N[:, :1]) < 0.9, [[1.0, 0, 0]], [[0, 1.0, 0]]))
t1 /= np.linalg.norm(t1, axis=1, keepdims=True)
t2 = np.cross(N, t1)
turn = rng.uniform(0, 2 * np.pi, len(P))
occ = np.zeros(len(P))
origins = P + N * 4e-4
for k in range(AO_RAYS):
    # cosine-weighted directions (a spiral over the disc, lifted), turned by each vertex's own angle
    r, a = np.sqrt((k + 0.5) / AO_RAYS), k * 2.399963229728653 + turn
    d = (r * np.cos(a))[:, None] * t1 + (r * np.sin(a))[:, None] * t2 + np.sqrt(1 - r * r) * N
    loc, ray, _ = caster.intersects_location(origins, d, multiple_hits=False)
    dist = np.linalg.norm(loc - origins[ray], axis=1)
    near = dist < AO_RADIUS
    np.add.at(occ, ray[near], 1 - dist[near] / AO_RADIUS)
    if k % 24 == 23:
        log("occlusion rays", k + 1, "of", AO_RAYS)
occ /= AO_RAYS
Wocc = np.zeros(nW)
np.add.at(Wocc, weld, occ)
Wocc /= np.bincount(weld, minlength=nW)
Wocc = 0.6 * Wocc + 0.4 * (avg @ Wocc)
log("occlusion: mean %.3f, over 0.5 on %.1f %% of vertices" % (Wocc.mean(), 100 * (Wocc > 0.5).mean()))

# ------------------------------------------------------------------------------------------------ fibre coordinates
# Per connected shell: orient the directions alike (a direction has no sign of its own), then find the scalar
# whose gradient along every edge is the across-fibre (and the along-fibre) direction's share of that edge.
# Along the fibres that scalar exists on the whole shell (they run from one end to the other). Across them it
# does not: round a closed muscle the across-fibre direction circles back on itself. So that one is solved on
# the open face of the shell only (edges count by how open to the outside their ends are: the buried side,
# which nobody sees, is the cut) and merely carried over the rest.
seen_out = np.clip(1 - Wocc / 0.5, 0, 1) ** 2
n_comp, comp = connected_components(adj, directed=False)
phi = np.zeros(nW)
psi = np.zeros(nW)
order = np.argsort(comp, kind="stable")
bounds = np.r_[0, np.cumsum(np.bincount(comp, minlength=n_comp))]
ei, ej = e[:, 0], e[:, 1]
ecomp = comp[ei]
eorder = np.argsort(ecomp, kind="stable")
ebounds = np.r_[0, np.cumsum(np.bincount(ecomp, minlength=n_comp))]
indptr, indices = adj.indptr, adj.indices
solved = 0
for c in range(n_comp):
    vs = order[bounds[c] : bounds[c + 1]]
    if len(vs) < 30 or not has[vs].mean() > 0.5:
        continue
    # From the surest vertex outward, always across the edge whose two directions agree best (a spanning
    # tree of the surest steps): each vertex turned to agree with the one it was reached from.
    seen = np.zeros(nW, bool)
    start = vs[np.argmax(coherent[vs] * has[vs])]
    heap = [(0.0, start, start)]
    while heap:
        _, v, src = heapq.heappop(heap)
        if seen[v]:
            continue
        seen[v] = True
        if F[v] @ F[src] < 0:
            F[v] = -F[v]
        for u in indices[indptr[v] : indptr[v + 1]]:
            if not seen[u]:
                heapq.heappush(heap, (1.0 - abs(float(F[u] @ F[v])), u, v))
    es = eorder[ebounds[c] : ebounds[c + 1]]
    i, j = ei[es], ej[es]
    local = np.full(nW, -1)
    local[vs] = np.arange(len(vs))
    li, lj = local[i], local[j]
    d = WP[j] - WP[i]
    wgt = 1 / np.maximum(np.linalg.norm(d, axis=1), 1e-6)
    B = np.cross(WN, F)
    n = len(vs)
    for field, target, w in ((B, phi, wgt * (1e-4 + seen_out[i] * seen_out[j])), (F, psi, wgt)):
        L = sparse.coo_matrix((np.r_[w, w, -w, -w], (np.r_[li, lj, li, lj], np.r_[li, lj, lj, li])), shape=(n, n)).tocsc()
        lu = splu(L + 1e-8 * w.mean() * sparse.identity(n, format="csc"))
        g = np.einsum("ij,ij->i", (field[i] + field[j]) / 2, d)  # the wanted difference along each edge
        rhs = np.zeros(n)
        np.add.at(rhs, lj, w * g)
        np.add.at(rhs, li, -w * g)
        x = lu.solve(rhs)
        target[vs] = x - np.average(x, weights=1e-6 + (seen_out[vs] if target is phi else np.ones(n)))
    solved += 1
log("shells solved", solved, "of", n_comp, "| across-fibre span, cm: max %.1f" % (100 * np.abs(phi).max()),
    "along: max %.1f" % (100 * np.abs(psi).max()))
mask = np.where(has, np.clip(coherent * 1.6, 0, 1), 0)
for _ in range(3):
    mask = 0.5 * mask + 0.5 * (avg @ mask)
mask[(phi == 0) & (psi == 0)] = 0

# ------------------------------------------------------------------------------------------------ relief
# The uniform Laplacian's normal part over the local edge length: crest positive, furrow negative. Twice:
# as it is (the fibre furrows the sculptor cut) and smoothed (the valleys between muscles).
edge_len = np.asarray((sparse.coo_matrix((np.linalg.norm(WP[e[:, 0]] - WP[e[:, 1]], axis=1), (e[:, 0], e[:, 1])), shape=(nW, nW)).tocsr()
                       + sparse.coo_matrix((np.linalg.norm(WP[e[:, 0]] - WP[e[:, 1]], axis=1), (e[:, 1], e[:, 0])), shape=(nW, nW)).tocsr()).sum(1)).ravel() / deg
fine = np.einsum("ij,ij->i", WP - avg @ WP, WN) / np.maximum(edge_len, 1e-6)
SP = WP.copy()
for _ in range(8):
    SP = avg @ SP
coarse = np.einsum("ij,ij->i", WP - SP, WN) / np.maximum(edge_len, 1e-6)
# A closed shell is convex on the whole: each term is taken against its own neighbourhood's level, so a
# crest is a crest among its neighbours, not merely part of a round muscle.
def levelled(x, rounds):
    base = x
    for _ in range(rounds):
        base = avg @ base
    return x - base


fine, coarse = levelled(fine, 6), levelled(coarse, 30)
relief = fine / (2.5 * fine.std()) + coarse / (2.5 * coarse.std())
groove = np.clip(-relief, 0, 1)
ridge = np.clip(relief, 0, 1)
log("relief: grooved %.1f %%, crested %.1f %%" % (100 * (groove > 0.25).mean(), 100 * (ridge > 0.25).mean()))

# ------------------------------------------------------------------------------------------------ write
clip = np.abs(np.r_[phi, psi]) > FIBRE_RANGE / 2
if clip.any():
    log("fibre coordinates past the stored range on", int(clip.sum()), "values: clipped")
np.savez_compressed(
    f"{BUILD}/detail.npz",
    fibre=np.c_[phi, psi][weld].astype(np.float32),
    shade=np.round(np.clip(np.c_[Wocc, groove, ridge, mask][weld], 0, 1) * 255).astype(np.uint8),
    fibre_range=FIBRE_RANGE,
)
# For a look (render_layers.py, "C" colours): occlusion with relief, and the fibres as stripes.
tone = (1 - 0.8 * Wocc) * (1 - 0.35 * groove + 0.2 * ridge)
stripes = 0.5 + 0.5 * np.sin(phi * 2 * np.pi / 0.004)
flow = np.where(mask[:, None] > 0.05, np.c_[0.9 * stripes + 0.1, 0.25 + 0.2 * stripes, 0.2 + 0.2 * stripes], 0.75)
np.savez(f"{BUILD}/layer_detail_tone.npz", P=P, T=T, C=np.repeat(np.clip(tone, 0, 1)[weld, None], 3, 1))
np.savez(f"{BUILD}/layer_detail_fibre.npz", P=P, T=T, C=flow[weld])
log("wrote detail.npz")
