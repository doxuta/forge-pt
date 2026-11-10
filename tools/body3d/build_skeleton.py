# Stage: the skeleton the sculpt lacks. The ecorche carries its own skull, clavicles, scapulae, forearm, hand,
# hip, shin and foot bones, but no ribs, no vertebrae (a smooth rod stands in for the spine), no sacrum, no
# humerus and no femur shaft (a block of condyles and kneecap at the knee). Those come from Z-Anatomy
# (CC BY-SA 4.0, see CREDITS.txt), each placed by the sculpt's own bones round it:
#   humerus   head in the sculpt scapula's socket, elbow hinge on the sculpt ulna's
#   femur     head in the sculpt hip bone's socket, condyles on the sculpt's knee block; kneecap with them
#   sacrum    with the hip bones
#   thorax    sternum on the sculpt's, first ribs on the sculpt's, spinous tips on the sculpt's rod, ribs
#             kept under the muscles
#   neck and loins: vertebra by vertebra between skull and thorax, thorax and sacrum
#   python3 -I build_skeleton.py     -> $CACHE/build/skeleton.npz (+ layer_*.npz for render_layers.py)
import json
import os
import sys

import numpy as np
from scipy.spatial import cKDTree

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import skeleton_lib as sk  # noqa: E402
from skeleton_lib import apply  # noqa: E402

MANIFEST = os.path.join(HERE, "../../apps/web/public/body3d/body3d.json")
atlas = sk.Atlas()
sculpt = sk.Sculpt(MANIFEST)
out = {}  # name -> dict(V, T, source name, side)
report = {}
SIDES = (("L", ".l", 1.0), ("R", ".r", -1.0))


def put(name, src, M, side="mid"):
    v, t = atlas.mesh(src)
    if np.linalg.det(M[:3, :3]) < 0:
        t = t[:, ::-1]
    out[name] = {"V": apply(M, v), "T": t, "src": src, "side": side, "M": M}


def log(key, value):
    report[key] = value
    print(f"{key}: {value}")


# ------------------------------------------------------------------------------------------------ anchors
# The sculpt's own bones give each atlas neighbour its place: the atlas bone is fitted onto the sculpt's.
M = {}
for side, sfx, _ in SIDES:
    for code, name, fit in (
        ("Scapula", "Scapula", sk.icp_upright),
        ("Ulna", "Ulna", sk.icp_long_bone),
        ("Radius", "Radius", sk.icp_long_bone),
        ("Tibia", "Tibia", sk.icp_upright),
        ("Clavicle", "Clavicle", sk.icp_upright),
    ):
        src, _ = atlas.mesh(name + sfx)
        dst = sculpt.points(sculpt.ids(code, side))
        M[code + side], err = fit(src, dst)
        log(f"icp {code} {side}", f"{err * 1000:.2f} mm, scale {sk.scale_of(M[code + side]):.3f}")
hips_v, _ = atlas.merged(["Hip bone.l", "Hip bone.r"])
M["Pelvis"], err = sk.icp_upright(hips_v, sculpt.points(sculpt.ids("Pelvis")))
log("icp Pelvis", f"{err * 1000:.2f} mm, scale {sk.scale_of(M['Pelvis']):.3f}")
CRANIUM = [n for n, g in zip(atlas.names, atlas.groups) if g == "Bones of cranium.g" and "Sinus" not in n]
M["Skull"], err = sk.icp_upright(atlas.merged(CRANIUM)[0], sculpt.points(sculpt.ids("Cranium")))
log("icp Skull", f"{err * 1000:.2f} mm, scale {sk.scale_of(M['Skull']):.3f}")

# ------------------------------------------------------------------------------------------------ humerus
for side, sfx, sg in SIDES:
    bone = "Humerus" + sfx
    v, _ = atlas.mesh(bone)
    head_mark = atlas.mark("Head of humerus", bone, side)
    head, r = sk.sphere_fit(v[np.linalg.norm(v - head_mark, axis=1) < 0.03])
    troch = atlas.mark("Trochlea of humerus", bone, side)
    cap = atlas.mark("Capitulum of humerus", bone, side)
    elbow = (troch + cap) / 2
    hinge = (cap - troch) / np.linalg.norm(cap - troch)
    q_head = apply(M["Scapula" + side], head)
    q_elbow = apply(M["Ulna" + side], elbow)
    q_hinge = M["Ulna" + side][:3, :3] @ hinge
    Mh = sk.two_point(head, elbow, hinge, q_head, q_elbow, q_hinge)
    # The sculpt's arm is long for its build: the bone takes its length from the joints and its thickness
    # from the scapula's fit, or its epicondyles stand out of the elbow.
    Mh = sk.slim(Mh, q_head, q_elbow, sk.scale_of(M["Scapula" + side]) / sk.scale_of(Mh))
    put("Humerus" + side, bone, Mh, side)
    report[f"elbow {side}"] = (q_elbow * [sg, 1, 1]).round(4).tolist()
    log(f"humerus {side}", f"elbow {report[f'elbow {side}']}, head r {r * 1000:.1f} mm, scale {sk.scale_of(Mh):.3f}, length {np.linalg.norm(q_elbow - q_head) * 100:.1f} cm")

# ------------------------------------------------------------------------------------------------ femur, kneecap
for side, sfx, sg in SIDES:
    bone = "Femur" + sfx
    v, _ = atlas.mesh(bone)
    head_mark = atlas.mark("Head of femur", bone, side)
    head, r = sk.sphere_fit(v[np.linalg.norm(v - head_mark, axis=1) < 0.026])
    med = atlas.mark("Medial epicondyle of femur", bone, side)
    lat = atlas.mark("Lateral epicondyle of femur", bone, side)
    knee = (med + lat) / 2
    axis = (lat - med) / np.linalg.norm(lat - med)
    # The sculpt's knee block (it calls it the kneecap) is the femur's condyles and the kneecap in one.
    pv, _ = atlas.mesh("Patella" + sfx)
    block = sculpt.points(sculpt.ids("Patella", side))
    distal = v[v[:, 1] < v[:, 1].min() + np.ptp(block[:, 1])]
    Mk, err = sk.icp_upright(np.concatenate([distal, pv]), block)
    q_head = apply(M["Pelvis"], head)
    q_knee = apply(Mk, knee)
    Mf = sk.two_point(head, knee, axis, q_head, q_knee, Mk[:3, :3] @ axis)
    Mf = sk.slim(Mf, q_head, q_knee, sk.scale_of(M["Pelvis"]) / sk.scale_of(Mf))
    put("Femur" + side, bone, Mf, side)
    M["Knee" + side] = Mk
    # The kneecap once more on its own, onto the block's part round it (the condyles led the first fit).
    near = block[cKDTree(apply(Mk, pv)).query(block)[0] < 0.012]
    Mp, perr = sk.icp(pv, near, Mk, scale=False)
    put("Patella" + side, "Patella" + sfx, Mp, side)
    log(
        f"femur {side}",
        f"knee block icp {err * 1000:.2f} mm, head r {r * 1000:.1f} mm, scale {sk.scale_of(Mf):.3f}, "
        f"length {np.linalg.norm(q_knee - q_head) * 100:.1f} cm, kneecap icp {perr * 1000:.2f} mm",
    )

# ------------------------------------------------------------------------------------------------ sacrum
for name in ("Sacrum", "Coccyx"):
    put(name, name, M["Pelvis"])

# ------------------------------------------------------------------------------------------------ thorax
ORD = ["First", "Second", "Third", "Fourth", "Fifth", "Sixth", "Seventh", "Eighth", "Ninth", "Tenth", "Eleventh", "Twelfth"]
STERNUM = ["Manubrium of sternum", "Body of sternum", "Xiphoid process"]
RIBS = [f"{o} rib{sfx}" for o in ORD for sfx in (".l", ".r")]
CARTILAGES = [f"Costal cartilage of {o.lower()} rib{sfx}" for o in ORD[:10] for sfx in (".l", ".r")]
THORACIC = [f"Vertebra T{i}" for i in range(1, 13)]
CERVICAL = ["Atlas (C1)", "Axis (C2)"] + [f"Vertebra C{i}" for i in range(3, 8)]
LUMBAR = [f"Vertebra L{i}" for i in range(1, 6)]
COLUMN = CERVICAL + THORACIC + LUMBAR
DISCS = [n for n in atlas.names if n.startswith("Intervertebral disc ")]

# The sculpt has the sternum and, unnamed, the first ribs and their cartilages: the cage's top and front.
FIRST_RIBS = [198, 221, 200, 226]
src, _ = atlas.merged(STERNUM + RIBS[:2] + CARTILAGES[:2])
M["Thorax"], err = sk.icp_upright(src, sculpt.points(sculpt.ids("Sternum") + FIRST_RIBS))
log("icp Thorax (sternum, first ribs)", f"{err * 1000:.2f} mm, scale {sk.scale_of(M['Thorax']):.3f}")

# The sculpt's spine is a rod along the back's midline: its rear face is where the spinous tips show.
rod = sculpt.points(sculpt.ids("Spine"))


def rod_back(y):
    band = rod[np.abs(rod[:, 1] - y) < 0.006]
    return float(band[:, 2].min()) if len(band) else None


def tip_of(v):
    """A vertebra's spinous tip: its rearmost point near the midline."""
    mid = v[np.abs(v[:, 0]) < 0.01]
    return mid[np.argmin(mid[:, 2])]


def blend(A, B, w):
    """Between two similarities, by w (0: A, 1: B), about a point each carries: rotation, scale and shift."""
    from scipy.spatial.transform import Rotation, Slerp

    sa, sb = sk.scale_of(A), sk.scale_of(B)
    R = Slerp([0, 1], Rotation.from_matrix([A[:3, :3] / sa, B[:3, :3] / sb]))(w).as_matrix()
    s = sa * (1 - w) + sb * w
    return s, R


def between(name, A, B, w):
    """The atlas part placed between two regions' fits: its centre goes where the two would put it, blended."""
    v, _ = atlas.mesh(name)
    c = v.mean(0)
    s, R = blend(A, B, w)
    to = apply(A, c) * (1 - w) + apply(B, c) * w
    return sk.similarity(s, R, to - s * R @ c)


place = {}  # vertebra -> transform
for i, name in enumerate(CERVICAL):
    place[name] = between(name, M["Skull"], M["Thorax"], (i + 0.5) / len(CERVICAL))
for name in THORACIC:
    place[name] = M["Thorax"].copy()
for i, name in enumerate(LUMBAR):
    place[name] = between(name, M["Thorax"], M["Pelvis"], (i + 0.5) / len(LUMBAR))

TIP_UNDER = 0.004  # a spinous tip lies this far under the rod's rear face (the back's midline surface)
# Each vertebra from C7 down slides front to back until its tip lies just under the rod's rear face. The cervical
# tips above lie deep under the nape: left where the blend puts them.
slide = {}
for name in COLUMN:
    v, _ = atlas.mesh(name)
    tip = tip_of(apply(place[name], v))
    back = rod_back(tip[1])
    dz = 0.0 if name in CERVICAL[:-1] or back is None else back + TIP_UNDER - tip[2]
    slide[name] = (tip[1], dz)
    place[name][2, 3] += dz
    put(name, name, place[name])
log("spine slide to the rod, mm", {n.replace("Vertebra ", "").replace(" (", "(").split("(")[-1].rstrip(")"): round(dz * 1000, 1) for n, (y, dz) in slide.items()})
order = {n: i for i, n in enumerate(COLUMN + ["Sacrum"])}
for name in DISCS:
    a, b = name.replace("Intervertebral disc ", "").split("-")
    full = lambda k: next(n for n in list(place) + ["Sacrum"] if n.endswith(k) or n == f"Vertebra {k}" or (k == "S1" and n == "Sacrum") or n.startswith(f"Axis ({k}") or n.startswith(f"Atlas ({k}"))
    A, B = full(a), full(b)
    MA = place[A]
    MB = place[B] if B in place else M["Pelvis"]
    put(name, name, between(name, MA, MB, 0.5))

# The cage follows its vertebrae: a point moves front to back by its level's slide, in full at the spine's
# depth and not at all at the sternum's, so the sternum stays on the sculpt's.
levels = np.array([slide[n][0] for n in THORACIC])[::-1]
slides = np.array([slide[n][1] for n in THORACIC])[::-1]
st = apply(M["Thorax"], atlas.merged(STERNUM)[0])
front = np.polyfit(st[:, 1], st[:, 2], 1)  # the sternum's plane, z = a y + b
tips = np.array([tip_of(out[n]["V"]) for n in THORACIC])[::-1]


def cage(p):
    dz = np.interp(p[:, 1], levels, slides)
    zf = np.polyval(front, np.clip(p[:, 1], st[:, 1].min(), st[:, 1].max()))
    zb = np.interp(p[:, 1], tips[:, 1], tips[:, 2]) - dz
    w = np.clip((zf - p[:, 2]) / np.maximum(zf - zb, 1e-3), 0, 1.15)
    q = p.copy()
    q[:, 2] += dz * w
    return q


for name in STERNUM + RIBS + CARTILAGES:
    side = "L" if name.endswith(".l") else "R" if name.endswith(".r") else "mid"
    put(name, name, M["Thorax"], side)
    out[name]["V"] = cage(out[name]["V"])

# The shipped skin shell (the sculpt's envelope, simplified): every bone must lie under it.
import igl  # noqa: E402

EP = np.fromfile(f"{sk.BUILD}/skin.pos.bin", "<f4").reshape(-1, 3).astype(np.float64)
ET = np.fromfile(f"{sk.BUILD}/skin.idx.bin", "<u4").reshape(-1, 3).astype(np.int64)
UNDER = 0.0015  # at least this far under the skin


_fn = np.cross(EP[ET[:, 1]] - EP[ET[:, 0]], EP[ET[:, 2]] - EP[ET[:, 0]])
EN = np.zeros_like(EP)
for _k in range(3):
    np.add.at(EN, ET[:, _k], _fn)
EN /= np.maximum(np.linalg.norm(EN, axis=1, keepdims=True), 1e-12)
if np.mean(np.einsum("ij,ij->i", EN, EP - EP.mean(0))) < 0:
    EN = -EN
_etree = cKDTree(EP)


def skin(p):
    """Signed distance to the skin (metres, negative: inside) and the skin's outward normal nearby. The sign
    is the fast winding number's, which fails for some points deep inside: no bone stands 2 cm out of this
    body, so a point that far "out" is in."""
    d = igl.signed_distance(p, EP, ET, sign_type=igl.SIGNED_DISTANCE_TYPE_FAST_WINDING_NUMBER)[0]
    d = np.where(d > 0.02, -d, d)
    return d, EN[_etree.query(p)[1]]


def depth(p):
    return skin(p)[0]


DEEP_UNDER = 0.005  # a deep muscle lies at least this far under the skin


def tuck(v, t, under=UNDER):
    """Points that stand proud of the skin go under it, along the skin's normal, the move spread over the
    mesh round them (a slope, not a dent): for a bone end a few millimetres too wide for this sculpt."""
    n = len(v)
    e = np.r_[t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]]
    e = np.unique(np.r_[e, e[:, ::-1]], axis=0)
    deg = np.maximum(np.bincount(e[:, 0], minlength=n), 1)
    moved = 0.0
    for _ in range(5):
        d, normal = skin(v)
        push = np.maximum(d + under, 0)
        if push.max() < 1e-4:
            break
        moved = max(moved, float(push.max()))
        spread = push.copy()
        for _ in range(40):
            spread = np.maximum(push, 0.92 * np.bincount(e[:, 0], weights=spread[e[:, 1]], minlength=n) / deg)
        v -= spread[:, None] * normal
    return moved


# The atlas sternum is thicker than the sculpt's and stands proud of the chest at the manubrium: the cage's
# front goes back by what each level needs (in full at the sternum's depth, not at all at the spine's).
CAGE = STERNUM + RIBS + CARTILAGES
sv = np.concatenate([out[n]["V"] for n in STERNUM])
proud = np.maximum(depth(sv) + UNDER, 0)
ys = np.linspace(sv[:, 1].min(), sv[:, 1].max(), 12)
back = np.array([proud[np.abs(sv[:, 1] - y) < 0.012].max(initial=0) for y in ys])


def set_back(p):
    zf = np.polyval(front, np.clip(p[:, 1], st[:, 1].min(), st[:, 1].max()))
    zb = np.interp(p[:, 1], tips[:, 1], tips[:, 2])
    w = np.clip((p[:, 2] - zb) / np.maximum(zf - zb, 1e-3), 0, 1)
    q = p.copy()
    q[:, 2] -= np.interp(p[:, 1], ys, back, left=back[0], right=back[-1]) * w
    return q


for name in CAGE:
    out[name]["V"] = set_back(out[name]["V"])
log("sternum set back, mm, top to bottom", (back[::-1] * 1000).round(1).tolist())

# ------------------------------------------------------------------------------------------------ deep muscles
# The sculpt is the superficial layer only. The muscles under it (the erectors, the hip flexors, the rotator
# cuff's hidden half, the intercostals, the abdominal wall's inner two sheets, the deep hip, calf and forearm)
# come from the atlas too. A muscle spans bones that were each placed their own way, so each of its points goes
# where the bones near it go: every placed bone is a frame, a point takes each frame by how much farther that
# bone is than the nearest one (a Gaussian of the excess, 2.5 cm), and the frames' answers are blended.
import deep_labels  # noqa: E402

frames = []  # (the bone's atlas points, where it sends a point)


def frame(points, send):
    frames.append((cKDTree(points[:: max(1, len(points) // 4000)]), send))


def by(Mx):
    return lambda p: apply(Mx, p)


for name, part in out.items():
    if name not in CAGE and not name.startswith("Intervertebral") and not name.startswith("Patella"):
        frame(atlas.mesh(part["src"])[0], by(part["M"]))
frame(atlas.merged(CAGE)[0], lambda p: set_back(cage(apply(M["Thorax"], p))))
frame(atlas.merged(["Hip bone.l", "Hip bone.r"])[0], by(M["Pelvis"]))
frame(atlas.merged(CRANIUM + ["Mandible"])[0], by(M["Skull"]))
FOOT_GROUPS = ("Tarsal bones.g", "Metatarsal bones.g", "Phalanges of foot.g")
for side, sfx, _ in SIDES:
    for code in ("Scapula", "Clavicle", "Ulna", "Radius"):
        frame(atlas.mesh(code + sfx)[0], by(M[code + side]))
    foot = [n for n, g in zip(atlas.names, atlas.groups) if g in FOOT_GROUPS and n.endswith(sfx)]
    frame(atlas.merged(["Tibia" + sfx, "Fibula" + sfx] + foot)[0], by(M["Tibia" + side]))

SPREAD = 0.025
WRIST_Y = 0.85  # atlas height of the wrist: the finger flexors' tendons past it follow a hand posed otherwise
ANKLE_Y = 0.065  # and of the ankle: the toe flexors' tendons run on under a sole that is the sculpt's
mus = np.load(f"{sk.BUILD}/zanatomy_muscles.npz")
mus_v = sk.to_app(mus["verts"])
for i, src in enumerate(str(n) for n in mus["names"]):
    v = mus_v[mus["v_off"][i] : mus["v_off"][i + 1]]
    t = mus["tris"][mus["t_off"][i] : mus["t_off"][i + 1]]
    tendon_t = mus["tendon"][mus["t_off"][i] : mus["t_off"][i + 1]]
    base = src[:-2] if src.endswith((".l", ".r")) else src
    side = "L" if src.endswith(".l") else "R" if src.endswith(".r") else "mid"
    clip = {"wrist": WRIST_Y, "ankle": ANKLE_Y}.get(deep_labels.DEEP[base].get("clip"))
    if clip:
        keep = (v[t][:, :, 1] > clip).all(1)
        t, tendon_t = t[keep], tendon_t[keep]
    used = np.unique(t)
    remap = np.full(len(v), -1)
    remap[used] = np.arange(len(used))
    v, t = v[used], remap[t]
    d = np.stack([tree.query(v)[0] for tree, _ in frames], 1)
    w = np.exp(-(((d - d.min(1, keepdims=True)) / SPREAD) ** 2))
    w /= w.sum(1, keepdims=True)
    placed = np.zeros_like(v)
    for k, (_, send) in enumerate(frames):
        on = w[:, k] > 1e-4
        if on.any():
            placed[on] += w[on, k : k + 1] * send(v[on])
    tendon_v = np.zeros(len(v))
    count = np.zeros(len(v))
    for c in range(3):
        np.add.at(tendon_v, t[:, c], tendon_t)
        np.add.at(count, t[:, c], 1)
    name = base + (side if side != "mid" else "")
    out[name] = {"V": placed, "T": t, "src": src, "side": side, "M": None, "deep": True,
                 "tendon": tendon_v / np.maximum(count, 1) > 0.5}
log("deep muscles placed", sum(1 for p in out.values() if p.get("deep")))

# The subscapularis lies on the scapula's front face. The sculpt's blade is not the atlas's, so patches of the
# muscle came through to the back: each of its points is kept at least 2 mm in front of the blade point nearest it.
for side, sfx, sg in SIDES:
    blade = sculpt.points(sculpt.ids("Scapula", side))
    _, _, Vt = np.linalg.svd(blade - blade.mean(0), full_matrices=False)
    front_of = Vt[2] if Vt[2][2] > 0 else -Vt[2]  # the blade's normal, toward the chest
    part = out["Subscapularis muscle" + side]
    gap = ((part["V"] - blade[cKDTree(blade).query(part["V"])[1]]) @ front_of) - 0.002
    part["V"] -= np.minimum(gap, 0)[:, None] * front_of
    log(f"subscapularis {side} brought in front of the blade, mm at most", round(float(-gap.min()) * 1000, 1))

# ------------------------------------------------------------------------------------------------ menisci
for side, sfx, sg in SIDES:
    for name in ("Lateral meniscus", "Medial meniscus"):
        put(name + side, name + sfx, M["Knee" + side], side)

# ------------------------------------------------------------------------------------------------ labels
ROMAN = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII"]
LEVEL_VI = {"C": "cổ", "T": "ngực", "L": "thắt lưng"}
LEVEL_LA = {"C": "cervicalis", "T": "thoracica", "L": "lumbalis"}


def label(name, src):
    """code, Vietnamese, English, Latin, kind and InBody segment of an atlas part (None: head and neck)."""
    side = out[name]["side"]
    arm, leg = ("leftArm", "leftLeg") if side == "L" else ("rightArm", "rightLeg")
    base = src[:-2] if src.endswith((".l", ".r")) else src
    if out[name].get("deep"):
        d = deep_labels.DEEP[base]
        return d["code"], d["vi"], d["en"], d["la"], "muscle", {"arm": arm, "leg": leg, "trunk": "trunk"}[d["at"]]
    if base == "Humerus":
        return "Humerus", "Xương cánh tay", "Humerus", "Humerus", "bone", arm
    if base == "Femur":
        return "Femur", "Xương đùi", "Femur", "Femur", "bone", leg
    if base == "Patella":
        return "Kneecap", "Xương bánh chè", "Patella", "Patella", "bone", leg
    if base.endswith("meniscus"):
        lat = base.startswith("Lateral")
        return ("Meniscus", "Sụn chêm ngoài" if lat else "Sụn chêm trong", base,
                "Meniscus lateralis" if lat else "Meniscus medialis", "cartilage", leg)
    if base == "Sacrum":
        return "Sacrum", "Xương cùng", "Sacrum", "Os sacrum", "bone", "trunk"
    if base == "Coccyx":
        return "Coccyx", "Xương cụt", "Coccyx", "Os coccygis", "bone", "trunk"
    if base == "Manubrium of sternum":
        return "Manubrium", "Cán xương ức", base, "Manubrium sterni", "bone", "trunk"
    if base == "Body of sternum":
        return "SternumBody", "Thân xương ức", base, "Corpus sterni", "bone", "trunk"
    if base == "Xiphoid process":
        return "Xiphoid", "Mũi ức", base, "Processus xiphoideus", "bone", "trunk"
    if base.endswith(" rib") and not base.startswith("Costal"):
        n = ORD.index(base.split()[0]) + 1
        return "Rib", f"Xương sườn {n}", f"Rib {n}", f"Costa {ROMAN[n - 1]}", "bone", "trunk"
    if base.startswith("Costal cartilage"):
        n = [o.lower() for o in ORD].index(base.split()[3]) + 1
        return "CostalCartilage", f"Sụn sườn {n}", f"Costal cartilage {n}", f"Cartilago costalis {ROMAN[n - 1]}", "cartilage", "trunk"
    if base.startswith("Intervertebral disc"):
        a, b = base.replace("Intervertebral disc ", "").split("-")
        return ("Disc", f"Đĩa đệm {a}–{b}", f"Intervertebral disc {a}–{b}", f"Discus intervertebralis {a}–{b}",
                "cartilage", None if a.startswith("C") else "trunk")
    if base == "Atlas (C1)":
        return "Vertebra", "Đốt đội (C1)", "Atlas (C1)", "Atlas", "bone", None
    if base == "Axis (C2)":
        return "Vertebra", "Đốt trục (C2)", "Axis (C2)", "Axis", "bone", None
    if base.startswith("Vertebra "):
        k = base.split()[1]
        return ("Vertebra", f"Đốt sống {LEVEL_VI[k[0]]} {k}", f"{ {'C': 'Cervical', 'T': 'Thoracic', 'L': 'Lumbar'}[k[0]] } vertebra {k}".replace("  ", " "),
                f"Vertebra {LEVEL_LA[k[0]]} {ROMAN[int(k[1:]) - 1]}", "bone", None if k[0] == "C" else "trunk")
    raise KeyError(src)


# ------------------------------------------------------------------------------------------------ under the skin
tucked = {}
for name in sorted(out):
    under = DEEP_UNDER if out[name].get("deep") else UNDER
    if depth(out[name]["V"]).max() > -under:
        moved = tuck(out[name]["V"], out[name]["T"], under)
        if moved > 2e-4:
            tucked[name] = round(moved * 1000, 1)
log("parts tucked under the skin, mm at most", tucked)
worst = {}
for name in sorted(out):
    d = depth(out[name]["V"])
    if d.max() > -UNDER:
        worst[name] = (round(float(d.max()) * 1000, 1), round(100 * float((d > 0).mean()), 1))
log("parts within 1.5 mm of the skin or through it (mm out, % of points out)", worst)
total = np.concatenate([depth(out[n]["V"]) for n in out])
log("points outside the skin, %", round(100 * float((total > 0).mean()), 3))

# ------------------------------------------------------------------------------------------------ joints
# Where the limbs turn, read from the placed bones: what the pose rig pivots on.
joints = {}
for side, sfx, sg in SIDES:
    for bone, mark_head, r in (("Humerus", "Head of humerus", 0.03), ("Femur", "Head of femur", 0.026)):
        v, _ = atlas.mesh(bone + sfx)
        head, _ = sk.sphere_fit(v[np.linalg.norm(v - atlas.mark(mark_head, bone + sfx, side), axis=1) < r])
        Mb = out[bone + side]["M"]
        if bone == "Humerus":
            a, b = atlas.mark("Trochlea of humerus", bone + sfx, side), atlas.mark("Capitulum of humerus", bone + sfx, side)
        else:
            a, b = atlas.mark("Medial epicondyle of femur", bone + sfx, side), atlas.mark("Lateral epicondyle of femur", bone + sfx, side)
        a, b = apply(Mb, a), apply(Mb, b)
        joints[bone + side] = dict(head=apply(Mb, head).round(5).tolist(), hinge=((a + b) / 2).round(5).tolist(),
                                   axis=((b - a) / np.linalg.norm(b - a)).round(5).tolist())
log("joints", joints)

# ------------------------------------------------------------------------------------------------ write
if __name__ == "__main__":
    names = sorted(out)
    V = np.concatenate([out[n]["V"] for n in names])
    offs = np.cumsum([0] + [len(out[n]["V"]) for n in names])
    toffs = np.cumsum([0] + [len(out[n]["T"]) for n in names])
    T = np.concatenate([out[n]["T"] + offs[i] for i, n in enumerate(names)])
    # For render_layers.py: the bones and the deep muscles as two layers.
    is_deep = np.concatenate([np.full(len(out[n]["T"]), bool(out[n].get("deep"))) for n in names])
    np.savez(f"{sk.BUILD}/layer_skeleton_new.npz", P=V, T=T[~is_deep])
    np.savez(f"{sk.BUILD}/layer_deep.npz", P=V, T=T[is_deep])
    meta = []
    for i, n in enumerate(names):
        code, vi, en, la, kind, segment = label(n, out[n]["src"])
        row = dict(name=n, src=out[n]["src"], code=code, vi=vi, en=en, la=la, kind=kind, segment=segment,
                   side=out[n]["side"], v=[int(offs[i]), int(offs[i + 1])], t=[int(toffs[i]), int(toffs[i + 1])])
        if out[n].get("deep"):
            base = out[n]["src"][:-2] if out[n]["src"].endswith((".l", ".r")) else out[n]["src"]
            row.update(deep=True, group=deep_labels.DEEP[base]["group"],
                       budget=int(np.clip(len(out[n]["T"]) // 5, 300, 3200)))
        meta.append(row)
    tendon = np.concatenate([out[n].get("tendon", np.zeros(len(out[n]["V"]), bool)) for n in names])
    tendon.astype("u1").tofile(f"{sk.BUILD}/skeleton_raw.tendon.bin")
    V.astype("<f4").tofile(f"{sk.BUILD}/skeleton_raw.pos.bin")
    T.astype("<u4").tofile(f"{sk.BUILD}/skeleton_raw.idx.bin")
    json.dump(dict(parts=meta, joints=joints), open(f"{sk.BUILD}/skeleton_raw.json", "w"), ensure_ascii=False)
    json.dump(report, open(f"{sk.BUILD}/skeleton_report.json", "w"), indent=1, default=float)
    print("parts", len(names), "verts", len(V), "tris", len(T))
