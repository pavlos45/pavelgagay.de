"""Baukasten für people.py: Körper, Köpfe, Haare, Stoffe und Kleidung als Gitter mit gemalter Textur.

Die Figuren blicken nach +Y, rechts ist +X. Jedes Teil besteht aus Querschnittsringen. Seine
Textur wird in Raumkoordinaten gemalt: paint(p) bekommt für jeden Pixel den Punkt der Oberfläche.
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *  # noqa: E402,F403
import bmesh  # noqa: E402

ATLAS = 1024
SKIN, TOP, LEGS, HAIR, GEAR = range(5)  # Zonen, die die Webseite getrennt umfärben kann

# Gelenke bei Größe 1, passend zu REST in src/ragdoll.js: Name, Elternteil, Anfang, Ende
SIDES = (("L", -1), ("R", 1))
BONES = [
    ("hips", None, (0, 0, 0.9), (0, 0, 1.02)),
    ("chest", "hips", (0, 0, 1.06), (0, 0, 1.4)),
    ("head", "chest", (0, -0.01, 1.5), (0, -0.01, 1.78)),
]
for _s, _x in SIDES:
    BONES += [
        (f"arm{_s}", "chest", (_x * 0.2, 0, 1.4), (_x * 0.238, -0.012, 1.115)),
        (f"fore{_s}", f"arm{_s}", (_x * 0.238, -0.012, 1.115), (_x * 0.255, 0.012, 0.86)),
        (f"hand{_s}", f"fore{_s}", (_x * 0.255, 0.012, 0.86), (_x * 0.255, 0.02, 0.7)),
        (f"leg{_s}", "hips", (_x * 0.095, 0, 0.88), (_x * 0.1, 0.008, 0.47)),
        (f"shin{_s}", f"leg{_s}", (_x * 0.1, 0.008, 0.47), (_x * 0.1, -0.012, 0.09)),
        (f"foot{_s}", f"shin{_s}", (_x * 0.1, -0.012, 0.09), (_x * 0.105, 0.12, 0.03)),
    ]

# --- Rechnen -----------------------------------------------------------------


def smooth(a, b, x):
    t = np.clip((np.asarray(x, dtype=float) - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def bump(x, center, width):
    return np.exp(-(((x - center) / width) ** 2))


def noise(p, scale, seed=0):
    """Weiches Rauschen 0..1 im Raum, dadurch ohne Naht. scale: Zellen je Meter (Zahl oder xyz)."""
    q = p * np.asarray(scale, dtype=float) + seed * 17.31 + 100
    i = np.floor(q).astype(np.int64)
    f = q - i
    f = f * f * (3 - 2 * f)
    total = 0
    for dx in (0, 1):
        for dy in (0, 1):
            for dz in (0, 1):
                h = ((i[..., 0] + dx) * 73856093) ^ ((i[..., 1] + dy) * 19349663) ^ ((i[..., 2] + dz) * 83492791)
                h = ((h ^ (h >> 13)) * 1274126177) & 0x7FFFFFFF
                w = ((f[..., 0] if dx else 1 - f[..., 0]) * (f[..., 1] if dy else 1 - f[..., 1])
                     * (f[..., 2] if dz else 1 - f[..., 2]))
                total = total + w * ((h % 9973) / 9972)
    return total


def fbm(p, scale, seed=0, octaves=3):
    scale = np.asarray(scale, dtype=float)
    return sum(noise(p, scale * 2 ** o, seed + o) / 2 ** o for o in range(octaves)) / (2 - 2 ** (1 - octaves))


def rgb(code):
    return np.array([int(code[i:i + 2], 16) / 255 for i in (0, 2, 4)])


def over(base, color, mask):
    """Farbe mit Deckkraft 0..1 auftragen."""
    return base + (np.asarray(color) - base) * np.clip(mask, 0, 1)[..., None]


def line(d, width, soft=0.0012):
    """Deckkraft einer Linie, d ist der Abstand in Metern."""
    return 1 - smooth(width / 2, width / 2 + soft, np.abs(d))


def folds(p, c, size, seed, depth=1.0, gloss=0.0):
    """Gemalte Stofffalten: Licht von oben auf ein Höhenfeld. size: Falten je Meter (xyz)."""
    def height(q):
        bend = q + 0.03 * (noise(q, 9, seed + 1)[..., None] - 0.5) * (1, 1, 2)
        return 1 - np.abs(2 * fbm(bend, size, seed, 2) - 1) ** 1.3
    light = (height(p) - height(p + np.array((0.003, 0.0, 0.007)))) * 5.5 * depth
    c = c * (0.80 + 0.22 * fbm(p, (9, 9, 6), seed + 4, 2))[..., None]
    c = over(c, c * 0.40, 0.75 * smooth(0.02, 0.85, -light))
    c = over(c, np.minimum(c * 1.35 + 0.03, 1), 0.55 * smooth(0.05, 0.9, light))
    return over(c, np.minimum(c * 1.5 + 0.16, 1), gloss * smooth(0.45, 1.05, light))


def segment(p, a, b):
    """Abstand zur Strecke a-b und Lage darauf 0..1."""
    a, b = np.asarray(a, dtype=float), np.asarray(b, dtype=float)
    t = np.clip(((p - a) @ (b - a)) / ((b - a) @ (b - a)), 0, 1)
    return np.linalg.norm(p - a - t[..., None] * (b - a), axis=-1), t


# --- Teile -------------------------------------------------------------------


class Part:
    """grid: (Ringe, Punkte, 3). Bei geschlossenen Ringen ist der letzte Punkt gleich dem ersten.
    size: Pixel (breit, hoch) im Atlas. weights(p) liefert {Knochen: Gewicht}."""

    source = None

    def __init__(self, name, grid, size, paint, weights, zone, closed=True, keep=None):
        self.name, self.grid, self.size = name, np.asarray(grid, dtype=float), size
        self.paint, self.weights, self.zone = paint, weights, zone
        self.closed, self.keep = closed, keep

    def mirrored(self, name, weights):
        """Gegenstück auf der anderen Körperseite, teilt sich den Platz im Atlas."""
        twin = Part(name, self.grid[:, ::-1] * (-1, 1, 1), self.size, self.paint, weights,
                    self.zone, self.closed, None if self.keep is None else self.keep[:, ::-1])
        twin.source = self
        return twin

    def outward(self):
        """Zeigen die Flächen in Gitterreihenfolge nach außen? Bei Kragen zählt die Außenseite."""
        g = self.grid if self.closed else self.grid[:3]
        n = np.cross(g[:-1, 1:] - g[:-1, :-1], g[1:, :-1] - g[:-1, :-1])
        out = g[:-1, :-1] - (g[:-1, :-1].mean(axis=1, keepdims=True) if self.closed else (0, -0.016, 1.49))
        return (n * out).sum() > 0

    def pixels(self):
        """Punkt auf der Oberfläche für jeden Pixel."""
        w, h = self.size
        rows, cols = self.grid.shape[:2]
        v = np.linspace(0, rows - 1, h)
        u = np.linspace(0, cols - 1, w)
        i, j = np.minimum(v.astype(int), rows - 2), np.minimum(u.astype(int), cols - 2)
        fv, fu = (v - i)[:, None, None], (u - j)[None, :, None]
        g = self.grid
        return ((g[i][:, j] * (1 - fu) + g[i][:, j + 1] * fu) * (1 - fv)
                + (g[i + 1][:, j] * (1 - fu) + g[i + 1][:, j + 1] * fu) * fv)


def ring(center, rx, ry, n=2.0, count=14, axis=(0, 0, 1), start=-90):
    """Superellipse quer zu axis. start=-90: Naht hinten."""
    a = np.radians(start + np.linspace(0, 360, count + 1))
    c, s = np.cos(a), np.sin(a)
    x = np.sign(c) * np.abs(c) ** (2 / n) * rx
    y = np.sign(s) * np.abs(s) ** (2 / n) * ry
    z = Vector(axis).normalized()
    side = Vector((0, 1, 0)) if abs(z.x) > 0.8 else Vector((1, 0, 0))
    side = (side - z * side.dot(z)).normalized()
    ahead = z.cross(side)
    return np.asarray(center) + x[:, None] * np.array(side) + y[:, None] * np.array(ahead)


def tube(rows, count=12, axis=None):
    """rows: (Mitte, rx, ry[, n]). Ohne axis folgen die Ringe der Linie der Mitten."""
    centers = [Vector(r[0]) for r in rows]
    grid = []
    for i, r in enumerate(rows):
        along = axis or (centers[min(i + 1, len(rows) - 1)] - centers[max(i - 1, 0)])
        grid.append(ring(r[0], r[1], r[2], r[3] if len(r) > 3 else 2.0, count, along))
    return np.array(grid)


def crumple(grid, amount, scale, seed, mask=1.0):
    """Falten: Punkte quer zur Ringmitte verschieben."""
    out = grid - grid[:, :-1].mean(axis=1, keepdims=True)
    out /= np.linalg.norm(out, axis=-1, keepdims=True) + 1e-9
    push = (fbm(grid, scale, seed, 2) - 0.5) * 2 * amount * mask
    return grid + out * np.asarray(push)[..., None]


def blend(p, axis, *stops):
    """Gewichte entlang einer Achse, von oben: (Knochen, Grenze, halbe Breite), ..., letzter Knochen."""
    value, rest, out = p[..., axis], 1.0, {}
    for bone, at, half in stops[:-1]:
        t = smooth(at - half, at + half, value)
        out[bone] = out.get(bone, 0) + rest * t
        rest = rest * (1 - t)
    out[stops[-1]] = out.get(stops[-1], 0) + rest
    return out


def arm_weights(s):
    return lambda p: blend(p, 2, (f"arm{s}", 1.115, 0.05), (f"fore{s}", 0.86, 0.02), f"hand{s}")


def leg_weights(s):
    return lambda p: blend(p, 2, ("hips", 0.86, 0.06), (f"leg{s}", 0.47, 0.06),
                           (f"shin{s}", 0.09, 0.025), f"foot{s}")


def torso_weights(p):
    return blend(p, 2, ("head", 1.56, 0.06), ("chest", 1.05, 0.09), "hips")


def only(bone):
    return lambda p: {bone: np.ones(p.shape[:-1])}


# --- Kopf --------------------------------------------------------------------

HEAD = np.array((0, 0.0, 1.527))  # Kinnunterkante, y ist die Kopfmitte
# Winkel von der Gesichtsmitte aus, vorn dicht, hinten grob
ANGLES = np.array([0, 4.5, 9.5, 15, 21, 28, 36, 46, 58, 73, 90, 110, 132, 156, 180.0])
# vorn y, z | hinten y, z | halbe Breite
PROFILE = np.array([
    (0.036, 0.022, -0.020, 0.030, 0.022),
    (0.066, 0.006, -0.050, 0.044, 0.045),
    (0.085, 0.006, -0.060, 0.050, 0.054),
    (0.093, 0.016, -0.066, 0.055, 0.059),
    (0.094, 0.028, -0.071, 0.061, 0.063),
    (0.089, 0.040, -0.075, 0.067, 0.066),
    (0.092, 0.049, -0.079, 0.073, 0.068),
    (0.088, 0.057, -0.083, 0.079, 0.069),
    (0.094, 0.065, -0.086, 0.085, 0.070),
    (0.091, 0.075, -0.089, 0.092, 0.072),
    (0.090, 0.084, -0.092, 0.099, 0.074),
    (0.089, 0.090, -0.094, 0.105, 0.075),
    (0.088, 0.098, -0.096, 0.111, 0.076),
    (0.087, 0.108, -0.098, 0.118, 0.077),
    (0.085, 0.119, -0.100, 0.126, 0.077),
    (0.083, 0.128, -0.101, 0.133, 0.077),
    (0.083, 0.136, -0.101, 0.140, 0.077),
    (0.087, 0.145, -0.101, 0.148, 0.077),
    (0.092, 0.154, -0.100, 0.157, 0.077),
    (0.093, 0.170, -0.099, 0.172, 0.077),
    (0.090, 0.190, -0.094, 0.192, 0.075),
    (0.080, 0.212, -0.084, 0.214, 0.069),
    (0.060, 0.232, -0.066, 0.234, 0.056),
    (0.030, 0.246, -0.040, 0.247, 0.034),
    (-0.004, 0.251, -0.006, 0.251, 0.001),
])


def stretch(z, f):
    """Streckt den Kopf oberhalb der Nase."""
    return np.where(z > 0.1, 0.1 + (z - 0.1) * f["tall"], z)


def unstretch(z, f):
    return np.where(z > 0.1, 0.1 + (z - 0.1) / f["tall"], z)


def head_grid(f):
    """Kopf in eigenen Koordinaten. f: Maße der Person, siehe FACE."""
    a = np.radians(np.concatenate([-ANGLES[::-1], ANGLES[1:]]))
    c, s = np.cos(a), np.sin(a)
    yf, zf, yb, zb, w = PROFILE.T[..., None]
    low = 1 - smooth(0.03, 0.12, zf)
    w = w * (1 + (f["jaw"] - 1) * low) * f["wide"]
    n = 2.25
    front = np.sign(c) * np.abs(c) ** (2 / n)
    x = np.sign(s) * np.abs(s) ** (2 / n) * w
    y = (yf + yb) / 2 + (yf - yb) / 2 * front
    z = (zf + zb) / 2 + (zf - zb) / 2 * front
    face = smooth(0.1, 0.75, c)
    ax = np.abs(x)

    push = np.zeros_like(x)
    # Nase: Rücken von der Wurzel zur Spitze, darunter Flügel
    along = np.clip((0.146 - z) / (0.146 - 0.096), 0, 1)
    ridge = (0.005 + f["nose"] * along ** f["hook"]) * smooth(0.0835, 0.0935, z) * (1 - smooth(0.140, 0.156, z))
    push += ridge * bump(x, 0, 0.0085 + 0.0065 * along * f["nosewide"])
    push += 0.16 * f["nose"] * bump(x, 0, 0.0125 * f["nosewide"]) * bump(z, 0.1, 0.0075)
    push += 0.010 * bump(ax, 0.0155 * f["nosewide"], 0.0065) * bump(z, 0.093, 0.0065)
    # Augenhöhlen, darin der Augapfel, darüber der Brauenwulst
    push -= 0.0125 * bump(ax, 0.030, 0.0155) * bump(z, 0.131, 0.0115)
    push += 0.0075 * bump(ax, 0.031, 0.0105) * bump(z, 0.1305, 0.0065)
    push += f["brow"] * bump(ax, 0.027, 0.021) * bump(z, 0.1475, 0.0075)
    push += f["cheek"] * bump(ax, 0.049, 0.016) * bump(z, 0.108, 0.014)
    push -= f["hollow"] * bump(ax, 0.052, 0.014) * bump(z, 0.068, 0.018)
    # Lippen und Kinn nur in der Mitte, Mundwinkel eingezogen
    push += f["lips"] * bump(ax, 0, 0.021) * (bump(z, 0.0495, 0.0045) + bump(z, 0.0655, 0.0045))
    push -= 0.006 * bump(ax, 0.030, 0.008) * bump(z, 0.056, 0.009)
    push += f["chin"] * bump(ax, 0, 0.022) * bump(z, 0.022, 0.014)
    y = y + push * face
    z = z - f["droop"] * bump(ax, 0.028, 0.012) * bump(z, 0.057, 0.008) * face
    return np.stack([x, y, stretch(z, f)], axis=-1)


def normals(grid):
    """Nach außen zeigende Normalen eines geschlossenen Gitters."""
    dv = np.gradient(grid, axis=0)
    ext = np.concatenate([grid[:, -2:-1], grid, grid[:, 1:2]], axis=1)
    du = (ext[:, 2:] - ext[:, :-2]) / 2
    n = np.cross(du, dv)
    n /= np.linalg.norm(n, axis=-1, keepdims=True) + 1e-12
    return -n if (n * (grid - grid.mean(axis=(0, 1)))).sum() < 0 else n


def paint_face(f, tone):
    tone = rgb(tone)
    red, dark = tone * (1.02, 0.70, 0.64), tone * (0.50, 0.38, 0.36)

    def paint(p):
        q = p - HEAD
        x, y, z = q[..., 0], q[..., 1], unstretch(q[..., 2], f)
        ax, face = np.abs(x), smooth(-0.02, 0.045, y)
        c = np.broadcast_to(tone, p.shape) * (0.90 + 0.17 * fbm(p, 55, 3))[..., None]
        c = c * (0.955 + 0.09 * noise(p, 420, 5))[..., None]
        c = over(c, red, 0.22 * smooth(0.45, 0.75, fbm(p, 38, 8)))
        c = over(c, red, f["blush"] * bump(ax, 0.047, 0.018) * bump(z, 0.098, 0.017) * face)  # Wangen
        c = over(c, red, 0.55 * bump(x, 0, 0.017) * bump(z, 0.097, 0.012) * smooth(0.09, 0.105, y))  # Nase
        c = over(c, red, 0.35 * smooth(0.068, 0.078, ax) * bump(z, 0.12, 0.03))
        # Bartschatten
        stubble = f["stubble"] * face * (1 - smooth(0.074, 0.092, z + ax * 0.10 - 0.004))
        c = over(c, tone * (0.50, 0.50, 0.55), stubble * (0.65 + 0.5 * noise(p, 700, 2)))
        # Augenhöhlen und Tränensäcke
        c = over(c, dark, 0.62 * bump(ax, 0.030, 0.017) * bump(z, 0.134, 0.0085) * face)
        c = over(c, dark, 0.40 * f["tired"] * bump(ax, 0.0165, 0.006) * bump(z, 0.133, 0.011) * face)
        sag = z - (0.1185 - 0.0035 * np.cos((ax - 0.031) / 0.014 * 1.5))
        c = over(c, dark, 0.55 * f["tired"] * line(sag, 0.0011, 0.0022) * bump(ax, 0.031, 0.013) * face)
        c = over(c, dark, 0.30 * f["tired"] * line(sag + 0.0055, 0.001, 0.003) * bump(ax, 0.033, 0.012) * face)
        # Falten: Nase-Mund, Stirn, Zornesfalte, Krähenfüße
        fold = ax - (0.0195 + (0.092 - z) * 0.46)
        c = over(c, dark, f["age"] * 0.75 * line(fold, 0.0013, 0.0032) * smooth(0.036, 0.05, z)
                 * (1 - smooth(0.086, 0.096, z)) * face)
        for k, at in enumerate((0.166, 0.176, 0.187)):
            wave = z - at - 0.0028 * np.sin(ax * 95 + k) + 0.05 * ax ** 1.4
            c = over(c, dark, f["age"] * 0.46 * line(wave, 0.0009, 0.0020) * (1 - smooth(0.034, 0.052, ax)) * face)
        c = over(c, dark, f["age"] * 0.6 * line(ax - 0.0055, 0.001, 0.0018) * bump(z, 0.150, 0.007) * face)
        for tilt in (-0.5, 0.0, 0.5):
            c = over(c, dark, f["age"] * 0.4 * line(z - 0.130 - tilt * (ax - 0.045), 0.0006, 0.0014)
                     * smooth(0.0475, 0.050, ax) * (1 - smooth(0.056, 0.062, ax)) * face)
        if f["shadow"]:  # Lidschatten
            c = over(c, rgb(f["shadow"]), 0.75 * bump(ax, 0.032, 0.015) * bump(z, 0.1395, 0.0052) * face)
        # Augen: Mandelform, schweres Oberlid, Iris
        ex = (ax - 0.0305) / (0.0145 * f["eye"])
        inside = np.clip(1 - ex ** 2, 0, 1)
        up = 0.1303 + 0.0052 * f["eye"] ** 1.5 * f["lid"] * inside ** 0.6 - 0.0012 * ex
        lo = 0.1298 - 0.0047 * f["eye"] * inside ** 0.8 - 0.0012 * ex
        eye = smooth(-0.0004, 0.0004, up - z) * smooth(-0.0004, 0.0004, z - lo) * (np.abs(ex) < 1) * face
        c = over(c, rgb("d9cdbd"), eye)
        c = over(c, rgb("a8665a"), eye * 0.6 * smooth(0.45, 1.0, np.abs(ex)))
        look = np.hypot(ax - 0.0300, z - 0.1312)
        c = over(c, rgb(f["iris"]), eye * (1 - smooth(0.0046, 0.0052, look)))
        c = over(c, rgb("0d0b0a"), eye * (1 - smooth(0.0021, 0.0026, look)))
        glint = np.hypot(x - np.sign(x) * 0.030 + 0.0018, z - 0.1328)
        c = over(c, rgb("ffffff"), eye * (1 - smooth(0.0007, 0.0012, glint)))
        c = over(c, dark * 0.45, 0.95 * line(z - up, 0.0014, 0.0008) * (np.abs(ex) < 1.05) * face)
        c = over(c, dark, 0.60 * line(z - up - 0.0038, 0.0008, 0.0016) * bump(ex, 0, 1.0) * face)
        c = over(c, red * 0.8, 0.7 * line(z - lo, 0.0009, 0.0010) * (np.abs(ex) < 1) * face)
        if f["lashes"]:
            lash = z - up - 0.0016 - 0.0022 * np.clip(ex, 0, 1.3)
            c = over(c, rgb("16100f"), f["lashes"] * line(lash, 0.0030, 0.0008) * (np.abs(ex - 0.12) < 1.10) * face)
        # Brauen
        arch = 0.1475 + f["browtilt"] * (ax - 0.028) - 7.0 * (ax - 0.032) ** 2
        hairs = 0.55 + 0.6 * noise(p, (900, 200, 300), 4)
        brow = smooth(0.0052, 0.0022, np.abs(z - arch) * (1 + 0.9 * smooth(0.03, 0.05, ax)) / f["browsize"])
        brow = brow * hairs * smooth(0.007, 0.011, ax) * (1 - smooth(0.045, 0.051, ax)) * face
        c = over(c, rgb(f["hair"]) * 0.62, brow)
        # Mund
        mouth = z - (0.0572 - f["droop"] * 1.5 * smooth(0.012, 0.030, ax) + 0.0010 * bump(ax, 0.006, 0.005))
        wide = 1 - smooth(0.0245, 0.0285, ax)
        lip = (smooth(0.0, 0.0015, mouth) * smooth(0.0082, 0.0062, mouth + 0.16 * ax)
               + smooth(0, 0.0015, -mouth) * smooth(0.0095, 0.007, -mouth + 0.16 * ax))
        c = over(c, rgb(f["lipstick"]) if f["lipstick"] else tone * (0.86, 0.52, 0.48), (0.9 if f["lipstick"] else 0.72) * lip * wide * face)
        c = over(c, rgb("2a100d"), 0.92 * line(mouth, 0.0014, 0.0011) * wide * face)
        c = over(c, dark, 0.45 * bump(ax, 0, 0.017) * bump(z, 0.0385, 0.0035) * face)
        # Nasenlöcher und Schatten unter der Nase
        c = over(c, rgb("1d0c0a"), 0.9 * bump(ax, 0.0082 * f["nosewide"], 0.0042) * bump(z, 0.0868, 0.0026) * face)
        c = over(c, dark, 0.38 * bump(ax, 0, 0.019) * bump(z, 0.082, 0.0055) * face)
        c = over(c, dark, 0.5 * bump(ax, 0.0215 * f["nosewide"], 0.0025) * bump(z, 0.094, 0.0065) * face)
        # Kopfhaut unter dem Haar und Schatten unter dem Kinn
        c = over(c, rgb(f["hair"]) * 0.8, 0.8 * smooth(0.0, 0.02, f["hairline"](x, y, z)))
        return c * (0.72 + 0.28 * smooth(-0.004, 0.03, z + (y < 0.03) * 0.02))[..., None]
    return paint


def ears(tone):
    tone = rgb(tone)
    grid = []
    for t in np.linspace(0, 1, 6):
        big = 0.88 * (0.7 + 0.42 * smooth(0, 0.7, t)) * (0.55 if t == 1 else 1)
        a = np.radians(np.linspace(-90, 270, 11))
        lobe = 1 - 0.28 * smooth(0, -1, np.sin(a))
        grid.append(np.stack([np.full(11, 0.0755 + 0.018 * t),
                              -0.010 - 0.010 * t + np.cos(a) * 0.0165 * big * lobe,
                              0.119 + 0.004 * t + np.sin(a) * 0.031 * big], axis=-1))
    grid.append(np.repeat(grid[-1].mean(axis=0, keepdims=True) - (0.008, 0, 0), 11, axis=0))

    def paint(p):
        q = p - HEAD
        c = tone * (0.94 + 0.12 * fbm(p, 90, 6))[..., None]
        d = np.hypot((q[..., 1] + 0.018) / 0.6, q[..., 2] - 0.122)
        c = over(c, tone * (1.0, 0.62, 0.55), 0.5 * smooth(0.012, 0.03, d))
        return over(c, tone * (0.42, 0.28, 0.25), 0.85 * (1 - smooth(0.006, 0.019, d)) * smooth(0.085, 0.089, q[..., 0]))
    right = Part("earR", np.array(grid) + HEAD, (72, 72), paint, only("head"), SKIN)
    return [right, right.mirrored("earL", only("head"))]


# --- Haare -------------------------------------------------------------------


def paint_hair(color, streak=(150, 150, 14), light=1.0, crown=None):
    """crown: Wirbel, von dem die Strähnen ausgehen. Ohne ihn fallen sie senkrecht."""
    color = rgb(color)

    def paint(p):
        if crown is not None:
            q = p - np.asarray(crown)
            flat = np.hypot(q[..., 0], q[..., 1]) + 1e-6
            p = np.stack([q[..., 0] / flat * 0.085, q[..., 1] / flat * 0.085, np.arctan2(q[..., 2], flat) * 0.1], axis=-1)
        locks = fbm(p, streak, 11, 2)
        fine = noise(p, (streak[0] * 5, streak[1] * 5, streak[2] * 1.6), 12)
        c = color * (0.52 + 0.72 * smooth(0.12, 0.88, locks) * light)[..., None] * (0.88 + 0.24 * fine)[..., None]
        return over(c, np.minimum(color * 1.4 + 0.05, 1), 0.45 * smooth(0.62, 0.86, locks) * (0.5 + fine * 0.5))
    return paint


def paint_curls(color, size=1.0):
    """Dauerwelle: geschlängelte Strähnen statt glatter."""
    color = rgb(color)

    def paint(p):
        # Strähnen laufen vom Wirbel nach unten und kringeln sich dabei
        q = p - (HEAD + (0, -0.02, 0.17))
        turn = np.arctan2(q[..., 0], q[..., 1]) * 0.1
        warp = fbm(p, 40 / size, 13, 2)
        fall = q[..., 2] - np.hypot(q[..., 0], q[..., 1]) * smooth(0.0, 0.05, q[..., 2])
        wave = np.sin(turn * 430 / size + 2.1 * np.sin(fall * 250 / size + 9 * warp) + 6 * warp)
        tuft = fbm(p, 50 / size, 15, 2)
        c = color * (0.62 + 0.30 * smooth(-0.9, 0.5, wave) + 0.28 * smooth(0.25, 0.75, tuft))[..., None]
        c = c * (0.90 + 0.2 * noise(p, 520, 16))[..., None]
        return over(c, np.minimum(color * 1.4 + 0.08, 1), 0.40 * smooth(0.1, 1.0, wave) * smooth(0.35, 0.7, tuft))
    return paint


def shell(name, f, base, thick, size, paint, fringe=0.0, zone=HAIR):
    """Schale auf dem Kopf: Haare, Bärte, Mützen. thick(x, y, z) in Metern, negativ heißt unter
    der Haut. fringe: wie weit die vordere Kante in Strähnen herunterhängt."""
    x, y, z = np.moveaxis(base, -1, 0)
    h = thick(x, y, unstretch(z, f))
    grid = base + normals(base) * h[..., None] + HEAD
    if fringe:
        edge = bump(f["hairline"](x, y, unstretch(z, f)), 0.004, 0.012) * smooth(0.0, 0.05, y)
        grid[..., 2] -= edge * fringe * (noise(base * (1, 0, 0), (70, 1, 1), 5) - 0.25)
    solid = h > -0.0035
    keep = solid[:-1, :-1] | solid[1:, :-1] | solid[:-1, 1:] | solid[1:, 1:]
    return Part(name, grid, size, paint, only("head"), zone, keep=keep)


def hair_cap(f, base, thick, size=(300, 190), fringe=0.026, paint=None, **kw):
    paint = paint or paint_hair(f["hair"], crown=HEAD + (0, -0.03, 0.12), **kw)
    return shell("hair", f, base, thick, size, paint, fringe)


# --- Körper ------------------------------------------------------------------


def neck(tone, slim=1.0):
    tone = rgb(tone)
    grid = tube([((0, -0.022, 1.43), 0.068, 0.066), ((0, -0.017, 1.485), 0.058, 0.060),
                 ((0, -0.010, 1.535), 0.055, 0.059), ((0, -0.004, 1.575), 0.054, 0.058),
                 ((0, 0.0, 1.60), 0.050, 0.055)], 12, axis=(0, 0, 1))
    grid[..., :2] *= slim

    def paint(p):
        x, y, z = np.moveaxis(p, -1, 0)
        dark = tone * (0.5, 0.38, 0.36)
        c = tone * (0.86 + 0.2 * fbm(p, 50, 21))[..., None]
        c = over(c, dark, 0.35 * line(np.abs(x) - 0.012 - (z - 1.46) * 0.32, 0.003, 0.006) * (y > 0))
        return over(c, dark, 0.5 * smooth(1.52, 1.56, z) * smooth(0, 0.05, y))
    return Part("neck", grid, (120, 72), paint, torso_weights, SKIN)


def hands(tone, slim=1.0, nails=None):
    """Fausthandschuh-Hand: zusammengefasste Finger, eigener Daumen."""
    tone = rgb(tone)
    at = np.array((0.256, 0.014, 0.0))
    top = at + (0, 0, 0.87)
    palm = tube([(at + (0, 0, 0.885), 0.024, 0.029), (at + (0, 0.001, 0.855), 0.023, 0.032),
                 (at + (0.001, 0.005, 0.825), 0.024, 0.043, 2.5), (at + (0.002, 0.008, 0.790), 0.024, 0.049, 2.7),
                 (at + (0.001, 0.008, 0.762), 0.025, 0.047, 2.8), (at + (-0.005, 0.006, 0.735), 0.024, 0.043, 2.8),
                 (at + (-0.016, 0.004, 0.713), 0.021, 0.039, 2.8), (at + (-0.027, 0.003, 0.708), 0.013, 0.034, 2.6),
                 (at + (-0.030, 0.003, 0.716), 0.002, 0.004)], 14, axis=(0, 0, 1))
    thumb = tube([(at + (-0.004, 0.030, 0.832), 0.014, 0.016), (at + (-0.008, 0.050, 0.806), 0.015, 0.016),
                  (at + (-0.013, 0.057, 0.778), 0.013, 0.014), (at + (-0.018, 0.054, 0.752), 0.011, 0.012),
                  (at + (-0.021, 0.050, 0.742), 0.002, 0.002)], 8)

    palm, thumb = (top + (g - top) * slim for g in (palm, thumb))

    def paint(p):
        q = (p - top) / slim + top - at
        c = tone * (0.86 + 0.22 * fbm(p, 60, 31))[..., None]
        red, dark = tone * (1.0, 0.66, 0.58), tone * (0.45, 0.32, 0.29)
        knuckles = sum(bump(q[..., 1], -0.026 + k * 0.021, 0.007) for k in range(4)) * bump(q[..., 2], 0.768, 0.008)
        gaps = sum(line(q[..., 1] + 0.0155 - k * 0.021, 0.0016, 0.0026) for k in range(3))
        c = over(c, red, 0.55 * knuckles)
        c = over(c, dark, 0.85 * gaps * (1 - smooth(0.752, 0.772, q[..., 2])))
        if nails:
            tips = sum(bump(q[..., 1], -0.026 + k * 0.021, 0.0065) for k in range(4))
            c = over(c, rgb(nails), 0.9 * smooth(0.35, 0.6, tips) * smooth(0.722, 0.716, q[..., 2]))
        return over(c, dark, 0.35 * line(q[..., 2] - 0.738, 0.0014, 0.003))

    def paint_thumb(p):
        return tone * (0.86 + 0.22 * fbm(p, 60, 33))[..., None]
    return (pair(Part("handR", palm, (112, 112), paint, arm_weights("R"), SKIN), arm_weights)
            + pair(Part("thumbR", thumb, (48, 56), paint_thumb, arm_weights("R"), SKIN), arm_weights))


def shoe(paint, high=0.0, wide=1.0, sole=0.018):
    """Rechter Schuh, Ringe von der Ferse zur Spitze. sole: Höhe der überstehenden Sohle."""
    rows = [(-0.098, 0.022, 0.085), (-0.094, 0.034, 0.100 + high), (-0.070, 0.041, 0.112 + high),
            (-0.030, 0.042, 0.112 + high), (0.010, 0.042, 0.100 + high * 0.6), (0.050, 0.044, 0.080),
            (0.095, 0.049, 0.064), (0.135, 0.050, 0.055), (0.165, 0.043, 0.047), (0.182, 0.026, 0.036)]
    grid = []
    for y, w, h in rows:
        w *= wide
        # Umriss von der Sohlenmitte über Rand, Seite und Spann, gespiegelt zurück
        half = [(0, 0), (w * 0.8, 0), (w * 1.05, 0.003), (w * 1.05, sole), (w * 0.98, sole + 0.003),
                (w * 0.94, h * 0.62), (w * 0.62, h * 0.93), (0, h)]
        outline = half + [(-x, z) for x, z in half[-2:0:-1]] + [half[0]]
        toe = 0.010 * float(smooth(0.10, 0.19, y))
        shift = 0.102 + 0.012 * float(smooth(0.0, 0.19, y))
        grid.append([(shift + x, y, z + toe) for x, z in outline])
    grid = np.array(grid)
    caps = [np.repeat(grid[i:i + 1, :-1].mean(axis=1, keepdims=True), grid.shape[1], 1) for i in (0, len(rows) - 1)]
    grid = np.concatenate([caps[0], grid, caps[1]])
    return Part("shoeR", grid, (190, 130), paint, leg_weights("R"), GEAR)


def pair(part, weights):
    return [part, part.mirrored(f"{part.name[:-1]}L", weights("L"))]


# --- Zusammenbauen -----------------------------------------------------------


def pack(parts):
    """Regalweise in den Atlas legen, Rand gegen Übersprechen."""
    x = y = shelf = 0
    for p in sorted((p for p in parts if not p.source), key=lambda p: -p.size[1]):
        w, h = p.size[0] + 6, p.size[1] + 6
        if x + w > ATLAS:
            x, y, shelf = 0, y + shelf, 0
        if y + h > ATLAS:
            raise RuntimeError(f"Atlas voll bei {p.name}")
        p.at = (x + 3, y + 3)
        x, shelf = x + w, max(shelf, h)
    for p in parts:
        if p.source:
            p.at = p.source.at
    return y + shelf


def build(name, parts, rig, roughness=0.72):
    used = pack(parts)
    canvas = np.full((ATLAS, ATLAS, 3), 0.5, dtype=np.float32)
    verts, faces, uvs, zones, groups = [], [], [], [], {}
    for part in parts:
        (w, h), (ax, ay) = part.size, part.at
        rows, cols = part.grid.shape[:2]
        if not part.source:
            block = np.clip(part.paint(part.pixels()), 0, 1)
            canvas[ay - 3:ay + h + 3, ax - 3:ax + w + 3] = np.pad(block, ((3, 3), (3, 3), (0, 0)), "edge")
        start, wrap = len(verts), cols - 1 if part.closed else cols
        flat = part.grid[:, :wrap].reshape(-1, 3)
        verts += flat.tolist()
        for bone, weight in part.weights(flat).items():
            groups.setdefault(bone, []).append((start, weight))
        order = 1 if part.outward() else -1
        for i in range(rows - 1):
            for j in range(cols - 1):
                if part.keep is not None and not part.keep[i, j]:
                    continue
                quad = [(i, j), (i, j + 1), (i + 1, j + 1), (i + 1, j)][::order]
                faces.append([start + a * wrap + b % wrap for a, b in quad])
                uvs += [((ax + 0.5 + (cols - 1 - b if part.source else b) / (cols - 1) * (w - 1)) / ATLAS,
                         (ay + 0.5 + a / (rows - 1) * (h - 1)) / ATLAS) for a, b in quad]
                zones.append(part.zone)
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(verts, [], faces)
    mesh.uv_layers.new(name="UVMap").data.foreach_set("uv", np.array(uvs, dtype=np.float32).ravel())
    zone = np.zeros(len(verts), dtype=np.float32)
    for face, z in zip(faces, zones):
        zone[face] = z
    mesh.attributes.new("_zone", "FLOAT", "POINT").data.foreach_set("value", zone)
    mesh.polygons.foreach_set("use_smooth", [True] * len(faces))
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    for bone, chunks in groups.items():
        group = obj.vertex_groups.new(name=bone)
        for start, weight in chunks:
            for k, value in enumerate(weight):
                if value > 0.004:
                    group.add([start + k], float(value), "REPLACE")
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bmesh.ops.dissolve_degenerate(bm, dist=1e-5, edges=bm.edges[:])
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context="VERTS")
    bm.to_mesh(mesh)
    bm.free()
    mesh.materials.append(material(name, tex=image(f"{name}_color", canvas), roughness=roughness))
    obj.parent = rig
    obj.modifiers.new("Skelett", "ARMATURE").object = rig
    mesh.calc_loop_triangles()
    print(f"{name}: {len(mesh.loop_triangles)} Dreiecke, Atlas {used} von {ATLAS} Zeilen belegt")
    return obj


def shade(obj, samples=32, strength=0.75, distance=0.22):
    """Kontaktschatten direkt in die Farbe backen, wie von Hand gemalt."""
    scene = bpy.context.scene
    nodes = obj.data.materials[0].node_tree.nodes
    color = next(n for n in nodes if n.type == "TEX_IMAGE").image
    target = bpy.data.images.new(f"{obj.name}_ao", ATLAS, ATLAS)
    target.colorspace_settings.name = "Non-Color"
    node = nodes.new("ShaderNodeTexImage")
    node.image = target
    nodes.active = node
    if not scene.world:
        scene.world = bpy.data.worlds.new("World")
    scene.world.light_settings.distance = distance
    before = scene.render.engine
    scene.render.engine = "CYCLES"
    scene.cycles.samples = samples
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.bake(type="AO", margin=3, use_clear=True)
    scene.render.engine = before
    ao, px = (np.empty(ATLAS * ATLAS * 4, dtype=np.float32) for _ in range(2))
    target.pixels.foreach_get(ao)
    color.pixels.foreach_get(px)
    ao = ao.reshape(ATLAS, ATLAS, 4)[..., 0]
    ao = (ao * 4 + np.roll(ao, 1, 0) + np.roll(ao, -1, 0) + np.roll(ao, 1, 1) + np.roll(ao, -1, 1)) / 8
    px = px.reshape(ATLAS, ATLAS, 4)
    # Verdeckte Stellen (Teile stecken ineinander) nicht völlig schwarz werden lassen.
    px[..., :3] *= (1 - strength * (1 - np.clip(ao * 1.15, 0.12, 1)))[..., None]
    color.pixels.foreach_set(px.ravel())
    color.update()
    color.pack()
    nodes.remove(node)
    bpy.data.images.remove(target)


def skeleton():
    data = bpy.data.armatures.new("rig")
    rig = bpy.data.objects.new("rig", data)
    bpy.context.scene.collection.objects.link(rig)
    bpy.ops.object.select_all(action="DESELECT")
    bpy.context.view_layer.objects.active = rig
    rig.select_set(True)
    bpy.ops.object.mode_set(mode="EDIT")
    for name, parent, head, tail in BONES:
        bone = data.edit_bones.new(name)
        bone.head, bone.tail = head, tail
        if parent:
            bone.parent = data.edit_bones[parent]
    bpy.ops.object.mode_set(mode="OBJECT")
    return rig



# --- Gesicht und Frisuren ----------------------------------------------------

FACE = dict(jaw=1.0, wide=1.0, tall=1.0, nose=0.026, nosewide=1.0, hook=1.0, brow=0.005, cheek=0.005,
            hollow=0.004, lips=0.003, chin=0.004, droop=0.003, stubble=0.3, age=0.6, lid=0.8,
            iris="5b6b72", browtilt=0.0, browsize=1.0, hair="4a3626",
            eye=1.0, tired=1.0, lashes=0.0, lipstick=None, shadow=None, blush=0.5,
            hairline=lambda x, y, z: np.full(np.shape(x), -1.0))


def hairline(front=0.184, temple=0.35, ears=True, sideburn=0.096, burn_y=0.024, nape=0.03, jag=0.020, seed=5):
    """Haaransatz: positiv unter dem Haar. front: Höhe über der Stirn, temple: Geheimratsecken,
    sideburn/burn_y: Unter- und Vorderkante der Koteletten, nape: Unterkante im Nacken."""
    def edge(x, y, z):
        ax = np.abs(x)
        rough = jag * (noise(np.stack([x, 0 * x, 0 * x], axis=-1), (62, 1, 1), seed) - 0.5)
        top = z - (front + rough - temple * np.clip(ax - 0.040, 0, 1))
        side = np.minimum(z - (sideburn + 1.6 * np.clip(y - burn_y, 0, 1)), burn_y + 0.012 - y)
        if ears:
            side = np.minimum(side, 0.03 * (np.hypot((y + 0.014) / 0.020, (z - 0.110) / 0.032) - 1))
        return np.maximum(np.maximum(top, side), np.minimum(-0.036 - y, z - nape))
    return edge


def coif(f, sides=0.004, top=0.018, clump=0.012, freq=(62, 34, 18), seed=15, extra=None):
    """Haardicke: an den Seiten, auf dem Kopf, dazu Büschel. extra(x, y, z) addiert Form."""
    def thick(x, y, z):
        q = np.stack([x, y, z], axis=-1)
        cover = smooth(-0.004, 0.012, f["hairline"](x, y, z))
        h = sides + (top - sides) * smooth(0.15, 0.225, z) + clump * (fbm(q, freq, seed, 2) - 0.42)
        if extra:
            h = h + extra(x, y, z)
        return -0.010 + cover * (0.010 + h)
    return thick


def curtain(name, rows, reach, size, color, seed=19, ragged=0.03, jag=0.012, freq=(60, 34, 9), streak=(120, 120, 9), paint=None):
    """Langes Haar, vorn offen. rows: (z, y, rx, ry, Dicke), reach: Winkel ab dem Hinterkopf."""
    a = np.radians(np.linspace(-90 - reach, -90 + reach, 23))
    # Außen von oben nach unten, innen wieder hinauf
    sheet = [(z, y, rx, ry) for z, y, rx, ry, _ in rows] + [(z, y, rx - d, ry - d) for z, y, rx, ry, d in rows[::-1]]
    grid = np.array([np.stack([np.cos(a) * rx, y + np.sin(a) * ry, np.full(23, z)], axis=-1) for z, y, rx, ry in sheet])
    out = grid - (0, rows[0][1], 0)
    out[..., 2] = 0
    out /= np.linalg.norm(out, axis=-1, keepdims=True)
    grid = grid + out * (jag * 2 * (fbm(grid, freq, seed, 2) - 0.5))[..., None]
    low = rows[-1][0]
    grid[..., 2] += ragged * (noise(grid * (1, 1, 0), 60, seed + 3) - 0.6) * smooth(low + 0.08, low, grid[..., 2])
    # Vordere Kanten schließen: Rand auf die Mitte zwischen außen und innen ziehen
    for col in (0, -1):
        grid[:, col] = (grid[:, col] + grid[::-1, col]) / 2
    return Part(name, grid, size, paint or paint_hair(color, streak), torso_weights, HAIR, closed=False)


def moustache(color, width=0.036, thick=0.0088, droop=0.017, lift=0.0, forward=0.101):
    rows = []
    for t in np.linspace(-1, 1, 11):
        a = abs(t)
        r = 0.0008 if a == 1 else thick * (1 - 0.55 * a ** 2)
        z = 0.0745 - droop * a ** 2.2 + lift * a ** 5
        rows.append(((t * width, HEAD[1] + forward - 0.021 * a ** 1.8 * (width / 0.036) ** 2, HEAD[2] + z), r * 0.78, r * 1.12))
    grid = crumple(tube(rows, 8, axis=(1, 0, 0)), 0.0014, (200, 80, 80), 27)
    return Part("moustache", grid, (56, 130), paint_hair(color, (330, 40, 40), 0.9), only("head"), HAIR)


def beard(f, base, thick=0.016, cheek=0.070, slope=0.95, width=1.0, size=(250, 110), color=None, length=0.0, seed=35):
    """Vollbart (width=1) oder Kinnbart (width unter 0.03). length verlängert ihn nach unten."""
    def cover(x, y, z):
        ax = np.abs(x)
        top = cheek + slope * np.clip(ax - 0.030, 0, 0.055) - z
        lips = 0.010 * (np.hypot(x / 0.027, (z - 0.0575) / 0.0105) - 1)
        return np.minimum(np.minimum(np.minimum(top, lips * 1.6), y + 0.012), width - ax)

    def depth(x, y, z):
        q = np.stack([x, y, z], axis=-1)
        h = thick * (0.75 + 0.6 * smooth(0.05, 0.01, z)) + 0.010 * (fbm(q, (85, 60, 28), seed, 2) - 0.45)
        return -0.010 + smooth(-0.003, 0.008, cover(x, y, z)) * (0.010 + h)
    part = shell("beard", f, base, depth, size, paint_hair(color or f["hair"], (170, 120, 20)))
    q = part.grid - HEAD
    part.grid[..., 2] -= length * smooth(0.045, 0.0, q[..., 2]) * smooth(0.03, 0.09, q[..., 1])
    return part


def glasses(color, wide=0.0235, high=0.0175, n=2.6, thick=0.0026, z=0.129, gap=0.0325, metal=False):
    """Brillengestell: zwei Fassungen, Steg und Bügel."""
    tint = rgb(color)

    def paint(p):
        c = tint * (0.75 + 0.5 * noise(p, 60, 91))[..., None]
        return over(c, np.minimum(tint * 1.3 + 0.35, 1), (0.75 if metal else 0.4) * smooth(0.55, 0.8, noise(p, (90, 90, 160), 92)))

    def front(x):
        return 0.101 - 5.5 * np.maximum(np.abs(x) - 0.012, 0) ** 2
    a = np.radians(np.linspace(0, 360, 21))
    c, s = np.cos(a), np.sin(a)
    cx = gap + np.sign(c) * np.abs(c) ** (2 / n) * wide
    cz = z + np.sign(s) * np.abs(s) ** (2 / n) * high
    rim = []
    for i in range(21):
        out = np.array([c[i], 0, s[i]])
        b = np.radians(np.linspace(0, 360, 6))
        center = np.array([cx[i], front(cx[i]), cz[i]])
        rim.append(center + np.cos(b)[:, None] * out * thick + np.sin(b)[:, None] * np.array([0, thick * 0.9, 0]))
    edge = gap + wide
    temple = tube([((edge, front(edge), z + 0.006), thick * 0.8, thick * 1.5), ((0.0745, front(edge) - 0.012, z + 0.006), thick * 0.7, thick * 1.5),
                   ((0.083, 0.020, z + 0.005), thick * 0.7, thick * 1.3), ((0.086, -0.022, z + 0.001), thick * 0.7, thick * 1.2)], 5, axis=(0, 1, 0))
    bridge = tube([((-(gap - wide), front(0.0) + 0.001, z + 0.004), thick, thick), ((0, front(0) + 0.006, z + 0.006), thick, thick),
                   ((gap - wide, front(0.0) + 0.001, z + 0.004), thick, thick)], 5, axis=(1, 0, 0))
    head = lambda s: only("head")  # noqa: E731
    return [*pair(Part("rimR", np.array(rim) + HEAD, (20, 60), paint, only("head"), GEAR), head),
            *pair(Part("templeR", temple + HEAD, (20, 40), paint, only("head"), GEAR), head),
            Part("bridge", bridge + HEAD, (20, 20), paint, only("head"), GEAR)]


def earrings(color, radius=0.019, thick=0.0026):
    tint = rgb(color)
    a = np.radians(np.linspace(0, 360, 13))
    b = np.radians(np.linspace(0, 360, 6))
    grid = [HEAD + (0.089, -0.018 + np.cos(t) * radius, 0.092 - radius + np.sin(t) * radius)
            + np.cos(b)[:, None] * np.array([0, np.cos(t), np.sin(t)]) * thick + np.sin(b)[:, None] * np.array([thick, 0, 0]) for t in a]

    def paint(p):
        return over(np.broadcast_to(tint, p.shape), (1, 1, 1), 0.5 * smooth(0.55, 0.8, noise(p, 120, 95)))
    return pair(Part("ringR", np.array(grid), (16, 32), paint, only("head"), GEAR), lambda s: only("head"))


def person(f, tone, thick, slim=1.0, hair=True, fringe=0.026, nails=None, **kw):
    """Kopf, Ohren, Haare, Hals und Hände."""
    base = head_grid(f)
    parts = [Part("head", base + HEAD, (460, 400), paint_face(f, tone), only("head"), SKIN),
             *ears(tone), neck(tone, slim), *hands(tone, slim, nails)]
    if hair:
        parts.append(hair_cap(f, base, thick, fringe=fringe, **kw))
    return base, parts


# --- Stoffe ------------------------------------------------------------------


def cloth(p, c, seed, size=(8, 8, 13), depth=1.0, gloss=0.0, weave=0.10):
    c = np.broadcast_to(c, p.shape) * (1 - weave / 2 + weave * noise(p, 480, seed + 7))[..., None]
    return folds(p, c, size, seed, depth, gloss)


def denim(p, seed, base="46658c", wash=0.6, depth=1.1):
    """Stonewashed: helle Wolken auf Köper."""
    c = np.broadcast_to(rgb(base), p.shape) * (0.86 + 0.28 * noise(p, (700, 700, 260), seed + 7))[..., None]
    c = over(c, rgb("b4c6d8"), wash * smooth(0.36, 0.78, fbm(p, (15, 15, 11), seed + 5, 4)))
    return folds(p, c, (8, 8, 14), seed, depth)


def leather(p, c, seed):
    c = np.broadcast_to(c, p.shape) * (0.85 + 0.3 * fbm(p, 130, seed + 7))[..., None]
    return folds(p, c, (9, 9, 14), seed, 1.5, 0.75)


def around(p, radius=0.165):
    """Strecke um den Körper, 0 ist vorn in der Mitte."""
    return np.arctan2(p[..., 0], p[..., 1] + 0.02) * radius


def knit(p, c, seed, rib=0.0075, radius=0.165, depth=0.8):
    u, z = around(p, radius), p[..., 2]
    vee = np.abs(np.sin((z + 0.35 * np.abs((u / rib) % 1 - 0.5) * rib) * np.pi / (rib * 0.7)))
    c = np.asarray(c) * (0.72 + 0.34 * vee * np.abs(np.sin(u * np.pi / rib)) ** 0.5)[..., None]
    return folds(p, c, (6, 6, 9), seed, depth)


def plaid(p, a, b, thin, cell=0.062, radius=0.165):
    """Karo aus zwei Farben und einer feinen Linie."""
    u, z = around(p, radius) / cell, p[..., 2] / cell
    x, y = (u + 0.25) % 1 < 0.5, z % 1 < 0.5
    c = np.where((x & y)[..., None], b, np.where((x ^ y)[..., None], (np.asarray(a) + b) / 2, a))
    for v in (u, z):
        c = over(c, thin, 0.75 * (np.abs((v + 0.5) % 1 - 0.25) < 0.028))
        c = over(c, thin, 0.45 * (np.abs((v + 0.5) % 1 - 0.75) < 0.018))
    return c


def flowers(p, c, petals, cell=0.034, seed=3, radius=0.165, leaf="4c6b46"):
    u, z = around(p, radius) / cell, p[..., 2] / cell
    for layer in range(2):
        iu, iz = np.floor(u + layer * 0.5), np.floor(z + layer * 0.5)
        key = np.stack([iu, iz, iu * 0 + layer], axis=-1)
        jx, jz, pickc = (noise(key + 0.5, 1.0, seed + k) for k in range(3))
        dx = (u + layer * 0.5 - iu - 0.3 - 0.4 * jx) * cell
        dz = (z + layer * 0.5 - iz - 0.3 - 0.4 * jz) * cell
        r, t = np.hypot(dx, dz), np.arctan2(dz, dx) + 9 * jx
        c = over(c, rgb(leaf), 0.8 * smooth(0.0135, 0.0120, r) * (np.cos(3 * t) > 0.55))
        bloom = smooth(0.0010, -0.0004, r - 0.0098 * (0.72 + 0.28 * np.cos(5 * t)))
        tint = np.array([rgb(k) for k in petals])[np.minimum((pickc * len(petals)).astype(int), len(petals) - 1)]
        c = c + (tint - c) * bloom[..., None]
        c = over(c, rgb("e8c350"), smooth(0.0034, 0.0026, r))
    return c


def stitch(c, d, color="c48a4a"):
    """Naht: dunkle Kante, daneben ein heller Faden."""
    c = over(c, c * 0.4, 0.85 * line(d, 0.0022, 0.002))
    return over(c, rgb(color), 0.65 * line(np.abs(d) - 0.0042, 0.0012, 0.001))


def button(c, p, at, color, r=0.0052):
    d = np.hypot(p[..., 0] - at[0], p[..., 2] - at[1])
    front = p[..., 1] > 0
    c = over(c, c * 0.35, 0.7 * front * smooth(r * 1.7, r, d))
    return over(c, rgb(color), front * smooth(r + 0.0008, r - 0.0004, d))


# --- Kleidung ----------------------------------------------------------------

# Höhe | y-Mitte, rx, ry, Form
MALE = np.array([(0.50, 0.0, 0.158, 0.118, 2.2), (0.70, 0.0, 0.160, 0.118, 2.2), (0.88, 0.002, 0.160, 0.112, 2.3), (0.95, 0.003, 0.150, 0.102, 2.3), (1.03, 0.005, 0.146, 0.104, 2.3), (1.10, 0.006, 0.148, 0.104, 2.3),
                 (1.17, 0.005, 0.156, 0.107, 2.35), (1.24, 0.003, 0.168, 0.112, 2.4), (1.31, 0.0, 0.180, 0.114, 2.5),
                 (1.365, -0.004, 0.184, 0.107, 2.5), (1.405, -0.009, 0.171, 0.096, 2.4), (1.435, -0.014, 0.139, 0.084, 2.2),
                 (1.458, -0.018, 0.099, 0.074, 2.1), (1.476, -0.019, 0.069, 0.067, 2.0)])
FEMALE = np.array([(0.50, 0.0, 0.158, 0.120, 2.2), (0.70, 0.0, 0.166, 0.124, 2.2), (0.88, 0.0, 0.168, 0.117, 2.3), (0.95, 0.002, 0.155, 0.105, 2.3), (1.03, 0.004, 0.133, 0.093, 2.2), (1.10, 0.004, 0.126, 0.090, 2.2),
                   (1.17, 0.004, 0.134, 0.094, 2.25), (1.24, 0.002, 0.147, 0.099, 2.3), (1.31, -0.001, 0.157, 0.099, 2.4),
                   (1.365, -0.005, 0.163, 0.094, 2.4), (1.405, -0.010, 0.153, 0.085, 2.3), (1.435, -0.015, 0.124, 0.075, 2.2),
                   (1.458, -0.019, 0.088, 0.067, 2.1), (1.476, -0.020, 0.062, 0.061, 2.0)])


def gown_weights(p):
    """Rumpf bis über die Hüfte, darunter schwingen Rock und Mantel mit den Beinen."""
    out = torso_weights(p)
    free = 0.95 * smooth(0.92, 0.70, p[..., 2])
    right = smooth(-0.060, 0.060, p[..., 0])
    out["legR"], out["legL"] = out["hips"] * free * right, out["hips"] * free * (1 - right)
    out["hips"] = out["hips"] * (1 - free)
    return out


def torso(name, paint, body=MALE, low=0.925, ease=0.012, hem=None, belly=0.0, bust=0.0, square=0.0,
          rough=0.008, seed=43, size=(500, 300), flare=0.0, zone=TOP):
    """Oberteil vom Saum low bis zum Hals. ease: Abstand zum Körper, hem: (Höhe, Abstand) eines
    Bündchens, square: Schulterpolster, flare: Weite unterhalb der Hüfte."""
    zs = sorted({low, *np.linspace(low + 0.02, 1.31, max(7, int((1.31 - low) / 0.06) + 2)), 1.365, 1.405, 1.435, 1.458, 1.476})
    rows = []
    for z in zs:
        cy, rx, ry, n = (np.interp(z, body[:, 0], body[:, k]) for k in range(1, 5))
        gap = ease * smooth(1.476, 1.40, z)
        if hem:
            gap = gap + (hem[1] - gap) * smooth(hem[0] + 0.012, hem[0] - 0.004, z)
        wide = flare * smooth(0.92, 0.5, z)
        lift = square * (bump(z, 1.41, 0.035))
        rows.append(((0, cy, z + 0), rx + gap + wide + lift, ry + gap + wide, n))
    grid = tube(rows, 22, axis=(0, 0, 1))
    x, y, z = np.moveaxis(grid, -1, 0)
    ahead = smooth(0.0, 0.09, y)
    y = y + ahead * (belly * bump(z, 1.07, 0.115) + bust * bump(z, 1.265, 0.055) * (0.55 + 0.45 * bump(np.abs(x), 0.07, 0.045)))
    grid = np.stack([x, y, z], axis=-1)
    soft = 1 - smooth(1.36, 1.43, z)
    if hem:
        soft = soft * smooth(hem[0], hem[0] + 0.04, z)
    grid = crumple(grid, rough, (13, 13, 17), seed, soft)
    return Part(name, grid, size, paint, gown_weights, zone)


ARM = np.array([(1.31, 0.213, -0.005, 0.048, 0.058), (1.265, 0.224, -0.007, 0.046, 0.054), (1.20, 0.231, -0.010, 0.044, 0.050),
                (1.15, 0.236, -0.013, 0.042, 0.047), (1.115, 0.239, -0.013, 0.041, 0.046), (1.08, 0.243, -0.009, 0.041, 0.046),
                (1.02, 0.248, -0.002, 0.039, 0.043), (0.965, 0.252, 0.005, 0.035, 0.038), (0.925, 0.254, 0.009, 0.031, 0.034),
                (0.866, 0.255, 0.012, 0.026, 0.030)])


def sleeves(paint, ease=0.015, low=0.872, cuff=None, slim=0.0, puff=0.0, rough=0.008, seed=63, size=(230, 300), zone=TOP, name="sleeve"):
    """Ärmel. low: Ende (0.872 am Handgelenk, 1.16 kurz), cuff: (Höhe, Abstand) eines Bündchens,
    slim: Schultern weiter innen, puff: Polster auf der Schulter."""
    k = ease + 0.002
    rows = [((0.138 - slim, -0.008, 1.378), 0.030 + ease, 0.045 + ease), ((0.170 - slim, -0.007, 1.368 + puff * 0.5), 0.038 + k, 0.055 + ease),
            ((0.195 - slim, -0.006, 1.348 + puff * 0.5), 0.045 + k + puff * 0.4, 0.058 + ease)]
    zs = [z for z in ARM[:, 0] if z > low + 0.02] + [low + 0.012, low]
    if cuff and cuff[0] > low + 0.02:
        zs = sorted({*[z for z in zs if abs(z - cuff[0]) > 0.012], cuff[0] + 0.012, cuff[0] - 0.006}, reverse=True)
    for z in zs:
        cx, cy, rx, ry = (np.interp(z, ARM[::-1, 0], ARM[::-1, i]) for i in range(1, 5))
        gap = ease if not cuff else ease + (cuff[1] - ease) * smooth(cuff[0] + 0.010, cuff[0] - 0.004, z)
        rows.append(((cx - slim * smooth(1.0, 1.31, z), cy, z), rx + gap, ry + gap))
    (cx, cy, z), rx, ry = rows[-1]
    rows.append(((cx, cy, z + 0.004), rx * 0.72, ry * 0.72))
    grid = tube(rows, 14, axis=(0, 0, 1))
    # Die ersten Ringe liegen schräg über der Schulter statt waagerecht.
    for i, tilt in ((0, 76), (1, 62), (2, 40), (3, 16)):
        mid = grid[i, :-1].mean(axis=0)
        q, a = grid[i] - mid, math.radians(tilt)
        grid[i] = mid + np.stack([q[:, 0] * math.cos(a), q[:, 1], q[:, 0] * math.sin(a)], axis=-1)
    # Schulter schließen, sonst sieht man beim Sturz in den Ärmel
    grid = np.concatenate([np.repeat(grid[:1, :-1].mean(axis=1, keepdims=True), grid.shape[1], 1), grid])
    end = cuff[0] if cuff else low
    grid = crumple(grid, rough, (17, 17, 26), seed, smooth(end + 0.005, end + 0.04, grid[..., 2]) * (1 - smooth(1.33, 1.38, grid[..., 2])))

    def weights(s):
        def at(p):
            chest = 1 - smooth(0.150 - slim, 0.205 - slim, np.abs(p[..., 0]))
            return {**{b: v * (1 - chest) for b, v in arm_weights(s)(p).items()}, "chest": chest}
        return at
    return pair(Part(f"{name}R", grid, size, paint, weights("R"), zone), weights)


def bare_arms(tone, slim=0.0):
    tone = rgb(tone)

    def paint(p):
        c = tone * (0.86 + 0.2 * fbm(p, 45, 25))[..., None]
        return over(c, tone * (1.0, 0.68, 0.6), 0.35 * bump(p[..., 2], 1.115, 0.03) * smooth(0, -0.04, p[..., 1]))
    return sleeves(paint, 0.0, 0.868, slim=slim, rough=0.0, size=(110, 170), zone=SKIN, name="forearm")


LEG = np.array([(0.965, 0.070, 0.002), (0.928, 0.074, 0.002), (0.865, 0.084, 0.002), (0.80, 0.090, 0.002), (0.71, 0.094, 0.004),
                (0.61, 0.097, 0.006), (0.525, 0.099, 0.009), (0.48, 0.100, 0.010), (0.435, 0.100, 0.007), (0.35, 0.101, 0.0),
                (0.26, 0.101, -0.008), (0.185, 0.101, -0.013), (0.142, 0.101, -0.014), (0.05, 0.101, -0.012)])


def trousers(paint, shape, low=0.06, rough=0.009, seed=73, size=(240, 330), hips=True, zone=LEGS, cuff=None):
    """Hose. shape: (Höhe, rx, ry) von oben nach unten. low: Saum. cuff: Höhe, ab der sie eng wird."""
    shape = np.array(shape)[::-1]
    zs = [z for z in LEG[:, 0] if z > low + 0.025] + [low + 0.012, low]
    if cuff:
        zs = sorted({*[z for z in zs if abs(z - cuff) > 0.014], cuff + 0.012, cuff - 0.008}, reverse=True)
    rows = []
    for z in zs:
        cx, cy = (np.interp(z, LEG[::-1, 0], LEG[::-1, i]) for i in (1, 2))
        rows.append(((cx, cy, z), np.interp(z, shape[:, 0], shape[:, 1]), np.interp(z, shape[:, 0], shape[:, 2])))
    (cx, cy, z), rx, ry = rows[-1]
    rows.append(((cx, cy, z + 0.008), rx * 0.7, ry * 0.7))
    leg = tube(rows, 14, axis=(0, 0, 1))
    leg = crumple(leg, rough, (15, 15, 19), seed, smooth(low, low + 0.06, leg[..., 2]) * (1 - smooth(0.78, 0.86, leg[..., 2])))
    parts = pair(Part("legR", leg, size, paint, leg_weights("R"), zone), leg_weights)
    if hips:
        fill = tube([((0, 0.0, 0.806), 0.008, 0.008), ((0, 0.0, 0.812), 0.036, 0.050), ((0, 0.0, 0.840), 0.062, 0.080),
                     ((0, 0.001, 0.885), 0.100, 0.096, 2.3), ((0, 0.002, 0.935), 0.135, 0.100, 2.3),
                     ((0, 0.002, 0.990), 0.140, 0.094, 2.3)], 18, axis=(0, 0, 1))
        parts.append(Part("hips", fill, (200, 60), paint, torso_weights, zone))
    return parts


WIDE = [(0.965, 0.072, 0.090), (0.865, 0.085, 0.104), (0.71, 0.079, 0.094), (0.48, 0.068, 0.078), (0.26, 0.066, 0.076), (0.06, 0.062, 0.080)]
STRAIGHT = [(0.965, 0.070, 0.088), (0.865, 0.080, 0.100), (0.71, 0.072, 0.086), (0.48, 0.060, 0.068), (0.26, 0.055, 0.064), (0.06, 0.053, 0.070)]
SLIM = [(0.965, 0.070, 0.086), (0.865, 0.078, 0.097), (0.71, 0.066, 0.079), (0.48, 0.051, 0.058), (0.33, 0.050, 0.060), (0.14, 0.037, 0.043), (0.06, 0.037, 0.044)]
CARROT = [(0.965, 0.074, 0.092), (0.865, 0.090, 0.110), (0.71, 0.085, 0.100), (0.48, 0.066, 0.075), (0.26, 0.054, 0.062), (0.12, 0.043, 0.050), (0.06, 0.043, 0.050)]


def stockings(tone, seams=False):
    tone = rgb(tone)

    def paint(p):
        c = tone * (0.84 + 0.16 * fbm(p, 24, 71))[..., None]
        c = over(c, np.minimum(tone * 1.35 + 0.05, 1), 0.35 * bump(p[..., 1], 0.05, 0.02))
        return over(c, tone * 0.4, 0.8 * seams * line(p[..., 0] - 0.101, 0.003, 0.002) * (p[..., 1] < -0.02))
    # Oberschenkel schmaler, sie stecken unter Rock oder Kittel
    legs = [(0.965, 0.060, 0.070), (0.865, 0.062, 0.070), (0.71, 0.056, 0.062), (0.56, 0.052, 0.057), *SLIM[3:]]
    return trousers(paint, legs, 0.065, rough=0.0, size=(110, 220))


def stand_collar(paint, rows, gap=146, dip=0.022, size=(220, 60), flare=0.10, tips=0.0):
    """Kragen, vorn offen. rows: (Radius, Höhe), außen unten beginnend. gap: halber Winkel des
    Bogens, dip: wie weit er vorn tiefer sitzt, tips: lange Kragenspitzen."""
    a = np.radians(np.linspace(-90 - gap, -90 + gap, 19))
    ahead = np.sin(a)
    grid = []
    for i, (r, z) in enumerate(rows):
        upper = z > 1.48
        front = smooth(0.3, 0.85, ahead)
        out = 1 + flare * smooth(0.2, 0.9, ahead) * upper + (tips * 2.2 * front if i == 0 else 0)
        grid.append(np.stack([np.cos(a) * r * out, ahead * r * out * 1.02 - 0.016,
                              z + 0.012 * np.clip(-ahead, 0, 1) * upper - dip * front - (tips * front if i == 0 else 0)], axis=-1))
    return Part("collar", grid, size, paint, torso_weights, TOP, closed=False)


def shirt_collar(paint, spread=0.0, tips=0.016, **kw):
    """Umgelegter Hemd- oder Jackenkragen."""
    return stand_collar(paint, ((0.104 + spread, 1.458 - spread * 0.35), (0.092 + spread * 0.5, 1.490), (0.080, 1.512), (0.072, 1.514), (0.064, 1.495), (0.062, 1.465)),
                        gap=152, tips=tips, dip=0.026, **kw)


def roll_neck(paint, high=1.545, r=0.066, size=(200, 60)):
    grid = tube([((0, -0.018, 1.452), r + 0.014, r + 0.010), ((0, -0.016, 1.480), r + 0.008, r + 0.008), ((0, -0.013, 1.508), r + 0.009, r + 0.010),
                 ((0, -0.010, high - 0.008), r + 0.007, r + 0.009), ((0, -0.010, high), r + 0.001, r + 0.003), ((0, -0.010, high - 0.015), r - 0.006, r - 0.004)], 16, axis=(0, 0, 1))
    return Part("rollneck", grid, size, paint, torso_weights, TOP)


def plain_shoe(color, sole="2a2522", toe=None, lace=None, skin=None, edge=0.0205):
    """Einfacher Schuh. toe: Kappe, lace: Schnürung, skin: Farbe im Ausschnitt (Pumps, Slipper)."""
    color = rgb(color)

    def paint(p):
        x, y, z = np.moveaxis(p, -1, 0)
        side = np.abs(x - 0.106)
        rim = z - edge - 0.010 * smooth(0.10, 0.19, y)
        c = color * (0.80 + 0.26 * fbm(p, 50, 81))[..., None]
        c = over(c, np.minimum(color * 1.5 + 0.10, 1), 0.5 * smooth(0.55, 0.8, fbm(p, (30, 18, 40), 84)) * (y > 0.03))
        if toe:
            c = over(c, rgb(toe), smooth(0.108, 0.111, y - 5 * side ** 2))
        c = over(c, color * 0.35, 0.7 * line(y - 0.108 - 5 * side ** 2, 0.002, 0.002) * (rim > 0.004))
        if lace:
            for k in range(5):
                c = over(c, rgb(lace), line(y - 0.020 - k * 0.015, 0.0055, 0.0012) * (side < 0.018) * (z > 0.06))
        if skin:
            cut = (z - 0.046 - 0.55 * np.clip(-y - 0.055, 0, 1)) * (y < 0.105 - 14 * side ** 2)
            c = over(c, color * 0.4, 0.8 * line(cut, 0.003, 0.002) * (y < 0.105))
            c = over(c, rgb(skin) * (0.85 + 0.2 * fbm(p, 40, 88))[..., None], smooth(0, 0.001, cut))
        c = over(c, rgb(sole) * (0.8 + 0.3 * noise(p, 90, 83))[..., None], smooth(0, -0.001, rim))
        return over(c, rgb("6b5a44"), 0.25 * smooth(0.45, 0.8, fbm(p, 40, 85)) * smooth(0.05, 0.0, z))
    return paint
