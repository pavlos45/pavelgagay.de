"""Antiker Pedestal Desk: Satinholz, weinrotes Leder, Goldprägung."""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *  # noqa: E402,F403
import bmesh  # noqa: E402

W, D, H = 1.80, 0.95, 0.78
rng = np.random.default_rng(36)


def noise(h, w, cells_y, cells_x):
    """Kachelbares, weiches Rauschen 0..1."""
    grid = rng.random((cells_y, cells_x))
    y = np.arange(h) / h * cells_y
    x = np.arange(w) / w * cells_x
    y0, x0 = y.astype(int), x.astype(int)
    fy, fx = (y - y0)[:, None], (x - x0)[None, :]
    fy, fx = fy * fy * (3 - 2 * fy), fx * fx * (3 - 2 * fx)
    y1, x1 = (y0 + 1) % cells_y, (x0 + 1) % cells_x
    top = grid[y0][:, x0] * (1 - fx) + grid[y0][:, x1] * fx
    low = grid[y1][:, x0] * (1 - fx) + grid[y1][:, x1] * fx
    return top * (1 - fy) + low * fy


def wood(size, dark, light, figure):
    """Maserung läuft entlang u. figure steuert die geflammten Querbänder."""
    h = w = size
    warp = noise(h, w, 4, 3) * 2 + noise(h, w, 9, 6) * 0.7
    v = np.arange(h)[:, None] / h
    u = np.arange(w)[None, :] / w
    grain = 0.5 + 0.5 * np.sin(2 * np.pi * (v * 11 + warp * 1.3))
    fibre = noise(h, w, size // 3, 10) * 0.6 + noise(h, w, size // 2, 24) * 0.4
    flame = 0.5 + 0.5 * np.sin(2 * np.pi * (u * 13 + warp * 0.8 + v * 2))
    patch = noise(h, w, 4, 5)
    t = 0.16 * grain + 0.42 * fibre + figure * (flame - 0.5) * patch + 0.34 * noise(h, w, 5, 3) + 0.06
    t = np.clip(t, 0, 1)[..., None]
    pores = (noise(h, w, size // 2, 40) > 0.86)[..., None] * 0.06
    return np.array(dark) * (1 - t) + np.array(light) * t - pores


def leather(w, h, width, depth):
    """Leder mit umlaufender Goldprägung, passgenau für die Einlage."""
    base = np.array([0.36, 0.045, 0.085])
    mottled = noise(h, w, 5, 9) * 0.5 + noise(h, w, 14, 26) * 0.3
    pebble = noise(h, w, h // 4, w // 4) * 0.2
    img = base * (0.62 + 0.75 * (mottled + pebble))[..., None]
    x = (np.arange(w) + 0.5) / w * width
    y = (np.arange(h) + 0.5) / h * depth
    ex = np.minimum(x, width - x)[None, :]
    ey = np.minimum(y, depth - y)[:, None]
    edge = np.minimum(ex, ey)
    along = np.where(ex < ey, y[:, None], x[None, :])
    worn = 0.55 + 0.45 * noise(h, w, 20, 40)
    gold = (np.abs(edge - 0.018) < 0.0013) | (np.abs(edge - 0.043) < 0.0013)
    wave = 0.0305 + 0.006 * np.sin(along / 0.024 * 2 * np.pi)
    gold |= np.abs(edge - wave) < 0.0016
    gold |= ((along % 0.024) - 0.012) ** 2 + (edge - 0.0305) ** 2 < 0.0022**2
    k = (gold * worn)[..., None]
    img = img * (1 - k) + np.array([0.86, 0.64, 0.27]) * k
    img[edge < 0.004] *= 0.5
    return img


parts = {}


def add(bm, mat, bevel=0.0, segments=2):
    mesh = bpy.data.meshes.new(mat.name)
    bm.normal_update()
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(mat.name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    mesh.materials.append(mat)
    if bevel:
        mod = obj.modifiers.new("Bevel", "BEVEL")
        mod.width, mod.segments = bevel, segments
        mod.limit_method, mod.angle_limit = "ANGLE", math.radians(35)
        bpy.context.view_layer.objects.active = obj
        bpy.ops.object.modifier_apply(modifier=mod.name)
    parts.setdefault(mat.name, []).append(obj)
    return obj


def uv_box(obj, scale, along="x", offset=None):
    """Quaderprojektion. along ist die Achse, der die Maserung (u) folgt."""
    mesh = obj.data
    layer = mesh.uv_layers.new(name="UVMap") if not mesh.uv_layers else mesh.uv_layers[0]
    ox, oy = offset if offset is not None else rng.random(2)
    a = "xyz".index(along)
    for poly in mesh.polygons:
        n = [abs(c) for c in poly.normal]
        axis = n.index(max(n))
        rest = [i for i in range(3) if i != axis]
        u, v = (a, rest[0] if rest[1] == a else rest[1]) if a in rest else rest
        for li in poly.loop_indices:
            co = mesh.vertices[mesh.loops[li].vertex_index].co
            layer.data[li].uv = (co[u] / scale + ox, co[v] / scale + oy)


def cube(x0, x1, y0, y1, z0, z1, mat, bevel=0.003, along="x", scale=0.55, segments=2):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1)
    for v in bm.verts:
        v.co = ((x0 + x1) / 2 + v.co.x * (x1 - x0), (y0 + y1) / 2 + v.co.y * (y1 - y0),
                (z0 + z1) / 2 + v.co.z * (z1 - z0))
    obj = add(bm, mat, bevel, segments)
    uv_box(obj, scale, along)
    return obj


def rounded(x0, x1, y0, y1, r, n=6):
    pts = []
    for cx, cy, start in ((x1 - r, y1 - r, 0), (x0 + r, y1 - r, 90),
                          (x0 + r, y0 + r, 180), (x1 - r, y0 + r, 270)):
        for i in range(n + 1):
            a = math.radians(start + 90 * i / n)
            pts.append((cx + r * math.cos(a), cy + r * math.sin(a)))
    return pts


def breakfront(o):
    """Umriss der Platte mit vorspringenden Seitenteilen, um o nach außen versetzt."""
    x, y, r, k, step = W / 2 - 0.022 + o, D / 2 - 0.022 + o, 0.035, 0.30, 0.03
    pts = rounded(-x, x, -y, y, r)
    front = []
    for s in (-1, 1):
        seg = [(s * (k + 0.028 - o), -y), (s * (k + 0.012 - o), -y + 0.008),
               (s * (k - o), -y + step)]
        front.append(seg)
    # Vorderkante zwischen linker und rechter vorderer Ecke einfügen
    cut = len(pts) * 3 // 4
    return pts[:cut] + front[0] + front[1][::-1] + pts[cut:]


def loft(outline, profile, mat, scale=0.55, along="x"):
    """outline(o) liefert den Umriss, profile ist eine Liste aus (Versatz, z)."""
    bm = bmesh.new()
    rings = [[bm.verts.new((x, y, z)) for x, y in outline(o)] for o, z in profile]
    count = len(rings[0])
    for a, b in zip(rings, rings[1:]):
        for i in range(count):
            j = (i + 1) % count
            bm.faces.new((a[i], a[j], b[j], b[i]))
    bm.faces.new(rings[-1])
    bm.faces.new(rings[0][::-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    obj = add(bm, mat)
    uv_box(obj, scale, along)
    return obj


def lathe(profile, x, y, z, mat, n=20):
    """Rotationskörper, Achse nach -Y. profile: (Radius, Abstand)."""
    bm = bmesh.new()
    rings = []
    for r, d in profile:
        rings.append([bm.verts.new((x + r * math.cos(2 * math.pi * i / n), y - d,
                                    z + r * math.sin(2 * math.pi * i / n))) for i in range(n)])
    for a, b in zip(rings, rings[1:]):
        for i in range(n):
            bm.faces.new((a[i], a[(i + 1) % n], b[(i + 1) % n], b[i]))
    bm.faces.new(rings[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    obj = add(bm, mat)
    uv_box(obj, 0.1)
    return obj


reset()
frame = material("Holz", roughness=0.32,
                 tex=image("holz", wood(1024, (0.36, 0.15, 0.045), (0.74, 0.40, 0.15), 0.08)))
veneer = material("Furnier", roughness=0.27,
                  tex=image("furnier", wood(1024, (0.46, 0.22, 0.065), (0.86, 0.56, 0.25), 0.42)))
knob = material("Knauf", roughness=0.25,
                tex=image("knauf", wood(128, (0.22, 0.07, 0.025), (0.46, 0.19, 0.07), 0.1)))
brass = material("Messing", (0.72, 0.47, 0.16), roughness=0.3, metallic=1.0)
shadow = material("Fuge", (0.018, 0.008, 0.004), roughness=0.9)

LW, LD = 1.56, 0.70
inlay = material("Leder", roughness=0.48, tex=image("leder", leather(2048, 920, LW, LD)))

# Platte mit profilierter Kante. Die Oberseite liegt bei H, das Leder bündig darin.
loft(breakfront, [(-0.012, H - 0.046), (0.0, H - 0.042), (0.004, H - 0.036), (0.006, H - 0.032),
                  (0.014, H - 0.028), (0.020, H - 0.021), (0.022, H - 0.014), (0.020, H - 0.007),
                  (0.014, H - 0.002), (0.006, H - 0.0006)], frame)
bm = bmesh.new()
ly = 0.02
corners = [(-LW / 2, ly - LD / 2), (LW / 2, ly - LD / 2), (LW / 2, ly + LD / 2), (-LW / 2, ly + LD / 2)]
face = bm.faces.new([bm.verts.new((x, y, H)) for x, y in corners])
layer = bm.loops.layers.uv.new("UVMap")
for loop, uv in zip(face.loops, ((0, 0), (1, 0), (1, 1), (0, 1))):
    loop[layer].uv = uv
add(bm, inlay)

# Zarge mit drei Schubladen
FY, BY = -D / 2 + 0.045, D / 2 - 0.045
PX0, PX1 = 0.355, W / 2 - 0.045
Z_FRIEZE, Z_TOP = H - 0.175, H - 0.046
cube(-PX1, PX1, FY + 0.03, BY, Z_FRIEZE, Z_TOP, frame)
for s in (-1, 1):
    x0, x1 = sorted((s * PX0, s * PX1))
    cube(x0, x1, FY, FY + 0.04, Z_FRIEZE, Z_TOP, frame)
# Zierleiste unter der Zarge
for x0, x1, y in ((-PX1, -PX0, FY), (PX0, PX1, FY), (-PX0, PX0, FY + 0.03)):
    cube(x0 - 0.008, x1 + 0.008, y - 0.009, y + 0.03, Z_FRIEZE - 0.012, Z_FRIEZE + 0.004, frame, 0.004, segments=3)
for s in (-1, 1):
    x0, x1 = sorted((s * (PX1 - 0.02), s * (PX1 + 0.009)))
    cube(x0, x1, FY - 0.009, BY + 0.009, Z_FRIEZE - 0.012, Z_FRIEZE + 0.004, frame, 0.004, along="y", segments=3)


def drawer(x0, x1, z0, z1, y, lock=False):
    cube(x0, x1, y - 0.0012, y + 0.01, z0, z1, shadow, 0)
    m = 0.0035
    cube(x0 + m, x1 - m, y - 0.009, y + 0.01, z0 + m, z1 - m, veneer, 0.0025, scale=0.42)
    # Halbrunde Leiste rund um die Front
    b, t = 0.007, y - 0.0135
    for a0, a1, c0, c1, along in ((x0 + m, x1 - m, z0 + m, z0 + m + b, "x"),
                                  (x0 + m, x1 - m, z1 - m - b, z1 - m, "x"),
                                  (x0 + m, x0 + m + b, z0 + m, z1 - m, "z"),
                                  (x1 - m - b, x1 - m, z0 + m, z1 - m, "z")):
        cube(a0, a1, t, y, c0, c1, frame, 0.003, along=along, segments=3)
    zc = (z0 + z1) / 2
    inset = (x1 - x0) * 0.22
    for kx in (x0 + inset, x1 - inset):
        lathe([(0.019, 0), (0.019, 0.003), (0.015, 0.005), (0.009, 0.007), (0.0085, 0.013),
               (0.012, 0.017), (0.0175, 0.021), (0.0195, 0.026), (0.0185, 0.031), (0.014, 0.0345),
               (0.007, 0.036)], kx, y - 0.009, zc, knob)
    if lock:
        xc = (x0 + x1) / 2
        lathe([(0.0085, 0), (0.0085, 0.0016), (0.007, 0.0024)], xc, y - 0.009, zc + 0.014, brass, 18)
        lathe([(0.0026, 0), (0.0026, 0.0004)], xc, y - 0.0114, zc + 0.0155, shadow, 10)
        cube(xc - 0.0012, xc + 0.0012, y - 0.0118, y - 0.011, zc + 0.0085, zc + 0.0155, shadow, 0)


G = 0.02
drawer(-PX1 + G, -PX0 - G, Z_FRIEZE + 0.012, Z_TOP - 0.01, FY, True)
drawer(PX0 + G, PX1 - G, Z_FRIEZE + 0.012, Z_TOP - 0.01, FY, True)
drawer(-PX0 + 0.012, PX0 - 0.012, Z_FRIEZE + 0.012, Z_TOP - 0.01, FY + 0.03, True)

# Zwei Unterschränke mit je drei Schubladen, Sockel und Seitenfüllungen
Z0, Z1 = 0.085, Z_FRIEZE - 0.012
for s in (-1, 1):
    x0, x1 = sorted((s * PX0, s * PX1))
    cube(x0, x1, FY, BY, Z0 - 0.01, Z1, frame, 0.006, along="z", segments=3)
    heights = [0.148, 0.160, 0.172]
    gap = (Z1 - Z0 - sum(heights)) / 4
    z = Z1
    for h in heights:
        z -= gap
        drawer(x0 + G, x1 - G, z - h, z, FY)
        z -= h
    outer = s * PX1
    for side, sign in ((outer, s), (s * PX0, -s)):
        a, b = sorted((side, side + sign * 0.006))
        fy0, fy1, fz0, fz1, w = FY + 0.06, BY - 0.06, Z0 + 0.05, Z1 - 0.045, 0.014
        cube(a, b, fy0, fy1, fz0, fz0 + w, frame, 0.003, along="y")
        cube(a, b, fy0, fy1, fz1 - w, fz1, frame, 0.003, along="y")
        cube(a, b, fy0, fy0 + w, fz0, fz1, frame, 0.003, along="z")
        cube(a, b, fy1 - w, fy1, fz0, fz1, frame, 0.003, along="z")
        a, b = sorted((side, side + sign * 0.0015))
        cube(a, b, fy0 + w, fy1 - w, fz0 + w, fz1 - w, veneer, 0, along="z", scale=0.5)

    def plinth(o, x0=x0, x1=x1):
        return rounded(x0 - o, x1 + o, FY - o, BY + o, 0.03)

    loft(plinth, [(0.018, 0.0), (0.020, 0.004), (0.020, 0.062), (0.017, 0.069), (0.011, 0.073),
                  (0.009, 0.079), (0.003, 0.084), (-0.004, 0.086)], frame)

# Je Material ein Objekt, damit wenige Draw Calls entstehen
for name, objs in parts.items():
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.join()
    joined = bpy.context.view_layer.objects.active
    joined.name = f"Desk_{name}"
    bpy.ops.object.shade_smooth_by_angle(angle=math.radians(38))

export("desk", export_image_format="JPEG", export_image_quality=82)
for o in bpy.context.scene.objects:
    zs = [(o.matrix_world @ v.co) for v in o.data.vertices]
    print("BOUNDS", o.name, [round(f(c[i] for c in zs), 3) for i in range(3) for f in (min, max)])

if "--" in sys.argv:
    out = sys.argv[sys.argv.index("--") + 1]
    preview(f"{out}/desk_front.png", (0.45, -2.5, 1.65), (0, 0, 0.42), 36)
    preview(f"{out}/desk_close.png", (-1.05, -1.15, 1.1), (-0.5, -0.35, 0.62), 36)
