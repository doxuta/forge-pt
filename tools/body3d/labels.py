# Parts (what a tap names) from the hand labels: one part per welded shell, a few shells split in two or three by
# position (the v2b splits), and each part's InBody segment (which arm, leg or the trunk it tints with).
import json

import numpy as np
from scipy.spatial import cKDTree

HERE = __file__.rsplit("/", 1)[0]
ARM = set(("DE BB Br CB TB TBL TBLa TBM TBT An BR ECRL ECRB ED EDM ECU APL EPB EPL EI FCR PL FCU FDS FDP FPL PT PQ "
           "Sup Then Hypo ADP DI Lum PA").split())
LEG = set(("TFL ITB Sa RF VL VM VI QT Pe AL AB AM Gr IP BF ST SM GA SO AT Pla TA EDL EHL FL FB FT FDL FHL TP EDB AH "
           "ADMp FootI").split())
HEAD = set(("SCM SpC Sca OH SH STh ThH Dig MyH StH Lar Tra Fr Occ Gal OF Te Mas OOc OOr ZMa ZMi LLS LLSAN LAO Nas Pro "
            "CS DAO DLI Men Buc Ris Aur Ear Nose Lip Eye Lid Teeth Cranium Mandible Hyoid").split())
# Placed by their neighbours (bones, retinacula, loose tendons): the segment most of their nearest vertices carry.
BY_NEIGHBOUR = {"Bone", "Spine", "Ret", "Ten", "Cart", "Clavicle", "Sternum", "Scapula", "Pelvis", "Symphysis",
                "Radius", "Ulna", "HandB", "Patella", "Tibia", "Fibula", "FootB"}
# The skeleton subtool (Object_29) was labelled "Bone" as a whole in v2. These names come from where each piece
# sits (centroid, extent and its mirror twin, checked against the renders); the rest stay "Bone".
BONE_NAMES = {
    "Cranium": ("Hộp sọ", "Cranium", "Cranium"), "Mandible": ("Xương hàm dưới", "Mandible", "Mandibula"),
    "Hyoid": ("Xương móng", "Hyoid bone", "Os hyoideum"), "Clavicle": ("Xương đòn", "Clavicle", "Clavicula"),
    "Sternum": ("Xương ức", "Sternum", "Sternum"), "Scapula": ("Xương bả vai", "Scapula", "Scapula"),
    "Pelvis": ("Xương chậu", "Hip bone and sacrum", "Os coxae et os sacrum"),
    "Symphysis": ("Khớp mu", "Pubic symphysis", "Symphysis pubica"),
    "Radius": ("Xương quay", "Radius", "Radius"), "Ulna": ("Xương trụ", "Ulna", "Ulna"),
    "HandB": ("Xương bàn tay", "Hand bones", "Ossa manus"), "Patella": ("Xương bánh chè", "Patella", "Patella"),
    "Tibia": ("Xương chày", "Tibia", "Tibia"), "Fibula": ("Xương mác", "Fibula", "Fibula"),
    "FootB": ("Xương bàn chân", "Foot bones", "Ossa pedis"),
}
# Right-side and midline shells; left ones follow through their mirror twin.
BONE_SHELLS = {
    "Object_29:26": "Cranium", "Object_29:28": "Mandible", "Object_29:32": "Hyoid", "Object_29:13": "Clavicle",
    "Object_29:37": "Sternum", "Object_29:10": "Scapula", "Object_29:21": "Pelvis", "Object_29:46": "Symphysis",
    "Object_29:2": "Radius", "Object_29:3": "Ulna", "Object_29:22": "Patella", "Object_29:20": "Tibia",
    "Object_29:17": "Fibula",
    **{f"Object_29:{i}": "HandB" for i in (0, 1, 4, 5, 6, 7, 8)},
    **{f"Object_29:{i}": "FootB" for i in (9, 11, 12, 14, 15, 16, 18, 19, 23, 24, 25)},
    **{f"Object_29:{i}": "Teeth" for i in (30, 31, 33, 34, 35, 36, 38, 39, 40, 41, 42, 43, 44, 45, 47, 48)},
}


def load_labels(shell_rows):
    lab = json.load(open(f"{HERE}/labels.json"))
    mus = lab["muscles"]
    for code, (vi, en, la) in BONE_NAMES.items():
        mus.setdefault(code, {"en": en, "la": la, "vi": vi, "abbr": "", "group": None, "kind": "bone"})
    twin = {s["key"]: s["twin"] for s in shell_rows}
    for key, code in BONE_SHELLS.items():
        for k in (key, twin.get(key)):
            if k and lab["shells"][k]["m"] == "Bone":
                lab["shells"][k] = {**lab["shells"][k], "m": code}
    return lab


def split(code, p, head_top):
    """Sub-codes for the shells that hold more than one structure; p is (n, 3) Y-up metres, z = front.
    (v2b also split a "Spine" shell into linea alba in front: in this frame that shell lies wholly behind the
    trunk, z < -0.05, so the midline a tap finds in front is the gap between the two rectus shells.)"""
    if code == "OF":  # cranium cap: frontal belly in front, occipital belly behind, the galea over the top
        top = p[:, 1] > head_top - 0.045
        return np.where(top, "Gal", np.where(p[:, 2] > 0.01, "Fr", "Occ"))
    if code == "LD":  # thoracolumbar fascia: the low medial part of the lat shell, a Forge lower_back part
        return np.where((p[:, 1] < 1.08) & (np.abs(p[:, 0]) < 0.075), "TLF", "LD")
    return None


def deltoid_head(p, joint):
    """Front, side or rear deltoid by the angle around the vertical through the shoulder joint (v2b rule)."""
    d = p - joint
    ang = np.degrees(np.arctan2(d[:, 2], np.abs(d[:, 0])))
    return np.where(ang > 32, "front_delts", np.where(ang < -28, "rear_delts", "side_delts"))


def segment_of(code, side):
    if code in ARM:
        return "leftArm" if side == "L" else "rightArm"
    if code in LEG:
        return "leftLeg" if side == "L" else "rightLeg"
    if code in HEAD:
        return None
    return "trunk"


def resolve_neighbour_segments(P, seg_v, unknown):
    """Vertices whose part has no segment of its own take the majority segment of their part's nearest vertices."""
    known = ~unknown
    tree = cKDTree(P[known])
    _, ii = tree.query(P[unknown], k=8)
    return seg_v[known][ii]
