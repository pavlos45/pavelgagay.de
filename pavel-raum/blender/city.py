"""Low-Poly-Stadt rund um die Kreuzung am Kurfürstendamm. Schreibt public/models/city.glb.

Mit `-- --preview <ordner>` werden nach dem Export Vorschaubilder gerendert.
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *  # noqa: E402,F403

import random  # noqa: E402

from mathutils import Matrix, geometry, noise  # noqa: E402

random.seed(45)
rng = np.random.default_rng(45)
reset()

# --- Farben und Texturen -----------------------------------------------------

PALETTE = {
    "white": "d9d7cf", "offwhite": "c4c2b8", "red": "b23a30", "darkred": "7e2c28",
    "steel": "8d9294", "lightsteel": "b0b4b2", "black": "24272a", "dark": "3a3e41",
    "pole": "4d5a4c", "poledark": "38443a", "plank": "a0623f", "planklight": "b98457",
    "yellow": "d0a53a", "orange": "c97a34", "blue": "2f4f8f", "bluedark": "263f70",
    "glass": "5d7f8f", "glassdark": "2f4450", "leaf1": "4f6b34", "leaf2": "5f7a3b",
    "leaf3": "788d49", "trunk": "6b5a48", "concrete": "9a978e", "kerb": "aaa79d",
    "line": "cfcdc2", "lineyellow": "c79a3c", "patch": "4b4c4e", "crack": "3b3c3e",
    "skin": "b98d70", "coat": "2c3138", "jeans": "46587a", "shirt": "9c4238",
    "olive": "6d6b4a", "lampglass": "e4dfc8", "redlight": "e0452f", "greenlight": "2f5a48",
    "stone": "cfbf9f", "stonedark": "8f8369", "void": "2b2926", "sign": "e6e3d8",
    "petrol": "2d6064", "roof": "77777a", "sand": "b8a98c", "purple": "5b4468",
}


def rgb(code):
    return np.array([int(code[i:i + 2], 16) / 255 for i in (0, 2, 4)])


def grain(h, w, amount):
    return 1 + rng.normal(0, amount, (h, w, 1))


SW, COLS = 16, 8
ROWS = math.ceil(len(PALETTE) / COLS)
atlas = np.zeros((ROWS * SW, COLS * SW, 3))
SLOT = {}
for i, (key, code) in enumerate(PALETTE.items()):
    r, c = divmod(i, COLS)
    atlas[r * SW:(r + 1) * SW, c * SW:(c + 1) * SW] = rgb(code) * grain(SW, SW, 0.05)
    SLOT[key] = ((c + 0.04) / COLS, (r + 0.04) / ROWS, 0.92 / COLS, 0.92 / ROWS)


def tex_asphalt():
    px = rgb("626366") * grain(64, 64, 0.045)
    for _ in range(9):
        y, x = rng.integers(0, 58, 2)
        px[y:y + rng.integers(2, 6), x:x + rng.integers(2, 6)] *= rng.uniform(0.93, 1.05)
    return px


def tex_paving():
    px = rgb("8f8d88") * grain(32, 32, 0.035)
    for r in range(4):
        for c in range(4):
            px[r * 8:r * 8 + 8, c * 8:c * 8 + 8] *= rng.uniform(0.9, 1.06)
        px[r * 8] *= 0.76
        for c in range(4):
            px[r * 8:r * 8 + 8, (c * 8 + 4 * (r % 2)) % 32] *= 0.8
    return px


def tex_stone():
    px = rgb("cdbb98") * grain(48, 48, 0.06)
    for r in range(8):
        for c in range(4):
            x = (c * 12 + 6 * (r % 2)) % 48
            px[r * 6:r * 6 + 6, np.arange(x, x + 12) % 48] *= rng.uniform(0.74, 1.14)
            px[r * 6:r * 6 + 6, x] *= 0.72
        px[r * 6] *= 0.72
    return px


def tex_ribbon():
    """Helle Fassade mit Fensterbändern, ein Geschoss je 16 Pixel."""
    px = rgb("cfcdc4") * grain(32, 32, 0.025)
    for r in (0, 16):
        for c in range(8):
            px[r + 5:r + 13, c * 4:c * 4 + 4] = rgb("50636d") * rng.uniform(0.75, 1.3)
            px[r + 5:r + 13, c * 4] = rgb("a5a7a3")
        px[r] *= 0.8
    return px


def tex_shop():
    px = rgb("6f929c") * grain(32, 48, 0.03)
    for r in (0, 16):
        for c in range(6):
            px[r + 3:r + 16, c * 8:c * 8 + 8] *= rng.uniform(0.62, 1.22)
            px[r:r + 16, c * 8] = rgb("bcc0bd")
        px[r:r + 3] = rgb("c3c4be")
    return px


def tex_slab():
    px = np.zeros((48, 48, 3))
    for r in range(8):
        for c in range(12):
            px[r * 6:r * 6 + 6, c * 4:c * 4 + 4] = rgb("456a8c") * rng.uniform(0.72, 1.24)
        px[r * 6:r * 6 + 2] = rgb("2d4560")
    px[:, ::4] = rgb("7d95a5")
    return px * grain(48, 48, 0.02)


def tex_block():
    """Entfernte Altbauten."""
    px = rgb("b3a893") * grain(32, 32, 0.03)
    for r in (0, 16):
        for c in range(4):
            px[r + 4:r + 12, c * 8 + 2:c * 8 + 6] = rgb("4f565a") * rng.uniform(0.8, 1.2)
        px[r] *= 0.82
    return px


def tex_comb():
    px = rgb("30353b") * grain(32, 32, 0.05)
    for r in range(4):
        for c in range(4):
            px[r * 8 + 2:r * 8 + 7, c * 8 + 2:c * 8 + 7] = rgb("48627f") * rng.uniform(0.7, 1.3)
    return px


def tex_corrugated():
    px = rgb("31579b") * grain(16, 16, 0.03)
    px[:, ::4] *= 0.66
    px[:, 1::4] *= 1.12
    return px


# Name -> (Bild, Kachelbreite in m, Kachelhöhe in m)
TILED = {
    "asphalt": (tex_asphalt(), 2.6, 2.6), "paving": (tex_paving(), 2.4, 2.4),
    "stonewall": (tex_stone(), 4.8, 4.8), "ribbon": (tex_ribbon(), 9, 7),
    "shop": (tex_shop(), 11, 7), "slab": (tex_slab(), 15, 23),
    "block": (tex_block(), 11, 7), "comb": (tex_comb(), 4, 4),
    "corrugated": (tex_corrugated(), 1.2, 1.2),
}
MATS = {"palette": material("palette", roughness=0.85, tex=image("palette", atlas), nearest=True)}
for key, (px, _, _) in TILED.items():
    rough = 0.35 if key in ("slab", "shop") else 0.9
    MATS[key] = material(key, roughness=rough, tex=image(key, px), nearest=True)
# Abends brennt hinter einigen Fenstern Licht: (Zeilen, Spalten, Fensterhöhe, Fensterbreite, Anteil)
WINDOWS = {"ribbon": ((5, 21), range(1, 32, 4), 8, 3, 0.30), "shop": ((3, 19), range(1, 48, 8), 13, 7, 0.55),
           "slab": (range(2, 48, 6), range(1, 48, 4), 4, 3, 0.16), "block": ((4, 20), range(2, 32, 8), 8, 4, 0.40)}
lamp_rng = np.random.default_rng(12)
for key, (rows, cols, h, w, share) in WINDOWS.items():
    px = np.zeros_like(TILED[key][0])
    for r in rows:
        for c in cols:
            if lamp_rng.random() < share:
                px[r:r + h, c:c + w] = np.array([1.0, 0.72, 0.38]) * lamp_rng.uniform(0.45, 0.95)
    nodes, links = MATS[key].node_tree.nodes, MATS[key].node_tree.links
    node = nodes.new("ShaderNodeTexImage")
    node.image, node.interpolation = image(f"{key}_lit", px), "Closest"
    bsdf = next(n for n in nodes if n.type == "BSDF_PRINCIPLED")
    links.new(node.outputs["Color"], bsdf.inputs["Emission Color"])
    bsdf.inputs["Emission Strength"].default_value = 1.0
# Eigene Materialien, weil die Webseite sie besonders behandelt
GLOSSY = {"glass", "glassdark", "lampglass"}
MATS["gloss"] = material("gloss", roughness=0.12, tex=bpy.data.images["palette"], nearest=True)
MATS["shade"] = material("shade", (0, 0, 0), roughness=1)

# --- Geometrie-Baukasten -----------------------------------------------------

BATCH = {}
ID = Matrix()


RECORD = None  # sammelt Punkte, solange ein Schatten berechnet wird
MARKERS = []  # (Name, Matrix): Stellen, an denen die Webseite Lichter setzt


def face(c, pts, M=ID, key=None):
    """Ebene Fläche, gegen den Uhrzeigersinn. Erste Kante ist die Textur-Waagerechte."""
    pts = [Vector(p) for p in pts]
    if c in TILED:
        _, w, h = TILED[c]
        u = (pts[1] - pts[0]).normalized()
        v = (pts[1] - pts[0]).cross(pts[2] - pts[0]).normalized().cross(u)
        uvs = [((p - pts[0]).dot(u) / w, (p - pts[0]).dot(v) / h) for p in pts]
        key = key or c
    else:
        x, y, w, h = SLOT[c]
        n = len(pts)
        unit = [(0, 0), (1, 0), (1, 1), (0, 1)] if n == 4 else [
            (0.5 + 0.5 * math.cos(6.283 * i / n), 0.5 + 0.5 * math.sin(6.283 * i / n))
            for i in range(n)]
        uvs = [(x + a * w, y + b * h) for a, b in unit]
        key = key or ("gloss" if c in GLOSSY else "palette")
    verts, faces, coords = BATCH.setdefault(key, ([], [], []))
    faces.append(range(len(verts), len(verts) + len(pts)))
    world = [M @ p for p in pts]
    verts.extend(world)
    coords.extend(uvs)
    if RECORD is not None:
        RECORD.extend(world)


SHADOW = Vector((12 / 6.6, 7.5 / 6.6))  # Schattenversatz je Meter Höhe, passend zur Sonne in room.js


def shaded(ground, build, *args, **kwargs):
    """Baut etwas und legt den Sonnenschatten als Fläche auf den Boden.

    Nur für Dinge ab etwa 27 m, näher rechnet die Webseite echte Schatten.
    """
    global RECORD
    RECORD = []
    result = build(*args, **kwargs)
    flat_pts = [p.xy + SHADOW * max(0, p.z - ground) for p in RECORD]
    RECORD = None
    hull = [flat_pts[i] for i in geometry.convex_hull_2d(flat_pts)]
    area = sum(a.cross(b) for a, b in zip(hull, hull[1:] + hull[:1]))
    if area < 0:
        hull.reverse()
    face("black", [(p.x, p.y, ground + 0.025) for p in hull], key="shade")
    return result


def mark(name, M):
    MARKERS.append((f"{name}_{len(MARKERS)}", M.copy()))


def box(c, x, y, z, sx, sy, sz, M=ID, top=None, taper=1.0):
    """x, y: Mitte. z: Unterkante."""
    lo = [(x - sx / 2, y - sy / 2), (x + sx / 2, y - sy / 2),
          (x + sx / 2, y + sy / 2), (x - sx / 2, y + sy / 2)]
    hi = [(x + (a - x) * taper, y + (b - y) * taper) for a, b in lo]
    for i in range(4):
        j = (i + 1) % 4
        face(c, [(*lo[i], z), (*lo[j], z), (*hi[j], z + sz), (*hi[i], z + sz)], M)
    face(top or c, [(*p, z + sz) for p in hi], M)
    if z > 0.2:
        face(top or c, [(*p, z) for p in reversed(lo)], M)


def prism(c, n, r0, r1, z0, z1, M=ID, caps=True, turn=0.5):
    ring = [(math.cos(6.28319 * (i + turn) / n), math.sin(6.28319 * (i + turn) / n))
            for i in range(n)]
    for i in range(n):
        a, b = ring[i], ring[(i + 1) % n]
        face(c, [(a[0] * r0, a[1] * r0, z0), (b[0] * r0, b[1] * r0, z0),
                 (b[0] * r1, b[1] * r1, z1), (a[0] * r1, a[1] * r1, z1)], M)
    if caps:
        face(c, [(p[0] * r1, p[1] * r1, z1) for p in ring], M)
        face(c, [(p[0] * r0, p[1] * r0, z0) for p in reversed(ring)], M)


def beam(c, a, b, w, M=ID, n=4, w2=None):
    a, b = Vector(a), Vector(b)
    rot = (b - a).to_track_quat("Z", "Y").to_matrix().to_4x4()
    prism(c, n, w * 0.707, (w2 or w) * 0.707, 0, (b - a).length,
          M @ Matrix.Translation(a) @ rot)


def blob(c_low, c_mid, c_high, center, r, seed, M=ID, squash=0.8):
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2, radius=1)
    obj = bpy.context.object
    mesh = obj.data
    pts = []
    for v in mesh.vertices:
        k = 1 + 0.42 * noise.noise(v.co * 1.7 + Vector((seed * 7.3, seed, 0)))
        pts.append(Vector(center) + Vector((v.co.x, v.co.y, v.co.z * squash)) * r * k)
    for p in mesh.polygons:
        up = p.normal.z + random.uniform(-0.25, 0.25)
        face(c_high if up > 0.45 else c_mid if up > -0.25 else c_low,
             [pts[i] for i in p.vertices], M)
    bpy.data.objects.remove(obj)
    bpy.data.meshes.remove(mesh)


def text(c, body, size, M, stretch=1.0, width=None):
    """Schrift in der XZ-Ebene, lesbar von -Y, mittig, Unterkante bei z = 0."""
    curve = bpy.data.curves.new("t", "FONT")
    curve.body, curve.size, curve.resolution_u = body, size, 2
    curve.align_x = "CENTER"
    curve.offset = size * 0.018
    obj = bpy.data.objects.new("t", curve)
    bpy.context.scene.collection.objects.link(obj)
    bpy.context.view_layer.update()
    mesh = bpy.data.meshes.new_from_object(obj.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    k = width / obj.dimensions.x if width else 1
    for p in mesh.polygons:
        pts = [mesh.vertices[i].co for i in p.vertices]
        if p.normal.z < 0:
            pts.reverse()
        face(c, [(q.x * k, 0, q.y * stretch) for q in pts], M)
    bpy.data.objects.remove(obj)
    bpy.data.curves.remove(curve)
    bpy.data.meshes.remove(mesh)


EYE = Vector((0.45, -3.4, 0))
CENTER = -7.5  # Blickrichtung der Kamera, Grad gegen +Y


def P(rel, dist, z=0.0):
    """Punkt unter Bildwinkel rel (Grad, rechts positiv) und Entfernung vom Auge."""
    a = math.radians(rel + CENTER)
    return EYE + Vector((math.sin(a) * dist, math.cos(a) * dist, z))


def at(rel, dist, z=0.0, turn=0.0):
    """Lokales System an P, dessen -Y zum Betrachter zeigt."""
    return Matrix.Translation(P(rel, dist, z)) @ Matrix.Rotation(
        math.radians(-(rel + CENTER) + turn), 4, "Z")


def slab_poly(c, pts, z):
    """Angehobene Gehwegfläche mit Bordstein."""
    pts = [Vector((p.x, p.y, 0)) for p in pts]
    area = sum(a.x * b.y - b.x * a.y for a, b in zip(pts, pts[1:] + pts[:1]))
    if area < 0:
        pts.reverse()
    up = Vector((0, 0, z))
    face(c, [p + up for p in pts])
    for a, b in zip(pts, pts[1:] + pts[:1]):
        face("kerb", [a, b, b + up, a + up])
        side = (b - a).normalized().cross(Vector((0, 0, 1))) * -0.28
        lift = up + Vector((0, 0, 0.02))
        face("kerb", [a + lift, b + lift, b + lift + side, a + lift + side])


def strip(c, a, b, w, z=0.015):
    side = (b - a).normalized().cross(Vector((0, 0, 1))) * (w / 2)
    up = Vector((0, 0, z))
    face(c, [a + side + up, b + side + up, b - side + up, a - side + up])


def dashes(c, a, b, w, on, off, z=0.015):
    d, length, s = (b - a).normalized(), (b - a).length, 0
    while s + on < length:
        strip(c, a + d * s, a + d * (s + on), w, z)
        s += on + off


# --- Boden -------------------------------------------------------------------

face("asphalt", [(-260, -40, 0), (260, -40, 0), (260, 320, 0), (-260, 320, 0)])
PLAZA = 0.13
slab_poly("paving", [P(-62, 23), P(-40, 24), P(-20, 27), P(-3, 31), P(2, 44), P(4, 82),
                     P(5, 150), P(-70, 150)], PLAZA)
ISLAND = [P(-33, 16.5), P(-20, 14.6), P(-6.5, 13), P(-4.6, 13.6), P(-5.4, 15.2), P(-20, 17.4),
          P(-32, 19.4)]
slab_poly("paving", ISLAND, PLAZA)
corner = [Vector((10.8 + 6 * math.cos(a), 1 + 6 * math.sin(a), 0))
          for a in np.linspace(math.radians(95), math.radians(265), 13)]
slab_poly("paving", [*corner, Vector((40, -5, 0)), Vector((40, 7, 0))], PLAZA)
slab_poly("paving", [P(19, 62), P(27, 46), P(50, 34), P(60, 120), P(19, 150)], PLAZA)

for poly in ([(-7, 9.2), (-2.5, 8.7), (-2.4, 9.5), (-7.2, 10.1)],
             [(-11, 2), (-7.4, 1.4), (-7.2, 3.2), (-10.6, 3.6)]):
    face("patch", [(x, y, 0.008) for x, y in poly])
for path in ([(-3.6, 3.3), (-3.9, 5.2), (-3.5, 7.3), (-3.8, 9)],
             [(-1.6, 3.4), (-1.2, 6.1), (-1.5, 9.1)], [(3.4, 3.2), (5.5, 7.6)]):
    for a, b in zip(path, path[1:]):
        strip("crack", Vector((*a, 0)), Vector((*b, 0)), 0.07, 0.012)
dashes("line", P(-34, 14.4), P(-7, 11.9), 0.14, 0.5, 0.45)
dashes("line", P(-3, 13.5), P(15, 10.5), 0.14, 0.7, 0.6)
dashes("line", P(-30, 21), P(-2, 25), 0.16, 1.4, 1.4)
strip("lineyellow", P(-1, 17), P(9, 24), 0.16)
strip("lineyellow", P(3, 14.5), P(12.5, 20), 0.16)
flat = Matrix.Rotation(math.radians(-90), 4, "X")
text("lineyellow", "BUS", 1.5, Matrix.Translation(P(5.2, 16.2, 0.015))
     @ Matrix.Rotation(math.radians(6), 4, "Z") @ flat, stretch=2.2)
text("line", "Kurfürstendamm", 1.5, Matrix.Translation(P(-18.3, 9.8, 0.016))
     @ Matrix.Rotation(math.radians(9), 4, "Z") @ flat, stretch=1.6, width=4.2)

# --- Turmruine links ---------------------------------------------------------


def arch(M, x, z, w, h, depth=0.5):
    """Dunkle Bogenöffnung mit vorstehender Steineinfassung auf der Fläche y = 0."""
    r = w / 2
    curve = [(x + r * math.cos(t), z + h - r + r * math.sin(t))
             for t in np.linspace(0, math.pi, 8)]
    face("void", [(x - r, -0.04, z), (x + r, -0.04, z), *[(a, -0.04, b) for a, b in curve]], M)
    for side in (-1, 1):
        box("stonewall", x + side * (r + 0.22), -depth / 2, z, 0.44, depth, h - r, M)
    for a, b in zip(curve, curve[1:]):
        mid = Vector(((a[0] + b[0]) / 2 - x, 0, (a[1] + b[1]) / 2 - (z + h - r)))
        n = mid.normalized()
        rot = Matrix.Rotation(math.atan2(n.x, n.z), 4, "Y")
        box("stone", 0, -depth / 2, 0, math.dist(a, b) * 1.45, depth, 0.46,
            M @ Matrix.Translation((x + mid.x, 0, z + h - r + mid.z)) @ rot)


church = at(-36.5, 33, PLAZA, 14)
shaded(PLAZA, box, "stonewall", 0, 5.5, 0, 12.5, 11, 9.5, church)
box("stonewall", -0.3, 5.7, 9.5, 11.4, 10.2, 9, church)
shaded(PLAZA, box, "stonewall", -0.8, 5.9, 18.5, 10, 9, 9, church)
for z, w in ((0, 13.4), (4.6, 13), (9.2, 13), (13.6, 12), (18.2, 11.8), (24, 10.6)):
    box("stone", -0.2 if z else 0, 5.5, z, w, 11.7, 0.55, church)
for x in (-6.1, 6.1):  # Strebepfeiler
    for i, h in enumerate((9.2, 7.4, 5.2)):
        box("stonewall", x, -0.3 - i * 0.45, 0, 1.5 - i * 0.25, 1.1, h, church, top="stone")
arch(church, 0, 0.55, 3.6, 3.9, 0.7)
for x in (-3.9, 3.9):
    arch(church, x, 0.9, 1.5, 2.9)
for x in (-4, -2, 0, 2, 4):
    arch(church, x, 5.6, 1.15, 2.9, 0.4)
front2 = church @ Matrix.Translation((-0.3, 0.6, 0))
arch(front2, 0, 10.2, 4.4, 3.3, 0.6)
for x in (-4.1, 4.1):
    arch(front2, x, 10.2, 1.4, 2.9, 0.4)
front3 = church @ Matrix.Translation((-0.8, 1.4, 0))
for x in (-3, 0, 3):
    arch(front3, x, 14.6 if x else 14.9, 1.6, 3.3, 0.9)
    arch(front3, x, 19.4, 1.8, 4, 0.4)
flank = church @ Matrix.Translation((6.25, 5.5, 0)) @ Matrix.Rotation(math.radians(90), 4, "Z")
for x in (-3, 0.2, 3.3):
    arch(flank, x, 0.9, 1.7, 3.4, 0.45)
    arch(flank, x, 5.6, 1.4, 3, 0.4)
# Abgebrochene Kante rechts und zerklüftete Spitze
for i in range(26):
    z = 8.5 + i * 0.72
    reach = 5.9 - max(0, i - 6) * 0.09 + random.uniform(-0.5, 0.45)
    box(random.choice(("stonewall", "stone", "stonewall", "stonedark")), reach - 0.9,
        random.uniform(1.5, 7), z, 2.2, random.uniform(3, 6), 0.95, church)
for i in range(9):
    for j in range(8):
        d = math.hypot(i - 4, j - 3.5)
        h = max(0.4, 11 - d * 2.1 + random.uniform(-2.2, 2.2))
        box("stonewall", -5.2 + i * 1.1, 2 + j * 1.1, 27.4, 1.1, 1.1, h, church, top="stonedark")

# --- Achteckiger Turm im Gerüst ----------------------------------------------

tower = at(-17, 62, PLAZA)
LEVEL, LEVELS, RADIUS = 2.2, 21, 5.6
shaded(PLAZA, prism, "comb", 8, 4.5, 4.5, 0, LEVEL * LEVELS, tower)


def ring(r, z):
    return [Vector((r * math.cos(math.radians(45 * i + 22.5)),
                    r * math.sin(math.radians(45 * i + 22.5)), z)) for i in range(8)]


for level in range(1, LEVELS + 1):
    z = level * LEVEL
    inner, outer = ring(4.55, z), ring(RADIUS, z)
    lower = ring(RADIUS, z - LEVEL)
    for i in range(8):
        j = (i + 1) % 8
        c = random.choice(("plank", "plank", "planklight", "steel"))
        drop = Vector((0, 0, 0.16))
        face(c, [inner[j], inner[i], outer[i], outer[j]], tower)
        face(c, [inner[i] - drop, inner[j] - drop, outer[j] - drop, outer[i] - drop], tower)
        face(c, [outer[i] - drop, outer[j] - drop, outer[j], outer[i]], tower)
        if outer[i].y < 2.5:  # Rückseite ist nie zu sehen
            for up in (0.6, 1.15):
                lift = Vector((0, 0, up if level < LEVELS else up * 0.8))
                beam("lightsteel", outer[i] + lift, outer[j] + lift, 0.09, tower)
            a, b = (i, j) if (level + i) % 2 else (j, i)
            beam("steel", lower[a], outer[b], 0.09, tower)
bottom, topring = ring(RADIUS, 0), ring(RADIUS, LEVEL * LEVELS + 1)
for i in range(8):
    for t in (0, 0.25, 0.5, 0.75):
        a = bottom[i].lerp(bottom[(i + 1) % 8], t)
        b = topring[i].lerp(topring[(i + 1) % 8], t)
        beam("lightsteel" if t else "steel", a, b, 0.12 if t else 0.17, tower)
for level in range(LEVELS):  # Treppenturm vorn
    x0, x1 = (-1.4, 1.4) if level % 2 else (1.4, -1.4)
    z = level * LEVEL
    beam("lightsteel", (x0, -6.1, z), (x1, -6.1, z + LEVEL), 0.24, tower)
    beam("steel", (x0, -6.6, z + 0.9), (x1, -6.6, z + LEVEL + 0.9), 0.08, tower)
    box("steel", 0, -6.1, z + LEVEL - 0.08, 3.4, 1.2, 0.1, tower)
for x in (-1.7, 1.7):
    for y in (-6.7, -5.6):
        beam("steel", (x, y, 0), (x, y, LEVEL * LEVELS + 1), 0.14, tower)
face("white", [(1.9, -5.9, 27), (3.6, -5.2, 27), (3.6, -5.2, 31), (1.9, -5.9, 31)], tower)

fence = at(-16, 53, PLAZA)
for i in range(9):
    c = ("concrete", "offwhite", "bluedark", "bluedark", "concrete", "lightsteel", "concrete",
         "offwhite", "lightsteel")[i]
    box(c, -9.6 + i * 2.4, 0, 0, 2.36, 0.2, 3, fence)
poster = fence @ Matrix.Translation((-3.6, -0.13, 0))
box("purple", 0, 0, 0.35, 4.4, 0.05, 2.5, poster)
for i in range(6):
    box(("orange", "red", "yellow", "petrol")[i % 4], -1.7 + i * 0.36, -0.04, 1.75, 0.3, 0.04,
        0.35 + 0.12 * ((i * 5) % 4), poster)
text("sign", "TURMBLICK", 0.72, poster @ Matrix.Translation((0, -0.07, 0.95)), width=3.7)
text("sign", "Baustelle Nord", 0.4, poster @ Matrix.Translation((0, -0.07, 0.52)), width=2.8)

# --- Gebäude -----------------------------------------------------------------


def building(c, M, w, d, floors, roof="roof", fh=3.5):
    box(c, 0, d / 2, 0, w, d, floors * fh, M, top=roof)
    box("offwhite", 0, d / 2, floors * fh, w + 0.6, d + 0.6, 0.5, M, top=roof)


shaded(PLAZA, building, "ribbon", at(-28, 98, PLAZA, -6), 40, 14, 4)
building("ribbon", at(-8, 118, PLAZA, 4), 44, 14, 3)
shaded(PLAZA, building, "ribbon", at(-46, 90, PLAZA, 10), 36, 14, 5)
pavilion = at(-7.5, 66, PLAZA)
box("comb", 0, 3, 0, 13, 6, 4, pavilion, top="dark")
box("dark", 0, 3, 4, 13.6, 6.6, 0.35, pavilion)

mall = at(11, 104, 0, -9)
building("shop", mall, 36, 16, 3)
box("shop", 1, 9, 11, 30, 12, 3.5, mall, top="roof")
for z in (3.3, 6.8, 10.3):
    box("white", 0, -0.5, z, 37, 1.8, 0.75, mall)
for i in range(13):
    box("dark" if i % 3 else "orange", -16.8 + i * 2.8, -0.12, 0.2, 2.2, 0.2, 2.7, mall)
for body, c, x, size in (("PIXELHAUS", "darkred", -8.5, 2.1), ("RADIO SPREE", "petrol", 4, 1.7)):
    text(c, body, size, mall @ Matrix.Translation((x, 2.6, 14.9)))
    for dx in (-3.5, 0, 3.5):
        beam("dark", (x + dx, 2.8, 14.5), (x + dx, 2.8, 16), 0.12, mall)
box("black", 6, -1.55, 6.85, 11, 0.25, 1.5, mall)
text("sign", "KANTINE 45", 1.25, mall @ Matrix.Translation((6, -1.72, 7.12)), width=9)

office = at(20.6, 172, 0, 24)
box("slab", 0, 7, 0, 24, 13, 44, office, top="roof")
box("dark", 0, 7, 44, 24.4, 13.4, 0.7, office)
box("steel", 3, 7, 44.7, 11, 7, 2, office)
sign = office @ Matrix.Translation((-7.5, 5, 45))
beam("dark", (0, 0, 0), (0, 0, 2.6), 0.5, sign)
circle = [Vector((2.9 * math.cos(6.2832 * i / 16), 0, 5.3 + 2.9 * math.sin(6.2832 * i / 16)))
          for i in range(16)]
for a, b in zip(circle, circle[1:] + circle[:1]):
    beam("sign", a, b, 0.5, sign)
box("sign", 0, 0, 6.2, 3.7, 0.5, 0.6, sign)
box("sign", -0.85, 0, 3.7, 0.6, 0.5, 2.6, sign)
box("sign", 0.85, 0, 3.7, 0.6, 0.5, 2.6, sign)
box("sign", 1.25, 0, 3.7, 0.7, 0.5, 0.5, sign)

for rel, dist, w, floors in ((-62, 120, 40, 6), (-35, 165, 34, 6), (-15, 175, 40, 5),
                             (1, 190, 34, 6), (9, 210, 40, 6), (31, 150, 30, 5),
                             (39, 130, 34, 6), (49, 120, 40, 6), (62, 110, 40, 6)):
    building("block", at(rel, dist, 0, random.uniform(-14, 14)), w, 14, floors)

mark("Glint", office @ Matrix.Translation((-6, -0.3, 35)))
mark("Glint", office @ Matrix.Translation((5, -0.3, 27)))
mark("Glint", mall @ Matrix.Translation((-9, -0.4, 9)))
mark("Glint", mall @ Matrix.Translation((11, -0.4, 5.6)))

# --- Bäume -------------------------------------------------------------------


def tree(rel, dist, h, seed, z=PLAZA):
    M = at(rel, dist, z, seed * 47)
    r = h * 0.2
    near = dist < 27
    cast = (lambda ground, build, *a: build(*a)) if near else shaded
    cast(z, beam, "trunk", (0, 0, 0), (0.1, 0, h * 0.5), h * 0.055, M, 6, h * 0.035)
    for i in range(3):
        a = i * 2.1 + seed
        beam("trunk", (0.05, 0, h * 0.33), (math.cos(a) * r, math.sin(a) * r, h * 0.58),
             h * 0.028, M)
    for i in range(6):
        a = i * 1.257 + seed
        k = 1.0 if i < 5 else 0
        center = (math.cos(a) * r * k, math.sin(a) * r * k,
                  h * (0.56 + 0.07 * ((i * 3 + seed) % 3)) if i < 5 else h * 0.81)
        cast(z, blob, "leaf1", "leaf2", "leaf3", center, r * (1.05 if i < 5 else 0.95), seed + i * 3, M)


for i, (rel, dist, h) in enumerate((
        (-6.5, 54, 11), (-2.5, 50, 12.5), (0.8, 57, 11.5), (3.6, 72, 11), (-25.5, 58, 6.5),
        (-28, 70, 7), (5.6, 84, 10), (24.5, 66, 9), (28.2, 48, 9.5), (32.5, 42, 10),
        (37.5, 36, 10), (43, 40, 11), (30.5, 74, 10), (24.5, 84, 8))):
    tree(rel, dist, h, i + 1)

# --- Ampeln, Laternen, Schilder ----------------------------------------------


def signal(M, group, scale=1.0):
    """Ampelkopf, Blende nach -Y, Unterkante bei z = 0. Leuchten setzt die Webseite."""
    M = M @ Matrix.Scale(scale, 4)
    box("black", 0, 0, 0, 0.34, 0.26, 1.02, M)
    for i, c in enumerate(("greenlight", "olive", "darkred")):
        z = 0.18 + i * 0.33
        disc = M @ Matrix.Translation((0, -0.135, z)) @ Matrix.Rotation(math.radians(90), 4, "X")
        prism(c, 8, 0.115, 0.115, 0, 0.02, disc)
        mark(f"Lens_{group}_{i}", M @ Matrix.Translation((0, -0.165, z)))
        box("dark", 0, -0.22, z + 0.12, 0.3, 0.2, 0.03, M)


mast = at(-7, 14, PLAZA)
prism("poledark", 8, 0.17, 0.15, 0, 0.9, mast)
prism("pole", 8, 0.115, 0.085, 0.9, 6, mast)
prism("poledark", 8, 0.12, 0.1, 6, 6.1, mast)
tip = Vector((-3.1, 2.2, 4.35))
beam("pole", (0, 0, 5.15), tip, 0.13, mast, 6)
beam("dark", (0, 0, 5.95), tip + Vector((0.25, -0.18, 0.1)), 0.035, mast)
signal(mast @ Matrix.Translation(tip + Vector((0, -0.05, -0.85))), "main", 1.1)
signal(mast @ Matrix.Translation((-0.36, -0.05, 2.15)), "main", 1.15)
signal(mast @ Matrix.Translation((0.32, 0.12, 2.2)) @ Matrix.Rotation(math.radians(75), 4, "Z"), "cross")
box("steel", -0.15, 0, 2.5, 0.2, 0.08, 0.08, mast)
box("bluedark", 0.05, -0.14, 3.35, 0.42, 0.03, 0.34, mast)
box("sign", 0.05, -0.16, 3.4, 0.34, 0.02, 0.05, mast)
box("sign", 0.05, -0.16, 3.52, 0.34, 0.02, 0.05, mast)
for i, c in enumerate(("sign", "orange", "petrol", "sign", "red")):
    box(c, -0.02 + 0.03 * (i % 3), -0.125, 1.0 + i * 0.2, 0.09, 0.02, 0.12, mast)

flood = at(-13.2, 18, 0)
prism("steel", 6, 0.09, 0.06, 0, 6, flood)
prism("orange", 6, 0.11, 0.11, 0, 0.35, flood)
box("dark", 0, 0, 5.75, 1.1, 0.08, 0.08, flood)
for x in (-0.5, 0, 0.5):
    box("black", x, -0.12, 5.83, 0.3, 0.2, 0.26, flood)
signal(flood @ Matrix.Translation((0.2, -0.1, 2.1)), "main", 0.8)
signal(flood @ Matrix.Translation((-0.22, -0.1, 2.1)), "cross", 0.8)


def lamp(M, h=6.0, arms=(1, -1), s=1.0):
    """Bogenlaterne: gebündelter Mast, je Arm zwei Bögen und eine Glocke."""
    prism("poledark", 8, 0.24 * s, 0.17 * s, 0, 1.0, M)
    prism("pole", 8, 0.13 * s, 0.1 * s, 1.0, h * 0.8, M)
    prism("poledark", 8, 0.16 * s, 0.16 * s, h * 0.52, h * 0.55, M)
    for side in arms:
        for reach, rise, base in ((1.35, 1.35, h * 0.8), (1.3, 0.62, h * 0.72)):
            arc = [Vector((side * s * reach * (1 - math.cos(t)) / 2 * 1.02, 0,
                           base + s * rise * math.sin(t) * 0.95))
                   for t in np.linspace(0, math.pi * 0.93, 9)]
            for a, b in zip(arc, arc[1:]):
                beam("pole", a, b, 0.075 * s, M, 5)
        bell = M @ Matrix.Translation((side * s * 1.34, 0, h * 0.8 - 0.42 * s))
        beam("poledark", (0, 0, 0.3 * s), (0, 0, 0.76 * s), 0.1 * s, bell)
        prism("pole", 10, 0.38 * s, 0.13 * s, 0.05 * s, 0.36 * s, bell)
        prism("poledark", 10, 0.4 * s, 0.4 * s, 0, 0.06 * s, bell)
        prism("lampglass", 10, 0.2 * s, 0.36 * s, -0.2 * s, 0, bell)
        mark("Glint", bell @ Matrix.Translation((-0.2 * s, -0.36 * s, 0.12 * s)))


lamp(at(28.6, 14.5, 0, -12), 5.6)
for rel, dist in ((-9.8, 40), (4.4, 46), (20.8, 60), (23.5, 40)):
    ground = PLAZA if rel < 0 else 0
    shaded(ground, lamp, at(rel, dist, ground, 10), 6.6)

post = at(-29, 21, 0)
beam("steel", (0, 0, 0), (0, 0, 3.1), 0.08, post)
box("sign", 0, -0.07, 2.1, 0.75, 0.04, 1.05, post)
disc = post @ Matrix.Translation((0, -0.1, 2.68)) @ Matrix.Rotation(math.radians(90), 4, "X")
prism("blue", 10, 0.27, 0.27, 0, 0.02, disc)
box("blue", 0, -0.1, 2.2, 0.5, 0.02, 0.1, post)
yield_sign = at(31, 24)
beam("steel", (0, 0, 0), (0, 0, 2.7), 0.08, yield_sign)
for c, r, y in (("red", 0.52, -0.06), ("sign", 0.33, -0.075)):
    face(c, [(0, y, 2.4 - r), (r * 0.87, y, 2.4 + r / 2), (-r * 0.87, y, 2.4 + r / 2)], yield_sign)

# --- Absperrungen ------------------------------------------------------------


def barrier(M):
    for i in range(5):
        x, c = -0.8 + i * 0.4, "red" if i % 2 == 0 else "white"
        box(c, x, 0, 0.72, 0.4, 0.07, 0.28, M)
        box("white" if i % 2 == 0 else "red", x, 0, 0.14, 0.4, 0.07, 0.13, M)
    for i in range(7):
        beam("white", (-0.92 + i * 0.29, 0, 0.27), (-0.82 + i * 0.29, 0, 0.72), 0.075, M)
    for x in (-0.93, 0.93):
        box("offwhite", x, 0, 0.27, 0.1, 0.08, 0.8, M)
    box("black", -0.85, 0, 0, 0.26, 0.8, 0.12, M)


def along(points, step, build):
    """Setzt gleich lange Elemente entlang eines Linienzugs."""
    for a, b in zip(points, points[1:]):
        n = max(1, round((b - a).length / step))
        d = (b - a) / n
        turn = Matrix.Rotation(math.atan2(d.y, d.x), 4, "Z") @ Matrix.Scale(
            d.length / step, 4, (1, 0, 0))
        for i in range(n):
            build(Matrix.Translation(a + d * (i + 0.5)) @ turn)


along([P(-1.5, 28.5), P(9.5, 26), P(12.5, 16.5), P(19.5, 13.6), P(23, 10.9), P(33, 10.2),
       P(46, 9.8)], 2.02, barrier)
along([P(9, 33), P(20, 31), P(38, 29)], 2.02, barrier)


def mesh_fence(M):
    for x in (-1.7, 1.7):
        beam("lightsteel", (x, 0, 0.1), (x, 0, 2.05), 0.05, M)
    for z in (0.2, 2.02):
        beam("lightsteel", (-1.7, 0, z), (1.7, 0, z), 0.045, M)
    for i in range(1, 16):
        x = -1.7 + i * 0.2125
        face("steel", [(x - 0.008, 0, 0.2), (x + 0.008, 0, 0.2), (x + 0.008, 0, 2.02),
                       (x - 0.008, 0, 2.02)], M)
    for i in range(1, 7):
        z = 0.2 + i * 0.26
        face("steel", [(-1.7, 0, z - 0.008), (1.7, 0, z - 0.008), (1.7, 0, z + 0.008),
                       (-1.7, 0, z + 0.008)], M)
    box("concrete", -1.7, 0, 0, 0.26, 0.7, 0.14, M)


along([P(12.5, 24), P(15, 18), P(22, 16.6), P(31, 15.6), P(44, 15)], 3.45, mesh_fence)

container = at(32.5, 22, 0, 6)
box("corrugated", 0, 0, 0.12, 6, 2.4, 2.5, container, top="blue")
for x in (-2.95, 2.95):
    for y in (-1.17, 1.17):
        box("bluedark", x, y, 0, 0.16, 0.16, 2.7, container)
cabin = at(24.8, 24.5, 0)
box("petrol", 0, 0, 0, 1.15, 1.15, 2.3, cabin, top="white")
box("offwhite", 0, -0.6, 0.2, 0.8, 0.05, 1.8, cabin)
for i in range(4):  # Material auf der Baustelle
    box("planklight", 0, 0, i * 0.12, 2.6, 0.9, 0.1, at(18.5, 20.5, 0, 25))
prism("sand", 9, 1.6, 0.35, 0, 0.95, at(21.8, 20.5))


def beacon(M):
    prism("black", 8, 0.3, 0.26, 0, 0.1, M)
    for i in range(5):
        prism("red" if i % 2 == 0 else "white", 8, 0.17, 0.17, 0.1 + i * 0.2, 0.3 + i * 0.2, M,
              caps=i == 4)


def bollard(M):
    prism("steel", 6, 0.08, 0.07, 0, 0.85, M)
    prism("dark", 6, 0.085, 0.085, 0.85, 0.92, M)


for i in range(9):
    shaded(PLAZA, beacon, at(-21 + i * 2.35, 27.8 + i * 0.5, PLAZA))
    shaded(PLAZA, bollard, at(-22.2 + i * 2.35, 27.9 + i * 0.5, PLAZA))
for rel in (-37, -34, -31.5, -26.5, -24.5):
    bollard(at(rel, 25.5, PLAZA))
bake = at(9.6, 13.4)
box("black", 0, 0, 0, 0.7, 0.36, 0.12, bake)
for i in range(5):
    box("red" if i % 2 == 0 else "white", 0, 0, 0.12 + i * 0.21, 0.27, 0.06, 0.21, bake)
prism("yellow", 6, 0.09, 0.07, 1.17, 1.34, bake)
mark("Blink", bake @ Matrix.Translation((0, -0.1, 1.26)))
for rel, dist in ((3.4, 27.2), (12.7, 16.3), (19.6, 13.4), (27, 10.5)):  # Warnleuchten
    M = at(rel, dist)
    box("dark", 0, 0, 1.07, 0.1, 0.07, 0.08, M)
    prism("yellow", 8, 0.1, 0.1, -0.04, 0.04, M @ Matrix.Translation((0, 0, 1.25))
          @ Matrix.Rotation(math.radians(90), 4, "X"))
    mark("Blink", M @ Matrix.Translation((0, -0.07, 1.25)))

# Baustromverteiler: Von hier läuft das Kabel zum Schreibtisch
power = Matrix.Translation((2.9, 6.3, 0)) @ Matrix.Rotation(math.radians(-20), 4, "Z")
for x in (-0.3, 0.3):
    for y in (-0.18, 0.18):
        beam("dark", (x, y, 0), (x, y, 0.35), 0.05, power)
box("orange", 0, 0, 0.32, 0.72, 0.46, 0.72, power, top="dark")
box("dark", 0, -0.24, 0.42, 0.6, 0.03, 0.26, power)
for x in (-0.18, 0, 0.18):
    box("blue", x, -0.27, 0.48, 0.12, 0.05, 0.13, power)
box("sign", -0.16, -0.24, 0.78, 0.22, 0.02, 0.18, power)
path = [(0.42, 0.485, 0.72), (0.43, 0.56, 0.4), (0.46, 0.62, 0.03), (0.9, 1.2, 0.03),
        (0.75, 1.95, 0.03), (1.25, 2.6, 0.03), (1.9, 2.75, 0.03), (2.2, 3.4, 0.03),
        (1.95, 4.3, 0.03), (2.3, 5.2, 0.03), (2.75, 5.75, 0.03), (2.82, 5.98, 0.3),
        (2.81, 6.03, 0.54)]
for a, b in zip(path, path[1:]):
    beam("orange", a, b, 0.032, n=5)
for x, y in ((-2.1, 2.0), (2.0, 1.9)):  # Der Tisch ist offiziell abgesichert
    beacon(Matrix.Translation((x, y, 0)) @ Matrix.Scale(0.68, 4))

# --- Busse, Autos, Menschen --------------------------------------------------


def bus(c, trim, M, open_top=False):
    """Doppeldecker, 11 m lang entlang X, Front bei -X."""
    box("dark", 0, 0, 0.3, 10.8, 2.4, 0.3, M)
    box(c, 0, 0, 0.6, 11, 2.5, 0.75, M)
    box("glassdark", 0, 0, 1.35, 10.9, 2.44, 0.85, M)
    box(c, 0, 0, 2.2, 11, 2.5, 0.65, M)
    if open_top:
        for i in range(7):
            box("black", -3.6 + i * 1.25, 0, 2.85, 0.5, 2, 0.6, M)
        box("glassdark", -4.6, 0, 2.85, 1.7, 2.4, 0.9, M)
        box(c, -4.6, 0, 3.75, 1.8, 2.5, 0.12, M)
    else:
        box("glassdark", 0, 0, 2.85, 10.9, 2.44, 0.85, M)
        box(c, 0, 0, 3.7, 11, 2.5, 0.35, M)
    for i in range(8):
        x = -4.9 + i * 1.4
        box(c, x, 0, 1.35, 0.14, 2.5, 0.85, M)
        if not open_top:
            box(c, x, 0, 2.85, 0.14, 2.5, 0.85, M)
    box(trim, 0, 0, 2.35, 11.05, 2.54, 0.16, M)
    for y in (-0.85, 0.85):
        box("lampglass", -5.52, y, 0.75, 0.06, 0.4, 0.22, M)
    for x in (-3.6, 3.2):
        for y in (-1.27, 1.27):
            wheel = M @ Matrix.Translation((x, y, 0.5)) @ Matrix.Rotation(math.radians(90), 4, "X")
            prism("black", 10, 0.5, 0.5, -0.1, 0.1, wheel)
            prism("steel", 8, 0.24, 0.24, -0.13, 0.13, wheel)


def car(c, M):
    box("dark", 0, 0, 0.22, 4.1, 1.7, 0.2, M)
    box(c, 0, 0, 0.42, 4.3, 1.8, 0.5, M)
    box("glassdark", 0.2, 0, 0.92, 2.5, 1.6, 0.5, M, top=c, taper=0.78)
    for x in (-1.35, 1.35):
        for y in (-0.88, 0.88):
            wheel = M @ Matrix.Translation((x, y, 0.32)) @ Matrix.Rotation(math.radians(90), 4, "X")
            prism("black", 8, 0.32, 0.32, -0.08, 0.08, wheel)


shaded(0, bus, "red", "white", at(7.6, 52, 0, 22), open_top=True)
shaded(0, bus, "yellow", "offwhite", at(16.6, 60, 0, 12))
mark("Glint", at(4.6, 50, 1.9))
mark("Glint", at(14.2, 57.5, 3.3))
for i, (rel, dist, c) in enumerate(((21.5, 58, "white"), (25.5, 52, "steel"), (-39, 21.5, "petrol"),
                                    (1.6, 66, "offwhite"))):
    M = at(rel, dist, 0, 8 if i != 2 else -8)
    if dist > 27:
        shaded(0, car, c, M)
    else:
        car(c, M)
        mark("Glint", M @ Matrix.Translation((-0.9, -0.8, 1.2)))


def person(M, top, legs, stride=0.16, bag=False):
    for side in (-1, 1):
        beam(legs, (side * 0.1, side * stride, 0.06), (side * 0.08, 0, 0.84), 0.15, M)
        box("black", side * 0.1, side * stride - 0.05, 0, 0.12, 0.27, 0.09, M)
        beam(top, (side * 0.25, 0, 1.4), (side * 0.29, -side * stride * 0.8, 0.86), 0.11, M)
    box(top, 0, 0, 0.82, 0.4, 0.24, 0.62, M)
    prism("skin", 6, 0.06, 0.06, 1.42, 1.52, M)
    box("skin", 0, 0, 1.5, 0.2, 0.22, 0.25, M)
    box("trunk", 0, 0.015, 1.68, 0.22, 0.24, 0.1, M)
    if bag:
        box("dark", 0, 0.2, 0.95, 0.3, 0.18, 0.42, M)
        box("black", -0.36, 0, 0.45, 0.14, 0.4, 0.3, M)


# Passanten laufen auf der Webseite (src/crowd.js), hier stehen nur die Bauarbeiter.
for rel, turn in ((17, 40), (20.5, -60)):  # Bauarbeiter
    worker = at(rel, 19, 0, turn)
    person(worker, "orange", "bluedark", 0.08)
    prism("yellow", 8, 0.16, 0.1, 1.74, 1.88, worker)

# --- Objekte erzeugen --------------------------------------------------------

for key, (verts, faces, coords) in BATCH.items():
    mesh = bpy.data.meshes.new(f"City_{key}")
    mesh.from_pydata(verts, [], [list(f) for f in faces])
    layer = mesh.uv_layers.new(name="UVMap")
    layer.data.foreach_set("uv", np.array(coords, dtype=np.float32).ravel())
    mesh.materials.append(MATS[key])
    obj = bpy.data.objects.new(f"City_{key}", mesh)
    bpy.context.scene.collection.objects.link(obj)
    inside = [v for v in verts if abs(v[0]) < 3 and -5 < v[1] < 3 and v[2] > 0.001]
    if inside and key != "shade":
        print(f"WARNUNG {key}: {len(inside)} Punkte im freien Bereich", inside[0])
for name, M in MARKERS:
    empty = bpy.data.objects.new(name, None)
    empty.matrix_world = M
    bpy.context.scene.collection.objects.link(empty)
print("OBJEKTE", len(BATCH), "MARKEN", len(MARKERS))
export("city")

if "--preview" in sys.argv:
    out = sys.argv[sys.argv.index("--preview") + 1]
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 0, 0.39))
    bpy.context.object.scale = (1.8, 0.95, 0.78)
    bpy.context.object.data.materials.append(material("desk", (0.2, 0.06, 0.02)))
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 0.05, 1.02))
    bpy.context.object.scale = (0.48, 0.45, 0.46)
    preview(f"{out}/default.png", (0.5, -3.2, 1.75), (0, 0, 1.05))
    preview(f"{out}/level.png", (0.4, -3.6, 1.55), (0, 0, 1.3), fov=45)
    preview(f"{out}/wide.png", (0.4, -3.6, 1.7), (-0.3, 2, 2.6), fov=70)
    preview(f"{out}/overview.png", (25, -45, 45), (-4, 40, 0), fov=50)
