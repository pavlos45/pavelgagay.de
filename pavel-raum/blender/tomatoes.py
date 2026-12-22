"""Flache Holzkiste mit sieben Tomaten (`tomato0` bis `tomato6`, einzeln entnehmbar),
dazu eine einzelne `Tomato` im Ursprung als Wurfgeschoss.

z = 0 ist die Tischoberfläche, der Ursprung liegt in der Kistenmitte.
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *  # noqa: E402,F403
import bmesh  # noqa: E402
from mathutils import Matrix  # noqa: E402

rng = np.random.default_rng(7)
reset()


def pine():
    """Rohes Kistenholz, Maserung entlang u."""
    h, w = 128, 256
    y = np.arange(h)[:, None] / h
    x = np.arange(w)[None, :] / w
    wave = 0.06 * np.sin(6.283 * x + 1) + 0.03 * np.sin(12.566 * x)
    t = 0.5 + 0.3 * np.sin(6.283 * (y + wave) * 7) + rng.normal(0, 0.09, (h, 1)) + rng.normal(0, 0.03, (h, w))
    t = np.clip(t, 0, 1)[..., None]
    return np.array([0.60, 0.43, 0.25]) * (1 - t) + np.array([0.83, 0.67, 0.44]) * t


def skin():
    """v läuft vom Stielansatz (1) nach unten (0)."""
    h, w = 64, 64
    v = np.arange(h)[:, None, None] / h
    img = np.array([0.80, 0.10, 0.05]) * np.ones((h, w, 1))
    top = np.clip((v - 0.8) / 0.2, 0, 1) ** 1.5
    img = img * (1 - 0.55 * top) + np.array([0.86, 0.42, 0.10]) * 0.55 * top
    return img * (1 + rng.normal(0, 0.02, (h, w, 1)))


WOOD = material("Kistenholz", roughness=0.75, tex=image("kiste", pine()))
RED = material("Tomate", roughness=0.16, tex=image("tomate", skin()))
GREEN = material("Stiel", (0.07, 0.20, 0.035), roughness=0.6)
PRINT = material("Aufdruck", (0.03, 0.12, 0.05), roughness=0.8)
STEEL = material("Nagel", (0.35, 0.35, 0.36), roughness=0.4, metallic=1)
parts = {}


def add(bm, mat, group="crate"):
    mesh = bpy.data.meshes.new(mat.name)
    bm.normal_update()
    bm.to_mesh(mesh)
    bm.free()
    mesh.materials.append(mat)
    obj = bpy.data.objects.new(mat.name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    parts.setdefault((group, mat.name), []).append(obj)
    return obj


def slat(x, y, z, sx, sy, sz):
    """Leiste mit gebrochenen Kanten, Mitte bei x/y/z. Maserung folgt der längsten Seite."""
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1)
    for v in bm.verts:
        v.co = (x + v.co.x * sx, y + v.co.y * sy, z + v.co.z * sz)
    bmesh.ops.bevel(bm, geom=list(bm.edges), offset=0.0012, segments=1, affect="EDGES")
    bm.normal_update()
    layer = bm.loops.layers.uv.new("UVMap")
    size = (sx, sy, sz)
    a = size.index(max(size))
    ou, ov = rng.random(2)
    for f in bm.faces:
        n = [abs(c) for c in f.normal]
        rest = [i for i in range(3) if i != n.index(max(n))]
        u, v = (a, rest[0] if rest[1] == a else rest[1]) if a in rest else rest
        for loop in f.loops:
            loop[layer].uv = (loop.vert.co[u] / 0.3 + ou, loop.vert.co[v] / 0.12 + ov)
    add(bm, WOOD)


def tomato(M, r, group="crate", rings=9, segs=16):
    bm = bmesh.new()
    layer = bm.loops.layers.uv.new("UVMap")
    rows = []
    for i in range(rings + 1):
        phi = math.pi * i / rings  # 0 oben
        row = []
        for j in range(segs):
            th = 2 * math.pi * j / segs
            lobe = 1 + 0.045 * math.cos(5 * th) * math.sin(phi) ** 0.5 * (0.4 + 0.6 * (phi < 1.8))
            rad = r * math.sin(phi) * lobe
            z = r * 0.84 * math.cos(phi) - r * 0.20 * math.exp(-((phi / 0.42) ** 2))
            row.append(bm.verts.new(M @ Vector((rad * math.cos(th), rad * math.sin(th), z))))
        rows.append(row)
    for i in range(rings):
        for j in range(segs):
            k = (j + 1) % segs
            f = bm.faces.new((rows[i][j], rows[i + 1][j], rows[i + 1][k], rows[i][k]))
            f.smooth = True
            for loop, (a, b) in zip(f.loops, ((j, i), (j, i + 1), (j + 1, i + 1), (j + 1, i))):
                loop[layer].uv = (a / segs, 1 - b / rings)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=r * 0.001)
    add(bm, RED, group)
    bm = bmesh.new()
    base = r * 0.66
    for i in range(5):
        a = 2 * math.pi * i / 5 + 0.3
        def p(rad, ang, z):
            return bm.verts.new(M @ Vector((rad * math.cos(ang), rad * math.sin(ang), z)))
        mid = p(r * 0.34, a, base + r * 0.17)
        left, right = p(r * 0.17, a - 0.62, base + r * 0.08), p(r * 0.17, a + 0.62, base + r * 0.08)
        tip, center = p(r * 0.68, a + 0.12, base + r * 0.05), p(0, 0, base + r * 0.10)
        for tri in ((center, left, mid), (center, mid, right), (left, tip, mid), (mid, tip, right)):
            bm.faces.new(tri)
            bm.faces.new([bm.verts.new(v.co) for v in reversed(tri)])  # Rückseite
    lo = [bm.verts.new(M @ Vector((r * 0.07 * math.cos(t), r * 0.07 * math.sin(t), base)))
          for t in np.linspace(0, 6.283, 6)[:-1]]
    hi = [bm.verts.new(M @ Vector((r * 0.05 * math.cos(t) + r * 0.08, r * 0.05 * math.sin(t), base + r * 0.38)))
          for t in np.linspace(0, 6.283, 6)[:-1]]
    for i in range(5):
        bm.faces.new((lo[i], lo[(i + 1) % 5], hi[(i + 1) % 5], hi[i]))
    bm.faces.new(hi)
    add(bm, GREEN, group)


W, D, H, T = 0.29, 0.35, 0.1, 0.008
for i in range(5):  # Boden, erhöht, damit die Tomaten über den Rand schauen
    slat(-W / 2 + W * (i + 0.5) / 5, 0, 0.05, W / 5 - 0.006, D, T)
for x in (-1, 1):
    for y in (-1, 1):  # Eckpfosten, etwas höher als die Wände
        slat(x * (W / 2 - 0.013), y * (D / 2 - 0.013), H / 2 + 0.008, 0.024, 0.024, H + 0.012)
for i in range(2):
    z = 0.031 + i * 0.044
    for s in (-1, 1):
        slat(0, s * (D / 2 + T / 2), z, W + 2 * T, T, 0.037)
        slat(s * (W / 2 + T / 2), 0, z, T, D, 0.037)
        for x in (-1, 1):
            bm = bmesh.new()
            bmesh.ops.create_cone(bm, cap_ends=True, segments=8, radius1=0.0024, radius2=0.0018, depth=0.0012,
                                  matrix=Matrix.Translation((x * (W / 2 - 0.013), s * (D / 2 + T + 0.0005), z))
                                  @ Matrix.Rotation(math.pi / 2 * s, 4, "X"))
            add(bm, STEEL)

curve = bpy.data.curves.new("t", "FONT")
curve.body, curve.size, curve.align_x, curve.offset, curve.resolution_u = "TOMATEN", 0.034, "CENTER", 0.0006, 3
label = bpy.data.objects.new("t", curve)
bpy.context.scene.collection.objects.link(label)
bpy.context.view_layer.update()
mesh = bpy.data.meshes.new_from_object(label.evaluated_get(bpy.context.evaluated_depsgraph_get()))
bm = bmesh.new()
bm.from_mesh(mesh)
bm.transform(Matrix.Translation((0, -D / 2 - T - 0.0007, 0.063)) @ Matrix.Rotation(math.pi / 2, 4, "X"))
bpy.data.objects.remove(label)
add(bm, PRINT)

R = 0.044
spots = [(x * 0.046, -0.092) for x in (-1, 1)] + [(x * 0.089, 0) for x in (-1, 0, 1)] \
    + [(x * 0.046, 0.092) for x in (-1, 1)]
for i, (x, y) in enumerate(spots):
    tilt = Matrix.Rotation(rng.uniform(0, 6.28), 4, "Z") @ Matrix.Rotation(rng.uniform(0.1, 0.6), 4, "X")
    pos = Vector((x, y, 0.054 + R * 0.92)) + Vector((*rng.uniform(-0.003, 0.003, 2), 0))
    tomato(Matrix.Translation(pos) @ tilt, R * rng.uniform(0.94, 1.0), f"tomato{i}")
tomato(Matrix(), R, "Tomato")

for (group, name), objs in parts.items():
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    if len(objs) > 1:
        bpy.ops.object.join()
    bpy.context.view_layer.objects.active.name = f"{group}_{name}"

export("tomatoes")
if "--" in sys.argv:
    out = sys.argv[sys.argv.index("--") + 1]
    for o in bpy.data.objects:
        if o.name.startswith("Tomato_"):
            o.location = (0.24, -0.12, 0.028)
    preview(f"{out}/tomatoes.png", (0.38, -0.72, 0.5), (0.03, 0, 0.08), 32, (960, 640))
