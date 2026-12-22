"""Eigene Workstation im Stil der 90er: Röhrenmonitor, Desktop-Gehäuse, Tastatur, Maus, Modem.

z = 0 ist die Tischoberfläche, der Betrachter sitzt bei -Y.
"""
import math
import os
import random
import sys
from collections import defaultdict

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

from common import export, image, preview, reset

reset()
random.seed(7)
rng = np.random.default_rng(7)
parts = defaultdict(list)  # Materialname -> Liste von bmesh

# ---------------------------------------------------------------- Geometrie


def add(mat, bm, matrix=None, front=None):
    """front: gewünschte Hauptrichtung der Normalen bei offenen Flächen."""
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    if front:
        total = sum((f.normal * f.calc_area() for f in bm.faces), Vector())
        if total.dot(Vector(front)) < 0:
            bmesh.ops.reverse_faces(bm, faces=bm.faces)
    if matrix:
        bm.transform(matrix)
    parts[mat].append(bm)
    return bm


def rrect(w, h, r, seg=4, ca=0.0, cb=0.0):
    """Abgerundetes Rechteck als Punktliste (a, b), gegen den Uhrzeigersinn."""
    r = max(min(r, w / 2 - 1e-5, h / 2 - 1e-5), 1e-5)
    pts = []
    for i, (sx, sy) in enumerate(((1, 1), (-1, 1), (-1, -1), (1, -1))):
        for k in range(seg + 1):
            t = math.pi / 2 * (i + k / seg)
            pts.append((ca + sx * (w / 2 - r) + r * math.cos(t),
                        cb + sy * (h / 2 - r) + r * math.sin(t)))
    return pts


def loft(rings, cap0=True, cap1=True, closed=False):
    bm = bmesh.new()
    vs = [[bm.verts.new(p) for p in ring] for ring in rings]
    pairs = list(zip(vs, vs[1:])) + ([(vs[-1], vs[0])] if closed else [])
    for a, b in pairs:
        n = len(a)
        for i in range(n):
            bm.faces.new((a[i], a[(i + 1) % n], b[(i + 1) % n], b[i]))
    if cap0 and not closed:
        bm.faces.new(vs[0])
    if cap1 and not closed:
        bm.faces.new(vs[-1])
    return bm


def on_y(pts, y):
    return [(a, y, b) for a, b in pts]


def on_z(pts, z):
    return [(a, b, z) for a, b in pts]


def box(w, d, h, x, y, z, bevel=0.0015, seg=2):
    """z ist die Unterkante, x und y sind die Mitte."""
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1)
    bm.transform(Matrix.Translation((x, y, z + h / 2)) @ Matrix.Diagonal((w, d, h, 1)))
    if bevel:
        bmesh.ops.bevel(bm, geom=bm.edges[:], offset=min(bevel, w / 2.1, d / 2.1, h / 2.1),
                        segments=seg, profile=0.5, affect="EDGES")
    return bm


def slab(w, d, h, x, y, z, r, edge=0.001, seg=5):
    """Liegende Platte mit runden Ecken und gefaster Oberkante."""
    e = edge
    rings = [(w - 2 * e, d - 2 * e, z), (w, d, z + e), (w, d, z + h - e),
             (w - 0.6 * e, d - 0.6 * e, z + h - 0.3 * e), (w - 2 * e, d - 2 * e, z + h)]
    return loft([on_z(rrect(a, b, r - (w - a) / 2, seg, x, y), c) for a, b, c in rings])


def plate(w, h, t, x, y, z, r=0.002, edge=0.0006, seg=3):
    """Stehende Platte. y ist die Vorderseite (zeigt nach -Y), t die Tiefe."""
    e = edge
    rings = [(w, h, y + t), (w, h, y + e), (w - 0.6 * e, h - 0.6 * e, y + 0.3 * e),
             (w - 2 * e, h - 2 * e, y)]
    return loft([on_y(rrect(a, b, r - (w - a) / 2, seg, x, z), c) for a, b, c in rings])


def disc(r, h, x, y, z, seg=24, edge=0.001, axis="z"):
    prof = [(r - edge, 0), (r, edge), (r, h - edge), (r - edge * 0.3, h - edge * 0.3), (r - edge, h)]
    rings = []
    for rad, o in prof:
        ring = []
        for i in range(seg):
            a = 2 * math.pi * i / seg
            c, s = rad * math.cos(a), rad * math.sin(a)
            ring.append((x + c, y + s, z + o) if axis == "z" else (x + c, y - o, z + s))
        rings.append(ring)
    return loft(rings)


def grid_cuts(bm, step):
    """Teilt große Flächen, damit die Schattierung je Punkt genug Auflösung hat."""
    for axis in range(3):
        lo = min(v.co[axis] for v in bm.verts)
        hi = max(v.co[axis] for v in bm.verts)
        n = int((hi - lo) / step)
        for i in range(1, n + 1):
            co, no = Vector(), Vector()
            co[axis], no[axis] = lo + (hi - lo) * i / (n + 1), 1
            bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:],
                                   dist=1e-6, plane_co=co, plane_no=no)
    return bm


def cut(bm, cutters):
    """Zieht die Quader in cutters von bm ab."""
    def to_obj(b, name):
        me = bpy.data.meshes.new(name)
        bmesh.ops.recalc_face_normals(b, faces=b.faces)
        b.to_mesh(me)
        b.free()
        ob = bpy.data.objects.new(name, me)
        bpy.context.scene.collection.objects.link(ob)
        return ob
    base = to_obj(bm, "base")
    joined = bmesh.new()
    for c in cutters:
        me = bpy.data.meshes.new("c")
        c.to_mesh(me)
        joined.from_mesh(me)
        c.free()
    tool = to_obj(joined, "tool")
    mod = base.modifiers.new("b", "BOOLEAN")
    mod.object, mod.operation, mod.solver = tool, "DIFFERENCE", "EXACT"
    me = bpy.data.meshes.new_from_object(base.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    out = bmesh.new()
    out.from_mesh(me)
    bpy.data.objects.remove(base)
    bpy.data.objects.remove(tool)
    return out


def spline(points, n=10):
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


def tube(path, r, sides=8):
    rings, normal = [], None
    for i, p in enumerate(path):
        t = (path[min(i + 1, len(path) - 1)] - path[max(i - 1, 0)]).normalized()
        if normal is None:
            normal = t.orthogonal()
        normal = (normal - t * normal.dot(t)).normalized()
        b = t.cross(normal)
        rings.append([p + r * (math.cos(2 * math.pi * k / sides) * normal
                               + math.sin(2 * math.pi * k / sides) * b) for k in range(sides)])
    return loft(rings)


text_cache = {}


def text_mesh(s, size):
    """Text als flaches Mesh in XY, Ursprung in der Mitte."""
    if (s, size) not in text_cache:
        cu = bpy.data.curves.new("t", "FONT")
        cu.body, cu.size, cu.resolution_u = s, size, 2
        cu.align_x, cu.align_y = "CENTER", "CENTER"
        ob = bpy.data.objects.new("t", cu)
        bpy.context.scene.collection.objects.link(ob)
        me = bpy.data.meshes.new_from_object(
            ob.evaluated_get(bpy.context.evaluated_depsgraph_get()))
        while me.uv_layers:
            me.uv_layers.remove(me.uv_layers[0])
        bpy.data.objects.remove(ob)
        text_cache[s, size] = me
    bm = bmesh.new()
    bm.from_mesh(text_cache[s, size])
    return bm


def label(mat, s, size, x, y, z):
    """Beschriftung auf einer Fläche, die nach -Y zeigt."""
    add(mat, text_mesh(s, size), Matrix.Translation((x, y, z)) @ Matrix.Rotation(math.pi / 2, 4, "X"),
        front=(0, -1, 0))


# ---------------------------------------------------------------- Gehäuse

CASE_W, CASE_H, FEET = 0.48, 0.105, 0.006
FRONT = -0.07  # Vorderkante des Gehäuses
CASE_TOP = FEET + CASE_H
cz = FEET + CASE_H / 2

body = box(CASE_W - 0.006, 0.352, CASE_H - 0.004, 0, 0.134, FEET + 0.002, 0.003, 3)
add("Shell", grid_cuts(body, 0.045))
add("Dark", box(CASE_W - 0.016, 0.006, CASE_H - 0.014, 0, -0.043, FEET + 0.007, 0))

panel = plate(CASE_W, CASE_H, 0.024, 0, FRONT, cz, 0.008, 0.003, 4)
holes = []


def hole(w, h, x, z, depth=0.014):
    holes.append(box(w, depth * 2, h, x, FRONT, z - h / 2, 0))


BAY_X, BAY_W, BAY_H = 0.145, 0.150, 0.0405
bays = (cz + 0.0225, cz - 0.0225)
for z in bays:
    hole(BAY_W, BAY_H, BAY_X, z)
hole(0.106, 0.030, 0.006, bays[0] + 0.004)
hole(0.106, 0.046, 0.006, cz - 0.0195)
vents = [-0.213 + i * 0.0085 for i in range(16)]
for x in vents:
    hole(0.0042, 0.052, x, cz + 0.013)
add("Shell", cut(panel, holes))
add("Dark", box(0.140, 0.001, 0.056, -0.149, FRONT + 0.0100, cz - 0.015, 0))

# Petrolfarbene Leiste unter den Lüftungsschlitzen
add("Petrol", plate(0.140, 0.013, 0.004, -0.149, FRONT - 0.0012, cz - 0.031, 0.002))
label("Print", "STATION 90", 0.0066, -0.182, FRONT - 0.0014, cz - 0.0312)

# Optisches Laufwerk
z = bays[0]
add("Shell", plate(BAY_W - 0.0012, BAY_H - 0.0012, 0.012, BAY_X, FRONT + 0.0008, z, 0.0012))
add("Shell", plate(0.136, 0.015, 0.003, BAY_X, FRONT - 0.0010, z + 0.0085, 0.0015))
add("Dark", plate(0.1378, 0.0168, 0.002, BAY_X, FRONT + 0.0004, z + 0.0085, 0.0015, 0.0001))
add("Shell", plate(0.013, 0.0055, 0.004, BAY_X + 0.059, FRONT - 0.0014, z - 0.0105, 0.001))
add("Shell", plate(0.013, 0.0055, 0.004, BAY_X + 0.043, FRONT - 0.0014, z - 0.0105, 0.001))
add("Amber", plate(0.004, 0.0022, 0.002, BAY_X + 0.027, FRONT + 0.0002, z - 0.0105, 0.0005, 0.0002))
add("Dark", disc(0.0030, 0.0008, BAY_X - 0.062, FRONT + 0.0010, z - 0.0105, 14, 0.0003, "y"))
add("Dark", disc(0.0042, 0.0022, BAY_X - 0.049, FRONT + 0.0010, z - 0.0105, 18, 0.0006, "y"))

# Blende mit Griffrillen
z = bays[1]
add("Shell", plate(BAY_W - 0.0012, BAY_H - 0.0012, 0.012, BAY_X, FRONT + 0.0008, z, 0.0012))
for i in range(5):
    add("Shell", plate(0.128, 0.0026, 0.003, BAY_X, FRONT - 0.0008, z - 0.0116 + i * 0.0058, 0.0012, 0.0008))

# Diskettenlaufwerk
z = bays[0] + 0.004
add("Shell", plate(0.1048, 0.0288, 0.012, 0.006, FRONT + 0.0008, z, 0.0012))
add("Dark", plate(0.094, 0.0052, 0.002, 0.006, FRONT + 0.0002, z + 0.0055, 0.0006, 0.0001))
add("Shell", plate(0.030, 0.0100, 0.002, 0.006, FRONT - 0.0002, z + 0.0055, 0.0015, 0.0005))
add("Dark", plate(0.090, 0.0014, 0.001, 0.006, FRONT - 0.0004, z + 0.0055, 0.0003, 0.0001))
add("Shell", plate(0.013, 0.0060, 0.005, 0.042, FRONT - 0.0022, z - 0.0070, 0.001))
add("Green", plate(0.004, 0.0022, 0.002, -0.036, FRONT + 0.0002, z - 0.0070, 0.0005, 0.0002))

# Bedienfeld mit Netzschalter
z = cz - 0.0195
add("Petrol", plate(0.1048, 0.0448, 0.012, 0.006, FRONT + 0.0008, z, 0.0015))
add("Dark", plate(0.0292, 0.0292, 0.002, -0.024, FRONT + 0.0002, z, 0.003, 0.0002))
add("Shell", plate(0.0270, 0.0270, 0.006, -0.024, FRONT - 0.0036, z, 0.003, 0.0014))
add("Dark", plate(0.0132, 0.0092, 0.002, 0.012, FRONT + 0.0002, z - 0.009, 0.002, 0.0002))
add("Shell", plate(0.0116, 0.0076, 0.004, 0.012, FRONT - 0.0014, z - 0.009, 0.0015))
for i, m in enumerate(("Green", "Amber")):
    add(m, plate(0.0065, 0.0028, 0.002, 0.011 + i * 0.013, FRONT + 0.0001, z + 0.008, 0.0006, 0.0003))
label("Print", "RUN", 0.0042, 0.011, FRONT + 0.00065, z + 0.0132)
label("Print", "DISK", 0.0042, 0.024, FRONT + 0.00065, z + 0.0132)
label("Print", "RESET", 0.0042, 0.028, FRONT + 0.00065, z - 0.009)

for x in (-0.2, 0.2):
    for y in (-0.03, 0.27):
        add("Rubber", disc(0.012, FEET + 0.003, x, y, 0, 16, 0.0015))
for side in (-1, 1):
    for i in range(12):
        add("Dark", box(0.0008, 0.0035, 0.045, side * 0.2370, 0.10 + i * 0.009, cz - 0.02, 0))

# ---------------------------------------------------------------- Monitor

SX, SY, SZ = 0.0, -0.031, 0.402
SW, SH = 0.40, 0.30
MF = -0.050                     # Vorderkante
MW, TOP, CHIN = 0.500, 0.045, 0.090
MH = SH + TOP + CHIN
MZ = SZ + (TOP - CHIN) / 2      # Mitte der Schale

FW, FH = SW + 0.044, SH + 0.044
shell = [
    on_y(rrect(MW - 0.012, MH - 0.012, 0.012, 5, 0, MZ), 0.036),
    on_y(rrect(MW - 0.002, MH - 0.002, 0.017, 5, 0, MZ), 0.034),
    on_y(rrect(MW, MH, 0.018, 5, 0, MZ), 0.030),
    on_y(rrect(MW, MH, 0.018, 5, 0, MZ), 0.000),
    on_y(rrect(MW, MH, 0.018, 5, 0, MZ), MF + 0.008),
    on_y(rrect(MW - 0.0025, MH - 0.0025, 0.017, 5, 0, MZ), MF + 0.0035),
    on_y(rrect(MW - 0.007, MH - 0.007, 0.015, 5, 0, MZ), MF + 0.001),
    on_y(rrect(MW - 0.014, MH - 0.014, 0.012, 5, 0, MZ), MF),
    on_y(rrect(FW + 0.005, FH + 0.005, 0.010, 5, 0, SZ), MF),
    on_y(rrect(FW + 0.0015, FH + 0.0015, 0.009, 5, 0, SZ), MF + 0.001),
    on_y(rrect(FW, FH, 0.008, 5, 0, SZ), MF + 0.003),
    on_y(rrect(FW, FH, 0.008, 5, 0, SZ), -0.024),
]
add("Shell", loft(shell))

bezel = [
    on_y(rrect(FW - 0.0005, FH - 0.0005, 0.008, 5, 0, SZ), -0.026),
    on_y(rrect(FW - 0.0005, FH - 0.0005, 0.008, 5, 0, SZ), MF + 0.0055),
    on_y(rrect(FW - 0.002, FH - 0.002, 0.007, 5, 0, SZ), MF + 0.0045),
    on_y(rrect(FW - 0.012, FH - 0.012, 0.006, 5, 0, SZ), MF + 0.0045),
    on_y(rrect(FW - 0.014, FH - 0.014, 0.005, 5, 0, SZ), MF + 0.0055),
    on_y(rrect(SW + 0.0030, SH + 0.0030, 0.0012, 5, 0, SZ), SY - 0.0010),
    on_y(rrect(SW + 0.0006, SH + 0.0006, 0.0002, 5, 0, SZ), SY - 0.0002),
    on_y(rrect(SW + 0.0006, SH + 0.0006, 0.0002, 5, 0, SZ), SY + 0.004),
]
add("Bezel", loft(bezel, cap0=False, cap1=False), front=(0, -1, 0))

# Hintere Haube mit Schattenfuge, nach hinten verjüngt
add("Dark", loft([on_y(rrect(MW - 0.026, MH - 0.026, 0.012, 5, 0, MZ), y) for y in (0.033, 0.044)]))
rear = [(0.480, 0.415, 0.016, 0.0395, 0), (0.484, 0.419, 0.018, 0.0415, 0),
        (0.484, 0.419, 0.018, 0.075, 0), (0.484, 0.419, 0.018, 0.150, 0),
        (0.480, 0.4165, 0.019, 0.1565, -0.0005), (0.470, 0.409, 0.021, 0.164, -0.002), (0.350, 0.315, 0.026, 0.285, -0.014),
        (0.336, 0.303, 0.026, 0.298, -0.015), (0.330, 0.297, 0.024, 0.330, -0.015),
        (0.322, 0.289, 0.021, 0.334, -0.015)]
add("Shell", grid_cuts(loft([on_y(rrect(w, h, r, 5, 0, MZ + dz), y) for w, h, r, y, dz in rear]), 0.06))
rear_top = MZ + 0.419 / 2
add("Dark", box(0.374, 0.082, 0.0012, 0, 0.099, rear_top - 0.0006, 0))
for i in range(38):
    if i % 13 != 12:
        add("Shell", box(0.0052, 0.080, 0.0034, -0.185 + i * 0.010, 0.099, rear_top - 0.001, 0.0008, 1))
for i in range(4):
    if i in (0, 3):
        add("Shell", box(0.380, 0.0050, 0.0036, 0, 0.099 + (-0.042 if i == 0 else 0.042), rear_top - 0.001, 0.0009, 1))
for side in (-1, 1):
    for i in range(14):
        add("Dark", box(0.0010, 0.080, 0.0040, side * 0.2420, 0.099, MZ - 0.10 + i * 0.0100, 0))

# Bedienleiste unter dem Bild
bz = MZ - MH / 2 + 0.034
add("Petrol", plate(0.176, 0.026, 0.004, 0.020, MF - 0.0012, bz, 0.005, 0.0008))
for i in range(5):
    x = -0.046 + i * 0.024
    add("Dark", plate(0.0172, 0.0092, 0.001, x, MF - 0.00135, bz + 0.0025, 0.002, 0.0001))
    add("Shell", plate(0.0156, 0.0076, 0.003, x, MF - 0.0034, bz + 0.0025, 0.0016, 0.0008))
for i, s in enumerate(("MENU", "-", "+", "H", "V")):
    label("Print", s, 0.0038, -0.046 + i * 0.024, MF - 0.0014, bz - 0.0075)
for i in range(3):
    add("Dark", plate(0.0016, 0.013, 0.001, 0.079 + i * 0.006, MF - 0.00135, bz, 0.0006, 0.0001))
add("Dark", disc(0.0132, 0.0008, 0.190, MF + 0.0001, bz, 32, 0.0002, "y"))
add("Shell", disc(0.0118, 0.0042, 0.190, MF + 0.0004, bz, 32, 0.0012, "y"))
add("Green", plate(0.0085, 0.0034, 0.002, 0.158, MF - 0.0010, bz, 0.0012, 0.0004))

# π-Plakette
add("Petrol", plate(0.026, 0.026, 0.003, -0.205, MF - 0.0016, bz, 0.005, 0.0008))
for w, h, x, z in ((0.0150, 0.0026, 0, 0.0050), (0.0026, 0.0120, -0.0038, -0.0012),
                   (0.0026, 0.0120, 0.0036, -0.0012), (0.0044, 0.0024, 0.0048, -0.0062)):
    add("Metal", plate(w, h, 0.0012, -0.205 + x, MF - 0.0024, bz + z, 0.0006, 0.0003))

# Drehfuß
foot_y = 0.125
add("Shell", grid_cuts(slab(0.300, 0.270, 0.014, 0, foot_y, CASE_TOP - 0.0022, 0.040, 0.003, 7), 0.06))
prof = [(0.108, 0.0110), (0.108, 0.0150), (0.104, 0.0175), (0.085, 0.0245), (0.070, 0.0330), (0.066, 0.0520)]
add("Bezel", loft([[(r * math.cos(2 * math.pi * i / 40), foot_y + r * math.sin(2 * math.pi * i / 40), CASE_TOP + z)
                    for i in range(40)] for r, z in prof]))
print("Luft unter Monitor", round(MZ - MH / 2 - CASE_TOP, 4))

# ---------------------------------------------------------------- Tastatur

U = 0.019
KX, KY = -0.02, -0.2825         # Mitte
KW, KD = 23 * U, 6.5 * U        # Tastenfeld
BW, BD = KW + 0.032, KD + 0.046
TILT = 0.10
BASE_H = 0.0165
fy = KY - BD / 2


def shear(bm):
    for v in bm.verts:
        v.co.z += TILT * (v.co.y - fy) * min(v.co.z / BASE_H, 1)
    return bm


WELL_Y = KY - 0.006
well = BASE_H - 0.0065
rings = [on_z(rrect(BW - 0.006, BD - 0.006, 0.010, 5, KX, KY), 0.0015),
         on_z(rrect(BW, BD, 0.012, 5, KX, KY), 0.0045),
         on_z(rrect(BW, BD, 0.012, 5, KX, KY), BASE_H - 0.0035),
         on_z(rrect(BW - 0.0018, BD - 0.0018, 0.011, 5, KX, KY), BASE_H - 0.0010),
         on_z(rrect(BW - 0.006, BD - 0.006, 0.010, 5, KX, KY), BASE_H),
         on_z(rrect(KW + 0.0035, KD + 0.0035, 0.003, 5, KX, WELL_Y), BASE_H),
         on_z(rrect(KW + 0.0020, KD + 0.0020, 0.0025, 5, KX, WELL_Y), BASE_H - 0.0008),
         on_z(rrect(KW + 0.0020, KD + 0.0020, 0.0025, 5, KX, WELL_Y), well)]
add("Shell", shear(loft(rings)))
add("Dark", shear(box(KW + 0.001, KD + 0.001, 0.0006, KX, WELL_Y, well - 0.0001, 0)))
for x in (-0.19, 0.19):
    for y in (-0.06, 0.06):
        add("Rubber", box(0.03, 0.012, 0.004, KX + x, KY + y, 0, 0.0005, 1))

X0, Y0 = KX - KW / 2, WELL_Y + KD / 2


def filler(x, y, w, h):
    """Steg zwischen den Tastenblöcken, x/y in Tasteneinheiten von oben links."""
    g = 0.0009
    add("Shell", shear(box(w * U - g, h * U - g, BASE_H - well, X0 + (x + w / 2) * U,
                           Y0 - (y + h / 2) * U, well, 0.0008, 1)))


filler(15, 0, 0.5, 6.5)
filler(18.5, 0, 0.5, 6.5)
filler(0, 1, 15, 0.5)
filler(15.5, 1, 3, 0.5)
filler(19, 0, 4, 1.5)
filler(1, 0, 1, 1)
filler(6, 0, 0.5, 1)
filler(10.5, 0, 0.5, 1)
filler(15.5, 3.5, 3, 1)
filler(15.5, 4.5, 1, 1)
filler(17.5, 4.5, 1, 1)

#        Höhe    Neigung (Grad), Reihen von hinten nach vorn
ROWS = [(0.0112, 9), (0.0112, 8), (0.0098, 5), (0.0090, 1), (0.0092, -4), (0.0092, -5)]


def outline(pts, sides, front, back, r, seg=3):
    """Achsparalleles Polygon (gegen den Uhrzeigersinn) einrücken und Ecken runden."""
    n, moved = len(pts), []
    for i in range(n):
        x, y = pts[i]
        for a, b in ((pts[i - 1], pts[i]), (pts[i], pts[(i + 1) % n])):
            dx, dy = b[0] - a[0], b[1] - a[1]
            if abs(dx) > abs(dy):
                y += front if dx > 0 else -back
            else:
                x += -sides if dy > 0 else sides
        moved.append(Vector((x, y)))
    out = []
    for i in range(n):
        p = moved[i]
        a, b = (moved[i - 1] - p).normalized() * r, (moved[(i + 1) % n] - p).normalized() * r
        for k in range(seg + 1):
            t = k / seg
            out.append(p + a * (1 - t) ** 2 + b * t ** 2)
    return out


def key(x, y, w, h, row, text="", mat="Key", poly=None, top="", bump=False):
    height, deg = ROWS[row]
    if poly is None:
        poly = [(x, y + h), (x + w, y + h), (x + w, y), (x, y)]
    g = 0.0005
    pts = [(X0 + px * U, Y0 - py * U) for px, py in poly]
    yc = (min(p[1] for p in pts) + max(p[1] for p in pts)) / 2
    slope = math.tan(math.radians(deg))
    base = well + 0.0022

    def ring(inset, r, level, offset=0.0):
        """level 0 = Unterkante, 1 = Oberseite."""
        side, front, back = inset
        o = outline(pts, side + g, front + g, back + g, r)
        return [(p.x, p.y, base * (1 - level) + level * (well + 0.0022 + height + slope * (p.y - yc)) + offset)
                for p in o]
    rings = [ring((0, 0, 0), 0.0010, 0),
             ring((0.0002, 0.0002, 0.0001), 0.0011, 0.12),
             ring((0.0020, 0.0024, 0.0010), 0.0019, 0.86),
             ring((0.0026, 0.0030, 0.0015), 0.0021, 0.96),
             ring((0.0036, 0.0040, 0.0025), 0.0022, 1.0)]
    if poly and len(poly) == 4:   # leichte Mulde
        rings.append(ring((0.0058, 0.0062, 0.0047), 0.0016, 1.0, -0.00035))
    add(mat, shear(loft(rings)))
    if bump:
        add(mat, shear(box(0.004, 0.0008, 0.0006, X0 + (x + 0.5) * U, yc - 0.0042,
                           base + height - slope * 0.0042 - 0.0002, 0.0002, 1)))

    def legend(s, size, dx, dy):
        bm = text_mesh(s, size)
        wide = max(v.co.x for v in bm.verts) - min(v.co.x for v in bm.verts)
        lx = X0 + x * U + 0.0062 + max(wide / 2 - 0.0012, 0) + dx if w > 1 or len(s) > 1 else X0 + (x + 0.5) * U + dx
        if w == 1:
            lx = X0 + (x + 0.5) * U + dx
        ly = yc + 0.0008 + dy
        for v in bm.verts:
            v.co = (v.co.x + lx, v.co.y + ly, base + height + slope * (v.co.y + ly - yc) + 0.00012)
        add("Print" if mat == "Petrol" else "Legend", shear(bm), front=(0, 0, 1))
    if text and top:
        legend(text, 0.0046, 0, -0.0024)
        legend(top, 0.0046, 0, 0.0026)
    elif text:
        legend(text, 0.0056 if len(text) == 1 else 0.0036, 0, 0)


MOD = "KeyMod"
key(0, 0, 1, 1, 0, "Esc", "Petrol")
for i in range(12):
    key(2 + i + 0.5 * (i // 4), 0, 1, 1, 0, f"F{i + 1}", MOD if 4 <= i < 8 else "Key")
for i, s in enumerate(("Druck", "Rollen", "Pause")):
    key(15.5 + i, 0, 1, 1, 0, s, MOD)

y = 1.5
for i, (a, b) in enumerate(zip("^1234567890ß´", "°!\"§$%&/()=?`")):
    key(i, y, 1, 1, 1, a, top=b)
key(13, y, 2, 1, 1, "Rück", MOD)
y = 2.5
key(0, y, 1.5, 1, 2, "Tab", MOD)
for i, s in enumerate("QWERTZUIOPÜ"):
    key(1.5 + i, y, 1, 1, 2, s)
key(12.5, y, 1, 1, 2, "+", top="*")
y = 3.5
key(0, y, 1.75, 1, 3, "Fest", MOD)
for i, s in enumerate("ASDFGHJKLÖÄ"):
    key(1.75 + i, y, 1, 1, 3, s, bump=s in "FJ")
key(12.75, y, 1, 1, 3, "#", top="'")
key(13.5, 2.5, 1.5, 2, 2, "Enter", "Petrol",
    poly=[(13.75, 4.5), (15, 4.5), (15, 2.5), (13.5, 2.5), (13.5, 3.5), (13.75, 3.5)])
y = 4.5
key(0, y, 1.25, 1, 4, "Um", MOD)
key(1.25, y, 1, 1, 4, "<", top=">")
for i, s in enumerate("YXCVBNM"):
    key(2.25 + i, y, 1, 1, 4, s)
for i, (a, b) in enumerate((",;", ".:", "-_")):
    key(9.25 + i, y, 1, 1, 4, a, top=b)
key(12.25, y, 2.75, 1, 4, "Um", MOD)
y = 5.5
for i, s in enumerate(("Strg", "Fn", "Alt")):
    key(i * 1.25, y, 1.25, 1, 5, s, MOD)
key(3.75, y, 6.25, 1, 5)
for i, s in enumerate(("AltGr", "Fn", "Menü", "Strg")):
    key(10 + i * 1.25, y, 1.25, 1, 5, s, MOD)
for r, names in enumerate((("Einfg", "Pos1", "Bild+"), ("Entf", "Ende", "Bild-"))):
    for i, s in enumerate(names):
        key(15.5 + i, 1.5 + r, 1, 1, 1 + r, s, MOD)
key(16.5, 4.5, 1, 1, 4, "", MOD)
for i in range(3):
    key(15.5 + i, 5.5, 1, 1, 5, "", MOD)
for i, s in enumerate(("Num", "/", "x", "-")):
    key(19 + i, 1.5, 1, 1, 1, s, MOD)
for r, row in enumerate(("789", "456", "123")):
    for i, s in enumerate(row):
        key(19 + i, 2.5 + r, 1, 1, 2 + r, s, bump=s == "5")
key(22, 2.5, 1, 2, 2, "+", MOD)
key(22, 4.5, 1, 2, 4, "Enter", "Petrol")
key(19, 5.5, 2, 1, 5, "0")
key(21, 5.5, 1, 1, 5, ",")


def arrow(cx, cy, row, angle):
    height, deg = ROWS[row]
    slope = math.tan(math.radians(deg))
    bm = bmesh.new()
    vs = []
    for a, r in ((0, 0.0026), (140, 0.0024), (220, 0.0024)):
        t = math.radians(a + angle)
        dx, dy = r * math.cos(t), r * math.sin(t)
        vs.append(bm.verts.new((X0 + cx * U + dx, Y0 - cy * U + dy, well + 0.0022 + height + slope * dy + 0.00012)))
    bm.faces.new(vs)
    add("Legend", shear(bm), front=(0, 0, 1))


arrow(17, 5, 4, 90)
for i, a in enumerate((180, 270, 0)):
    arrow(16 + i, 6, 5, a)

# Statusfeld über dem Ziffernblock
add("Petrol", shear(box(3.6 * U, 0.9 * U, 0.0012, X0 + 21 * U, Y0 - 0.72 * U, BASE_H - 0.0002, 0.0005, 2)))
for i in range(3):
    add("Green" if i == 0 else "Dark", shear(box(0.0052, 0.0024, 0.0010, X0 + (20 + i) * U, Y0 - 0.58 * U, BASE_H + 0.0006, 0.0003, 1)))
for i, s in enumerate(("NUM", "FEST", "ROLL")):
    bm = text_mesh(s, 0.0032)
    bm.transform(Matrix.Translation((X0 + (20 + i) * U, Y0 - 0.90 * U, BASE_H + 0.00112)))
    add("Print", shear(bm), front=(0, 0, 1))

# ---------------------------------------------------------------- Maus und Matte

PX, PY = 0.440, -0.265
add("Mat", grid_cuts(slab(0.232, 0.202, 0.0028, PX, PY, 0, 0.012, 0.0008, 6), 0.05))
rim = []
for w, z in ((0.0000, 0.0026), (0.0000, 0.0034), (0.0030, 0.0034), (0.0030, 0.0026)):
    rim.append(on_z(rrect(0.2316 - 2 * w, 0.2016 - 2 * w, 0.012 - w, 6, PX, PY), z))
add("Petrol", loft(rim, closed=True))

ML, MWD, MHT, SKIRT, M0 = 0.112, 0.062, 0.026, 0.010, 0.0032
mouse_at = Matrix.Translation((PX - 0.012, PY - 0.012, M0)) @ Matrix.Rotation(math.radians(7), 4, "Z")
EXP = 2.7


def half_width(y):
    t = min(abs(y) / (ML / 2), 1)
    waist = 1 - 0.05 * math.cos(y / (ML / 2) * math.pi)
    return MWD / 2 * (1 - t ** EXP) ** (1 / EXP) * waist


def dome(x, y):
    hw = max(half_width(y), 1e-6)
    s = min(abs(x) / hw, 1)
    lengthwise = (1 - min(abs(y + 0.008) / (ML / 2 + 0.008), 1) ** 2.4) ** 0.62
    return SKIRT + MHT * lengthwise * (1 - s ** 2.6) ** 0.55


N, K = 56, 12
rings = []
edge = []
for i in range(N):
    a = 2 * math.pi * i / N
    c, s = math.cos(a), math.sin(a)
    yy = ML / 2 * math.copysign(abs(s) ** (2 / EXP), s)
    edge.append((math.copysign(half_width(yy), c) if abs(c) > 1e-6 else 0.0, yy))
rings.append([(x * 0.95, y * 0.97, 0) for x, y in edge])
rings.append([(x, y, 0.003) for x, y in edge])
rings.append([(x, y, SKIRT) for x, y in edge])
for k in range(1, K):
    f = math.cos(math.pi / 2 * k / K)
    rings.append([(x * f, y * f, dome(x * f, y * f)) for x, y in edge])
add("Shell", loft(rings), mouse_at)
add("Dark", loft([[(x * 1.004, y * 1.003, z) for x, y in edge] for z in (SKIRT - 0.0012, SKIRT - 0.0002)]), mouse_at)


def button(u0, u1, y0, y1, lift, mat):
    """Taste, die der Wölbung der Maus folgt."""
    nu, nv = 7, 12
    top, bottom = [], []
    bm = bmesh.new()
    for j in range(nv + 1):
        y = y0 + (y1 - y0) * j / nv
        hw = half_width(y)
        for i in range(nu + 1):
            x = (u0 + (u1 - u0) * i / nu) * hw
            z = dome(x, y)
            edge_v = i in (0, nu) or j in (0, nv)
            top.append(bm.verts.new((x, y, z + lift * (0.55 if edge_v else 1))))
            bottom.append(bm.verts.new((x, y, z - 0.002)) if edge_v else None)
    idx = lambda i, j: j * (nu + 1) + i
    for j in range(nv):
        for i in range(nu):
            bm.faces.new([top[idx(i, j)], top[idx(i + 1, j)], top[idx(i + 1, j + 1)], top[idx(i, j + 1)]])
    loop = ([idx(i, 0) for i in range(nu)] + [idx(nu, j) for j in range(nv)]
            + [idx(i, nv) for i in range(nu, 0, -1)] + [idx(0, j) for j in range(nv, 0, -1)])
    for a, b in zip(loop, loop[1:] + loop[:1]):
        bm.faces.new([top[a], bottom[a], bottom[b], top[b]])
    add(mat, bm, mouse_at, front=(0, 0, 1))


button(-0.90, -0.23, 0.004, 0.050, 0.0011, "Shell")
button(-0.19, 0.19, 0.004, 0.050, 0.0015, "Petrol")
button(0.23, 0.90, 0.004, 0.050, 0.0011, "Shell")

# ---------------------------------------------------------------- Modem und Disketten

DX, DY = -0.420, 0.120
add("Petrol", grid_cuts(slab(0.170, 0.150, 0.030, DX, DY, 0.004, 0.010, 0.002, 5), 0.04))
add("Shell", slab(0.150, 0.110, 0.003, DX, DY + 0.008, 0.0335, 0.008, 0.001, 5))
for i in range(9):
    add("Dark", box(0.110, 0.0034, 0.0006, DX, DY - 0.022 + i * 0.0085, 0.0363, 0))
add("Dark", plate(0.146, 0.014, 0.002, DX, DY - 0.0762, 0.019, 0.002, 0.0003))
for i in range(6):
    m = "Green" if i in (0, 1, 3) else "Amber" if i == 4 else "Bezel"
    add(m, plate(0.0062, 0.0036, 0.002, DX - 0.058 + i * 0.0165, DY - 0.0770, 0.0205, 0.0008, 0.0003))
for i, s in enumerate(("PWR", "CD", "TX", "RX", "OH", "AA")):
    label("Print", s, 0.0034, DX - 0.058 + i * 0.0165, DY - 0.07635, 0.0152)
for x in (-0.065, 0.065):
    for y in (-0.055, 0.055):
        add("Rubber", disc(0.007, 0.006, DX + x, DY + y, 0, 12, 0.001))


def floppy(x, y, z, deg, mat):
    m = Matrix.Translation((x, y, z)) @ Matrix.Rotation(math.radians(deg), 4, "Z")
    add(mat, slab(0.090, 0.094, 0.0033, 0, 0, 0, 0.002, 0.0004, 2), m)
    add("Metal", box(0.046, 0.030, 0.0037, 0.004, 0.0325, -0.0002, 0.0003, 1), m)
    add("Dark", box(0.011, 0.022, 0.0002, 0.014, 0.0330, 0.0035, 0), m)
    add("Paper", box(0.070, 0.050, 0.0002, 0, -0.0200, 0.0033, 0), m)
    for i in range(3):
        add("Legend", box(0.056, 0.0005, 0.0001, 0, -0.012 - i * 0.008, 0.0035, 0), m)
    add("Petrol", box(0.070, 0.008, 0.0001, 0, 0.0008, 0.0035, 0), m)


floppy(-0.430, -0.180, 0.0, 12, "Dark")
floppy(-0.424, -0.172, 0.0038, -9, "KeyMod")

# ---------------------------------------------------------------- Kabel

R = 0.0024
back_y = KY + BD / 2
# Tastatur: Tülle, Spiralkabel, dann links am Gehäuse vorbei nach hinten
add("Rubber", loft([on_y(rrect(2 * a, 2 * a, a, 3, KX - 0.12, 0.0095), y)
                    for a, y in ((0.0050, back_y - 0.002), (0.0046, back_y + 0.006), (0.0030, back_y + 0.016))]))
coil_a, coil_b = Vector((-0.172, -0.150, 0.0092)), Vector((-0.262, -0.095, 0.0092))
path = spline([(KX - 0.12, back_y + 0.012, 0.0095), (KX - 0.122, back_y + 0.028, 0.0070), coil_a - Vector((0.010, -0.004, 0.002)) * 0.2], 8)
axis = (coil_b - coil_a).normalized()
side = axis.cross(Vector((0, 0, 1))).normalized()
turns, per = 17, 10
coil = []
for i in range(turns * per + 1):
    t = i / (turns * per)
    a = 2 * math.pi * turns * t - math.pi / 2
    grow = min(t * 12, (1 - t) * 12, 1)
    coil.append(coil_a.lerp(coil_b, t) + 0.0066 * grow * (math.cos(a) * side + math.sin(a) * Vector((0, 0, 1))))
tail = spline([coil_b, (-0.285, -0.070, 0.0035), (-0.290, 0.000, R), (-0.282, 0.180, R),
               (-0.270, 0.315, R), (-0.200, 0.352, 0.012), (-0.160, 0.340, 0.040), (-0.158, 0.312, 0.045)], 7)
add("Rubber", tube(path[:-1] + coil + tail[1:], R, 6))

# Maus: von der Vorderkante der Maus rechts am Gehäuse vorbei
start = mouse_at @ Vector((0, 0.054, 0.0065))
lead = mouse_at @ Vector((0, 0.072, 0.0030))
add("Rubber", tube(spline([start, lead, (0.405, -0.150, 0.0050), (0.340, -0.110, R), (0.300, -0.030, R),
                           (0.300, 0.140, R), (0.280, 0.310, R), (0.200, 0.352, 0.012),
                           (0.130, 0.340, 0.040), (0.128, 0.312, 0.045)], 8), 0.0019, 7))

# Bildkabel und Netzkabel hinten
add("Bezel", box(0.044, 0.014, 0.016, 0.050, 0.340, 0.292, 0.002))
add("Bezel", box(0.044, 0.018, 0.014, 0.050, 0.318, 0.053, 0.002))
add("Rubber", tube(spline([(0.050, 0.344, 0.300), (0.050, 0.366, 0.285), (0.055, 0.372, 0.200),
                           (0.055, 0.370, 0.100), (0.050, 0.350, 0.062), (0.050, 0.322, 0.060)], 8), 0.0040, 8))
add("Rubber", tube(spline([(-0.100, 0.310, 0.050), (-0.100, 0.345, 0.045), (-0.140, 0.366, 0.012),
                           (-0.240, 0.366, 0.0032), (-0.330, 0.330, 0.0032), (-0.385, 0.255, 0.0060),
                           (-0.395, 0.205, 0.0160), (-0.395, 0.193, 0.0170)], 8), 0.0032, 8))

# ---------------------------------------------------------------- Texturen


def noise(n, lo, hi):
    """Kachelbares Rauschen, dessen Wellenzahl zwischen lo und hi liegt."""
    f = np.fft.fft2(rng.standard_normal((n, n)))
    k = np.hypot(*np.meshgrid(np.fft.fftfreq(n) * n, np.fft.fftfreq(n) * n))
    f *= np.exp(-(k / hi) ** 2) * (1 - np.exp(-(k / lo) ** 2))
    a = np.fft.ifft2(f).real
    return a / a.std()


TILE = 0.13  # Kantenlänge einer Kachel in Metern
SIZE = 256
grain = noise(SIZE, 45, 100)
blotch, fine = noise(SIZE, 1, 5), noise(SIZE, 8, 40)
scratch = np.zeros((SIZE, SIZE))
for _ in range(22):
    x, y, a, n = rng.uniform(0, SIZE), rng.uniform(0, SIZE), rng.uniform(0, math.pi), rng.integers(4, 26)
    t = np.arange(n)
    scratch[(y + t * math.sin(a)).astype(int) % SIZE, (x + t * math.cos(a)).astype(int) % SIZE] += rng.uniform(0.3, 1)


def srgb(hex_color):
    return np.array([int(hex_color[i:i + 2], 16) / 255 for i in (0, 2, 4)])


def tex_plastic(name, hex_color, wear=1.0):
    v = 1 + wear * (0.005 * blotch + 0.007 * fine + 0.011 * grain + 0.035 * scratch)
    return image(name, srgb(hex_color) * v[..., None])


height = grain * 0.5 + fine * 0.25 - scratch * 0.8
dx = np.roll(height, -1, 1) - np.roll(height, 1, 1)
dy = np.roll(height, -1, 0) - np.roll(height, 1, 0)
nrm = np.dstack([-dx * 0.11, -dy * 0.11, np.ones_like(dx)])
nrm /= np.linalg.norm(nrm, axis=2, keepdims=True)
normal_img = image("grain_normal", nrm * 0.5 + 0.5)
normal_img.colorspace_settings.name = "Non-Color"

weave = np.indices((SIZE, SIZE))
cloth = 1 + 0.10 * np.where((weave[0] // 2 + weave[1] // 2) % 2, 1, -1) + 0.04 * fine + 0.012 * blotch


def make_material(name, tex=None, color=(1, 1, 1), rough=0.55, metal=0.0, normal=0.0, glow=0.0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nodes, links = mat.node_tree.nodes, mat.node_tree.links
    bsdf = next(n for n in nodes if n.type == "BSDF_PRINCIPLED")
    bsdf.inputs["Roughness"].default_value = rough
    bsdf.inputs["Metallic"].default_value = metal
    bsdf.inputs["Base Color"].default_value = (*color, 1)
    if tex:
        attr = nodes.new("ShaderNodeVertexColor")
        attr.layer_name = "Color"
        node = nodes.new("ShaderNodeTexImage")
        node.image = tex
        mix = nodes.new("ShaderNodeMix")
        mix.data_type, mix.blend_type = "RGBA", "MULTIPLY"
        mix.inputs["Factor"].default_value = 1
        a, b = [s for s in mix.inputs if s.type == "RGBA"]
        links.new(node.outputs["Color"], a)
        links.new(attr.outputs["Color"], b)
        links.new(next(s for s in mix.outputs if s.type == "RGBA"), bsdf.inputs["Base Color"])
    if normal:
        node = nodes.new("ShaderNodeTexImage")
        node.image = normal_img
        nm = nodes.new("ShaderNodeNormalMap")
        nm.inputs["Strength"].default_value = normal
        links.new(node.outputs["Color"], nm.inputs["Color"])
        links.new(nm.outputs["Normal"], bsdf.inputs["Normal"])
    if glow:
        bsdf.inputs["Emission Color"].default_value = (*color, 1)
        bsdf.inputs["Emission Strength"].default_value = glow
    return mat


materials = {
    "Shell": make_material("Shell", tex_plastic("shell", "bfb49e"), rough=0.52, normal=0.35),
    "Key": make_material("Key", tex_plastic("key", "cfc6b2", 0.6), rough=0.48, normal=0.3),
    "KeyMod": make_material("KeyMod", tex_plastic("keymod", "8f887b", 0.7), rough=0.48, normal=0.3),
    "Petrol": make_material("Petrol", tex_plastic("petrol", "1f5257", 1.2), rough=0.45, normal=0.4),
    "Bezel": make_material("Bezel", tex_plastic("bezel", "35373a", 1.0), rough=0.5, normal=0.4),
    "Mat": make_material("Mat", image("cloth", srgb("2b3a3f") * cloth[..., None]), rough=0.95),
    "Dark": make_material("Dark", color=(0.010, 0.010, 0.011), rough=0.7),
    "Rubber": make_material("Rubber", color=(0.030, 0.030, 0.032), rough=0.6),
    "Metal": make_material("Metal", color=(0.72, 0.71, 0.68), rough=0.32, metal=0.9),
    "Legend": make_material("Legend", color=(0.035, 0.038, 0.042), rough=0.6),
    "Print": make_material("Print", color=(0.72, 0.70, 0.62), rough=0.6),
    "Paper": make_material("Paper", color=(0.78, 0.75, 0.66), rough=0.9),
    "Green": make_material("Green", color=(0.06, 0.85, 0.12), rough=0.3, glow=1.2),
    "Amber": make_material("Amber", color=(1.0, 0.36, 0.02), rough=0.3, glow=1.0),
}

# ---------------------------------------------------------------- Zusammenbau

tree_verts, tree_faces, objects = [], [], []
for name, bms in parts.items():
    whole = bmesh.new()
    for bm in bms:
        me = bpy.data.meshes.new("tmp")
        bm.to_mesh(me)
        whole.from_mesh(me)
        bpy.data.meshes.remove(me)
    bmesh.ops.triangulate(whole, faces=[f for f in whole.faces if len(f.verts) > 4])
    for v in whole.verts:      # nichts ragt in die Tischplatte
        v.co.z = max(v.co.z, 0.0)
    uv = whole.loops.layers.uv.new("UVMap")
    for f in whole.faces:
        n = [abs(c) for c in f.normal]
        ax = n.index(max(n))
        a, b = ((1, 2), (0, 2), (0, 1))[ax]
        for loop in f.loops:
            loop[uv].uv = (loop.vert.co[a] / TILE, loop.vert.co[b] / TILE)
        f.smooth = True
    base = len(tree_verts)
    whole.verts.ensure_lookup_table()
    whole.verts.index_update()
    tree_verts += [v.co.copy() for v in whole.verts]
    tree_faces += [[base + v.index for v in f.verts] for f in whole.faces]
    mesh = bpy.data.meshes.new(name)
    whole.to_mesh(mesh)
    whole.free()
    mesh.set_sharp_from_angle(angle=math.radians(38))
    mesh.materials.append(materials[name])
    ob = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(ob)
    objects.append(ob)

# Umgebungsverdeckung je Punkt, damit Fugen und Ecken dunkler werden
g = len(tree_verts)
tree_verts += [Vector(p) for p in ((-2, -2, -1e-4), (2, -2, -1e-4), (2, 2, -1e-4), (-2, 2, -1e-4))]
tree_faces.append([g, g + 1, g + 2, g + 3])
bvh = BVHTree.FromPolygons(tree_verts, tree_faces)
RAYS = []
for i in range(28):
    u, a = (i + 0.5) / 28, i * 2.399963
    RAYS.append((math.sqrt(u) * math.cos(a), math.sqrt(u) * math.sin(a), math.sqrt(1 - u)))
for ob in objects:
    mesh = ob.data
    if not next(n for n in mesh.materials[0].node_tree.nodes if n.type == "BSDF_PRINCIPLED").inputs["Base Color"].is_linked:
        while mesh.uv_layers:   # ohne Textur werden keine UVs gebraucht
            mesh.uv_layers.remove(mesh.uv_layers[0])
        continue
    attr = mesh.color_attributes.new("Color", "BYTE_COLOR", "POINT")
    values = []
    for v in mesh.vertices:
        n = v.normal
        t = n.orthogonal().normalized()
        b = n.cross(t)
        o = v.co + n * 0.0006
        hit = 0.0
        for x, y, z in RAYS:
            d = bvh.ray_cast(o, t * x + b * y + n * z, 0.09)[3]
            if d is not None:
                hit += 1 - 0.6 * d / 0.09
        c = max(1 - 0.75 * hit / len(RAYS), 0.25)
        values += [c, c, c * 0.985, 1.0]
    attr.data.foreach_set("color", values)
    mesh.color_attributes.active_color = attr

for ob in objects:
    mod = ob.modifiers.new("wn", "WEIGHTED_NORMAL")
    mod.keep_sharp = True

# Bildfläche: 2 Dreiecke, Ursprung in der Mitte, Normale nach -Y
mesh = bpy.data.meshes.new("Screen")
hw, hh = SW / 2, SH / 2
mesh.from_pydata([(-hw, 0, -hh), (hw, 0, -hh), (hw, 0, hh), (-hw, 0, hh)], [], [(0, 1, 2, 3)])
uv = mesh.uv_layers.new(name="UVMap")
for i, c in enumerate(((0, 0), (1, 0), (1, 1), (0, 1))):
    uv.data[i].uv = c
glass = bpy.data.materials.new("Glass")
glass.use_nodes = True
bsdf = next(n for n in glass.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
bsdf.inputs["Base Color"].default_value = (0.012, 0.016, 0.017, 1)
bsdf.inputs["Roughness"].default_value = 0.12
mesh.materials.append(glass)
screen = bpy.data.objects.new("Screen", mesh)
screen.location = (SX, SY, SZ)
bpy.context.scene.collection.objects.link(screen)

lo = [min(v[i] for v in tree_verts[:g]) for i in range(3)]
hi = [max(v[i] for v in tree_verts[:g]) for i in range(3)]
print("MASSE", [round(v, 3) for v in lo], [round(v, 3) for v in hi], "Screen-Normale", tuple(mesh.polygons[0].normal))
print("TEILE", {o.name: len(o.data.polygons) for o in objects})
export("computer")

# ---------------------------------------------------------------- Vorschau

out = sys.argv[sys.argv.index("--") + 1] if "--" in sys.argv else None
if out:
    me = bpy.data.meshes.new("Table")
    me.from_pydata([(-0.9, -0.47, -0.001), (0.9, -0.47, -0.001), (0.9, 0.47, -0.001), (-0.9, 0.47, -0.001)], [], [(0, 1, 2, 3)])
    me.materials.append(make_material("Table", color=(0.10, 0.012, 0.018), rough=0.5))
    bpy.context.scene.collection.objects.link(bpy.data.objects.new("Table", me))
    shots = {
        "front": ((0.75, -1.15, 0.72), (0.0, 0.0, 0.22), 40),
        "keys": ((-0.10, -0.62, 0.30), (-0.02, -0.26, 0.02), 40),
        "default": ((0.5, -3.2, 0.97), (0, 0, 0.27), 42),
        "case": ((0.10, -0.60, 0.22), (0.02, -0.05, 0.14), 40),
        "mouse": ((0.62, -0.60, 0.26), (0.43, -0.25, 0.01), 36),
        "back": ((-0.95, 0.95, 0.80), (0, 0.1, 0.25), 40),
        "left": ((-0.75, -0.65, 0.42), (-0.35, 0.0, 0.05), 40),
    }
    for name, (eye, target, fov) in shots.items():
        preview(os.path.join(out, f"{name}.png"), eye, target, fov)
