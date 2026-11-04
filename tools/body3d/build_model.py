# Stage 1: the ecorche as one model in the app's frame (Y up, metres, soles at y = 0, z toward the viewer, the
# figure's left at +x): parts and their labels, each part's InBody segment, the body's chains (trunk and limb
# centre lines), the 10 tape sites placed per Forge's measuring guide, and the limb weights the fit blends with.
#   python3 -I build_model.py      -> $CACHE/build/model.npz, $CACHE/build/rig.json
import json
import os
import sys

import numpy as np
from scipy.spatial import ConvexHull

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import labels as lb  # noqa: E402
import shells as shl  # noqa: E402
import source  # noqa: E402

CACHE = os.environ.get("FORGE3D_CACHE", os.path.expanduser("~/.cache/forge-3d"))
BUILD = f"{CACHE}/build"
CLASSES = ["trunk", "leftArm", "rightArm", "leftLeg", "rightLeg"]  # fit classes; head and neck ride the trunk
LIMBS = CLASSES[1:]


# ------------------------------------------------------------------------------------------------ geometry helpers
def basis(n):
    n = n / np.linalg.norm(n)
    u = np.cross(n, [1.0, 0, 0] if abs(n[0]) < 0.9 else [0, 0, 1.0])
    u /= np.linalg.norm(u)
    return n, u, np.cross(n, u)


def polygon_centroid(q):
    x, y = q[:, 0], q[:, 1]
    xs, ys = np.roll(x, -1), np.roll(y, -1)
    cr = x * ys - xs * y
    a = cr.sum() / 2
    if abs(a) < 1e-12:
        return q.mean(0)
    return np.array([((x + xs) * cr).sum(), ((y + ys) * cr).sum()]) / (6 * a)


def section(P, T, vmask, o, n):
    """Points where the triangles whose three corners are in vmask cross the plane (o, n)."""
    d = (P - o) @ n
    t = T[vmask[T].all(1)]
    dd = d[t]
    cross = (dd.min(1) < 0) & (dd.max(1) > 0)
    t, dd = t[cross], dd[cross]
    pts = []
    for a, b in ((0, 1), (1, 2), (2, 0)):
        da, db = dd[:, a], dd[:, b]
        m = (da < 0) != (db < 0)
        al = da[m] / (da[m] - db[m])
        pts.append(P[t[m, a]] + al[:, None] * (P[t[m, b]] - P[t[m, a]]))
    return np.concatenate(pts)


def tape(P, T, vmask, o, n, radius=None):
    """Tape girth (m) at a plane: perimeter of the convex hull of the section, as a tape lies on the skin."""
    pts = section(P, T, vmask, o, n)
    if radius is not None:
        pts = pts[np.linalg.norm(pts - o, axis=1) < radius]
    if len(pts) < 3:
        return 0.0, pts
    n, u, v = basis(n)
    q = np.c_[(pts - o) @ u, (pts - o) @ v]
    h = ConvexHull(q)
    return float(h.area), pts[h.vertices]


def centerline(P, mask, ys, half=0.004, smooth=2):
    """Centre of each horizontal slab of the masked vertices (hull-area centroid in x, z), smoothed along y."""
    pm = P[mask]
    order = np.argsort(pm[:, 1])
    ysorted = pm[order, 1]
    c = np.full((len(ys), 2), np.nan)
    for i, y in enumerate(ys):
        a, b = np.searchsorted(ysorted, [y - half, y + half])
        q = pm[order[a:b]][:, [0, 2]]
        if len(q) >= 12:
            try:
                h = ConvexHull(q)
                c[i] = polygon_centroid(q[h.vertices])
            except Exception:
                c[i] = q.mean(0)
    ok = ~np.isnan(c[:, 0])
    idx = np.arange(len(ys))
    for k in range(2):
        c[:, k] = np.interp(idx, idx[ok], c[ok, k])
    if smooth:
        ker = np.ones(2 * smooth + 1) / (2 * smooth + 1)
        cp = np.pad(c, ((smooth, smooth), (0, 0)), mode="edge")
        c = np.c_[np.convolve(cp[:, 0], ker, "valid"), np.convolve(cp[:, 1], ker, "valid")]
    return c


def at(line, y):
    """Centre line (ys, xz) at height y, clamped at the ends."""
    ys, c = line
    if ys[0] > ys[-1]:
        ys, c = ys[::-1], c[::-1]
    return np.array([np.interp(y, ys, c[:, 0]), np.interp(y, ys, c[:, 1])])


def axis_dir(line, y, dy=0.03):
    a, b = at(line, y + dy), at(line, y - dy)
    d = np.array([a[0] - b[0], 2 * dy, a[1] - b[1]])
    return d / np.linalg.norm(d)


def smoothstep(x):
    x = np.clip(x, 0, 1)
    return x * x * (3 - 2 * x)


# ------------------------------------------------------------------------------------------------ limb weights
class LimbWeights:
    """The weight of each limb's field against the trunk's, per point: 1 down the limb, 0 on the trunk, and over
    the shoulders and hips a field smooth in space (a Gaussian of the plain weights on a 1 cm grid, sigma 3 cm), so
    every shell there (a trunk muscle inserting on the humerus, the skin across the armpit) blends alike and nothing
    tears where the two fields differ. Other limbs never take part in a limb's channel."""
    VOX, SIGMA, RAMP = 0.01, 0.03, {"Arm": 0.08, "Leg": 0.10}
    ZONE = (0.12, 0.24)  # full blend within 12 cm of the joint, back to the plain weights at 24 cm

    def __init__(self, P, cls, joints):
        from scipy import ndimage
        self.joints = joints
        self.lo = P.min(0) - 0.15
        shape = np.ceil((P.max(0) + 0.15 - self.lo) / self.VOX).astype(int) + 1
        self.grids = []
        for k, c in enumerate(LIMBS):
            member = (cls == 0) | (cls == CLASSES.index(c))
            w0 = self.plain(P[member], cls[member], k)
            ijk = np.round((P[member] - self.lo) / self.VOX).astype(int)
            num = np.zeros(shape)
            den = np.zeros(shape)
            np.add.at(num, (ijk[:, 0], ijk[:, 1], ijk[:, 2]), w0)
            np.add.at(den, (ijk[:, 0], ijk[:, 1], ijk[:, 2]), 1.0)
            sig = self.SIGMA / self.VOX
            num, den = ndimage.gaussian_filter(num, sig), ndimage.gaussian_filter(den, sig)
            self.grids.append(np.where(den > 1e-6, num / np.maximum(den, 1e-12), 0.0))

    def plain(self, P, cls, k):
        c = LIMBS[k]
        ramp = self.RAMP["Arm" if "Arm" in c else "Leg"]
        return np.where(cls == CLASSES.index(c), smoothstep((self.joints[c]["y_root"] - P[:, 1]) / ramp), 0.0)

    def __call__(self, P, cls):
        from scipy import ndimage
        W = np.zeros((len(P), 4), np.float32)
        for k, c in enumerate(LIMBS):
            j = self.joints[c]
            jp = np.array([j["root"][0], j["y_root"], j["root"][1]])
            member = (cls == 0) | (cls == CLASSES.index(c))
            w0 = self.plain(P, cls, k)
            ws = ndimage.map_coordinates(self.grids[k], ((P - self.lo) / self.VOX).T, order=1, mode="nearest")
            f = smoothstep((np.linalg.norm(P - jp, axis=1) - self.ZONE[0]) / (self.ZONE[1] - self.ZONE[0]))
            W[:, k] = np.where(member, (1 - f) * ws + f * w0, 0.0)
        return np.clip(W, 0, 1)


# ------------------------------------------------------------------------------------------------ the model
def load():
    objs = source.load(f"{CACHE}/src/scene.gltf")
    shell_of, rows = shl.table(objs)
    lab = lb.load_labels(rows)
    subs, off = [], 0
    for o, sh in zip(objs, shell_of):
        p = source.zup_to_yup(o["P"]) * shl.S0
        n = source.zup_to_yup(o["N"])
        sub = dict(name=o["name"], material=o["material"], P=p, N=n, I=o["I"], shell=sh, off=off,
                   baseColorTex=o["baseColorTex"], normalTex=o["normalTex"], roughness=o["roughness"],
                   baseColorFactor=o["baseColorFactor"])
        if "UV" in o:
            sub["UV"] = o["UV"]
        if "T" in o:
            t = o["T"]
            sub["T"] = np.c_[source.zup_to_yup(t[:, :3]), t[:, 3]]
        subs.append(sub)
        off += len(p)
    P = np.concatenate([s["P"] for s in subs])
    # Frame: soles at y = 0, the midline (mean of mirrored shell pairs) at x = 0.
    byk = {r["key"]: r for r in rows}
    mid = np.mean([(r["c"][0] + byk[r["twin"]]["c"][0]) / 2 for r in rows if r["twin"]])
    shift = np.array([-mid, -P[:, 1].min(), 0.0])
    for s in subs:
        s["P"] = s["P"] + shift
    return subs, rows, lab


def main():
    subs, rows, lab = load()
    mus = lab["muscles"]
    P = np.concatenate([s["P"] for s in subs])
    T = np.concatenate([s["I"] + s["off"] for s in subs])
    H = float(P[:, 1].max())
    head_top = H

    # ---------------------------------------------------------------- parts (one per shell, a few split)
    parts, part_v = [], np.zeros(len(P), np.int32)
    code_v = np.empty(len(P), object)
    side_of = {r["key"]: r["side"] for r in rows}
    pending_deltoids = []
    for s in subs:
        for k in range(s["shell"].max() + 1):
            key = f"{s['name']}:{k}"
            vm = np.nonzero(s["shell"] == k)[0]
            if len(vm) == 0:
                continue
            code = lab["shells"][key]["m"]
            sub = lb.split(code, s["P"][vm], head_top)
            if sub is None:
                sub = np.array([code] * len(vm), object)
            for c in dict.fromkeys(sub):  # first-seen order
                pid = len(parts)
                parts.append(dict(id=pid, key=key, code=str(c), side=side_of[key], group=mus[str(c)]["group"]))
                part_v[s["off"] + vm[sub == c]] = pid
                code_v[s["off"] + vm[sub == c]] = c
            if code == "DE":
                pending_deltoids.append((key, s["off"] + vm))

    # ---------------------------------------------------------------- segments (InBody) and fit classes
    seg_v = np.empty(len(P), object)
    unknown = np.zeros(len(P), bool)
    for p in parts:
        vm = part_v == p["id"]
        if p["code"] in lb.BY_NEIGHBOUR:
            unknown[vm] = True
        else:
            seg_v[vm] = lb.segment_of(p["code"], p["side"]) or "head"
    nb = lb.resolve_neighbour_segments(P, seg_v, unknown)
    uidx = np.nonzero(unknown)[0]
    for p in parts:
        if p["code"] not in lb.BY_NEIGHBOUR:
            continue
        sel = part_v[uidx] == p["id"]
        vals, cnt = np.unique(nb[sel].ravel().astype(str), return_counts=True)
        seg_v[uidx[sel]] = vals[cnt.argmax()]
    for p in parts:
        s = seg_v[np.argmax(part_v == p["id"])]
        p["segment"] = None if s == "head" else s
    cls_v = np.array([CLASSES.index(s) if s in CLASSES else 0 for s in seg_v], np.int8)

    # ---------------------------------------------------------------- chains: trunk and limb centre lines
    ys = np.round(np.arange(0.0, H + 0.005, 0.01), 3)
    trunk_mask = cls_v == 0
    line = {"trunk": (ys, centerline(P, trunk_mask, ys))}
    for c in LIMBS:
        line[c] = (ys, centerline(P, cls_v == CLASSES.index(c), ys))
    # Bones that place joints (twins carry the same name on the left).
    code_arr = code_v.astype(str)

    def bone(code, side):
        m = (code_arr == code) & ((P[:, 0] > 0) if side == "L" else (P[:, 0] < 0))
        return P[m]

    joints, sites = {}, {}
    for side, arm, leg in (("L", "leftArm", "leftLeg"), ("R", "rightArm", "rightLeg")):
        de = P[(code_arr == "DE") & (cls_v == CLASSES.index(arm))]
        y_sh = de[:, 1].max() - 0.04 * H / 1.75  # glenohumeral centre ~4 cm under the top of the deltoid
        ulna, radius = bone("Ulna", side), bone("Radius", side)
        y_el = ulna[:, 1].max() - 0.02 * H / 1.75  # elbow line ~2 cm under the olecranon tip
        y_wr = min(ulna[:, 1].min(), radius[:, 1].min())  # tip of the styloid processes
        hand = P[cls_v == CLASSES.index(arm)]
        joints[arm] = dict(root=[*at(line[arm], y_sh)], y_root=y_sh, y_elbow=y_el, y_styloid=y_wr,
                           y_end=float(hand[:, 1].min()))
        sym = P[code_arr == "Symphysis"]
        pat = bone("Patella", side)
        y_hip = sym[:, 1].max() + 0.01 * H / 1.75  # femoral head centre ~ just above the top of the symphysis
        y_knee = pat[:, 1].min()
        joints[leg] = dict(y_root=y_hip, y_knee=y_knee, y_patella_top=float(pat[:, 1].max()),
                           y_crease=float(sym[:, 1].min()), y_end=0.0)
    # Hip roots: the thigh centre line carried up to the hip height (the groin slabs are lopsided).
    for leg in ("leftLeg", "rightLeg"):
        j = joints[leg]
        ya, yb = j["y_knee"] + 0.12, j["y_root"] - 0.12
        a, b = at(line[leg], ya), at(line[leg], yb)
        r = b + (a - b) * (j["y_root"] - yb) / (ya - yb)
        j["root"] = [float(r[0]), float(r[1])]
    for arm in ("leftArm", "rightArm"):
        joints[arm]["root"] = [float(x) for x in joints[arm]["root"]]

    # Deltoid heads (front/side/rear delts) need the shoulder joint.
    for key, vidx in pending_deltoids:
        arm = "leftArm" if side_of[key] == "L" else "rightArm"
        j = joints[arm]
        jp = np.array([j["root"][0], j["y_root"], j["root"][1]])
        heads = lb.deltoid_head(P[vidx], jp)
        base = part_v[vidx[0]]
        parts[base]["group"] = "side_delts"
        for g in ("front_delts", "rear_delts"):
            sel = vidx[heads == g]
            if len(sel):
                pid = len(parts)
                parts.append(dict(parts[base], id=pid, group=g))
                part_v[sel] = pid
        parts[base]["group"] = "side_delts"

    # ---------------------------------------------------------------- the 10 sites (Forge's measuring guide)
    not_arm = (cls_v != 1) & (cls_v != 2)
    up = np.array([0, 1.0, 0])

    def bone_axis(chain, y_prox, y_dist):
        """Unit direction of a limb bone, distal -> proximal (so it points up like the trunk's normal)."""
        a, b = at(line[chain], y_prox), at(line[chain], y_dist)
        d = np.array([a[0] - b[0], y_prox - y_dist, a[1] - b[1]])
        return d / np.linalg.norm(d)

    def scan(mask, y0, y1, chain, n, pick, radius):
        best = None
        for y in np.arange(y0, y1, 0.0025):
            c = at(line[chain], y)
            g, _ = tape(P, T, mask, np.array([c[0], y, c[1]]), n, radius)
            if g > 0 and (best is None or pick(g, best[0])):
                best = (g, y)
        return best

    def site(name, chain, y, mask_cls, n, radius=None, note=""):
        c = at(line[chain], y)
        o = np.array([c[0], y, c[1]])
        n = n / np.linalg.norm(n)
        g, hull = tape(P, T, np.isin(cls_v, mask_cls), o, n, radius)
        sites[name] = dict(chain=chain, origin=o.round(5).tolist(), normal=n.round(5).tolist(), classes=mask_cls,
                           radius=radius, rest_cm=round(g * 100, 3), note=note)
        return g, hull

    hulls = {}
    trunk_classes = [0, 3, 4]  # the trunk tapes go round the hips and thighs too, never round the arms
    # chest: nipple line (0.724 of stature: Drillis & Contini; the sculpt's suprasternale sits at their 0.815),
    # level, under the armpits with the arms down
    hulls["chest"] = site("chest", "trunk", 0.724 * H, trunk_classes, up, None,
                          "nipple line (0.724 of stature), level, arms out of the tape")
    # waist: midway between the lowest rib and the iliac crest (the crest is the top of the hip bone shell)
    crest = float(P[code_arr == "Pelvis"][:, 1].max())
    hulls["waist"] = site("waist", "trunk", crest + 0.035 * H / 1.75, trunk_classes, up, None,
                          "iliac crest + 3.5 cm, the narrowest rest girth; the sculpt has no ribs, so the guide's midway lowest rib - crest is not checkable, level")
    # hip: level, at the most protruding point of the buttocks seen from the side
    glute = P[code_arr == "GMa"]
    yy = np.arange(0.44 * H, 0.58 * H, 0.0025)
    back = [glute[np.abs(glute[:, 1] - y) < 0.004][:, 2].min() for y in yy]
    hulls["hip"] = site("hip", "trunk", float(yy[int(np.argmin(back))]), trunk_classes, up, None,
                        "level, at the most protruding point of the buttocks (side view)")
    # neck: "ngay duoi yet hau", just under the laryngeal prominence, sloping 15 degrees down to the front. The
    # sculpt has no thyroid cartilage; its proxy is the front-most point of the sternohyoid under the hyoid (the
    # strap muscle lies on the cartilage). The plane's front midline point goes 1 cm under it, and its origin on the
    # neck's centre line follows from the slope (cz moves with yo, so a few rounds).
    hyoid = P[code_arr == "Hyoid"]
    sh = P[(code_arr == "SH") & (P[:, 1] < hyoid[:, 1].min())]
    y_prom = float(sh[np.argmax(sh[:, 2]), 1])
    y_front = y_prom - 0.01 * H / 1.75
    mid = P[(cls_v == 0) & (np.abs(P[:, 0]) < 0.01) & (np.abs(P[:, 1] - y_front) < 0.003)]
    z_front = float(mid[:, 2].max())
    tilt = np.radians(15)
    y_neck = y_front
    for _ in range(4):
        y_neck = y_front + np.tan(tilt) * (z_front - at(line["trunk"], y_neck)[1])
    hulls["neck"] = site("neck", "trunk", float(y_neck), [0], np.array([0, np.cos(tilt), np.sin(tilt)]), 0.14,
                         f"just under the laryngeal prominence, sloping 15 degrees down to the front: the front midline "
                         f"1 cm under the prominence proxy (front-most sternohyoid point under the hyoid, rest y "
                         f"{y_prom:.4f})")
    neck_front = dict(y_prominence=round(y_prom, 5), y_front=round(y_front, 5), z_front=round(z_front, 5))
    for side, arm, leg in (("L", "leftArm", "leftLeg"), ("R", "rightArm", "rightLeg")):
        ja, jl = joints[arm], joints[leg]
        sfx = "" if side == "R" else "L"  # Forge measures the right limbs; the left twins carry the InBody L/R
        ca, cl = [CLASSES.index(arm)], [CLASSES.index(leg)]
        mk_a, mk_l = np.isin(cls_v, ca), np.isin(cls_v, cl)
        y0, y1, y2 = ja["y_root"], ja["y_elbow"], ja["y_styloid"]
        n_hum = bone_axis(arm, y0 - 0.02, y1 + 0.02)
        n_fa = bone_axis(arm, y1 - 0.02, y2 + 0.02)
        # arm: biceps peak = the largest upper-arm girth between 40 % and 85 % of shoulder -> elbow
        g, y = scan(mk_a, y0 - 0.85 * (y0 - y1), y0 - 0.40 * (y0 - y1), arm, n_hum, lambda a, b: a > b, 0.12)
        hulls["arm" + sfx] = site("arm" + sfx, arm, y, ca, n_hum, 0.12,
                                  "biceps peak (largest upper-arm girth), perpendicular to the humerus")
        # forearm: the largest girth in the upper half of the forearm, near the elbow
        g, y = scan(mk_a, y1 - 0.5 * (y1 - y2), y1 - 0.08 * (y1 - y2), arm, n_fa, lambda a, b: a > b, 0.1)
        hulls["forearm" + sfx] = site("forearm" + sfx, arm, y, ca, n_fa, 0.1,
                                      "largest forearm girth near the elbow, perpendicular to the forearm")
        # wrist: the guide's tape goes just under the bony bump, on the hand side: the plane through the styloid
        # tips (the mean of the radius and ulna tips along the forearm axis), perpendicular to the forearm. The
        # sculpt's distal forearm thins for 11 cm above it; the fit floors that span at the wrist's tape (probes in
        # body3dFit.ts), so a small wrist leaves no hourglass.
        tips = [b[np.argmin(b @ n_fa)] for b in (bone("Radius", side), bone("Ulna", side))]
        tip = np.mean(tips, 0)
        yy = np.arange(y2 - 0.03, y2 + 0.04, 0.0005)
        off = [abs((np.array([at(line[arm], y)[0], y, at(line[arm], y)[1]]) - tip) @ n_fa) for y in yy]
        y_tip = float(yy[int(np.argmin(off))])
        hulls["wrist" + sfx] = site("wrist" + sfx, arm, y_tip, ca, n_fa, 0.07,
                                    "at the styloid tips (mean of the radius and ulna tips along the forearm axis), "
                                    "just under the bump as the guide says, perpendicular to the forearm")
        ja["y_radial_tip"] = float(tips[0][1])
        # thigh: midway between the groin crease and the top of the kneecap
        n_fem = bone_axis(leg, jl["y_root"] - 0.05, jl["y_knee"] + 0.03)
        hulls["thigh" + sfx] = site("thigh" + sfx, leg, (jl["y_crease"] + jl["y_patella_top"]) / 2, cl, n_fem, 0.15,
                                    "midway groin crease - top of the patella, perpendicular to the femur")
        # calf: the largest girth between knee and ankle; ankle: the smallest just above the malleoli
        tib = bone("Tibia", side)
        y_mal = float(tib[:, 1].min())
        n_sh = bone_axis(leg, jl["y_knee"] - 0.03, y_mal + 0.03)
        g, y = scan(mk_l, 0.1 * H, jl["y_knee"] - 0.03, leg, n_sh, lambda a, b: a > b, 0.12)
        hulls["calf" + sfx] = site("calf" + sfx, leg, y, cl, n_sh, 0.12, "largest calf girth, perpendicular to the shin")
        g, y = scan(mk_l, y_mal + 0.02, 0.2 * H, leg, n_sh, lambda a, b: a < b, 0.09)
        hulls["ankle" + sfx] = site("ankle" + sfx, leg, y, cl, n_sh, 0.09,
                                    "smallest girth just above the malleoli, perpendicular to the shin")
        jl["y_malleolus"] = y_mal

    # ---------------------------------------------------------------- limb weights (fit blending)
    weights = LimbWeights(P, cls_v, joints)
    W = weights(P, cls_v)

    # ---------------------------------------------------------------- save
    rig = dict(
        version=1, units="m", height=round(H, 5),
        frame="y up, soles at y=0, z toward the viewer, the figure's left at +x",
        classes=CLASSES,
        chains={c: dict(y=ys.tolist(), x=line[c][1][:, 0].round(5).tolist(), z=line[c][1][:, 1].round(5).tolist())
                for c in ["trunk", *LIMBS]},
        joints={c: {k: (round(v, 5) if isinstance(v, float) else [round(x, 5) for x in v]) for k, v in j.items()}
                for c, j in joints.items()},
        sites=sites,
        landmarks=dict(neck=neck_front),
    )
    os.makedirs(BUILD, exist_ok=True)
    json.dump(rig, open(f"{BUILD}/rig.json", "w"), indent=1)
    json.dump(dict(parts=parts), open(f"{BUILD}/parts.json", "w"), indent=0)
    np.savez_compressed(f"{BUILD}/model.npz", P=P, T=T, part=part_v, cls=cls_v, W=W,
                        offs=np.array([s["off"] for s in subs]))

    np.savez_compressed(f"{BUILD}/hulls.npz", **{k: v[1] for k, v in hulls.items()})
    for k, v in sites.items():
        print(f"{k:9s} y={v['origin'][1]:.3f} ({v['origin'][1] / H:.3f} H) rest {v['rest_cm']:.1f} cm "
              f"-> at 172 cm {v['rest_cm'] * 1.72 / H:.1f}   n={v['normal']}")
    print("parts", len(parts), "joints", json.dumps(rig["joints"]))


if __name__ == "__main__":
    main()
