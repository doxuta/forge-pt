"""Renders triangle meshes from plain arrays, each in a flat colour, from named views (Workbench,
orthographic): the look-at-it tool of the body3d pipeline.

  blender -b --factory-startup --python render_layers.py -- <spec.json>

spec = {
  "out": "/path/prefix",            # writes <prefix>-<view>.png
  "size": [900, 1300],              # pixels
  "background": [0.1, 0.1, 0.11],
  "layers": [{"npz": "file.npz", "color": [r, g, b, a], "P": "P", "T": "T", "name": "bones"}],
                                    # "C": "C" instead of "color": a colour per vertex from the file
  "views": [{"name": "front", "yaw": 0, "pitch": 0, "center": [0, 0.88, 0], "span": 1.9}]
}
Arrays are in the app's frame (metres, y up, the figure faces +z, its left at +x). yaw turns the body
(0 front, 90 its left side toward the camera, 180 back); span is the picture's height in metres.
A layer whose alpha is under 1 draws see-through.
"""
import json
import math
import sys

import bpy
import numpy as np
from mathutils import Vector

spec = json.load(open(sys.argv[sys.argv.index("--") + 1]))
scene = bpy.context.scene
for o in list(bpy.data.objects):
    bpy.data.objects.remove(o)

per_vertex = False
for layer in spec["layers"]:
    data = np.load(layer["npz"])
    P = np.asarray(data[layer.get("P", "P")], np.float64)
    T = np.asarray(data[layer.get("T", "T")], np.int64)
    # app (x, y, z) -> Blender (x, -z, y)
    V = np.stack([P[:, 0], -P[:, 2], P[:, 1]], 1)
    me = bpy.data.meshes.new(layer.get("name", "layer"))
    me.vertices.add(len(V))
    me.vertices.foreach_set("co", V.astype(np.float32).ravel())
    me.loops.add(3 * len(T))
    me.loops.foreach_set("vertex_index", T.astype(np.int32).ravel())
    me.polygons.add(len(T))
    me.polygons.foreach_set("loop_start", np.arange(0, 3 * len(T), 3, dtype=np.int32))
    me.polygons.foreach_set("loop_total", np.full(len(T), 3, np.int32))
    me.update()
    me.validate()
    if layer.get("smooth", True):
        me.polygons.foreach_set("use_smooth", np.ones(len(me.polygons), bool))
    ob = bpy.data.objects.new(me.name, me)
    ob.color = layer.get("color", [1, 1, 1, 1])
    if layer.get("C"):
        rgb = np.asarray(data[layer["C"]], np.float32)
        attr = me.color_attributes.new("C", "FLOAT_COLOR", "POINT")
        attr.data.foreach_set("color", np.c_[rgb, np.ones(len(rgb), np.float32)].ravel())
        per_vertex = True
    scene.collection.objects.link(ob)

scene.render.engine = "BLENDER_WORKBENCH"
shading = scene.display.shading
shading.light = "STUDIO"
shading.color_type = "VERTEX" if per_vertex else "OBJECT"
if spec.get("flat"):  # colours as they are, no studio light: for looking at baked values
    shading.light = "FLAT"
shading.show_cavity = True
shading.cavity_type = "BOTH"
shading.show_object_outline = False
shading.show_specular_highlight = True
scene.display.render_aa = "8"
w, h = spec.get("size", [900, 1300])
scene.render.resolution_x, scene.render.resolution_y = w, h
scene.render.resolution_percentage = 100
scene.render.film_transparent = False
scene.render.image_settings.file_format = "PNG"
world = bpy.data.worlds.new("w")
world.color = spec.get("background", [0.1, 0.1, 0.11])
scene.world = world
scene.view_settings.view_transform = "Standard"

cam_data = bpy.data.cameras.new("cam")
cam_data.type = "ORTHO"
cam_data.clip_start, cam_data.clip_end = 0.1, 50
cam = bpy.data.objects.new("cam", cam_data)
scene.collection.objects.link(cam)
scene.camera = cam

for view in spec["views"]:
    cx, cy, cz = view.get("center", [0, 0.88, 0])
    target = Vector((cx, -cz, cy))
    yaw = math.radians(view.get("yaw", 0))
    pitch = math.radians(view.get("pitch", 0))
    # The body turns by yaw: the camera goes the other way round it. Front view looks down Blender's +y.
    d = Vector((-math.sin(yaw) * math.cos(pitch), -math.cos(yaw) * math.cos(pitch), math.sin(pitch)))
    cam.location = target + d * 10
    cam.rotation_euler = (-d).to_track_quat("-Z", "Y").to_euler()
    # ortho_scale is the larger side's extent
    span = view.get("span", 1.9)
    cam_data.ortho_scale = span * max(w / h, 1.0)
    scene.render.filepath = f"{spec['out']}-{view['name']}.png"
    bpy.ops.render.render(write_still=True)
    print("RENDERED", scene.render.filepath)
