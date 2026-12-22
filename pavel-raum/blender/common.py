"""Gemeinsame Helfer für die Blender-Skripte."""
import math
import os

import bpy
import numpy as np
from mathutils import Vector

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MODELS = os.path.join(ROOT, "public", "models")
SCANS = os.path.join(ROOT, "blender", "textures")  # Poly Haven, CC0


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


def scan(name, size=2048, tint=None, contrast=1.0, tone=None):
    """Lädt einen Materialscan. tint färbt ihn auf einen mittleren sRGB-Ton um,
    tone verschiebt nur die Farbkanäle."""
    img = bpy.data.images.load(os.path.join(SCANS, f"{name}.jpg"))
    if img.size[0] != size:
        img.scale(size, size)
    if tint is not None or tone is not None:
        px = np.empty(size * size * 4, dtype=np.float32)
        img.pixels.foreach_get(px)
        px = px.reshape(size, size, 4)[..., :3]
        if tone is not None:
            return image(name, px * np.array(tone))
        lum = px @ np.array([0.3, 0.59, 0.11], dtype=np.float32)
        return image(name, np.array(tint) * ((lum / lum.mean()) ** contrast)[..., None])
    if not name.endswith("_diff"):
        img.colorspace_settings.name = "Non-Color"
    return img


def scanned(name, diff, nor=None, arm=None, bump=1.0, rough=1.0, coat=0.0, coat_rough=0.1):
    """Material aus Scans. rough skaliert die gescannte Rauheit, coat ist die Lackschicht."""
    mat = material(name, tex=diff)
    nodes, links = mat.node_tree.nodes, mat.node_tree.links
    bsdf = next(n for n in nodes if n.type == "BSDF_PRINCIPLED")
    if nor:
        node, nm = nodes.new("ShaderNodeTexImage"), nodes.new("ShaderNodeNormalMap")
        node.image = nor
        nm.inputs["Strength"].default_value = bump
        links.new(node.outputs["Color"], nm.inputs["Color"])
        links.new(nm.outputs["Normal"], bsdf.inputs["Normal"])
    if arm:
        # Der glTF-Export verlangt G = Rauheit, B = Metall in einem Bild.
        w, h = arm.size
        px = np.empty(w * h * 4, dtype=np.float32)
        arm.pixels.foreach_get(px)
        px = px.reshape(h, w, 4)[..., :3].copy()
        px[..., 0], px[..., 1], px[..., 2] = 1, px[..., 1] * rough, 0
        img = image(f"{name}_rough", px)
        img.colorspace_settings.name = "Non-Color"
        node, split = nodes.new("ShaderNodeTexImage"), nodes.new("ShaderNodeSeparateColor")
        node.image = img
        links.new(node.outputs["Color"], split.inputs["Color"])
        links.new(split.outputs["Green"], bsdf.inputs["Roughness"])
    if coat:
        bsdf.inputs["Coat Weight"].default_value = coat
        bsdf.inputs["Coat Roughness"].default_value = coat_rough
    return mat


def bake_ao(obj, size=1024, samples=48, distance=0.3, strength=1.0):
    """Backt Kontaktschatten mit Cycles in ein eigenes UV-Layout und hängt sie als
    glTF-Occlusion an alle Materialien. Alles Sichtbare in der Szene wirft Schatten."""
    scene = bpy.context.scene
    layer = obj.data.uv_layers.new(name="AO")
    obj.data.uv_layers.active = layer
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=0.0015)
    bpy.ops.object.mode_set(mode="OBJECT")
    img = bpy.data.images.new(f"{obj.name}_ao", size, size)
    img.colorspace_settings.name = "Non-Color"
    group = bpy.data.node_groups.get("glTF Material Output")
    if not group:
        group = bpy.data.node_groups.new("glTF Material Output", "ShaderNodeTree")
        group.interface.new_socket("Occlusion", in_out="INPUT", socket_type="NodeSocketFloat")
    links = []
    for mat in obj.data.materials:
        nodes = mat.node_tree.nodes
        node, uv, out = (nodes.new(t) for t in ("ShaderNodeTexImage", "ShaderNodeUVMap", "ShaderNodeGroup"))
        node.image, uv.uv_map, out.node_tree = img, "AO", group
        mat.node_tree.links.new(uv.outputs["UV"], node.inputs["Vector"])
        nodes.active = node
        node.select = True
        links.append((mat, node, out))
    if not scene.world:
        scene.world = bpy.data.worlds.new("World")
    scene.world.light_settings.distance = distance
    scene.render.engine = "CYCLES"
    scene.cycles.samples = samples
    bpy.ops.object.bake(type="AO", margin=4, use_clear=True)
    px = np.empty(size * size * 4, dtype=np.float32)
    img.pixels.foreach_get(px)
    px = px.reshape(size, size, 4)[..., :3]
    px = 1 - (1 - px) * strength
    # Leichtes Glätten nimmt das Rauschen, ohne Kanten zu verwischen.
    px = (px * 4 + np.roll(px, 1, 0) + np.roll(px, -1, 0) + np.roll(px, 1, 1) + np.roll(px, -1, 1)) / 8
    out_img = image(f"{obj.name}_occlusion", px)
    out_img.colorspace_settings.name = "Non-Color"
    for mat, node, out in links:
        node.image = out_img
        mat.node_tree.links.new(node.outputs["Color"], out.inputs["Occlusion"])
    obj.data.uv_layers.active = obj.data.uv_layers[0]
    obj.data.uv_layers[0].active_render = True


def join(objects, name):
    bpy.ops.object.select_all(action="DESELECT")
    for o in objects:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]
    bpy.ops.object.join()
    obj = bpy.context.view_layer.objects.active
    obj.name = obj.data.name = name
    return obj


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
