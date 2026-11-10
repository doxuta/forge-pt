"""Exports Z-Anatomy's bones and joint parts as plain arrays (one .npz), modifiers applied, world frame.

  blender -b --disable-autoexec <Startup.blend> --python zanatomy_export.py -- <out.npz>

The atlas frame: metres, z up, the figure faces -y, its left at +x. Objects whose names end in .i or .j
are landmark overlays (areas and lines drawn on the bones), not bones: left out. Each kept object becomes
one part: name, group (its parent in the atlas), collection, vertices, triangles.
Z-Anatomy is CC BY-SA 4.0 (BodyParts3D, CC BY-SA 2.1 JP): see tools/body3d/CREDITS.txt.
"""
import re
import sys

import bpy
import numpy as np

out = sys.argv[sys.argv.index("--") + 1]
COLLECTIONS = ["1: Skeletal system", "3: Joints"]
deps = bpy.context.evaluated_depsgraph_get()
names, groups, cols, verts, tris, v_off, t_off = [], [], [], [], [], [0], [0]
for cname in COLLECTIONS:
    for o in sorted(bpy.data.collections[cname].objects, key=lambda o: o.name):
        if o.type != "MESH" or re.search(r"\.(i|j|g)$", o.name):
            continue
        ev = o.evaluated_get(deps)
        me = ev.to_mesh()
        me.calc_loop_triangles()
        n = len(me.vertices)
        if n == 0 or len(me.loop_triangles) == 0:
            ev.to_mesh_clear()
            continue
        co = np.empty(3 * n, np.float32)
        me.vertices.foreach_get("co", co)
        m = np.array(o.matrix_world, np.float64)
        co = (co.reshape(-1, 3).astype(np.float64) @ m[:3, :3].T + m[:3, 3]).astype(np.float32)
        tri = np.empty(3 * len(me.loop_triangles), np.int32)
        me.loop_triangles.foreach_get("vertices", tri)
        if np.linalg.det(m[:3, :3]) < 0:  # a mirrored object: keep the faces outward
            tri = tri.reshape(-1, 3)[:, ::-1].ravel()
        ev.to_mesh_clear()
        names.append(o.name)
        groups.append(o.parent.name if o.parent else "")
        cols.append(cname)
        verts.append(co)
        tris.append(tri.reshape(-1, 3))
        v_off.append(v_off[-1] + n)
        t_off.append(t_off[-1] + len(tri) // 3)
np.savez_compressed(
    out,
    names=np.array(names),
    groups=np.array(groups),
    collections=np.array(cols),
    verts=np.concatenate(verts),
    tris=np.concatenate(tris),
    v_off=np.array(v_off),
    t_off=np.array(t_off),
)
print("EXPORTED", len(names), "parts", v_off[-1], "verts", t_off[-1], "tris ->", out)
