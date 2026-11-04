# Welded shells: one connected component of a subtool after welding its UV-seam duplicates = one sculpted piece
# (a muscle, a tendon, a bone). Numbering is exactly the v2 one (labels.json is keyed "<node name>:<shell>"):
# weld on round(P / 1e-5) in the sculpt's Z-up units, np.unique order, scipy component labels.
import numpy as np
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components

S0 = 0.0257  # sculpt units -> metres (a 1.75 m figure); only used for areas and the twin test, as v2 did


def welded_components(p, tri, tol=1e-5):
    q = np.round(p / tol).astype(np.int64)
    _, weld = np.unique(q, axis=0, return_inverse=True)
    weld = weld.ravel()
    nw = weld.max() + 1
    e = np.r_[weld[tri[:, 0]], weld[tri[:, 1]], weld[tri[:, 2]]]
    f = np.r_[weld[tri[:, 1]], weld[tri[:, 2]], weld[tri[:, 0]]]
    nc, lab = connected_components(coo_matrix((np.ones(len(e)), (e, f)), shape=(nw, nw)), directed=False)
    return nc, lab[weld], weld


def table(objs):
    """Per-vertex shell index for every subtool, and the v2 shell table (key, area, centroid, mirror twin, side)."""
    shell_of, rows = [], []
    for oi, o in enumerate(objs):
        _, sh, _ = welded_components(o["P"], o["I"])
        shell_of.append(sh)
        p, tri = o["P"] * S0, o["I"]
        cr = np.cross(p[tri[:, 1]] - p[tri[:, 0]], p[tri[:, 2]] - p[tri[:, 0]])
        a = np.linalg.norm(cr, axis=1) / 2
        cen = p[tri].mean(1)
        tri_s = sh[tri[:, 0]]
        for s in range(sh.max() + 1):
            m = tri_s == s
            if not m.any():
                continue
            area = a[m].sum()
            c = (cen[m] * a[m, None]).sum(0) / max(area, 1e-12)
            v = p[sh == s]
            rows.append(dict(key=f"{o['name']}:{s}", obj=o["name"], oi=oi, shell=int(s),
                             area_cm2=round(float(area) * 1e4, 2), tris=int(m.sum()), verts=int((sh == s).sum()),
                             c=[round(float(x), 4) for x in c], lo=[round(float(x), 4) for x in v.min(0)],
                             hi=[round(float(x), 4) for x in v.max(0)]))
    # mirror twins: same subtool, centroid mirrored in x within 1.5 cm, area within 25 % (v2 rule, kept verbatim)
    for s in rows:
        s["twin"] = None
    for s in rows:
        if s["c"][0] <= 0.008 or s["twin"]:
            continue
        best, bd = None, 1e9
        for t in rows:
            if t["obj"] != s["obj"] or t["c"][0] >= -0.008 or t["twin"]:
                continue
            d = np.linalg.norm(np.array([-t["c"][0], t["c"][1], t["c"][2]]) - np.array(s["c"]))
            r = t["area_cm2"] / max(s["area_cm2"], 1e-6)
            if d < bd and 0.75 < r < 1.33:
                best, bd = t, d
        if best is not None and bd < 0.015:
            s["twin"], best["twin"] = best["key"], s["key"]
    for s in rows:
        s["side"] = "mid" if abs(s["c"][0]) < 0.008 else ("L" if s["c"][0] > 0 else "R")
    return shell_of, rows
