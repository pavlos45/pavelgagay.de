"""Schlichtes Studio-Setup, eigener Entwurf: 27-Zoll-Monitor, kleiner Alu-Rechner, Tastatur, Maus.

z = 0 ist die Tischoberfläche, der Betrachter sitzt bei -Y.
"""
import os
import sys
from collections import defaultdict

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *  # noqa: E402,F403

import bmesh  # noqa: E402
from mathutils import Matrix  # noqa: E402

reset()
parts = defaultdict(list)  # Materialname -> Liste von bmesh
TAU = 2 * math.pi

# ---------------------------------------------------------------- Geometrie


def add(mat, bm, matrix=None):
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    if matrix:
        bm.transform(matrix)
    parts[mat].append(bm)
    return bm


def rrect(w, h, r, seg=6, ca=0.0, cb=0.0):
    """Abgerundetes Rechteck als Punktliste (a, b), gegen den Uhrzeigersinn."""
    r = max(min(r, w / 2 - 1e-5, h / 2 - 1e-5), 1e-5)
    pts = []
    for i, (sx, sy) in enumerate(((1, 1), (-1, 1), (-1, -1), (1, -1))):
        for k in range(seg + 1):
            t = math.pi / 2 * (i + k / seg)
            pts.append((ca + sx * (w / 2 - r) + r * math.cos(t), cb + sy * (h / 2 - r) + r * math.sin(t)))
    return pts


def loft(rings, cap0=True, cap1=True):
    bm = bmesh.new()
    vs = [[bm.verts.new(p) for p in ring] for ring in rings]
    for a, b in zip(vs, vs[1:]):
        n = len(a)
        for i in range(n):
            bm.faces.new((a[i], a[(i + 1) % n], b[(i + 1) % n], b[i]))
    if cap0:
        bm.faces.new(vs[0])
    if cap1:
        bm.faces.new(vs[-1])
    return bm


ROUND = [(math.sin(a), 1 - math.cos(a)) for a in np.linspace(0, math.pi / 2, 5)]


def slab(w, d, h, x, y, z, r, edge=0.001, seg=6):
    """Liegende Platte mit runden Ecken und weich gerundeten Kanten."""
    prof = [(edge * (1 - s), z + edge * c) for s, c in ROUND]
    prof += [(edge * (1 - s), z + h - edge * c) for s, c in reversed(ROUND)]
    return loft([[(a, b, zz) for a, b in rrect(w - 2 * i, d - 2 * i, r - i, seg, x, y)] for i, zz in prof])


def plate(w, h, t, x, y, z, r=0.002, edge=0.0006, seg=5):
    """Stehende Platte. y ist die Vorderseite (zeigt nach -Y), t die Tiefe, z die Mitte."""
    prof = [(edge * (1 - s), y + edge * c) for s, c in ROUND]
    prof += [(edge * (1 - s), y + t - edge * c) for s, c in reversed(ROUND)]
    return loft([[(a, yy, b) for a, b in rrect(w - 2 * i, h - 2 * i, r - i, seg, x, z)] for i, yy in prof])


def disc(r, h, x, y, z, seg=28, edge=0.0008, axis="z"):
    rings = []
    for rad, o in ((r - edge, 0), (r, edge), (r, h - edge), (r - edge * 0.3, h - edge * 0.3), (r - edge, h)):
        ring = [(rad * math.cos(TAU * i / seg), rad * math.sin(TAU * i / seg)) for i in range(seg)]
        rings.append([{"z": (x + a, y + b, z + o), "y": (x + a, y - o, z + b), "x": (x + o, y + a, z + b)}[axis]
                      for a, b in ring])
    return loft(rings)


def spline(points, n=12):
    """Catmull-Rom durch die Punkte."""
    p = [Vector(q) for q in points]
    p = [2 * p[0] - p[1]] + p + [2 * p[-1] - p[-2]]
    out = []
    for i in range(1, len(p) - 2):
        for k in range(n):
            t = k / n
            a, b, c, d = p[i - 1:i + 3]
            out.append(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t
                              + (3 * b - a - 3 * c + d) * t ** 3))
    return out + [p[-2]]


def tube(path, r, sides=10):
    rings, normal = [], None
    for i, p in enumerate(path):
        t = (path[min(i + 1, len(path) - 1)] - path[max(i - 1, 0)]).normalized()
        normal = t.orthogonal() if normal is None else normal
        normal = (normal - t * normal.dot(t)).normalized()
        b = t.cross(normal)
        rings.append([p + r * (math.cos(TAU * k / sides) * normal + math.sin(TAU * k / sides) * b)
                      for k in range(sides)])
    return loft(rings)


def text(mat, s, size, matrix):
    """Schrift als flaches Mesh, liegt in XY und zeigt nach oben."""
    cu = bpy.data.curves.new("t", "FONT")
    cu.body, cu.size, cu.resolution_u = s, size, 2
    cu.align_x, cu.align_y = "CENTER", "CENTER"
    ob = bpy.data.objects.new("t", cu)
    bpy.context.scene.collection.objects.link(ob)
    me = bpy.data.meshes.new_from_object(ob.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    bm = bmesh.new()
    bm.from_mesh(me)
    for layer in list(bm.loops.layers.uv.values()):
        bm.loops.layers.uv.remove(layer)
    if sum(f.normal.z for f in bm.faces) < 0:
        bmesh.ops.reverse_faces(bm, faces=bm.faces)
    bpy.data.objects.remove(ob)
    bm.transform(matrix)
    parts[mat].append(bm)


# ---------------------------------------------------------------- Monitor

SW, SH = 0.600, 0.3375           # Bild, genau 16:9
SX, SY, SZ = 0.0, 0.050, 0.305   # Bildmitte
RIM = 0.0085
MW, MH = SW + 2 * RIM, SH + 2 * RIM

# Glasfront, dahinter ein flacher Alurahmen, dessen Rücken sanft ausläuft
add("Glass", plate(MW, MH, 0.004, SX, SY + 0.0006, SZ, 0.0095, 0.0005))
shell = [(-0.0016, 0.0020), (-0.0003, 0.0012), (0.0006, 0.0018), (0.0012, 0.0035), (0.0012, 0.0120),
         (0.0004, 0.0145), (-0.0020, 0.0162), (-0.0070, 0.0172), (-0.0300, 0.0190), (-0.0900, 0.0205)]
add("Alu", loft([[(a, SY + y, b) for a, b in rrect(MW + 2 * o, MH + 2 * o, max(0.0105 + o, 0.004), 8, SX, SZ)]
                 for o, y in shell]))
add("Lens", disc(0.0019, 0.0004, SX, SY + 0.0007, SZ + SH / 2 + RIM / 2, 20, 0.0001, "y"))

# Rücken: Anschlussfeld mit Lüftungsschlitzen
add("Alu", plate(0.200, 0.150, 0.018, SX, SY + 0.019, SZ - 0.020, 0.014, 0.004))
for i in range(22):
    add("Dark", plate(0.0032, 0.022, 0.0004, SX - 0.084 + i * 0.008, SY + 0.0368, SZ + 0.034, 0.0015, 0.0001, 2))

# Standfuß: gebogenes Blech aus einem Stück, von der Bodenplatte in den Rücken
FOOT_Y, FOOT_D = SY + 0.040, 0.185
add("Alu", slab(0.225, FOOT_D, 0.0062, SX, FOOT_Y, 0.0004, 0.012, 0.0012, 8))
back = [(SY + 0.088, 0.0060), (SY + 0.087, 0.0140), (SY + 0.084, 0.0300), (SY + 0.074, 0.080),
        (SY + 0.062, 0.140), (SY + 0.050, 0.200), (SY + 0.043, 0.262), (SY + 0.038, 0.300)]
rings = []
for i, (y, z) in enumerate(back):
    half, t = 0.040, 0.0062
    flare = 0.012 * max(0, 1 - z / 0.03) ** 2
    rings.append([(SX + a, y + b - flare * (b < 0) * 0.6, z) for a, b in rrect(2 * half + flare, 2 * t, 0.0022, 4)])
add("Alu", loft(rings))

# ---------------------------------------------------------------- Rechner

PX, PY, PW, PH = -0.475, 0.105, 0.182, 0.066
add("Rubber", disc(0.070, 0.004, PX, PY, 0.0, 40, 0.0008))
add("Dark", slab(PW - 0.012, PW - 0.012, 0.005, PX, PY, 0.0034, 0.026, 0.0006, 8))
add("Alu", slab(PW, PW, PH, PX, PY, 0.0058, 0.030, 0.0032, 12))
front = PY - PW / 2
for x in (-0.030, -0.012):   # USB-C
    add("Dark", plate(0.0098, 0.0036, 0.0006, PX + x, front - 0.00015, 0.030, 0.0017, 0.0001))
    add("Alu", plate(0.0066, 0.0008, 0.0004, PX + x, front - 0.0003, 0.030, 0.0004, 0.0001))
add("Dark", disc(0.0022, 0.0003, PX + 0.004, front, 0.030, 20, 0.0001, "y"))
add("Led", disc(0.0011, 0.0003, PX + 0.044, front, 0.030, 16, 0.0001, "y"))
for i in range(25):          # Luftspalt unten
    add("Dark", plate(0.0026, 0.0068, 0.0004, PX - 0.048 + i * 0.004, front - 0.00012, 0.0150, 0.0013, 0.0001, 2))
for w, d, x, y in ((0.026, 0.0034, 0, 0.0085), (0.0034, 0.0190, -0.0068, -0.0015),
                   (0.0034, 0.0190, 0.0064, -0.0015), (0.0062, 0.0032, 0.0086, -0.0096)):   # π auf dem Deckel
    add("Glass", slab(w, d, 0.0004, PX + x, PY + y, 0.0058 + PH - 0.0001, 0.0012, 0.0001, 3))

# ---------------------------------------------------------------- Tastatur, deutsche Belegung

U = 0.0188
ROWS = [
    [("esc", 1)] + [(f"F{i}", 1) for i in range(1, 13)] + [("druck", 1), ("pos1", 1), ("entf", 1)],
    [(c, 1) for c in "^1234567890ß´"] + [("←", 2), ("bild↑", 1)],
    [("tab", 1.5)] + [(c, 1) for c in "QWERTZUIOPÜ+"] + [("enter", 1.5), ("bild↓", 1)],
    [("⇪", 1.75)] + [(c, 1) for c in "ASDFGHJKLÖÄ#"] + [("", 1.25), ("ende", 1)],
    [("⇧", 1.25)] + [(c, 1) for c in "<YXCVBNM,.-"] + [("⇧", 1.75), ("▲", 1), ("einfg", 1)],
    [("strg", 1.25), ("alt", 1.25), ("super", 1.25), ("", 6.25), ("alt", 1), ("fn", 1), ("strg", 1),
     ("◀", 1), ("▼", 1), ("▶", 1)],
]
KW, KD = 16 * U, 6 * U
kb = Matrix.Translation((0.0, -0.245, 0.0025)) @ Matrix.Rotation(math.radians(3.2), 4, "X") \
    @ Matrix.Translation((0, 0, 0.0035))
add("Alu", slab(KW + 0.011, KD + 0.011, 0.0100, 0, 0, 0, 0.0075, 0.0016, 8), kb)
add("Dark", slab(KW + 0.0022, KD + 0.0022, 0.0006, 0, 0, 0.0096, 0.0026, 0.0002, 5), kb)
for x in (-0.12, 0.12):
    add("Rubber", slab(0.034, 0.007, 0.0076, x, -0.225 + 0.026, 0.0, 0.003, 0.001))
    add("Rubber", slab(0.034, 0.007, 0.0040, x, -0.292, 0.0, 0.003, 0.001))
for r, row in enumerate(ROWS):
    x, y = -KW / 2, KD / 2 - (r + 0.5) * U
    assert abs(sum(w for _, w in row) - 16) < 1e-6, r
    for name, w in row:
        cx, kw = x + w * U / 2, w * U - 0.0021
        x += w * U
        kd = U - 0.0021
        dome = [(0.0, 0.0102), (0.0, 0.0124), (0.0003, 0.0134), (0.0009, 0.01395), (0.0016, 0.0141)]
        accent = name == "esc"
        add("Accent" if accent else "Key", loft([[(a, b, z) for a, b in rrect(kw - 2 * i, kd - 2 * i, 0.0024 - i * 0.6, 4, cx, y)]
                                                 for i, z in dome]), kb)
        if name:
            size = 0.0062 if len(name) == 1 else 0.0036 if len(name) < 4 else 0.0029
            text("Legend", name, size, kb @ Matrix.Translation((cx, y, 0.01418)))

# ---------------------------------------------------------------- Maus


def mouse(level, grow=0.0):
    """Ring auf Höhe level (0 bis 1): flacher, asymmetrischer Kiesel."""
    a = level * math.pi / 2
    k = math.cos(a) ** 0.62
    ring = []
    for i in range(48):
        t = TAU * i / 48
        c, s = math.cos(t), math.sin(t)
        px = math.copysign(abs(c) ** 0.80, c) * 0.0305 * k
        py = math.copysign(abs(s) ** 0.86, s) * 0.0560 * k
        arch = 1 - 0.30 * ((py + 0.012) / 0.056) ** 2
        ring.append((px * (1 + grow), py * (1 + grow), 0.0030 + 0.0315 * math.sin(a) ** 0.92 * arch * (1 + grow)))
    return ring


mm = Matrix.Translation((0.262, -0.235, 0)) @ Matrix.Rotation(math.radians(-7), 4, "Z")
add("Alu", loft([[(x * s, y * s, z) for x, y, _ in mouse(0)] for s, z in ((0.95, 0.0010), (0.985, 0.0018), (0.985, 0.0042))]), mm)
add("Key", loft([mouse(v) for v in (0, 0.06, 0.14, 0.24, 0.35, 0.47, 0.60, 0.73, 0.85, 0.94, 0.985)]), mm)
seam = []
for i in range(17):          # Fuge zwischen den Tasten, folgt der Wölbung
    y = 0.0545 - i * 0.0036
    lo, hi = 0.0, 1.0
    for _ in range(24):
        mid = (lo + hi) / 2
        lo, hi = (mid, hi) if 0.0560 * math.cos(mid * math.pi / 2) ** 0.62 > abs(y) else (lo, mid)
    a = lo * math.pi / 2
    seam.append(Vector((0, y, 0.0030 + 0.0315 * math.sin(a) ** 0.92 * (1 - 0.30 * ((y + 0.012) / 0.056) ** 2))))
add("Dark", tube(seam, 0.00045, 6), mm)
wheel = seam[10]
add("Dark", slab(0.0088, 0.0200, 0.0012, 0, wheel.y, wheel.z - 0.0008, 0.0043, 0.0003), mm)
add("Alu", disc(0.0086, 0.0058, -0.0029, wheel.y, wheel.z - 0.0056, 36, 0.0009, "x"), mm)

# ---------------------------------------------------------------- Kabel

R = 0.0019
add("Cable", tube(spline([(-0.100, -0.186, 0.0100), (-0.103, -0.165, 0.0050), (-0.120, -0.120, R), (-0.210, -0.050, R),
                          (-0.300, 0.060, R), (-0.340, 0.190, R), (-0.400, 0.235, 0.006), (-0.455, 0.225, 0.024),
                          (-0.460, 0.196, 0.028)]), R))
add("Alu", tube([Vector((-0.100, -0.192, 0.0100)), Vector((-0.1005, -0.178, 0.0088))], 0.0034, 14))
add("Cable", tube(spline([(-0.440, 0.196, 0.028), (-0.430, 0.235, 0.020), (-0.360, 0.275, R + 0.0004), (-0.200, 0.262, R),
                          (-0.080, 0.215, R), (-0.030, 0.180, 0.030), (-0.020, 0.120, 0.180), (-0.018, 0.088, 0.255)]), R))
add("Cable", tube(spline([(-0.505, 0.196, 0.024), (-0.510, 0.250, 0.010), (-0.470, 0.330, 0.0026), (-0.420, 0.440, 0.0026),
                          (-0.415, 0.474, 0.0010), (-0.415, 0.505, -0.040)]), 0.0026))

# ---------------------------------------------------------------- Zusammenbau

MATERIALS = {
    "Alu": material("Alu", (0.67, 0.68, 0.69), roughness=0.36, metallic=1.0),
    "Glass": material("Glass", (0.004, 0.004, 0.005), roughness=0.06),
    "Lens": material("Lens", (0.010, 0.012, 0.030), roughness=0.08),
    "Dark": material("Dark", (0.008, 0.008, 0.009), roughness=0.65),
    "Rubber": material("Rubber", (0.020, 0.020, 0.021), roughness=0.75),
    "Key": material("Key", (0.026, 0.027, 0.029), roughness=0.50),
    "Accent": material("Accent", (0.52, 0.045, 0.030), roughness=0.50),
    "Legend": material("Legend", (0.62, 0.62, 0.60), roughness=0.6),
    "Cable": material("Cable", (0.030, 0.030, 0.032), roughness=0.62),
    "Led": material("Led", (1, 1, 1), roughness=0.4, emission=(0.75, 0.90, 1.0), strength=2.0),
}
objects = []
for name, bms in parts.items():
    whole = bmesh.new()
    for bm in bms:
        me = bpy.data.meshes.new("tmp")
        bm.to_mesh(me)
        whole.from_mesh(me)
        bpy.data.meshes.remove(me)
        bm.free()
    bmesh.ops.triangulate(whole, faces=[f for f in whole.faces if len(f.verts) > 4])
    mesh = bpy.data.meshes.new(name)
    whole.to_mesh(mesh)
    whole.free()
    mesh.materials.append(MATERIALS[name])
    ob = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(ob)
    objects.append(ob)
    print("TEIL", name, len(mesh.polygons))
computer = join(objects, "Computer")
bpy.ops.object.shade_smooth_by_angle(angle=math.radians(40))

table = bpy.data.meshes.new("Table")
table.from_pydata([(-0.9, -0.47, 0), (0.9, -0.47, 0), (0.9, 0.47, 0), (-0.9, 0.47, 0)], [], [(0, 1, 2, 3)])
table_ob = bpy.data.objects.new("Table", table)
bpy.context.scene.collection.objects.link(table_ob)
bake_ao(computer, 2048, 32, distance=0.12)
bpy.data.objects.remove(table_ob)

# Bildfläche: 2 Dreiecke, Ursprung in der Mitte, Normale nach -Y. Davor liegt keine Geometrie.
mesh = bpy.data.meshes.new("Screen")
hw, hh = SW / 2, SH / 2
mesh.from_pydata([(-hw, 0, -hh), (hw, 0, -hh), (hw, 0, hh), (-hw, 0, hh)], [], [(0, 1, 2, 3)])
uv = mesh.uv_layers.new(name="UVMap")
for i, c in enumerate(((0, 0), (1, 0), (1, 1), (0, 1))):
    uv.data[i].uv = c
mesh.materials.append(material("ScreenGlass", (0.012, 0.014, 0.016), roughness=0.1))
screen = bpy.data.objects.new("Screen", mesh)
screen.location = (SX, SY, SZ)
bpy.context.scene.collection.objects.link(screen)

co = np.array([v.co for v in computer.data.vertices])
print("MASSE", co.min(0).round(3), co.max(0).round(3), "Screen-Normale", tuple(mesh.polygons[0].normal))
export("computer", export_image_format="WEBP", export_image_quality=80)

if "--" in sys.argv:
    out = sys.argv[sys.argv.index("--") + 1]
    table_ob = bpy.data.objects.new("Table", table)
    table.materials.append(material("Table", (0.10, 0.012, 0.018), roughness=0.5))
    bpy.context.scene.collection.objects.link(table_ob)
    preview(f"{out}/pc_front.png", (0.35, -1.25, 0.62), (-0.05, 0, 0.17), 36)
    preview(f"{out}/pc_keys.png", (0.16, -0.60, 0.30), (0.07, -0.23, 0.01), 40)
    preview(f"{out}/pc_box.png", (-0.30, -0.35, 0.24), (-0.46, 0.08, 0.04), 36)
