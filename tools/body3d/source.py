# Read the diegoluga "Male Full Body Ecorche" glTF (Sketchfab export) with numpy only.
# One record per subtool node, positions in the sculpt's own Z-up units (x = the figure's left, y = back, z = up),
# which is the frame the v2 labels were keyed in (welded shell numbering depends on it, see shells.py).
import json
import os

import numpy as np

CT = {5120: np.int8, 5121: np.uint8, 5122: np.int16, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}
NC = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4, "MAT4": 16}
# glTF is Y-up; the sculpt's Z-up frame is (x, -z, y) of it (what Blender's importer shows).
YUP_TO_ZUP = np.array([[1, 0, 0, 0], [0, 0, -1, 0], [0, 1, 0, 0], [0, 0, 0, 1]], dtype=np.float64)


def _node_matrix(n):
    if "matrix" in n:
        return np.array(n["matrix"], dtype=np.float64).reshape(4, 4).T
    m = np.eye(4)
    if "scale" in n:
        m = np.diag(list(n["scale"]) + [1]) @ m
    if "rotation" in n:
        x, y, z, w = n["rotation"]
        r = np.array([
            [1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)],
            [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
            [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)],
        ])
        m4 = np.eye(4)
        m4[:3, :3] = r
        m = m4 @ m
    if "translation" in n:
        t = np.eye(4)
        t[:3, 3] = n["translation"]
        m = t @ m
    return m


def load(path):
    g = json.load(open(path))
    base = os.path.dirname(path)
    bins = [open(os.path.join(base, b["uri"]), "rb").read() for b in g["buffers"]]

    def acc(i):
        a = g["accessors"][i]
        bv = g["bufferViews"][a["bufferView"]]
        dt, n = CT[a["componentType"]], NC[a["type"]]
        off = bv.get("byteOffset", 0) + a.get("byteOffset", 0)
        stride, isz = bv.get("byteStride", 0), np.dtype(dt).itemsize * n
        buf = bins[bv["buffer"]]
        if stride and stride != isz:
            raw = np.frombuffer(buf, np.uint8, count=stride * (a["count"] - 1) + isz, offset=off)
            idx = np.arange(a["count"])[:, None] * stride + np.arange(isz)[None, :]
            arr = raw[idx].copy().view(dt).reshape(a["count"], n)
        else:
            arr = np.frombuffer(buf, dt, count=a["count"] * n, offset=off).reshape(a["count"], n).copy()
        return arr if n > 1 else arr[:, 0]

    world = {}

    def walk(i, parent):
        w = parent @ _node_matrix(g["nodes"][i])
        world[i] = w
        for c in g["nodes"][i].get("children", []):
            walk(c, w)

    for s in g["scenes"][g.get("scene", 0)]["nodes"]:
        walk(s, np.eye(4))

    def image(tex):
        return g["images"][g["textures"][tex["index"]]["source"]]["uri"] if tex else None

    out = []
    for ni, n in enumerate(g["nodes"]):
        if "mesh" not in n:
            continue
        w = YUP_TO_ZUP @ world[ni]
        for p in g["meshes"][n["mesh"]]["primitives"]:
            at = p["attributes"]
            pos = acc(at["POSITION"]).astype(np.float64) @ w[:3, :3].T + w[:3, 3]
            nrm = acc(at["NORMAL"]).astype(np.float64) @ np.linalg.inv(w[:3, :3]).T
            nrm /= np.maximum(np.linalg.norm(nrm, axis=1, keepdims=True), 1e-12)
            mat = g["materials"][p["material"]]
            pbr = mat.get("pbrMetallicRoughness", {})
            rec = dict(name=n["name"], mesh=n["mesh"], P=pos, N=nrm,
                       I=acc(p["indices"]).astype(np.int64).reshape(-1, 3), material=mat["name"],
                       baseColorTex=image(pbr.get("baseColorTexture")), normalTex=image(mat.get("normalTexture")),
                       baseColorFactor=pbr.get("baseColorFactor"), roughness=pbr.get("roughnessFactor"))
            if "TEXCOORD_0" in at:
                rec["UV"] = acc(at["TEXCOORD_0"]).astype(np.float64)
            if "TANGENT" in at:
                t = acc(at["TANGENT"]).astype(np.float64)
                t3 = t[:, :3] @ w[:3, :3].T
                t3 /= np.maximum(np.linalg.norm(t3, axis=1, keepdims=True), 1e-12)
                rec["T"] = np.c_[t3, t[:, 3]]
            out.append(rec)
    return out


def zup_to_yup(p):
    """Sculpt Z-up (x left, y back, z up) -> glTF Y-up (x left, y up, z front)."""
    return np.c_[p[:, 0], p[:, 2], -p[:, 1]]
