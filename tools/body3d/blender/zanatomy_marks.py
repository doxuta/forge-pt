"""Exports Z-Anatomy's landmark overlays of the skeleton (objects named *.j: the areas the atlas draws on
its bones, such as "Head of femur.j") as point sets, world frame, one .npz: where joints and bony points lie.

  blender -b --disable-autoexec <Startup.blend> --python zanatomy_marks.py -- <out.npz>
"""
import sys

import bpy
import numpy as np

out = sys.argv[sys.argv.index("--") + 1]
deps = bpy.context.evaluated_depsgraph_get()
names, pts, off = [], [], [0]
for o in sorted(bpy.data.collections["1: Skeletal system"].objects, key=lambda o: o.name):
    if o.type != "MESH" or not o.name.endswith(".j"):
        continue
    me = o.evaluated_get(deps).to_mesh()
    n = len(me.vertices)
    if n == 0:
        continue
    co = np.empty(3 * n, np.float32)
    me.vertices.foreach_get("co", co)
    m = np.array(o.matrix_world, np.float64)
    names.append(o.name[:-2])
    pts.append((co.reshape(-1, 3) @ m[:3, :3].T + m[:3, 3]).astype(np.float32))
    off.append(off[-1] + n)
np.savez_compressed(out, names=np.array(names), pts=np.concatenate(pts), off=np.array(off))
print("MARKS", len(names), off[-1])
