"""Bilder für den Ladebildschirm: Sterne, Erde, Europa, Deutschland, Berlin.
Schreibt public/intro/*.webp. Quellen vorher mit blender/intro_fetch.sh laden, braucht magick und cwebp.

Alle Stufen haben dieselbe Bildmitte (die Kreuzung), Norden oben und 16:10.
Ihre Höhe am Boden steht in EXTENT und genauso in src/intro.js.
Mit `-- earth europe` werden nur die genannten Bilder erzeugt.
"""
import json
import os
import subprocess
import sys
import tempfile

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *  # noqa: E402,F403
from mathutils import Matrix  # noqa: E402

SRC = os.path.join(ROOT, "blender", "intro-src")
OUT = os.path.join(ROOT, "public", "intro")
TMP = tempfile.mkdtemp()
W, H = 2560, 1600
RADIUS = 6371.0  # km, im Modell 1
LAT, LON = 52.50385, 13.33136
EXTENT = {"earth": 15030, "europe": 3600, "germany": 1200, "region": 230,
          "berlin": 60, "district": 6}
FOV = math.radians(35)
QUALITY = {"stars": 82, "earth": 84, "europe": 80, "germany": 78, "region": 60,
           "berlin": 76, "outline": 90, "district": 58}
wanted = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else ["stars", *EXTENT, "outline"]


def run(*args):
    subprocess.run([str(a) for a in args], check=True)


def src(name):
    return os.path.join(SRC, f"{name}.jpg")


def tmp(name):
    return os.path.join(TMP, name)


# --- Bildbearbeitung ---------------------------------------------------------

def read(path):
    """sRGB-Werte 0..1, Zeile 0 ist unten."""
    img = bpy.data.images.load(path)
    w, h = img.size
    px = np.empty(w * h * 4, dtype=np.float32)
    img.pixels.foreach_get(px)
    bpy.data.images.remove(img)
    return px.reshape(h, w, 4)


def write(path, px):
    h, w = px.shape[:2]
    if px.shape[2] == 3:
        px = np.dstack([px, np.ones((h, w), np.float32)])
    img = bpy.data.images.new("out", w, h, alpha=True)
    img.alpha_mode = "STRAIGHT"
    img.pixels.foreach_set(np.clip(px, 0, 1).astype(np.float32).ravel())
    img.filepath_raw = path
    img.file_format = "PNG"
    img.save()
    bpy.data.images.remove(img)


def zoomed(px, s):
    """Bild um die Mitte s-fach vergrößert, bilinear."""
    h, w = px.shape[:2]
    y = (np.arange(h) - (h - 1) / 2) / s + (h - 1) / 2
    x = (np.arange(w) - (w - 1) / 2) / s + (w - 1) / 2
    y0, x0 = y.astype(int), x.astype(int)
    y1, x1 = np.minimum(y0 + 1, h - 1), np.minimum(x0 + 1, w - 1)
    fy, fx = (y - y0)[:, None, None], (x - x0)[None, :, None]
    top = px[y0][:, x0] * (1 - fx) + px[y0][:, x1] * fx
    low = px[y1][:, x0] * (1 - fx) + px[y1][:, x1] * fx
    return (top * (1 - fy) + low * fy).astype(np.float32)


THROUGH = ("region", "district")  # nur im Sprung zu sehen, deshalb kleiner


def export(name, png):
    if name in THROUGH:
        run("magick", png, "-resize", "50%", png)
    run("cwebp", "-quiet", "-m", 6, "-q", QUALITY[name], "-alpha_q", 90, png,
        "-o", os.path.join(TMP if name == "district" else OUT, f"{name}.webp"))  # davon nur die Unschärfe
    if name == "stars":
        return
    # Zoom-Unschärfe für die Sprünge: jeder Durchgang verdoppelt die Zahl der Abtastungen.
    small = tmp(f"{name}-small.png")
    run("magick", png, "-resize", "1280x800!", small)
    px = read(small)
    px[..., :3] *= px[..., 3:]
    for i in range(5):
        px = (px + zoomed(px, 1.011 ** (2 ** i))) / 2
    px[..., :3] /= np.maximum(px[..., 3:], 1e-4)
    blur = tmp(f"{name}-blur.png")
    write(blur, px)
    run("cwebp", "-quiet", "-m", 6, "-q", 70, blur, "-o", os.path.join(OUT, f"{name}-blur.webp"))


# --- Himmel ------------------------------------------------------------------

def stars():
    rng = np.random.default_rng(45)
    px = np.zeros((H, W, 3), np.float32)
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    # Schwaches Band der Milchstraße, schräg durchs Bild
    across = ((xx / W - 0.5) * 0.55 + (yy / H - 0.5) * 0.85) / 0.17
    cloud = np.zeros((H, W), np.float32)
    for cells, weight in ((5, 0.5), (11, 0.3), (24, 0.2)):
        grid = tmp("grid.png")
        write(grid, np.repeat(rng.random((cells, cells * 2, 1)), 3, 2).astype(np.float32))
        run("magick", grid, "-filter", "Cubic", "-resize", f"{W}x{H}!", grid)
        cloud += read(grid)[..., 0] * weight
    band = np.exp(-across ** 2) * np.clip(cloud * 2.2 - 0.6, 0, 1)
    px += band[..., None] * np.array([0.050, 0.055, 0.075])
    px += np.array([0.006, 0.008, 0.014])
    tints = np.array([[0.72, 0.82, 1], [1, 1, 1], [1, 0.94, 0.84], [1, 0.82, 0.66]])
    count = 9000
    size = rng.pareto(1.25, count) * 0.32 + 0.05
    for i in range(count):
        x, y = rng.uniform(4, W - 5), rng.uniform(4, H - 5)
        bright = min(size[i] * 0.4, 3.2)
        spread = 0.62 + min(bright, 3) * 0.28
        r = 4
        cx, cy = int(x), int(y)
        box = np.s_[cy - r:cy + r + 1, cx - r:cx + r + 1]
        if px[box].shape[:2] != (9, 9):
            continue
        d = (xx[box] - x) ** 2 + (yy[box] - y) ** 2
        px[box] += (bright * np.exp(-d / (2 * spread ** 2)))[..., None] * tints[rng.integers(0, 4)]
    px += rng.normal(0, 0.004, (H, W, 1))  # gegen Farbstufen
    write(tmp("stars.png"), px)
    export("stars", tmp("stars.png"))


# --- Globus ------------------------------------------------------------------

def direction(lat, lon):
    lat, lon = np.radians(lat), np.radians(lon)
    return np.stack([np.cos(lat) * np.cos(lon), np.cos(lat) * np.sin(lon), np.sin(lat)], -1)


def shell(name, radius, lons, lats, vs, mat):
    """Kugelausschnitt mit rechteckigem UV. vs: Bildhöhe je Breitengrad."""
    nx, ny = len(lons), len(lats)
    lon, lat = np.meshgrid(lons, lats)
    points = direction(lat, lon).reshape(-1, 3) * radius
    a = (np.arange(ny - 1)[:, None] * nx + np.arange(nx - 1)).ravel()
    faces = np.stack([a, a + 1, a + nx + 1, a + nx], -1)
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(points.tolist(), [], faces.tolist())
    uv = np.stack(np.meshgrid(np.linspace(0, 1, nx), vs), -1).reshape(-1, 2)
    layer = mesh.uv_layers.new(name="UV")
    layer.data.foreach_set("uv", uv[faces.ravel()].astype(np.float32).ravel())
    mesh.shade_smooth()
    mesh.normals_split_custom_set_from_vertices((points / radius).tolist())
    mesh.materials.append(mat)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    return obj


class Nodes:
    """Kurzschreibweise für Rechen-Knoten."""

    def __init__(self, mat):
        self.tree = mat.node_tree

    def add(self, kind, *inputs, **props):
        node = self.tree.nodes.new(kind)
        for key, value in props.items():
            setattr(node, key, value)
        for i, value in enumerate(inputs):
            if value is None:
                continue
            if isinstance(value, bpy.types.NodeSocket):
                self.tree.links.new(value, node.inputs[i])
            else:
                node.inputs[i].default_value = value
        return node

    def math(self, op, a, b=None, clamp=False):
        return self.add("ShaderNodeMath", a, b, operation=op, use_clamp=clamp).outputs[0]


def blank(name):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    mat.node_tree.nodes.clear()
    n = Nodes(mat)
    return mat, n, n.add("ShaderNodeOutputMaterial")


def ground_material(path, shine):
    mat, n, out = blank("ground")
    tex = n.add("ShaderNodeTexImage", image=bpy.data.images.load(path), extension="EXTEND").outputs[0]
    diffuse = n.add("ShaderNodeBsdfDiffuse", tex).outputs[0]
    # Nur Wasser glänzt: Blau deutlich über Rot.
    rgb = n.add("ShaderNodeSeparateColor", tex)
    water = n.math("MULTIPLY", n.math("SUBTRACT", rgb.outputs[2], n.math("MULTIPLY", rgb.outputs[0], 1.6)), 14, True)
    gloss = n.add("ShaderNodeBsdfAnisotropic", (0.55, 0.65, 0.8, 1), 0.42).outputs[0]
    mix = n.add("ShaderNodeMixShader", n.math("MULTIPLY", water, shine), diffuse, gloss).outputs[0]
    n.tree.links.new(mix, out.inputs[0])
    return mat


def cloud_material(path, strength):
    mat, n, out = blank("clouds")
    tex = n.add("ShaderNodeTexImage", image=bpy.data.images.load(path)).outputs[0]
    white = n.add("ShaderNodeBsdfDiffuse", (0.92, 0.94, 0.97, 1)).outputs[0]
    clear = n.add("ShaderNodeBsdfTransparent").outputs[0]
    mix = n.add("ShaderNodeMixShader", n.math("MULTIPLY", tex, strength), clear, white).outputs[0]
    n.tree.links.new(mix, out.inputs[0])
    return mat


AIR = 1.03


def air_material(sun, haze):
    """Dünne Lufthülle: am Rand am hellsten, nach außen auslaufend, nur auf der Tagseite."""
    mat, n, out = blank("air")
    geo = n.add("ShaderNodeNewGeometry")
    dot = lambda a, b: n.add("ShaderNodeVectorMath", a, b, operation="DOT_PRODUCT").outputs["Value"]
    facing = n.math("ABSOLUTE", dot(geo.outputs["Normal"], geo.outputs["Incoming"]))
    limb = math.sqrt(1 - 1 / AIR ** 2)
    outside = n.math("POWER", n.math("DIVIDE", facing, limb, True), 2.6)
    inside = n.math("POWER", n.math("DIVIDE", limb, n.math("MAXIMUM", facing, limb)), 1.7)
    day = n.math("ADD", n.math("MULTIPLY", dot(geo.outputs["Normal"], tuple(sun)), 1.3), 0.28, True)
    amount = n.math("MULTIPLY", n.math("MULTIPLY", outside, inside), n.math("MULTIPLY", day, haze))
    glow = n.add("ShaderNodeEmission", (0.16, 0.42, 1.0, 1), 1.0).outputs[0]
    clear = n.add("ShaderNodeBsdfTransparent").outputs[0]
    n.tree.links.new(n.add("ShaderNodeMixShader", amount, clear, glow).outputs[0], out.inputs[0])
    return mat


def mercator(lat):
    return np.log(np.tan(np.pi / 4 + np.radians(lat) / 2))


def grade_sentinel(name):
    """EOxCloudless ist sehr dunkel: aufhellen und an die NASA-Farben angleichen."""
    path = tmp(f"{name}.png")
    run("magick", src(name), "-level", "2%,62%,1.28", "-modulate", "100,84",
        "-channel", "R", "-evaluate", "multiply", 1.1, "-channel", "B", "-evaluate", "multiply", 0.8,
        "+channel", path)
    return path


def germany_map():
    """Sentinel-Land auf NASA-Meer: Das Original hat dunkle Säume an den Küsten."""
    path = grade_sentinel("germany")
    land = read(path)
    raw = read(src("germany"))
    water = np.clip((raw[..., 2] / np.maximum(raw[..., 1], 0.02) - 1.18) * 5, 0, 1)
    write(tmp("mask.png"), np.repeat(water[..., None], 3, 2))
    # Kleine Treffer im Land (Seen, Schatten) verwerfen, Küste weich halten.
    run("magick", tmp("mask.png"), "-morphology", "Open", "Disk:3", "-blur", "0x1.5", tmp("mask.png"))
    water = read(tmp("mask.png"))[..., :1]
    sea = np.array([0.035, 0.105, 0.215, 1], np.float32)
    write(path, land * (1 - water) + sea * water)
    return path


def globe(name):
    reset()
    scene = bpy.context.scene
    up = Vector(direction(LAT, LON))
    north = Vector((0, 0, 1)) - up * up.z
    north.normalize()
    east = north.cross(up)
    # Nachmittagssonne von links oben; je näher die Kamera, desto gleichmäßiger das Licht.
    side = {"earth": 0.95, "europe": 0.55, "germany": 0.4}[name]
    sun = (up - east * side + north * side * 0.35).normalized()

    shine = {"earth": 0.05, "europe": 0.012, "germany": 0.004}[name]
    day = tmp("earth.png")
    run("magick", src("earth"), "-resize", "10800x5400", "-level", "0%,88%,1.12", "-modulate", "100,86", day)
    lats, lons = np.linspace(-90, 90, 181), np.linspace(-180, 180, 361)
    shell("globe", 1, lons, lats, np.linspace(0, 1, 181), ground_material(day, shine))
    if name != "earth":
        near = tmp("near.png")
        run("magick", src("earth"), "-crop", "6600x3300+8400+600", "+repage", "-level", "0%,88%,1.12", "-modulate", "100,80", near)
        shell("near", 1.0004, np.linspace(-40, 70, 221), np.linspace(25, 80, 111),
              np.linspace(0, 1, 111), ground_material(near, shine))
    if name == "germany":
        half_h = 1500 / 2 / RADIUS / math.cos(math.radians(LAT))
        half_w = math.degrees(half_h * 1.6)
        mid = mercator(LAT)
        ys = np.linspace(mid - half_h, mid + half_h, 121)
        lat = np.degrees(2 * np.arctan(np.exp(ys)) - np.pi / 2)
        shell("patch", 1.0008, np.linspace(LON - half_w, LON + half_w, 161), lat,
              np.linspace(0, 1, 121), ground_material(germany_map(), shine))
    if name != "germany":
        mask = tmp("clouds.png")
        run("magick", src("clouds"), "-separate", "-evaluate-sequence", "min",
            "-level", "38%,92%", mask)
        cover = shell("clouds", 1.0035, lons, lats, np.linspace(0, 1, 181),
                      cloud_material(mask, {"earth": 0.95, "europe": 0.5}[name]))
        cover.visible_shadow = name == "earth"
    air = shell("air", AIR, lons, lats, np.linspace(0, 1, 181),
                air_material(sun, {"earth": 0.95, "europe": 0.42, "germany": 0.12}[name]))
    air.visible_shadow = False

    lamp = bpy.data.lights.new("sun", "SUN")
    lamp.energy = 5.2
    lamp.angle = 0.01
    lamp.color = (1, 0.95, 0.88)
    light = bpy.data.objects.new("sun", lamp)
    light.rotation_euler = sun.to_track_quat("Z", "Y").to_euler()
    scene.collection.objects.link(light)

    camera = bpy.data.objects.new("camera", bpy.data.cameras.new("camera"))
    camera.data.sensor_fit = "VERTICAL"
    camera.data.angle = FOV
    camera.data.clip_start = 0.001
    camera.location = up * (1 + EXTENT[name] / (2 * math.tan(FOV / 2)) / RADIUS)
    rotation = Matrix((east, north, up)).transposed()
    camera.rotation_euler = rotation.to_euler()
    scene.collection.objects.link(camera)
    scene.camera = camera

    scene.render.engine = "CYCLES"
    prefs = bpy.context.preferences.addons["cycles"].preferences
    prefs.compute_device_type = "METAL"
    prefs.get_devices()
    for device in prefs.devices:
        device.use = True
    scene.cycles.device = "GPU"
    scene.cycles.samples = 20
    scene.cycles.use_denoising = False  # Glättung würde die Satellitendetails verwischen
    scene.cycles.transparent_max_bounces = 16
    scene.view_settings.view_transform = "Standard"
    scene.render.film_transparent = name == "earth"
    scene.render.resolution_x, scene.render.resolution_y = W, H
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGBA" if name == "earth" else "RGB"
    scene.render.filepath = tmp(f"{name}-render.png")
    bpy.ops.render.render(write_still=True)
    export(name, scene.render.filepath)


# --- Luftbilder --------------------------------------------------------------

def aerial(name):
    if name in ("region", "berlin"):
        path = grade_sentinel(name)
    else:
        # Das Luftbild ist grau und kühl. Etwas Abendwärme führt zur goldenen Stunde der Szene.
        warm = 1.05
        path = tmp(f"{name}.png")
        run("magick", src(name), "-level", "4%,90%,0.95", "-modulate", "100,118",
            "-channel", "R", "-evaluate", "multiply", warm, "-channel", "B", "-evaluate", "multiply", 2 - warm - 0.03,
            "+channel", path)
    export(name, path)


def outline():
    """Berliner Stadtgrenze als gelbe Linie, deckungsgleich mit berlin.webp."""
    with open(os.path.join(SRC, "border.json")) as file:
        shape = json.load(file)["features"][0]["geometry"]
    polygons = shape["coordinates"] if shape["type"] == "MultiPolygon" else [shape["coordinates"]]
    scale = H / (EXTENT["berlin"] / RADIUS / math.cos(math.radians(LAT)))  # Pixel je Mercator-Einheit
    path = ""
    for ring in (ring for polygon in polygons for ring in polygon):
        points = np.array(ring)[:, :2]
        x = W / 2 + np.radians(points[:, 0] - LON) * scale
        y = H / 2 - (mercator(points[:, 1]) - mercator(LAT)) * scale
        path += "M" + " L".join(f"{a:.1f},{b:.1f}" for a, b in zip(x, y)) + " Z "
    with open(tmp("line.mvg"), "w") as file:
        file.write(f"fill none stroke-linejoin round stroke-linecap round path '{path}'")
    line = lambda color, width, *extra: ["(", "-size", f"{W}x{H}", "xc:none", "-stroke", color,
                                         "-strokewidth", width, "-draw", f"@{tmp('line.mvg')}", *extra, ")"]
    # Weicher Schatten, damit die Linie auf hellen Feldern steht, dann das Gelb des Schriftzugs.
    run("magick", *line("#000000a0", 14, "-blur", "0x5"), *line("#ffe71d", 7), "-composite", tmp("outline.png"))
    run("cwebp", "-quiet", "-m", 6, "-q", QUALITY["outline"], tmp("outline.png"),
        "-o", os.path.join(OUT, "berlin-outline.webp"))


os.makedirs(OUT, exist_ok=True)
for step in wanted:
    if step == "stars":
        stars()
    elif step == "outline":
        outline()
    elif step in ("earth", "europe", "germany"):
        globe(step)
    else:
        aerial(step)
    print("fertig:", step, flush=True)
