# Geometry helpers of the skeleton stage (build_skeleton.py): loading the atlas and the sculpt, rigid and
# similarity fits, ICP between bone surfaces, sphere fits for joint centres.
import json
import os

import numpy as np
from scipy.spatial import cKDTree

CACHE = os.environ.get("FORGE3D_CACHE", os.path.expanduser("~/.cache/forge-3d"))
BUILD = f"{CACHE}/build"


def to_app(v):
    """Atlas frame (z up, faces -y, left +x) -> the app's (y up, faces +z, left +x)."""
    v = np.asarray(v, np.float64)
    return np.stack([v[:, 0], v[:, 2], -v[:, 1]], 1)


class Atlas:
    """Z-Anatomy's bones and joint parts in the app's frame, by name."""

    def __init__(self):
        d = np.load(f"{BUILD}/zanatomy.npz")
        self.names = [str(n) for n in d["names"]]
        self.index = {n: i for i, n in enumerate(self.names)}
        self.groups = [str(g) for g in d["groups"]]
        self.collections = [str(c) for c in d["collections"]]
        self._v, self._t = to_app(d["verts"]), d["tris"]
        self._vo, self._to = d["v_off"], d["t_off"]
        m = np.load(f"{BUILD}/zanatomy_marks.npz")
        self._marks = {str(n): to_app(m["pts"][m["off"][i] : m["off"][i + 1]]) for i, n in enumerate(m["names"])}

    def mesh(self, name):
        i = self.index[name]
        return self._v[self._vo[i] : self._vo[i + 1]], self._t[self._to[i] : self._to[i + 1]]

    def merged(self, names):
        vs, ts, n = [], [], 0
        for name in names:
            v, t = self.mesh(name)
            vs.append(v)
            ts.append(t + n)
            n += len(v)
        return np.concatenate(vs), np.concatenate(ts)

    def mark(self, name, bone, side):
        """The atlas's landmark `name` on `bone` (a mesh name with its .l / .r): the label line's end on the
        bone. The atlas labels one side only; the other side's is its mirror."""
        pts = self._marks[name]
        v, _ = self.mesh(bone)
        tree = cKDTree(v)
        best = None
        for flip in (1.0, -1.0):
            q = pts * [flip, 1, 1]
            d, _ = tree.query(q)
            k = int(np.argmin(d))
            if best is None or d[k] < best[0]:
                best = (d[k], q[k])
        return best[1]


class Sculpt:
    """The ecorche as build_model.py wrote it, with the shipped manifest's labels."""

    def __init__(self, manifest):
        m = np.load(f"{BUILD}/model.npz")
        self.P, self.T, self.part, self.cls, self.W = m["P"], m["T"], m["part"], m["cls"], m["W"]
        self.parts = json.load(open(manifest))["parts"]
        self.tri_part = self.part[self.T[:, 0]]

    def ids(self, code, side=None):
        return [p["id"] for p in self.parts if p["code"] == code and (side is None or p.get("side") == side)]

    def points(self, ids):
        return self.P[np.isin(self.part, ids)]

    def mesh(self, ids):
        t = self.T[np.isin(self.tri_part, ids)]
        used = np.unique(t)
        remap = np.full(len(self.P), -1)
        remap[used] = np.arange(len(used))
        return self.P[used], remap[t]


# ------------------------------------------------------------------------------------------------ transforms
def apply(M, p):
    p = np.asarray(p, np.float64)
    return p @ M[:3, :3].T + M[:3, 3]


def compose(*Ms):
    """compose(A, B) applies B first, then A."""
    out = np.eye(4)
    for M in Ms:
        out = out @ M
    return out


def similarity(s, R, t):
    M = np.eye(4)
    M[:3, :3] = s * R
    M[:3, 3] = t
    return M


def scale_of(M):
    return float(np.cbrt(abs(np.linalg.det(M[:3, :3]))))


def umeyama(src, dst, scale=True):
    """Least-squares similarity taking src to dst (paired points)."""
    ms, md = src.mean(0), dst.mean(0)
    a, b = src - ms, dst - md
    U, S, Vt = np.linalg.svd(b.T @ a / len(src))
    D = np.eye(3)
    if np.linalg.det(U) * np.linalg.det(Vt) < 0:
        D[2, 2] = -1
    R = U @ D @ Vt
    s = float((S * np.diag(D)).sum() / (a**2).sum() * len(src)) if scale else 1.0
    return similarity(s, R, md - s * R @ ms)


def rot_between(a, b):
    """The shortest rotation taking unit a to unit b."""
    a, b = a / np.linalg.norm(a), b / np.linalg.norm(b)
    v, c = np.cross(a, b), float(a @ b)
    if c < -1 + 1e-9:
        axis = np.cross(a, [1.0, 0, 0] if abs(a[0]) < 0.9 else [0, 1.0, 0])
        return rot_axis(axis, np.pi)
    K = np.array([[0, -v[2], v[1]], [v[2], 0, -v[0]], [-v[1], v[0], 0]])
    return np.eye(3) + K + K @ K / (1 + c)


def rot_axis(axis, angle):
    x, y, z = axis / np.linalg.norm(axis)
    c, s = np.cos(angle), np.sin(angle)
    C = 1 - c
    return np.array(
        [
            [c + x * x * C, x * y * C - z * s, x * z * C + y * s],
            [y * x * C + z * s, c + y * y * C, y * z * C - x * s],
            [z * x * C - y * s, z * y * C + x * s, c + z * z * C],
        ]
    )


def long_axis(p):
    """A point set's principal axis (unit), pointing up (+y)."""
    c = p.mean(0)
    _, _, Vt = np.linalg.svd(p - c, full_matrices=False)
    a = Vt[0]
    return a if a[1] >= 0 else -a


def _rigid_keep_scale(a, b, M):
    """The best rotation and shift taking a to b at M's own scale."""
    s = scale_of(M)
    R = umeyama(a * s, b, False)
    return similarity(s, R[:3, :3], R[:3, 3])


def icp(src, dst, M0, iters=60, scale=True, trim=0.92, sample=6000, seed=0):
    """Similarity ICP, both ways (src to its nearest dst and back), the worst pairs trimmed.
    Returns the transform and the trimmed mean distance, metres."""
    rng = np.random.default_rng(seed)
    s = src[rng.choice(len(src), min(sample, len(src)), replace=False)]
    d = dst[rng.choice(len(dst), min(sample, len(dst)), replace=False)]
    dtree = cKDTree(d)
    M = M0.copy()
    err = np.inf
    for _ in range(iters):
        ms = apply(M, s)
        d1, i1 = dtree.query(ms)
        d2, i2 = cKDTree(ms).query(d)
        k1 = d1 <= np.quantile(d1, trim)
        k2 = d2 <= np.quantile(d2, trim)
        a = np.concatenate([s[k1], s[i2[k2]]])
        b = np.concatenate([d[i1[k1]], d[k2]])
        M = umeyama(a, b, scale) if scale else _rigid_keep_scale(a, b, M)
        new = float((d1[k1].mean() + d2[k2].mean()) / 2)
        if abs(err - new) < 1e-7:
            err = new
            break
        err = new
    return M, err


def icp_long_bone(src, dst, twists=12, **kw):
    """ICP for a long bone whose pose differs: the long axes aligned and the lengths matched, then each of
    several turns about the axis tried rigidly (a free scale lets a shaft slide along its twin), the best
    one refined with the scale free."""
    a, b = long_axis(src), long_axis(dst)

    def span(p, ax):
        h = (p - p.mean(0)) @ ax
        lo, hi = np.quantile(h, [0.005, 0.995])
        return hi - lo, (hi + lo) / 2

    (ls, ms), (ld, md) = span(src, a), span(dst, b)
    s0 = ld / ls
    cs, cd = src.mean(0) + a * ms, dst.mean(0) + b * md
    best = None
    for k in range(twists):
        R = rot_axis(b, 2 * np.pi * k / twists) @ rot_between(a, b)
        M0 = similarity(s0, R, cd - s0 * R @ cs)
        M, err = icp(src, dst, M0, scale=False, **kw)
        if best is None or err < best[1]:
            best = (M, err)
    return icp(src, dst, best[0], iters=15, **kw)


def icp_upright(src, dst, **kw):
    """ICP for bones standing the same way in both models: start centred, scaled by their extents."""
    s0 = float(np.linalg.norm(np.ptp(dst, 0)) / np.linalg.norm(np.ptp(src, 0)))
    return icp(src, dst, similarity(s0, np.eye(3), dst.mean(0) - s0 * src.mean(0)), **kw)


def sphere_fit(p):
    """Least-squares sphere: centre and radius."""
    A = np.c_[2 * p, np.ones(len(p))]
    x, *_ = np.linalg.lstsq(A, (p**2).sum(1), rcond=None)
    c = x[:3]
    return c, float(np.sqrt(x[3] + c @ c))


def two_point(p0, p1, axis, q0, q1, axis_to):
    """The similarity taking p0 -> q0 and p1 -> q1 (the scale from their distances), turned about the line
    so that `axis` (across it at p1) lies along `axis_to` as nearly as it can."""
    u, v = p1 - p0, q1 - q0
    s = float(np.linalg.norm(v) / np.linalg.norm(u))
    R = rot_between(u, v)
    vn = v / np.linalg.norm(v)
    a = R @ axis
    a = a - vn * (a @ vn)
    b = axis_to - vn * (axis_to @ vn)
    ang = np.arctan2(np.cross(a, b) @ vn, a @ b)
    R = rot_axis(vn, ang) @ R
    return similarity(s, R, q0 - s * R @ p0)


def slim(M, p0, p1, k):
    """M, then every point brought toward the line p0-p1 by k (1: as it was): a long bone fitted by its
    length keeps the thickness of the bones round it."""
    a = (p1 - p0) / np.linalg.norm(p1 - p0)
    A = np.eye(4)
    A[:3, :3] = k * np.eye(3) + (1 - k) * np.outer(a, a)
    A[:3, 3] = p0 - A[:3, :3] @ p0
    return A @ M


def mirror_x():
    M = np.eye(4)
    M[0, 0] = -1
    return M
