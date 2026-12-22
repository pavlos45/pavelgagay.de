"""Taschen, Koffer und Telefon der Passanten um 1990 -> public/models/bags.glb.

Blender -b --factory-startup --python blender/bags.py [-- <Vorschauordner>]

Tüten und Koffer haben den Ursprung am Griff. Rucksack und Telefon liegen dort, wo sie an der
Person in Ruhelage sitzen. Muster und Zeichen sind erfunden.
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from figure import *  # noqa: E402,F403
from mathutils import Matrix  # noqa: E402

UP = np.array((0, 0, 1.0))


# --- Formen ------------------------------------------------------------------


def box_ring(cx, cy, hx, hy, r, z, long=8, short=2):
    """Abgerundetes Rechteck auf Höhe z, Naht hinten in der Mitte. long/short: Teilung der Seiten."""
    r = min(r, hx * 0.98, hy * 0.98)
    k = r * (1 - math.sqrt(0.5))
    ys, xs = np.linspace(-hy + r, hy - r, long + 1), np.linspace(-hx + r, hx - r, short + 1)
    side = [(hx, y) for y in ys]
    end = [(x, hy) for x in xs[::-1]]
    half = [(hx - k, -hy + k), *side, (hx - k, hy - k), *end, (-hx + k, hy - k)]
    back = [(-hx, y) for y in ys[::-1]] + [(-hx + k, -hy + k)] + [(x, -hy) for x in xs]
    pts = half + back
    roll = len(pts) - 1 - short // 2  # Naht auf die Mitte der Rückseite drehen
    pts = pts[roll:] + pts[:roll]
    pts.append(pts[0])
    return np.array([(cx + x, cy + y, z) for x, y in pts])


def capped(rings):
    """Schließt ein Gitter oben und unten mit einem Punkt."""
    first, last = (np.repeat(g[:-1].mean(axis=0, keepdims=True), len(g), 0) for g in (rings[0], rings[-1]))
    return np.array([first, *rings, last])


def box(center, half, r, long=2, short=2, bevel=0.3, rows=1):
    """Kiste mit gebrochenen Kanten. bevel: Anteil von r, um den Boden und Deckel eingezogen sind."""
    cx, cy, cz = center
    hx, hy, hz = half
    b = r * bevel
    levels = [(-hz, b), *[(z, 0) for z in np.linspace(-hz + b, hz - b, rows + 1)], (hz, b)]
    return capped([box_ring(cx, cy, hx - i, hy - i, r, cz + z, long, short) for z, i in levels])


def tape(points, normals_, width, thick):
    """Flaches Band entlang points, breite Seite quer zu normals_."""
    p, n = np.asarray(points, float), np.asarray(normals_, float)
    along = np.gradient(p, axis=0)
    across = np.cross(along, n)
    across /= np.linalg.norm(across, axis=-1, keepdims=True)
    n = np.cross(across, along)
    n /= np.linalg.norm(n, axis=-1, keepdims=True)
    width = np.broadcast_to(width, len(p))[:, None]
    corners = [(-1, -1), (1, -1), (1, 1), (-1, 1), (-1, -1)]
    return np.stack([p + across * width * a + n * thick * b for a, b in corners], axis=1)


def handle_loop(x, spread, foot, top=0.004, width=0.011, thick=0.0022, count=11):
    """Schlaufe von der Öffnung (Höhe foot) hinauf in die Hand und zurück."""
    t = np.linspace(-1, 1, count)
    a = np.abs(t)
    y = np.sign(t) * (0.034 * smooth(0, 0.30, a) + (spread - 0.034) * smooth(0.22, 1, a))
    z = top - (top - foot) * np.clip((a - 0.10) / 0.90, 0, 1) ** 1.25
    pts = np.stack([x * smooth(0.0, 0.7, a), y, z], axis=-1)
    return tape(pts, np.broadcast_to((1.0, 0, 0), pts.shape), width, thick)


# --- Malen -------------------------------------------------------------------


def wear(c, p, seed, amount=0.3):
    """Schmutz und Abrieb."""
    return over(c, rgb("5c4f3f"), amount * smooth(0.52, 0.82, fbm(p, 26, seed)))


def bag_folds(p, c, top, seed, depth, gloss):
    """Beulen im Bauch, senkrechte Zugfalten zur Öffnung hin."""
    pull = smooth(top - 0.16, top - 0.01, p[..., 2])
    soft = folds(p, c, (9, 8, 9), seed, depth, gloss)
    tight = folds(p, c, (14, 34, 5), seed + 9, depth * 1.2, gloss)
    return soft + (tight - soft) * pull[..., None]


# --- Stücke ------------------------------------------------------------------


def plastic():
    """Prall gefüllte Plastiktüte mit Sonnenaufgang aus Streifen."""
    cream, orange, blue, red = rgb("e9e2cf"), rgb("e08a2c"), rgb("2f5f9e"), rgb("c43c32")

    def paint(p):
        x, y, z = np.moveaxis(p, -1, 0)
        r = np.hypot(y, z + 0.395)
        c = np.broadcast_to(cream, p.shape)
        up = z > -0.395
        c = np.where((up & (r < 0.062))[..., None], red, c)
        for k in range(3):
            c = np.where((up & (np.abs(r - 0.081 - k * 0.026) < 0.0075))[..., None], (orange, orange, rgb("ecc04a"))[k], c)
        for k in range(4):
            c = np.where((np.abs(z + 0.408 + k * 0.021) < 0.0075 - k * 0.0012)[..., None], blue, c)
        c = np.where((np.abs(z + 0.212) < 0.004)[..., None], blue, c)
        c = bag_folds(p, c, -0.17, 301, 1.5, 0.85)
        seam = np.minimum(np.abs(np.abs(y) - 0.176), 1)
        c = over(c, c * 0.6, 0.35 * line(seam, 0.002, 0.004))
        return wear(c, p, 302, 0.18 * smooth(-0.40, -0.53, p[..., 2]))

    levels = [(-0.532, 0.040, 0.125, 0.03), (-0.520, 0.056, 0.158, 0.04), (-0.480, 0.066, 0.176, 0.05), (-0.420, 0.070, 0.182, 0.055),
              (-0.350, 0.066, 0.181, 0.055), (-0.290, 0.055, 0.178, 0.045), (-0.235, 0.036, 0.173, 0.030), (-0.190, 0.017, 0.166, 0.014), (-0.165, 0.010, 0.162, 0.008)]
    body = np.array([box_ring(0, 0, hx, hy, r, z, 9, 1) for z, hx, hy, r in levels])
    body = crumple(body, 0.011, (12, 13, 12), 303, smooth(-0.535, -0.50, body[..., 2]) * (1 - 0.7 * smooth(-0.22, -0.17, body[..., 2])))
    body[-1, :, 2] -= 0.012 * np.cos(body[-1, :, 1] * 19) ** 2  # Öffnung hängt zwischen den Schlaufen durch
    inner = body[-1:] * (0.4, 0.97, 1) - (0, 0, 0.02)
    body = np.concatenate([capped(body)[:-1], inner])
    strap = lambda p: folds(p, np.broadcast_to(cream * 0.96, p.shape), (30, 30, 14), 304, 0.8, 0.6)  # noqa: E731
    return [Part("plastic", body, (640, 200), paint, None, GEAR),
            *[Part(f"loop{k}", handle_loop(sx * 0.009, 0.082, -0.185), (30, 120), strap, None, GEAR) for k, sx in enumerate((-1, 1))]]


def dederon():
    """Einkaufsbeutel aus Dederon mit großen Blüten."""
    brown, orange, yellow, cream = rgb("5a3428"), rgb("d9722e"), rgb("e6b43c"), rgb("eadfc4")

    def print_(p, cell=0.088):
        x, y, z = np.moveaxis(p, -1, 0)
        y = y + np.sign(y) * smooth(0.02, 0.12, np.abs(y)) * np.maximum(0.072 - np.abs(x), 0)  # um die Ecke weiterzählen
        c = np.broadcast_to(brown, p.shape)
        for off in (0.0, 0.5):
            u, v = y / cell + off, z / (cell * 1.1) + off
            du, dv = (u % 1 - 0.5) * cell, (v % 1 - 0.5) * cell * 1.1
            r, t = np.hypot(du, dv), np.arctan2(dv, du) + off * 0.8
            petals = 0.72 + 0.28 * np.abs(np.cos(3 * t))
            for size, tint in ((0.037, cream), (0.032, (orange, yellow)[int(off * 2)]), (0.019, (yellow, orange)[int(off * 2)])):
                c = over(c, tint, smooth(0.0008, -0.0008, r - size * petals))
            c = over(c, brown, smooth(0.0078, 0.0066, r))
        return c

    def paint(p):
        c = print_(p) * (0.93 + 0.14 * noise(p, (520, 520, 520), 311))[..., None]
        c = bag_folds(p, c, -0.17, 312, 1.4, 0.45)
        return over(c, c * 0.45, 0.6 * line(p[..., 2] + 0.182, 0.002, 0.002))

    levels = [(-0.468, 0.030, 0.070, 0.028), (-0.455, 0.052, 0.112, 0.048), (-0.420, 0.068, 0.145, 0.062), (-0.370, 0.074, 0.158, 0.068), (-0.315, 0.070, 0.154, 0.062),
              (-0.260, 0.055, 0.140, 0.048), (-0.215, 0.036, 0.124, 0.032), (-0.180, 0.022, 0.110, 0.018), (-0.160, 0.016, 0.104, 0.014)]
    body = np.array([box_ring(0, 0, hx, hy, r, z, 7, 2) for z, hx, hy, r in levels])
    body = crumple(body, 0.013, (14, 15, 13), 313, smooth(-0.47, -0.43, body[..., 2]))
    inner = body[-1:] * (0.4, 0.95, 1) - (0, 0, 0.02)
    body = np.concatenate([capped(body)[:-1], inner])
    strap = lambda p: folds(p, print_(p, 0.06), (40, 40, 12), 314, 1.0, 0.4)  # noqa: E731
    return [Part("dederon", body, (560, 180), paint, None, GEAR),
            *[Part(f"loop{k}", handle_loop(sx * 0.014, 0.076, -0.180, width=0.015, thick=0.003), (36, 120), strap, None, GEAR) for k, sx in enumerate((-1, 1))]]


def suitcase():
    """Hartschalenkoffer mit Metallrahmen, Schnallen und zwei Aufklebern."""
    shell_c, metal, dark = rgb("7d2f33"), rgb("a9a59b"), rgb("232022")
    low, high, hy, hx = -0.470, -0.062, 0.285, 0.076
    mid, half = (low + high) / 2, (high - low) / 2

    def paint(p):
        x, y, z = np.moveaxis(p, -1, 0)
        c = shell_c * (0.90 + 0.16 * fbm(p, 34, 321))[..., None] * (0.94 + 0.12 * noise(p, 520, 322))[..., None]
        edge = np.maximum(np.abs(y) - hy, np.abs(z - mid) - half)  # Abstand zum Rand der Fläche, negativ innen
        flat = smooth(hx - 0.012, hx - 0.004, np.abs(x))
        # Senkrechte Rippen in der Schale
        rib = (y + 0.0225) % 0.045 - 0.0225
        inside = flat * smooth(-0.036, -0.042, edge)
        c = over(c, shell_c * 0.45, 0.75 * inside * smooth(0.004, 0.009, rib) * smooth(0.014, 0.010, rib))
        c = over(c, np.minimum(shell_c * 1.5 + 0.10, 1), 0.60 * inside * smooth(-0.004, -0.008, rib) * smooth(-0.014, -0.010, rib))
        c = over(c, shell_c * 0.40, 0.8 * flat * line(edge + 0.038, 0.003, 0.003))
        c = over(c, np.minimum(shell_c * 1.5 + 0.12, 1), 0.5 * (1 - flat) * smooth(0.02, 0.05, np.abs(x)))
        # Aufkleber: Berge und Sonne
        for sx, cy, cz, tint, mark in ((1, 0.120, -0.350, "e8dcbc", "2f6f86"), (1, 0.030, -0.270, "d9a63c", "a8322c"), (-1, -0.110, -0.330, "dfe3df", "3f7a52")):
            dy, dz = y - cy, z - cz
            r = np.hypot(dy, dz)
            on = (x * sx > 0) * flat
            c = over(c, rgb(tint), on * smooth(0.0395, 0.0380, r))
            c = over(c, rgb(mark), on * line(r - 0.034, 0.003, 0.001))
            peak = np.maximum(-dz - 0.014, dz - 0.012 + 1.1 * np.abs(np.abs(dy) - 0.010))
            c = over(c, rgb(mark), on * smooth(0.001, -0.001, peak) * (r < 0.032))
        # Metallrahmen in der Mitte
        frame = np.abs(x) - 0.0095
        c = over(c, metal * (0.75 + 0.4 * noise(p, (60, 260, 260), 323))[..., None], smooth(0.001, -0.001, frame) * (1 - flat))
        c = over(c, dark, 0.9 * (line(frame, 0.003, 0.002) + line(x, 0.002, 0.001)) * (1 - flat))
        scratch = smooth(0.70, 0.80, noise(p, (300, 40, 160), 324)) * smooth(-0.05, 0.0, edge)
        c = over(c, np.minimum(shell_c * 1.7 + 0.15, 1), 0.35 * scratch * flat)
        return wear(c, p, 325, 0.35 * smooth(-0.40, -0.47, z))

    rows = []
    for dz, inset in ((0, 0.030), (0.004, 0.015), (0.012, 0.005), (0.028, 0.0), (0.12, 0.0), (0.204, 0.0)):
        rows.append((low + dz, inset))
    rows += [(high - (z - low), i) for z, i in rows[-2::-1]]
    body = capped([box_ring(0, 0, hx - i * 0.55, hy - i, 0.020, z, 6, 2) for z, i in rows])

    def grip_paint(p):
        c = np.broadcast_to(dark, p.shape) * (0.85 + 0.3 * noise(p, 160, 326))[..., None]
        c = over(c, rgb("5b565a"), 0.6 * smooth(0.0, 0.010, p[..., 2]))
        return over(c, metal, smooth(0.066, 0.068, np.abs(p[..., 1])))
    t = np.linspace(-1, 1, 9)
    a = np.abs(t)
    pts = np.stack([t * 0, np.sign(t) * np.minimum(a * 0.098, 0.074), -0.066 * smooth(0.62, 1.0, a) ** 1.3], axis=-1)
    grip = np.array(tube([(tuple(q), 0.0115, 0.0085, 2.6) for q in pts], 6))

    def latch_paint(p):
        c = metal * (0.80 + 0.35 * noise(p, 220, 327))[..., None]
        y = np.abs(p[..., 1]) - 0.180
        c = over(c, dark, 0.85 * line(np.abs(p[..., 2] - high) - 0.004, 0.0025, 0.002) * (np.abs(p[..., 0]) > 0.02))
        return over(c, dark, 0.8 * line(np.hypot(y, p[..., 0]) - 0.0045, 0.002, 0.001))
    parts = [Part("suitcase", body, (720, 230), paint, None, GEAR), Part("grip", grip, (40, 120), grip_paint, None, GEAR)]
    for k, y in enumerate((-0.180, 0.180)):
        parts.append(Part(f"latch{k}", box((0, y, high + 0.002), (0.027, 0.021, 0.007), 0.006, 1, 1), (90, 40), latch_paint, None, GEAR))
    for k, (y, x) in enumerate(((-0.215, -0.045), (-0.215, 0.045), (0.215, -0.045), (0.215, 0.045))):  # Standfüße
        parts.append(Part(f"foot{k}", box((x, y, low - 0.004), (0.014, 0.018, 0.008), 0.006, 1, 1), (24, 16), lambda p: np.broadcast_to(dark, p.shape), None, GEAR))
    return parts


def body_point(x, z, gap, back=False):
    """Oberfläche des Rumpfs samt Jacke bei x auf Höhe z."""
    cy, rx, ry, n = (np.interp(z, MALE[:, 0], MALE[:, k]) for k in range(1, 5))
    depth = (ry + gap) * max(1 - (abs(x) / (rx + gap)) ** n, 0) ** (1 / n)
    return np.array((x, cy + (-depth if back else depth), z))


def backpack():
    """Nylonrucksack mit Farbfeldern, Außentasche und Schultergurten."""
    teal, pink, purple, dark, yellow = rgb("1f8f8c"), rgb("d5487c"), rgb("4a3580"), rgb("242430"), rgb("e4b93c")

    def paint(p):
        x, y, z = np.moveaxis(p, -1, 0)
        slope = z - 1.235 + 0.35 * x
        c = np.where((slope > 0)[..., None], teal, purple)
        c = np.where((np.abs(slope) < 0.012)[..., None], yellow, c)
        c = np.where((z > 1.345)[..., None], pink, c)
        c = folds(p, c, (10, 10, 13), 331, 1.3, 0.5)
        zipper = np.abs(z - 1.345) - 0.006
        c = over(c, dark, smooth(0.0015, 0, zipper) * (y < -0.135))
        c = over(c, rgb("b9b6ae"), 0.8 * line(z - 1.345, 0.003, 0.001) * (y < -0.135) * (np.sin((x + y) * 1400) > -0.2))
        c = over(c, dark, 0.95 * line(np.abs(x) - 0.118, 0.007, 0.002) * (z < 1.34) * (y < -0.20))  # Riemen
        c = np.where((y > -0.137)[..., None], folds(p, np.broadcast_to(dark, p.shape), (12, 12, 12), 332, 0.8), c)
        return wear(c, p, 333, 0.25 * smooth(1.08, 1.0, z))

    levels = [(1.000, 0.112, 0.060, 0.03), (1.008, 0.132, 0.078, 0.04), (1.040, 0.146, 0.090, 0.05), (1.110, 0.151, 0.094, 0.05), (1.190, 0.150, 0.092, 0.05),
              (1.270, 0.146, 0.086, 0.05), (1.340, 0.138, 0.078, 0.05), (1.385, 0.122, 0.064, 0.05), (1.412, 0.090, 0.044, 0.04), (1.420, 0.050, 0.022, 0.02)]
    rings = []
    for z, hx, hy, r in levels:
        rings.append(box_ring(0, -0.122 - hy, hx, hy, r, z, 4, 8))
    body = crumple(np.array(rings), 0.008, (12, 12, 13), 334, smooth(-0.128, -0.16, np.array(rings)[..., 1]))
    parts = [Part("backpack", capped(body), (560, 220), paint, None, GEAR)]

    def pocket_paint(p):
        x, y, z = np.moveaxis(p, -1, 0)
        c = np.where((z > 1.172)[..., None], yellow, pink)
        dia = np.abs(x) / 0.030 + np.abs(z - 1.095) / 0.030
        c = np.where((dia < 1)[..., None], purple, np.where((dia < 1.35)[..., None], yellow, c))
        c = folds(p, c, (12, 12, 14), 335, 1.1, 0.5)
        c = over(c, dark, smooth(0.0065, 0.005, np.abs(z - 1.172)))
        c = over(c, rgb("b9b6ae"), 0.8 * line(z - 1.172, 0.003, 0.001) * (np.sin(x * 1400) > -0.2))
        return over(c, rgb("e8e2d2"), smooth(0.001, -0.001, np.maximum(np.abs(x - 0.070) - 0.004, np.abs(z - 1.155) - 0.014)))
    rings = [box_ring(0, -0.298, 0.108 - i, 0.036 - i * 0.8, 0.028, z, 1, 4)
             for z, i in ((1.022, 0.022), (1.030, 0.007), (1.060, 0.0), (1.130, 0.0), (1.180, 0.004), (1.205, 0.014), (1.214, 0.028))]
    parts.append(Part("pocket", crumple(capped(rings), 0.005, (16, 16, 16), 336), (340, 130), pocket_paint, None, GEAR))

    # Tragegurt: vom oberen Rand über die Schulter, vorn hinab und unter dem Arm zurück
    gap, path = 0.038, [((0.066, -0.150, 1.392), (0, -0.4, 1)), ((0.070, -0.118, 1.440), (0, -0.7, 1)), ((0.075, -0.070, 1.488), (0, -0.3, 1)),
                        ((0.079, -0.018, 1.503), (0, 0, 1)), ((0.083, 0.040, 1.484), (0, 0.5, 1))]
    for z, x in ((1.440, 0.088), (1.390, 0.095), (1.320, 0.102), (1.250, 0.109), (1.190, 0.120)):
        q = body_point(x, z, gap)
        path.append((tuple(q), (0.25, 1, 0.1 + 0.6 * float(smooth(1.38, 1.45, z)))))
    for ang, z in ((38, 1.150), (12, 1.120), (-14, 1.095), (-40, 1.075), (-58, 1.062), (-76, 1.055)):
        cy, rx, ry, n = (np.interp(z, MALE[:, 0], MALE[:, k]) for k in range(1, 5))
        c, s = math.cos(math.radians(ang)), math.sin(math.radians(ang))
        path.append((((rx + gap) * c ** (2 / n), cy + (ry + gap) * math.copysign(abs(s) ** (2 / n), s), z), (c, s, 0)))
    centers = np.array([a for a, _ in path])
    centers = np.concatenate([centers[:1], (centers[:-2] + 2 * centers[1:-1] + centers[2:]) / 4, centers[-1:]])
    count = len(centers)
    wide = np.where(np.arange(count) < 10, 0.0235, 0.0115)
    strap = tape(centers, [b for _, b in path], wide, 0.0055)

    def strap_paint(p):
        c = np.where((p[..., 2] < 1.185)[..., None], dark * 1.25, np.broadcast_to(purple, p.shape))
        c = c * (0.85 + 0.25 * (np.sin(p[..., 2] * 1500) > 0))[..., None]
        c = folds(p, c, (16, 16, 16), 337, 0.7, 0.2)
        buckle = np.abs(p[..., 2] - 1.187) - 0.014
        return over(c, dark * 0.7, smooth(0.001, -0.001, buckle) * (p[..., 1] > 0))
    right = Part("strapR", strap, (44, 220), strap_paint, None, GEAR)
    parts += [right, right.mirrored("strapL", None)]
    t = np.linspace(-1, 1, 7)
    loop = np.stack([t * 0.030, np.full(7, -0.150), 1.405 + 0.030 * (1 - t * t)], axis=-1)
    parts.append(Part("hang", tape(loop, np.stack([t * 0, t * 0 + 1, t * 0], axis=-1), 0.006, 0.0022), (16, 40), lambda p: np.broadcast_to(dark, p.shape), None, GEAR))
    return parts


def phone():
    """Mobiltelefon in Knochenform: Hörer unten in der hängenden Hand, am Ohr dann oben."""
    dark, grey = rgb("2b2c30"), rgb("8b897f")
    cx, cy = 0.2135, 0.010
    face = cx - 0.0215

    def paint(p):
        x, y, z = np.moveaxis(p, -1, 0)
        c = dark * (0.88 + 0.24 * noise(p, 700, 341))[..., None]
        v, u = -(z - 0.775), -(y - cy)  # v zeigt zum Hörer
        front = x < face + 0.006
        c = over(c, rgb("5d5e63"), 0.5 * smooth(face + 0.012, face + 0.004, x) * smooth(0.020, 0.024, np.abs(u)))
        screen = np.maximum(np.abs(u) - 0.0165, np.abs(v - 0.0385) - 0.0095)
        c = over(c, rgb("0f1012"), front * smooth(0.003, 0.002, screen))
        c = over(c, rgb("7f9a5c"), front * smooth(0.0004, -0.0004, screen))
        digits = (np.abs(v - 0.0385) < 0.0042) & (np.abs(u) < 0.013) & (u % 0.0052 < 0.0034)
        c = over(c, rgb("26331c"), 0.9 * front * digits)
        for row in range(5):
            for col in (-1, 0, 1):
                d = np.maximum(np.abs(u - col * 0.0118) - 0.0042, np.abs(v - 0.0165 + row * 0.0125) - 0.0036)
                tint = {(0, -1): "4f8f4a", (0, 1): "b04038"}.get((row, col), "d5d0c2")
                c = over(c, rgb("0f1012"), 0.8 * front * smooth(0.0022, 0.0010, d))
                c = over(c, rgb(tint), front * smooth(0.0003, -0.0003, d))
                c = over(c, dark, 0.8 * front * smooth(-0.0022, -0.0028, d) * (np.abs(u - col * 0.0118) < 0.0014))
        for k in range(4):  # Schlitze vor Hörer und Mikrofon
            c = over(c, rgb("060607"), front * (line(v - 0.070 - k * 0.0045, 0.0018, 0.0006) + (k < 2) * line(v + 0.071 + k * 0.0045, 0.0018, 0.0006)) * (np.abs(u) < 0.011))
        c = over(c, rgb("111113"), 0.8 * line(x - cx - 0.004, 0.0014, 0.0008))  # Gehäusenaht
        return over(c, grey, 0.35 * smooth(0.62, 0.8, fbm(p, 90, 342)) * smooth(0.018, 0.024, np.abs(u)))

    # Gehäuse, zu Hörer und Mikrofon hin nach vorn gezogen
    rows = [(-0.100, 0.0030, 0.0055), (-0.097, 0.0030, 0.0015), (-0.080, 0.0030, 0.0), (-0.060, 0.0, 0.0), (-0.025, 0.0, 0.0), (0.025, 0.0, 0.0),
            (0.058, 0.0, 0.0), (0.072, 0.0040, 0.0), (0.090, 0.0055, 0.0), (0.099, 0.0050, 0.0020), (0.102, 0.0045, 0.0065)]
    grid = [box_ring(cx - out / 2, cy, 0.0205 + out / 2 - i, 0.0265 - i, 0.008, 0.775 - v, 3, 2) for v, out, i in rows]
    parts = [Part("phone", capped(grid), (230, 200), paint, None, GEAR)]
    ax, ay = cx + 0.009, cy + 0.016
    aerial = tube([((ax, ay, 0.690), 0.0068, 0.0068), ((ax, ay, 0.655), 0.0064, 0.0064), ((ax, ay, 0.652), 0.0040, 0.0040), ((ax, ay, 0.555), 0.0034, 0.0034),
                   ((ax, ay, 0.552), 0.0052, 0.0052), ((ax, ay, 0.542), 0.0048, 0.0048), ((ax, ay, 0.540), 0.0004, 0.0004)], 8, axis=(0, 0, 1))
    parts.append(Part("aerial", aerial, (24, 90), lambda p: np.broadcast_to(dark * 0.8, p.shape) * (0.8 + 0.6 * smooth(0.002, 0.005, -(p[..., 0] - ax)))[..., None], None, GEAR))
    return parts


# --- Zusammenbauen -----------------------------------------------------------

BAGS = (plastic, dederon, suitcase, backpack, phone)


def make():
    """Alle Stücke in einen Atlas malen, je Stück ein Mesh."""
    sets = {make_parts.__name__: make_parts() for make_parts in BAGS}
    used = pack([p for parts in sets.values() for p in parts])
    canvas = np.full((ATLAS, ATLAS, 3), 0.5, dtype=np.float32)
    built = []
    for name, parts in sets.items():
        verts, faces, uvs = [], [], []
        for part in parts:
            (w, h), (ax, ay) = part.size, part.at
            rows, cols = part.grid.shape[:2]
            if not part.source:
                block = np.clip(part.paint(part.pixels()), 0, 1)
                canvas[ay - 3:ay + h + 3, ax - 3:ax + w + 3] = np.pad(block, ((3, 3), (3, 3), (0, 0)), "edge")
            start, wrap = len(verts), cols - 1
            verts += part.grid[:, :wrap].reshape(-1, 3).tolist()
            order = 1 if part.outward() else -1
            for i in range(rows - 1):
                for j in range(cols - 1):
                    quad = [(i, j), (i, j + 1), (i + 1, j + 1), (i + 1, j)][::order]
                    faces.append([start + a * wrap + b % wrap for a, b in quad])
                    uvs += [((ax + 0.5 + (cols - 1 - b if part.source else b) / (cols - 1) * (w - 1)) / ATLAS,
                             (ay + 0.5 + a / (rows - 1) * (h - 1)) / ATLAS) for a, b in quad]
        mesh = bpy.data.meshes.new(name)
        mesh.from_pydata(verts, [], faces)
        mesh.uv_layers.new(name="UVMap").data.foreach_set("uv", np.array(uvs, dtype=np.float32).ravel())
        mesh.attributes.new("_zone", "FLOAT", "POINT").data.foreach_set("value", np.full(len(verts), GEAR, dtype=np.float32))
        mesh.polygons.foreach_set("use_smooth", [True] * len(faces))
        obj = bpy.data.objects.new(name, mesh)
        bpy.context.scene.collection.objects.link(obj)
        bm = bmesh.new()
        bm.from_mesh(mesh)
        bmesh.ops.dissolve_degenerate(bm, dist=1e-5, edges=bm.edges[:])
        bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context="VERTS")
        bm.to_mesh(mesh)
        bm.free()
        mesh.calc_loop_triangles()
        print(f"{name}: {len(mesh.loop_triangles)} Dreiecke, tiefster Punkt {min(v[2] for v in verts):.3f}")
        built.append(obj)
    print(f"Atlas {used} von {ATLAS} Zeilen belegt")
    look = material("bags", tex=image("bags_color", canvas), roughness=0.55)
    for obj in built:
        obj.data.materials.append(look)
    shade_all(built)
    return built


def shade_all(objects):
    """Kontaktschatten für alle Stücke in den gemeinsamen Atlas. shade() räumt nur ein Objekt auf,
    deshalb werden sie kurz zu einem verbunden, weit genug auseinander."""
    twins = []
    for k, obj in enumerate(objects):
        twin = obj.copy()
        twin.data = obj.data.copy()
        twin.data.transform(Matrix.Translation((k * 3.0, 0, 0)))
        bpy.context.scene.collection.objects.link(twin)
        obj.hide_render = True
        twins.append(twin)
    shade(join(twins, "bags_bake"), distance=0.12)
    bpy.data.objects.remove(bpy.data.objects["bags_bake"], do_unlink=True)
    for obj in objects:
        obj.hide_render = False


if __name__ == "__main__":
    reset()
    pieces = make()
    export("bags", export_attributes=True, export_animations=False, export_image_format="JPEG", export_image_quality=88)
    if "--" in sys.argv:
        out = sys.argv[sys.argv.index("--") + 1]
        views = {"plastic": ((0, 0, -0.27), 1.15), "dederon": ((0, 0, -0.24), 1.05), "suitcase": ((0, 0, -0.24), 1.25), "backpack": ((0, -0.1, 1.24), 1.35), "phone": ((0.215, 0.01, 0.73), 0.55)}
        for piece in pieces:
            for other in pieces:
                other.hide_render = other is not piece
            at, away = views[piece.name]
            for k, d in enumerate(((1, 0.45, 0.25), (-0.75, -1, 0.35))):
                if piece.name == "phone":
                    d = ((-1, 0.4, 0.1), (0.8, 1, -0.2))[k]
                d = Vector(d).normalized() * away
                preview(f"{out}/{piece.name}{k}.png", tuple(Vector(at) + d), at, fov=36, size=(600, 600))
