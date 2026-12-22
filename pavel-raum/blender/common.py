"""Gemeinsame Helfer für die Blender-Skripte."""
import math
import os

import bpy
import numpy as np
from mathutils import Vector

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MODELS = os.path.join(ROOT, "public", "models")


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def image(name, pixels):
    """pixels: Array (h, w, 3) mit sRGB-Werten 0..1, Zeile 0 ist unten."""
    h, w = pixels.shape[:2]
    rgba = np.ones((h, w, 4), dtype=np.float32)
    rgba[..., :3] = np.clip(pixels, 0, 1)
    img = bpy.data.images.new(name, w, h)
    img.pixels.foreach_set(rgba.ravel())
    img.pack()
    return img


def material(name, color=(1, 1, 1), roughness=0.6, metallic=0.0, tex=None,
             nearest=False, emission=None, strength=1.0):
    """color ist linear. tex ersetzt die Grundfarbe."""
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nodes, links = mat.node_tree.nodes, mat.node_tree.links
    bsdf = next(n for n in nodes if n.type == "BSDF_PRINCIPLED")
    bsdf.inputs["Base Color"].default_value = (*color, 1)
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    if tex:
        node = nodes.new("ShaderNodeTexImage")
        node.image = tex
        node.interpolation = "Closest" if nearest else "Linear"
        links.new(node.outputs["Color"], bsdf.inputs["Base Color"])
    if emission:
        bsdf.inputs["Emission Color"].default_value = (*emission, 1)
        bsdf.inputs["Emission Strength"].default_value = strength
    return mat


def triangles():
    deps = bpy.context.evaluated_depsgraph_get()
    total = 0
    for obj in bpy.context.scene.objects:
        if obj.type == "MESH":
            mesh = obj.evaluated_get(deps).to_mesh()
            mesh.calc_loop_triangles()
            total += len(mesh.loop_triangles)
    return total


def export(name, **options):
    path = os.path.join(MODELS, f"{name}.glb")
    count = triangles()
    bpy.ops.export_scene.gltf(filepath=path, export_format="GLB", export_apply=True,
                              export_cameras=False, export_lights=False, **options)
    print(f"EXPORT {name}: {count} Dreiecke, {os.path.getsize(path) / 1e6:.2f} MB")


def preview(path, eye, target, fov=42, size=(1280, 800)):
    """Vorschau rendern. Erst nach export() aufrufen, sie fügt Licht und Kamera hinzu."""
    scene = bpy.context.scene
    cam = bpy.data.objects.new("PreviewCam", bpy.data.cameras.new("PreviewCam"))
    scene.collection.objects.link(cam)
    cam.location = eye
    cam.rotation_euler = (Vector(target) - Vector(eye)).to_track_quat("-Z", "Y").to_euler()
    cam.data.sensor_fit = "VERTICAL"
    cam.data.angle = math.radians(fov)
    cam.data.clip_end = 1000
    if "PreviewSun" not in scene.objects:
        light = bpy.data.lights.new("PreviewSun", "SUN")
        light.energy, light.angle = 3.5, 0.02
        sun = bpy.data.objects.new("PreviewSun", light)
        sun.rotation_euler = (math.radians(48), 0, math.radians(38))
        scene.collection.objects.link(sun)
        world = bpy.data.worlds.new("PreviewWorld")
        world.use_nodes = True
        bg = next(n for n in world.node_tree.nodes if n.type == "BACKGROUND")
        bg.inputs["Color"].default_value = (0.42, 0.62, 0.9, 1)
        bg.inputs["Strength"].default_value = 0.8
        scene.world = world
    scene.camera = cam
    scene.render.engine = "BLENDER_EEVEE"
    scene.view_settings.view_transform = "Standard"
    scene.render.resolution_x, scene.render.resolution_y = size
    scene.render.filepath = path
    bpy.ops.render.render(write_still=True)
    bpy.data.objects.remove(cam)
