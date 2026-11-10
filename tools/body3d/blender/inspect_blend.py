"""Lists a .blend's collections and objects (a first look at a source file).

  blender -b --disable-autoexec <file.blend> --python inspect_blend.py -- [depth] [name filter]
"""
import sys

import bpy

args = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
depth = int(args[0]) if args else 2
needle = args[1].lower() if len(args) > 1 else ""


def count(col):
    return len(col.objects) + sum(count(c) for c in col.children)


def walk(col, level):
    if level > depth:
        return
    tris = sum(len(o.data.polygons) for o in col.objects if o.type == "MESH")
    print("  " * level + f"[{col.name}] objects={len(col.objects)} all={count(col)} polys={tris}")
    for c in col.children:
        walk(c, level + 1)


print("OBJECTS", len(bpy.data.objects), "MESHES", len(bpy.data.meshes), "COLLECTIONS", len(bpy.data.collections))
for scene in bpy.data.scenes:
    print("SCENE", scene.name, "unit scale", scene.unit_settings.scale_length)
    walk(scene.collection, 0)
if needle:
    for o in bpy.data.objects:
        if needle in o.name.lower():
            polys = len(o.data.polygons) if o.type == "MESH" else 0
            print("OBJ", o.name, o.type, polys, [c.name for c in o.users_collection], tuple(round(v, 3) for v in o.matrix_world.translation))
