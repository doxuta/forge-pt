"""Exports Z-Anatomy parts as plain arrays (one .npz), modifiers applied, world frame.

  blender -b --disable-autoexec <Startup.blend> --python zanatomy_export.py -- <out.npz>
  blender -b --disable-autoexec <Startup.blend> --python zanatomy_export.py -- <out.npz> \
      --collection "4: Muscular system" --names <names.txt>

Without options: the bones and joint parts ("1: Skeletal system", "3: Joints"). With --collection (once or
more) those collections instead; with --names only the objects a line of that file names ("Psoas major"
takes "Psoas major.l" and ".r"). The atlas frame: metres, z up, the figure faces -y, its left at +x.
Objects whose names end in .i or .j are landmark overlays (areas and lines drawn on the bones), not parts:
left out. Each kept object becomes one part: name, group (its parent in the atlas), collection, vertices,
triangles, and per triangle whether the atlas paints it as tendon (its material slot named "Tendon").
Z-Anatomy is CC BY-SA 4.0 (BodyParts3D, CC BY-SA 2.1 JP): see tools/body3d/CREDITS.txt.
"""
import re
import sys

import bpy
import numpy as np

args = sys.argv[sys.argv.index("--") + 1 :]
out = args[0]
COLLECTIONS = [args[i + 1] for i, a in enumerate(args) if a == "--collection"] or ["1: Skeletal system", "3: Joints"]
WANTED = None
if "--names" in args:
    WANTED = {line.strip() for line in open(args[args.index("--names") + 1]) if line.strip() and not line.startswith("#")}
deps = bpy.context.evaluated_depsgraph_get()
names, groups, cols, verts, tris, tendon, v_off, t_off = [], [], [], [], [], [], [0], [0]
for cname in COLLECTIONS:
    for o in sorted(bpy.data.collections[cname].objects, key=lambda o: o.name):
        if o.type != "MESH" or re.search(r"\.(i|j|g)$", o.name):
            continue
        if WANTED is not None and re.sub(r"\.[lr]$", "", o.name) not in WANTED:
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
        slot = np.empty(len(me.loop_triangles), np.int32)
        me.loop_triangles.foreach_get("material_index", slot)
        is_tendon = np.array([m is not None and m.name.startswith("Tendon") for m in me.materials] or [False])
        tendon.append(is_tendon[np.minimum(slot, len(is_tendon) - 1)])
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
    tendon=np.concatenate(tendon),
    v_off=np.array(v_off),
    t_off=np.array(t_off),
)
print("EXPORTED", len(names), "parts", v_off[-1], "verts", t_off[-1], "tris ->", out)
