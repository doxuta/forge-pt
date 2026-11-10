# Stage 3: write what the app loads, uncompressed (pack.mjs compresses the meshes next):
#   $CACHE/build/ecorche.raw.glb  the sculpt, one mesh per subtool, original UVs, normals and tangents
#   $CACHE/build/skin.raw.glb     the skin envelope
#   <public>/tex/*.webp           the sculpt's own baseColor and normal maps (the "Thật" look), 1024 px WebP
#   <public>/body3d.json          parts and labels, the rig (chains, joints, tape sites), texture list, credit
# Vertex attributes beside the standard ones (three's GLTFLoader names them _part and _limb):
#   _PART  VEC2 uint16  [part id (65535 on the skin), segment code: 0 trunk 1 leftArm 2 rightArm 3 leftLeg
#                        4 rightLeg 5 head and neck]
#   _LIMB  VEC4 uint8 normalized  fit weights of the leftArm, rightArm, leftLeg, rightLeg fields (the rest is trunk)
#   _FIBRE VEC2 uint16 normalized  on the sculpt: the across-fibre and along-fibre coordinates of build_detail.py,
#                        (value - 0.5) x detail.fibreRange metres
#   _SHADE VEC4 uint8 normalized  on the sculpt: occlusion, groove, ridge, fibre mask (build_detail.py); 0 = none
import json
import os
import struct
import sys

import numpy as np
from PIL import Image
from scipy.sparse import coo_matrix, diags
from scipy.spatial import cKDTree

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import build_model as bm  # noqa: E402

CACHE, BUILD = bm.CACHE, bm.BUILD
PUBLIC = os.environ.get("FORGE3D_PUBLIC", os.path.join(HERE, "../../apps/web/public/body3d"))
SEGMENTS = ["trunk", "leftArm", "rightArm", "leftLeg", "rightLeg", None]  # index = segment code (None: head/neck)
CREDIT = ('"Male Full Body Ecorche" (https://sketchfab.com/3d-models/male-full-body-ecorche-ab11ebff89224f03bd75efede1164cf6)'
          " by Diego Luján García (https://sketchfab.com/diegoluga), CC BY 4.0"
          " (http://creativecommons.org/licenses/by/4.0/). Changed: rescaled and recentred, parts labelled,"
          " a skin envelope derived, reshaped at runtime to the user's measurements.")

F32, U8, U16, U32 = 5126, 5121, 5123, 5125


class Glb:
    def __init__(self):
        self.bin, self.views, self.accessors = bytearray(), [], []

    def add(self, arr, ctype, typ, normalized=False, target=34962, minmax=False):
        while len(self.bin) % 4:
            self.bin.append(0)
        data = np.ascontiguousarray(arr).tobytes()
        self.views.append(dict(buffer=0, byteOffset=len(self.bin), byteLength=len(data), target=target))
        self.bin.extend(data)
        acc = dict(bufferView=len(self.views) - 1, componentType=ctype, count=int(arr.shape[0]), type=typ)
        if normalized:
            acc["normalized"] = True
        if minmax:
            acc["min"] = [float(x) for x in arr.min(0)]
            acc["max"] = [float(x) for x in arr.max(0)]
        self.accessors.append(acc)
        return len(self.accessors) - 1

    def write(self, path, meshes, materials, extras):
        js = dict(asset=dict(version="2.0", generator="forge tools/body3d", copyright=CREDIT, extras=extras),
                  scene=0, scenes=[dict(nodes=list(range(len(meshes))))],
                  nodes=[dict(name=m["name"], mesh=i) for i, m in enumerate(meshes)],
                  meshes=[dict(name=m["name"], primitives=[m["prim"]]) for m in meshes],
                  materials=materials, accessors=self.accessors, bufferViews=self.views,
                  buffers=[dict(byteLength=len(self.bin))])
        j = json.dumps(js, separators=(",", ":")).encode()
        j += b" " * (-len(j) % 4)
        b = bytes(self.bin) + b"\0" * (-len(self.bin) % 4)
        with open(path, "wb") as f:
            f.write(struct.pack("<III", 0x46546C67, 2, 12 + 8 + len(j) + 8 + len(b)))
            f.write(struct.pack("<II", len(j), 0x4E4F534A) + j)
            f.write(struct.pack("<II", len(b), 0x004E4942) + b)


def vertex_normals(P, T):
    n = np.zeros_like(P)
    fn = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]])
    for k in range(3):
        np.add.at(n, T[:, k], fn)
    return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)


def main():
    subs, rows, lab = bm.load()
    m = np.load(f"{BUILD}/model.npz")
    P, T, part_v, cls_v, W = m["P"], m["T"], m["part"], m["cls"], m["W"]
    assert np.allclose(np.concatenate([s["P"] for s in subs]), P)
    parts = json.load(open(f"{BUILD}/parts.json"))["parts"]
    rig = json.load(open(f"{BUILD}/rig.json"))
    mus = lab["muscles"]
    seg_code = np.array([SEGMENTS.index(p["segment"]) for p in parts], np.uint16)
    detail = np.load(f"{BUILD}/detail.npz")
    fibre_range = float(detail["fibre_range"])
    fibre = np.round(np.clip(detail["fibre"] / fibre_range + 0.5, 0, 1) * 65535).astype(np.uint16)
    shade = detail["shade"]
    os.makedirs(f"{PUBLIC}/tex", exist_ok=True)

    # ---------------------------------------------------------------- the sculpt
    g, meshes, materials, mat_index, textures = Glb(), [], [], {}, {}
    for s in subs:
        sl = slice(s["off"], s["off"] + len(s["P"]))
        mat = s["material"]
        if mat not in mat_index:
            mat_index[mat] = len(materials)
            bc = s["baseColorFactor"] or [1, 1, 1, 1]
            materials.append(dict(name=mat, doubleSided=True, pbrMetallicRoughness=dict(
                baseColorFactor=bc, metallicFactor=0.0, roughnessFactor=s["roughness"])))
            if s["baseColorTex"]:
                textures[mat] = {}
                for key, src, q in (("baseColor", s["baseColorTex"], 86), ("normal", s["normalTex"], 92)):
                    out = f"tex/{mat}_{'c' if key == 'baseColor' else 'n'}.webp"
                    Image.open(f"{CACHE}/src/{src}").convert("RGB").save(f"{PUBLIC}/{out}", "WEBP", quality=q, method=6)
                    textures[mat][key] = out
        pid = part_v[sl].astype(np.uint16)
        attrs = dict(POSITION=g.add(s["P"].astype(np.float32), F32, "VEC3", minmax=True),
                     NORMAL=g.add(s["N"].astype(np.float32), F32, "VEC3"))
        if "UV" in s:
            attrs["TEXCOORD_0"] = g.add(s["UV"].astype(np.float32), F32, "VEC2")
        if "T" in s:
            attrs["TANGENT"] = g.add(s["T"].astype(np.float32), F32, "VEC4")
        attrs["_PART"] = g.add(np.c_[pid, seg_code[pid]].astype(np.uint16), U16, "VEC2")
        attrs["_LIMB"] = g.add(np.round(W[sl] * 255).astype(np.uint8), U8, "VEC4", normalized=True)
        attrs["_FIBRE"] = g.add(fibre[sl], U16, "VEC2", normalized=True)
        attrs["_SHADE"] = g.add(shade[sl], U8, "VEC4", normalized=True)
        meshes.append(dict(name=s["name"], prim=dict(attributes=attrs, indices=g.add(
            s["I"].astype(np.uint32).ravel(), U32, "SCALAR", target=34963), material=mat_index[mat], mode=4)))
    g.write(f"{BUILD}/ecorche.raw.glb", meshes, materials, dict(license="CC-BY-4.0"))

    # ---------------------------------------------------------------- the skin envelope
    sp = np.fromfile(f"{BUILD}/skin.pos.bin", "<f4").reshape(-1, 3).astype(np.float64)
    st = np.fromfile(f"{BUILD}/skin.idx.bin", "<u4").reshape(-1, 3).astype(np.int64)
    # each skin vertex takes the segment of the nearest sculpt vertex, and its limb weights from the same smooth
    # field the sculpt's come from, so the shell and the muscles under it move alike
    _, ii = cKDTree(P).query(sp, k=1, workers=-1)
    s_seg = seg_code[part_v][ii]
    s_cls = np.where(s_seg == 5, 0, s_seg).astype(np.int8)
    s_w = bm.LimbWeights(P, cls_v, rig["joints"])(sp, s_cls).astype(np.float64)
    # The skin is one surface: where it bridges arm and trunk (the armpit, the groin) its vertices' classes
    # flip from one to the next, so its weights are also smoothed over the surface itself near each joint.
    n = len(sp)
    e = np.r_[st[:, [0, 1]], st[:, [1, 2]], st[:, [2, 0]]]
    adj = coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), shape=(n, n)).tocsr()
    adj = ((adj + adj.T) > 0).astype(np.float64)
    avg = diags(1.0 / np.maximum(np.asarray(adj.sum(1)).ravel(), 1)) @ adj
    for k, c in enumerate(bm.LIMBS):
        j = rig["joints"][c]
        jp = np.array([j["root"][0], j["y_root"], j["root"][1]])
        near = np.linalg.norm(sp - jp, axis=1) < bm.LimbWeights.ZONE[1] + 0.04
        w = s_w[:, k].copy()
        for _ in range(120):
            w = np.where(near, 0.5 * w + 0.5 * (avg @ w), w)
        s_w[:, k] = w
    g2 = Glb()
    skin_attrs = dict(POSITION=g2.add(sp.astype(np.float32), F32, "VEC3", minmax=True),
                      NORMAL=g2.add(vertex_normals(sp, st).astype(np.float32), F32, "VEC3"),
                      _PART=g2.add(np.c_[np.full(len(sp), 65535), s_seg].astype(np.uint16), U16, "VEC2"),
                      _LIMB=g2.add(np.round(s_w * 255).astype(np.uint8), U8, "VEC4", normalized=True))
    g2.write(f"{BUILD}/skin.raw.glb", [dict(name="Skin", prim=dict(attributes=skin_attrs, indices=g2.add(
        st.astype(np.uint32).ravel(), U32, "SCALAR", target=34963), material=0, mode=4))],
        [dict(name="skin", doubleSided=False, pbrMetallicRoughness=dict(
            baseColorFactor=[0.93, 0.78, 0.68, 0.35], metallicFactor=0.0, roughnessFactor=0.6), alphaMode="BLEND")],
        dict(license="CC-BY-4.0"))
    # skin area per InBody segment (fat thickness = fat volume / area), and the skin's own girth at each site
    fa = np.linalg.norm(np.cross(sp[st[:, 1]] - sp[st[:, 0]], sp[st[:, 2]] - sp[st[:, 0]]), axis=1) / 2
    fseg = np.array([np.bincount(r, minlength=6).argmax() for r in s_seg[st]])
    area = {SEGMENTS[k]: round(float(fa[fseg == k].sum()) * 1e4, 1) for k in range(5)}
    for name, site in rig["sites"].items():
        gsk, _ = bm.tape(sp, st, np.isin(s_cls, site["classes"]), np.array(site["origin"]), np.array(site["normal"]),
                         site["radius"])
        site["rest"] = dict(muscleCm=site.pop("rest_cm"), skinCm=round(gsk * 100, 3))

    # ---------------------------------------------------------------- labels and rig
    out_parts = []
    for p in parts:
        d = mus[p["code"]]
        out_parts.append(dict(id=p["id"], code=p["code"], vi=d["vi"], en=d["en"], la=d["la"], abbr=d["abbr"],
                              group=p["group"], kind=d["kind"], segment=p["segment"], side=p["side"], shell=p["key"]))
    rig["skinAreaCm2"] = area
    doc = dict(
        version=1, credit=CREDIT,
        files=dict(muscle="ecorche.glb", skin="skin.glb"),
        attributes=dict(
            _part="VEC2 uint16: [part id (65535 on the skin), segment code: 0 trunk, 1 leftArm, 2 rightArm, "
                  "3 leftLeg, 4 rightLeg, 5 head and neck]",
            _limb="VEC4 uint8 normalized: fit weights of the leftArm, rightArm, leftLeg, rightLeg fields",
            _fibre="VEC2 uint16 normalized, the sculpt only: across-fibre and along-fibre coordinates, "
                   "(value - 0.5) x detail.fibreRange metres",
            _shade="VEC4 uint8 normalized, the sculpt only: occlusion, groove, ridge, fibre mask"),
        textures=textures, groups=lab["groups"], parts=out_parts, rig=rig,
        detail=dict(fibreRange=fibre_range))
    json.dump(doc, open(f"{PUBLIC}/body3d.json", "w"), ensure_ascii=False, separators=(",", ":"))
    print("parts", len(out_parts), "skin area cm2", area)
    for k, v in rig["sites"].items():
        print(f"{k:9s} muscle {v['rest']['muscleCm']:6.2f}  skin {v['rest']['skinCm']:6.2f}")


if __name__ == "__main__":
    main()
