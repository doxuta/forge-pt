# Stage 5c: the placed, thinned atlas bones and deep muscles as the app loads them: $CACHE/build/skeleton.raw.glb (pack.mjs
# compresses it to <public>/skeleton.glb), and their entries in <public>/body3d.json: parts (ids after the
# sculpt's), files.skeleton, and "skeleton": the credit, the sculpt parts these bones stand in for (its spine
# rod, sternum, first ribs and knee blocks, hidden while the skeleton shows) and the joints read from the bones.
# Three meshes: Bones, Cartilage, Deep (the deep muscles, coloured per vertex: belly red, tendon ivory).
# Same attributes as the sculpt's meshes (_PART, _LIMB), so the fit and the pose move both alike.
# The atlas is CC BY-SA 4.0: skeleton.glb is a work adapted from it, under the same licence (CREDITS.txt).
import json
import os
import sys

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import build_assets as ba  # noqa: E402
import build_model as bm  # noqa: E402

BUILD, PUBLIC = ba.BUILD, ba.PUBLIC
CREDIT = ('Bones adapted from "Z-Anatomy, the libre 3D atlas of anatomy" (https://www.z-anatomy.com, '
          "https://github.com/Z-Anatomy), CC BY-SA 4.0 (https://creativecommons.org/licenses/by-sa/4.0/), itself "
          'from "BodyParts3D", The Database Center for Life Science, CC BY-SA 2.1 Japan. Changed: a subset of the '
          "bones, each scaled and placed to fit the ecorche, simplified, reshaped at runtime to the user's "
          "measurements. This file is shared under CC BY-SA 4.0.")
# The sculpt's stand-ins, by shell (the right twin and the left): the rod for the spine, the sternum, the first
# ribs and their cartilages, the knee blocks (femoral condyles and kneecap in one).
REPLACED = ["Object_11:10", "Object_29:37", "Object_29:27", "Object_29:50", "Object_29:29", "Object_29:55",
            "Object_29:22", "Object_29:65"]
MATERIALS = [
    dict(name="bone", doubleSided=False, pbrMetallicRoughness=dict(
        baseColorFactor=[0.84, 0.80, 0.70, 1], metallicFactor=0.0, roughnessFactor=0.62)),
    dict(name="cartilage", doubleSided=False, pbrMetallicRoughness=dict(
        baseColorFactor=[0.70, 0.78, 0.82, 1], metallicFactor=0.0, roughnessFactor=0.5)),
    # the deep muscles: their colour is per vertex (belly red, tendon ivory)
    dict(name="deep", doubleSided=True, pbrMetallicRoughness=dict(
        baseColorFactor=[1, 1, 1, 1], metallicFactor=0.0, roughnessFactor=0.55)),
]
BELLY, TENDON = (150, 42, 36), (222, 211, 190)


def main():
    doc = json.load(open(f"{BUILD}/skeleton.json"))
    P = np.fromfile(f"{BUILD}/skeleton.pos.bin", "<f4").reshape(-1, 3).astype(np.float64)
    T = np.fromfile(f"{BUILD}/skeleton.idx.bin", "<u4").reshape(-1, 3).astype(np.int64)
    tendon = np.fromfile(f"{BUILD}/skeleton.tendon.bin", "u1").astype(bool)
    manifest = json.load(open(f"{PUBLIC}/body3d.json"))
    sculpt = [p for p in manifest["parts"] if not p["shell"].startswith("z:")]
    rig = manifest["rig"]
    m = np.load(f"{BUILD}/model.npz")

    first = len(sculpt)
    part_v = np.zeros(len(P), np.uint16)
    seg_v = np.zeros(len(P), np.uint16)
    kind_v = np.zeros(len(P), np.uint8)
    parts = []
    for i, p in enumerate(doc["parts"]):
        sl = slice(*p["v"])
        part_v[sl] = first + i
        seg_v[sl] = ba.SEGMENTS.index(p["segment"])
        kind_v[sl] = 2 if p.get("deep") else 0 if p["kind"] == "bone" else 1
        row = dict(id=first + i, code=p["code"], vi=p["vi"], en=p["en"], la=p["la"], abbr="", group=p.get("group"),
                   kind=p["kind"], segment=p["segment"], side=p["side"], shell="z:" + p["src"])
        if p.get("deep"):
            row["deep"] = True
        parts.append(row)
    cls_v = np.where(seg_v == 5, 0, seg_v).astype(np.int8)
    W = bm.LimbWeights(m["P"], m["cls"], rig["joints"])(P, cls_v)
    N = ba.vertex_normals(P, T)

    g, meshes = ba.Glb(), []
    tri_kind = kind_v[T[:, 0]]
    colour = np.where(tendon[:, None], TENDON, BELLY).astype(np.uint8)
    for k, name in enumerate(("Bones", "Cartilage", "Deep")):
        t = T[tri_kind == k]
        used = np.unique(t)
        remap = np.full(len(P), -1)
        remap[used] = np.arange(len(used))
        attrs = dict(
            POSITION=g.add(P[used].astype(np.float32), ba.F32, "VEC3", minmax=True),
            NORMAL=g.add(N[used].astype(np.float32), ba.F32, "VEC3"),
            _PART=g.add(np.c_[part_v[used], seg_v[used]].astype(np.uint16), ba.U16, "VEC2"),
            _LIMB=g.add(np.round(W[used] * 255).astype(np.uint8), ba.U8, "VEC4", normalized=True))
        if name == "Deep":
            attrs["COLOR_0"] = g.add(np.c_[colour[used], np.full(len(used), 255, np.uint8)], ba.U8, "VEC4",
                                     normalized=True)
        meshes.append(dict(name=name, prim=dict(attributes=attrs, indices=g.add(
            remap[t].astype(np.uint32).ravel(), ba.U32, "SCALAR", target=34963), material=k, mode=4)))
        print(name, len(used), "vertices", len(t), "triangles")
    ba.CREDIT = CREDIT  # the .glb's copyright line
    g.write(f"{BUILD}/skeleton.raw.glb", meshes, MATERIALS, dict(license="CC-BY-SA-4.0"))

    by_shell = {p["shell"]: p["id"] for p in sculpt}
    manifest["parts"] = sculpt + parts
    manifest["files"]["skeleton"] = "skeleton.glb"
    manifest["skeleton"] = dict(credit=CREDIT, replaces=sorted(by_shell[s] for s in REPLACED), joints=doc["joints"])
    json.dump(manifest, open(f"{PUBLIC}/body3d.json", "w"), ensure_ascii=False, separators=(",", ":"))
    print("parts", len(sculpt), "+", len(parts), "of them deep muscles", sum(1 for p in parts if p.get("deep")),
          "replaces", manifest["skeleton"]["replaces"])


if __name__ == "__main__":
    main()
