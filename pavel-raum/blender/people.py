"""Passanten: überzeichnete Köpfe, Berliner Mode um 1990. Baukasten in figure.py.

Blender -b --factory-startup --python blender/people.py [-- <Vorschauordner>]
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from figure import *  # noqa: E402,F403

# --- Personen ----------------------------------------------------------------

def ronny():
    """Vokuhila, Schnauzer, Trainingsanzug aus Ballonseide."""
    tone, hair = "d3a183", "8a6236"

    def hairline(x, y, z):
        """Positiv unter dem Haar: hohe Stirn, Koteletten, Ohren frei, hinten lang."""
        ax = np.abs(x)
        fringe = 0.020 * (noise(np.stack([x, 0 * x, 0 * x], axis=-1), (62, 1, 1), 5) - 0.5)
        front = z - (0.180 + fringe - 0.35 * np.clip(ax - 0.040, 0, 1))
        side = np.minimum(z - (0.096 + 1.6 * np.clip(y - 0.024, 0, 1)), 0.036 - y)
        side = np.minimum(side, 0.03 * (np.hypot((y + 0.014) / 0.020, (z - 0.110) / 0.032) - 1))
        back = np.minimum(-0.036 - y, z - 0.03)
        return np.maximum(np.maximum(front, side), back)

    f = {**FACE, "nose": 0.036, "nosewide": 1.3, "hook": 0.72, "brow": 0.0085, "jaw": 1.06, "wide": 0.93, "chin": 0.010,
         "cheek": 0.007, "hollow": 0.007, "droop": 0.0045, "stubble": 0.45, "age": 0.9, "lid": 0.55,
         "tall": 1.06, "iris": "6f8791", "browtilt": -0.16, "browsize": 1.35, "hair": hair, "hairline": hairline}
    base = head_grid(f)

    def thick(x, y, z):
        q = np.stack([x, y, z], axis=-1)
        cover = smooth(-0.004, 0.012, hairline(x, y, z))
        crown = 0.007 + 0.018 * smooth(0.185, 0.235, z)
        clumps = 0.017 * (fbm(q, (62, 34, 18), 15, 2) - 0.42)
        flat = 1 - 0.55 * smooth(0.052, 0.070, np.abs(x)) * smooth(0.19, 0.13, z)
        return -0.010 + cover * (0.010 + (crown + clumps) * flat)

    # Nackenmatte
    mat = tube([((0, -0.050, 1.690), 0.060, 0.044, 2.3), ((0, -0.066, 1.640), 0.072, 0.044, 2.4),
                ((0, -0.076, 1.590), 0.077, 0.040, 2.5), ((0, -0.088, 1.540), 0.080, 0.032, 2.6),
                ((0, -0.102, 1.495), 0.084, 0.024, 2.6), ((0, -0.118, 1.452), 0.077, 0.017, 2.5),
                ((0, -0.126, 1.425), 0.066, 0.008, 2.2), ((0, -0.127, 1.420), 0.004, 0.002)], 18, axis=(0, 0, 1))
    mat = crumple(mat, 0.013, (60, 34, 9), 19)
    mat[-3:, :, 2] += 0.030 * (noise(mat[-3:], (70, 10, 1), 23) - 0.5)

    # Schnauzer, an den Enden hängend
    tache = []
    for t in np.linspace(-1, 1, 11):
        a = abs(t)
        r = 0.0008 if a == 1 else 0.0088 * (1 - 0.55 * a ** 2)
        tache.append(((t * 0.036, HEAD[1] + 0.101 - 0.021 * a ** 1.8, HEAD[2] + 0.0745 - 0.017 * a ** 2.2),
                      r * 0.78, r * 1.12))
    tache = crumple(tube(tache, 8, axis=(1, 0, 0)), 0.0014, (200, 80, 80), 27)

    parts = [
        Part("head", base + HEAD, (460, 400), paint_face(f, tone), only("head"), SKIN),
        *ears(tone), hair_cap(f, base, thick),
        Part("mullet", mat, (250, 150), paint_hair(hair, (120, 120, 9)), torso_weights, HAIR),
        Part("moustache", tache, (56, 130), paint_hair(hair, (330, 40, 40), 0.9), only("head"), HAIR),
        neck(tone), *hands(tone),
    ]
    purple, teal, pink, white = rgb("5b3a86"), rgb("1f8c8d"), rgb("d8487e"), rgb("e4e0d6")

    def silk(p, c, seed, size=(9, 9, 15)):
        """Dünner, glänzender Knitterstoff."""
        return folds(p, c, size, seed, 1.0, 0.6)

    def paint_jacket(p):
        x, y, z = np.moveaxis(p, -1, 0)
        ax, front = np.abs(x), y > 0
        # Farbblöcke: lila unten, türkis oben, dazwischen ein rosa Keil mit weißen Paspeln
        band = z - np.where(front, 1.245 + 0.55 * ax, 1.30 - 0.35 * ax)
        c = np.where((band > 0)[..., None], teal, purple)
        c = np.where(((band < 0) & (band > -0.058))[..., None], pink, c)
        c = over(c, white, line(band, 0.009, 0.002))
        c = over(c, white, line(band + 0.058, 0.005, 0.002))
        c = silk(p, c, 41)
        # Bündchen
        ribs = 0.62 + 0.38 * np.abs(np.sin(np.arctan2(x, y) * 60))
        c = over(c, purple * 0.62 * ribs[..., None], smooth(0.972, 0.966, z))
        c = over(c, purple * 0.25, 0.8 * line(z - 0.970, 0.003, 0.004))
        # Offener Kragen mit Unterhemd, darunter Reißverschluss
        vee = np.where(front, 0.054 * smooth(1.300, 1.46, z) - ax, -1)
        shirt = white * (0.80 + 0.22 * fbm(p, (60, 60, 24), 47))[..., None]
        c = over(c, shirt, smooth(0, 0.0015, vee))
        c = over(c, purple * 0.3, 0.8 * line(vee, 0.0035, 0.003) * (z > 1.30))
        zipper = front & (z < 1.303)
        c = over(c, purple * 0.33, zipper * line(x, 0.012, 0.002))
        teeth = 0.55 + 0.45 * (np.sin(z * 1500) > 0)
        c = over(c, rgb("b9b6ae") * teeth[..., None], zipper * line(x, 0.0045, 0.0008))
        # Schräge Taschen
        for s in (-1, 1):
            d, _ = segment(p[..., [0, 2]], (s * 0.088, 1.115), (s * 0.128, 1.015))
            c = over(c, purple * 0.22, 0.9 * front * line(d, 0.004, 0.003))
            c = over(c, white, 0.7 * front * line(d - 0.0055, 0.002, 0.0015) * (s * x > 0.1))
        return c

    jacket = tube([((0, 0.004, 0.925), 0.157, 0.104, 2.3), ((0, 0.004, 0.945), 0.160, 0.110, 2.3),
                   ((0, 0.004, 0.968), 0.161, 0.112, 2.3), ((0, 0.006, 0.985), 0.174, 0.126, 2.3),
                   ((0, 0.007, 1.03), 0.180, 0.131, 2.3), ((0, 0.007, 1.10), 0.178, 0.128, 2.3),
                   ((0, 0.005, 1.17), 0.180, 0.126, 2.35), ((0, 0.003, 1.24), 0.188, 0.128, 2.4),
                   ((0, 0.000, 1.31), 0.197, 0.127, 2.5), ((0, -0.004, 1.365), 0.197, 0.119, 2.5),
                   ((0, -0.009, 1.405), 0.181, 0.106, 2.4), ((0, -0.014, 1.435), 0.146, 0.092, 2.2),
                   ((0, -0.018, 1.458), 0.103, 0.079, 2.1), ((0, -0.019, 1.476), 0.072, 0.070, 2.0)],
                  22, axis=(0, 0, 1))
    loose = smooth(0.975, 1.02, jacket[..., 2]) * (1 - smooth(1.36, 1.43, jacket[..., 2]))
    jacket = crumple(jacket, 0.011, (13, 13, 17), 43, loose)
    parts.append(Part("jacket", jacket, (500, 300), paint_jacket, torso_weights, TOP))

    def paint_collar(p):
        c = silk(p, np.broadcast_to(teal, p.shape), 51, (22, 22, 22))
        return over(c, white, line(p[..., 2] - 1.512 - 0.25 * np.maximum(-p[..., 1], 0), 0.005, 0.002))
    # Stehkragen, vorn offen: außen hoch, innen wieder hinunter
    collar = []
    a = np.radians(np.linspace(-90 - 146, -90 + 146, 17))
    ahead = np.sin(a)
    for r, z in ((0.074, 1.452), (0.081, 1.485), (0.084, 1.515), (0.079, 1.522), (0.070, 1.512), (0.063, 1.470)):
        upper = z > 1.48
        flare = 1 + 0.10 * smooth(0.2, 0.9, ahead) * upper
        collar.append(np.stack([np.cos(a) * r * flare, ahead * r * flare * 1.02 - 0.016,
                                z + 0.012 * np.clip(-ahead, 0, 1) * upper - 0.022 * smooth(0.3, 0.85, ahead)], axis=-1))
    parts.append(Part("collar", collar, (220, 60), paint_collar, torso_weights, TOP, closed=False))

    def paint_sleeve(p):
        x, y, z = np.moveaxis(p, -1, 0)
        c = np.where((z > 1.275)[..., None], teal, purple)
        c = np.where(((z < 1.275) & (z > 1.215))[..., None], pink, c)
        for at in (1.275, 1.215):
            c = over(c, white, line(z - at, 0.007, 0.002))
        c = over(c, white, line(y + 0.002, 0.012, 0.002) * (x > 0.24) * (z < 1.21))
        c = silk(p, c, 61, (8, 8, 19))
        c = over(c, purple * 0.3, 0.55 * line(z - 1.118 + 0.5 * np.maximum(y, 0), 0.006, 0.010) * smooth(-0.01, 0.03, y))
        ribs = 0.62 + 0.38 * np.abs(np.sin(np.arctan2(x - 0.253, y - 0.01) * 26))
        return over(c, purple * 0.62 * ribs[..., None], smooth(0.902, 0.897, z))

    sleeve = tube([((0.138, -0.008, 1.378), 0.042, 0.058), ((0.170, -0.007, 1.368), 0.050, 0.068),
                   ((0.195, -0.006, 1.348), 0.058, 0.073), ((0.213, -0.005, 1.310), 0.061, 0.073),
                   ((0.224, -0.007, 1.265), 0.061, 0.070), ((0.231, -0.010, 1.200), 0.060, 0.067),
                   ((0.236, -0.013, 1.150), 0.061, 0.067), ((0.239, -0.013, 1.115), 0.058, 0.062),
                   ((0.243, -0.009, 1.080), 0.060, 0.064), ((0.248, -0.002, 1.020), 0.058, 0.061),
                   ((0.252, 0.005, 0.965), 0.056, 0.059), ((0.254, 0.009, 0.925), 0.052, 0.055),
                   ((0.255, 0.011, 0.902), 0.037, 0.041), ((0.255, 0.012, 0.872), 0.034, 0.038),
                   ((0.255, 0.012, 0.866), 0.024, 0.028)], 14, axis=(0, 0, 1))
    # Die ersten Ringe liegen schräg über der Schulter statt waagerecht.
    for i, tilt in ((0, 76), (1, 62), (2, 40), (3, 16)):
        mid = sleeve[i, :-1].mean(axis=0)
        q, a = sleeve[i] - mid, math.radians(tilt)
        sleeve[i] = mid + np.stack([q[:, 0] * math.cos(a), q[:, 1], q[:, 0] * math.sin(a)], axis=-1)
    puff = smooth(0.905, 0.94, sleeve[..., 2]) * (1 - smooth(1.33, 1.38, sleeve[..., 2]))
    sleeve = crumple(sleeve, 0.011, (17, 17, 26), 63, puff)

    def sleeve_weights(s):
        def weights(p):
            chest = 1 - smooth(0.150, 0.205, np.abs(p[..., 0]))
            return {**{k: v * (1 - chest) for k, v in arm_weights(s)(p).items()}, "chest": chest}
        return weights
    parts += pair(Part("sleeveR", sleeve, (230, 330), paint_sleeve, sleeve_weights("R"), TOP), sleeve_weights)

    def paint_pants(p):
        x, y, z = np.moveaxis(p, -1, 0)
        ax = np.abs(x)
        c = np.broadcast_to(purple * 0.94, p.shape)
        # Streifen an der Außenseite
        out = np.arctan2(y, np.maximum(ax - 0.08, 1e-4)) * 0.085
        side = (ax > 0.10) & (z < 0.985)
        c = np.where((side & (np.abs(out) < 0.022))[..., None], teal, c)
        for at in (-0.022, 0.022):
            c = over(c, white, side * line(out - at, 0.006, 0.002))
        c = folds(p, c, (8, 8, 14), 71, 1.7, 0.45)
        for at in (0.470, 0.445):  # Kniefalten
            c = over(c, purple * 0.3, 0.4 * line(z - at - 0.1 * ax, 0.004, 0.010) * smooth(0.0, 0.05, y))
        return over(c, purple * 0.5, 0.8 * smooth(0.128, 0.120, z))

    hips = tube([((0, 0.0, 0.806), 0.008, 0.008), ((0, 0.0, 0.812), 0.036, 0.050), ((0, 0.0, 0.840), 0.062, 0.080),
                 ((0, 0.001, 0.885), 0.100, 0.096, 2.3), ((0, 0.002, 0.935), 0.135, 0.102, 2.3),
                 ((0, 0.002, 0.990), 0.142, 0.096, 2.3)], 18, axis=(0, 0, 1))
    parts.append(Part("hips", hips, (260, 90), paint_pants, torso_weights, LEGS))
    leg = tube([((0.070, 0.002, 0.965), 0.072, 0.090), ((0.074, 0.002, 0.928), 0.077, 0.097),
                ((0.084, 0.002, 0.865), 0.086, 0.106),
                ((0.090, 0.002, 0.800), 0.083, 0.102), ((0.094, 0.004, 0.710), 0.081, 0.096),
                ((0.097, 0.006, 0.610), 0.077, 0.090), ((0.099, 0.009, 0.525), 0.073, 0.084),
                ((0.100, 0.010, 0.480), 0.071, 0.081), ((0.100, 0.007, 0.435), 0.071, 0.080),
                ((0.101, 0.000, 0.350), 0.072, 0.081), ((0.101, -0.008, 0.260), 0.071, 0.080),
                ((0.101, -0.013, 0.185), 0.070, 0.078), ((0.101, -0.014, 0.142), 0.064, 0.072),
                ((0.101, -0.014, 0.122), 0.047, 0.054), ((0.101, -0.014, 0.096), 0.044, 0.050),
                ((0.101, -0.014, 0.088), 0.030, 0.034)], 14, axis=(0, 0, 1))
    leg = crumple(leg, 0.013, (15, 15, 19), 73, smooth(0.12, 0.17, leg[..., 2]) * (1 - smooth(0.78, 0.86, leg[..., 2])))
    parts += pair(Part("legR", leg, (240, 360), paint_pants, leg_weights("R"), LEGS), leg_weights)

    def paint_trainer(p):
        x, y, z = np.moveaxis(p, -1, 0)
        side = np.abs(x - 0.106)
        edge = z - 0.0205 - 0.010 * smooth(0.10, 0.19, y)  # Oberkante der Sohle
        c = white * (0.84 + 0.18 * fbm(p, 55, 81))[..., None]
        for k in range(3):  # Schrägstreifen
            c = over(c, pink if k == 1 else purple, line((y - 0.005 - k * 0.020) - (z - 0.045) * 0.8, 0.009, 0.0015)
                     * (z > 0.026) * (z < 0.082) * (side > 0.022))
        c = over(c, white * 0.5, 0.7 * line(y - 0.112 - 6 * side ** 2, 0.002, 0.002) * (z > 0.03))
        for k in range(5):  # Schnürsenkel
            c = over(c, rgb("f4f2ea"), line(y - 0.020 - k * 0.015, 0.0065, 0.0012) * (side < 0.019) * (z > 0.06))
            c = over(c, white * 0.32, 0.7 * line(y - 0.0275 - k * 0.015, 0.0040, 0.002) * (side < 0.019) * (z > 0.06))
        c = over(c, rgb("c9c2b2") * (0.86 + 0.2 * noise(p, 90, 83))[..., None], smooth(0, -0.001, edge))
        c = over(c, rgb("6b6459"), 0.8 * line(edge, 0.0018, 0.0014))
        return over(c, rgb("6b5a44"), 0.40 * smooth(0.45, 0.8, fbm(p, 40, 85)) * smooth(0.05, 0.0, z))
    parts += pair(shoe(paint_trainer), leg_weights)
    return parts


def petra():
    """Dauerwelle, Stonewashed-Jeansjacke, Karottenjeans."""
    f = {**FACE, "jaw": 0.79, "nose": 0.023, "nosewide": 0.85, "brow": 0.0005, "cheek": 0.008, "lips": 0.007, "chin": 0.006,
         "droop": -0.0025, "stubble": 0.0, "age": 0.22, "tired": 0.45, "lashes": 0.9, "lid": 0.75, "eye": 1.14, "iris": "4d6b4a", "browsize": 0.6, "browtilt": 0.10,
         "hair": "b5894a", "lipstick": "b8344a", "shadow": "4f86a8", "blush": 0.85, "wide": 0.95,
         "hairline": hairline(0.186, 0.95, ears=False, sideburn=0.060, burn_y=0.020, jag=0.034)}
    curls = paint_curls(f["hair"])
    puff = coif(f, 0.030, 0.034, 0.044, (50, 50, 34), extra=lambda x, y, z: -0.016 * smooth(0.0, 0.08, y) + 0.008 * smooth(0.24, 0.252, z))
    _, parts = person(f, "dcae93", puff, slim=0.86, nails="b8344a", size=(330, 200), paint=curls)
    parts.append(curtain("curls", [(1.755, -0.006, 0.092, 0.100, 0.040), (1.700, -0.008, 0.112, 0.118, 0.045), (1.655, -0.014, 0.120, 0.126, 0.048), (1.610, -0.020, 0.126, 0.132, 0.050), (1.555, -0.026, 0.132, 0.134, 0.050),
                                   (1.500, -0.032, 0.130, 0.128, 0.042), (1.450, -0.036, 0.112, 0.110, 0.022)],
                         126, (300, 180), f["hair"], jag=0.034, freq=(52, 52, 34), paint=curls))
    white = rgb("e9e4da")

    def jacket(p):
        x, y, z = np.moveaxis(p, -1, 0)
        ax, front = np.abs(x), y > 0
        c = denim(p, 101)
        c = stitch(c, z - 1.300 - 0.10 * ax)
        for at in (0.045, 0.098):
            c = stitch(c, (ax - at - (z - 1.05) * 0.10) + (z > 1.30) * 9)
        c = over(c, c * 0.55, 0.5 * front * (ax > 0.062) * (ax < 0.118) * line(z - 1.272, 0.032, 0.002))  # Taschenklappe
        for sx in (-1, 1):
            c = button(c, p, (sx * 0.090, 1.268), "c9a55c", 0.0045)
        # offen getragen, darunter weißes Shirt, Gürtel und Jeans
        gap = np.where(y > 0, 0.030 + 0.030 * smooth(1.10, 1.44, z) + 0.012 * smooth(1.1, 0.98, z) - ax, -1)
        inner = cloth(p, white, 103, depth=0.8)
        inner = np.where((z < 1.005)[..., None], denim(p, 104, "3f5c80"), inner)
        inner = np.where(((z < 1.022) & (z > 0.985))[..., None], rgb("6b3b22"), inner)
        inner = over(inner, rgb("d8b45a"), 0.9 * (ax < 0.016) * (np.abs(z - 1.003) < 0.015) * ((ax > 0.010) | (np.abs(z - 1.003) > 0.009)))
        c = over(c, inner, front * smooth(0, 0.0015, gap))
        c = over(c, c * 0.3, 0.9 * front * line(gap, 0.004, 0.004))
        for k in range(5):
            c = button(c, p, (0.052 + 0.014 * k / 4, 1.05 + k * 0.062), "c9a55c", 0.0045)
        below = z < 0.985
        c = np.where((below & (gap < 0))[..., None], denim(p, 104, "3f5c80"), c)
        return stitch(c, z - 0.988 + (gap > 0) * 9)
    parts.append(torso("jacket", jacket, FEMALE, 0.925, 0.016, bust=0.020, square=0.010))

    def sleeve(p):
        z = p[..., 2]
        c = denim(p, 105)
        c = stitch(c, z - 0.918)
        return stitch(c, z - 1.375 + (np.abs(p[..., 0]) - 0.18) * 1.0)
    parts += sleeves(sleeve, 0.017, slim=0.018, cuff=(0.915, 0.011))
    parts.append(shirt_collar(lambda p: stitch(denim(p, 106), p[..., 2] - 1.466, "c48a4a"), 0.006, 0.020))
    parts += trousers(lambda p: stitch(denim(p, 104, "3f5c80", 0.75), p[..., 2] - 0.085), CARROT, 0.075)
    parts += pair(shoe(plain_shoe("d9d4c8", "b8b0a0", lace="f2efe6"), wide=0.9), leg_weights)
    return parts


def guenter():
    """Halbglatze, dicke Hornbrille, beiger Blouson, Bundfaltenhose."""
    f = {**FACE, "nose": 0.033, "nosewide": 1.45, "hook": 1.25, "brow": 0.004, "jaw": 1.12, "wide": 1.04, "chin": 0.002, "cheek": 0.008,
         "hollow": -0.004, "droop": 0.006, "stubble": 0.25, "age": 1.0, "lid": 0.7, "tall": 1.05, "iris": "6b5636", "browsize": 0.9,
         "hair": "6f6458", "hairline": hairline(0.300, 0.0, sideburn=0.092, burn_y=0.012)}
    full = f["hairline"]

    def rim(x, y, z):  # Haarkranz: nur seitlich und hinten unterhalb der Glatze
        bald = 0.196 - 0.35 * np.clip(y + 0.02, 0, 1) - z
        return np.minimum(full(x, y, z), bald)
    f["hairline"] = rim
    side = coif(f, 0.010, 0.010, 0.010)
    _, parts = person(f, "dca78a", side, fringe=0)
    for k in range(4):  # übergekämmte Strähnen
        y = 0.030 - k * 0.020
        t = np.linspace(-1, 1, 9)
        rows = [((0.070 * v, y - 0.010 * v, HEAD[2] + 0.268 - 0.050 * abs(v) ** 2.6 - 0.10 * max(y, 0) - 0.006 * (k == 0)), 0.0042 * (1 - v * v) + 0.0008, 0.0024) for v in t]
        parts.append(Part(f"strand{k}", tube(rows, 5, axis=(1, 0, 0)), (24, 60), paint_hair("6f6458", (40, 300, 300)), only("head"), HAIR))
    parts += glasses("3a2418", 0.0255, 0.0200, 3.2, 0.0036)
    beige, shirt = rgb("b9a27c"), rgb("c3cfd6")

    def blouson(p):
        x, y, z = np.moveaxis(p, -1, 0)
        ax, front = np.abs(x), y > 0
        c = cloth(p, beige, 111, gloss=0.15)
        c = over(c, beige * 0.5, 0.8 * line(z - 1.330 - 0.05 * ax, 0.003, 0.003))
        ribs = 0.7 + 0.3 * np.abs(np.sin(around(p) * 420))
        c = over(c, rgb("7d6a4c") * ribs[..., None], smooth(0.974, 0.968, z))
        vee = np.where(front, 0.050 * smooth(1.335, 1.46, z) - ax, -1)
        under = cloth(p, shirt, 112, depth=0.6)
        under = np.where((np.abs(x % 0.012 - 0.006) < 0.0010)[..., None], rgb("7f95a6"), under)
        tie = 0.011 + 0.008 * smooth(1.44, 1.33, z)
        under = over(under, rgb("7a3030") * (0.75 + 0.5 * (np.sin((z + x) * 420) > 0.2))[..., None], smooth(0.001, -0.001, ax - tie))
        c = over(c, under, smooth(0, 0.0015, vee))
        c = over(c, beige * 0.35, 0.8 * line(vee, 0.0035, 0.003) * (z > 1.32))
        zipper = front & (z < 1.336)
        c = over(c, beige * 0.45, zipper * line(x, 0.014, 0.003))
        c = over(c, rgb("8f8674"), zipper * line(x, 0.004, 0.0008))
        for sx in (-1, 1):
            d, _ = segment(p[..., [0, 2]], (sx * 0.080, 1.120), (sx * 0.122, 1.030))
            c = over(c, beige * 0.35, 0.9 * front * line(d, 0.005, 0.003))
        return c
    parts.append(torso("jacket", blouson, MALE, 0.925, 0.022, hem=(0.970, 0.011), belly=0.050))
    parts += sleeves(lambda p: over(cloth(p, beige, 113, gloss=0.15), rgb("7d6a4c") * (0.7 + 0.3 * np.abs(np.sin(np.arctan2(p[..., 0] - 0.254, p[..., 1] - 0.01) * 22)))[..., None],
                                    smooth(0.904, 0.898, p[..., 2])), 0.020, cuff=(0.900, 0.008))
    parts.append(shirt_collar(lambda p: cloth(p, beige * 0.96, 114, depth=0.6), 0.004, 0.018))

    def slacks(p):
        c = cloth(p, rgb("5d5648"), 115, depth=0.9)
        ax = np.abs(p[..., 0])
        crease = line(ax - np.interp(p[..., 2], LEG[::-1, 0], LEG[::-1, 1]), 0.003, 0.004) * (p[..., 1] > 0)
        return over(over(c, c * 0.45, 0.6 * line(ax - np.interp(p[..., 2], LEG[::-1, 0], LEG[::-1, 1]) - 0.005, 0.003, 0.005) * (p[..., 1] > 0)), c * 1.4, 0.6 * crease)
    parts += trousers(slacks, WIDE, 0.055)
    parts += pair(shoe(plain_shoe("4a2e1f", lace="2a1a12")), leg_weights)
    return parts


def erna():
    """Ältere Frau, graue Locken, geblümte Kittelschürze über der Strickjacke."""
    f = {**FACE, "jaw": 1.02, "nose": 0.036, "nosewide": 1.15, "hook": 1.5, "brow": 0.002, "cheek": 0.009, "hollow": 0.008, "lips": 0.0,
         "chin": 0.013, "droop": 0.0025, "stubble": 0.0, "age": 1.35, "lid": 0.5, "eye": 0.92, "iris": "5d7c92", "browsize": 0.5, "browtilt": -0.22,
         "hair": "b9b4ac", "lipstick": "a85a56", "blush": 0.75, "tall": 0.97, "hairline": hairline(0.176, 0.45, ears=True, sideburn=0.105, nape=0.045)}
    _, parts = person(f, "dbb09a", coif(f, 0.020, 0.030, 0.026, (60, 60, 60)), slim=0.9, paint=paint_curls(f["hair"], 0.8))
    parts += glasses("9a6a52", 0.0225, 0.0165, 2.2, 0.0022)
    parts += earrings("d9c27a", 0.006, 0.003)
    wool, ground = rgb("8a4f63"), rgb("3f5a86")

    def apron(p):
        x, y, z = np.moveaxis(p, -1, 0)
        ax, front = np.abs(x), y > 0
        c = flowers(p, np.broadcast_to(ground, p.shape), ("d9667a", "e9dfd0", "d99a4a"), 0.036, 3)
        c = folds(p, c, (8, 8, 8), 121, 0.9)
        c = over(c, rgb("e9dfd0"), 0.9 * front * line(x - 0.012, 0.010, 0.001))
        for k in range(9):
            c = button(c, p, (0.012, 0.64 + k * 0.078), "f3ede0", 0.0065)
        for sx in (-1, 1):  # aufgesetzte Taschen
            box = np.maximum(np.abs(x - sx * 0.090) - 0.042, np.abs(z - 0.895) - 0.052)
            c = over(c, ground * 0.4, 0.8 * front * line(box, 0.003, 0.002))
            c = over(c, rgb("e9dfd0"), 0.9 * front * (box < 0) * (z > 0.930))
        # Ausschnitt und Armlöcher geben die Strickjacke frei
        neck_line = np.where(front, 1.335 + 1.25 * ax, 1.425) - z
        arm = (0.128 + 0.25 * np.clip(1.30 - z, 0, 0.2)) - ax
        inside = np.minimum(neck_line, np.where(z > 1.17, arm, 1))
        jumper = knit(p, wool, 122, 0.008)
        vee = np.where(front, 0.030 * smooth(1.395, 1.46, z) - ax, -1)
        jumper = over(jumper, rgb("e6ddcf"), smooth(0, 0.0015, vee))
        c = over(c, rgb("e9dfd0"), smooth(0.009, 0.007, inside))
        return over(jumper, c, smooth(0, 0.001, inside))
    parts.append(torso("apron", apron, FEMALE, 0.56, 0.020, belly=0.030, bust=0.024, flare=0.020, size=(480, 340)))
    parts += sleeves(lambda p: over(knit(p - (0.24, 0, 0), wool, 123, 0.008, 0.05), wool * 0.6, 0.6 * smooth(0.905, 0.900, p[..., 2])), 0.017, slim=0.014, cuff=(0.905, 0.009))
    parts.append(shirt_collar(lambda p: cloth(p, rgb("e6ddcf"), 124, depth=0.4), -0.010, 0.010))
    parts += stockings("b98d6e")
    parts += pair(shoe(plain_shoe("5a4a42", skin="b98d6e"), wide=0.98), leg_weights)
    return parts


def micha():
    """Lange Haare, Ziegenbart, schwarze Lederjacke, enge Jeans, hohe Schuhe."""
    f = {**FACE, "nose": 0.031, "nosewide": 0.95, "hook": 0.8, "brow": 0.007, "jaw": 0.92, "wide": 0.90, "chin": 0.010, "cheek": 0.009, "hollow": 0.010,
         "droop": 0.003, "stubble": 0.6, "age": 0.7, "lid": 0.45, "tall": 1.08, "iris": "4a3a28", "browsize": 1.2, "browtilt": -0.05,
         "hair": "2b211c", "hairline": hairline(0.196, 0.9, ears=False, sideburn=0.05, burn_y=0.014, jag=0.006)}
    part_line = lambda x, y, z: -0.010 * bump(x, 0, 0.006) * smooth(0.15, 0.2, z)  # noqa: E731
    base, parts = person(f, "c99676", coif(f, 0.010, 0.014, 0.008, (80, 40, 10), extra=part_line), fringe=0)
    parts.append(curtain("mane", [(1.735, -0.014, 0.080, 0.102, 0.022), (1.670, -0.018, 0.090, 0.108, 0.024), (1.590, -0.026, 0.098, 0.108, 0.026), (1.510, -0.036, 0.108, 0.108, 0.024),
                                  (1.430, -0.046, 0.118, 0.106, 0.018), (1.355, -0.056, 0.118, 0.100, 0.006)], 112, (320, 190), f["hair"], ragged=0.06))
    parts.append(beard(f, base, 0.014, 0.046, 0.0, 0.021, length=0.030, size=(150, 60)))
    parts.append(moustache(f["hair"], 0.031, 0.0055, 0.024))
    black, tee = rgb("2b2a2d"), rgb("5a5f5c")

    def jacket(p):
        x, y, z = np.moveaxis(p, -1, 0)
        ax, front = np.abs(x), y > 0
        c = leather(p, black, 131)
        c = over(c, black * 0.3, 0.8 * line(z - 1.325, 0.003, 0.003))
        gap = np.where(front, 0.026 + 0.075 * smooth(1.05, 1.42, z) - np.abs(x + 0.010), -1)
        inner = cloth(p, tee, 132, depth=0.8)
        # Bandshirt mit erfundenem Zeichen: Mondsichel über drei Wellen
        w = z - 1.285
        moon = np.maximum(np.hypot(x, w) - 0.034, 0.031 - np.hypot(x - 0.014, w - 0.008))
        waves = np.min([np.abs(z - 1.236 + k * 0.012 - 0.003 * np.sin(x * 210)) for k in range(3)], axis=0)
        worn = 0.9 * smooth(0.25, 0.45, noise(p, 260, 134))
        inner = over(inner, rgb("d6cfc0"), worn * np.maximum(smooth(0.001, -0.001, moon), line(waves, 0.004, 0.001) * (ax < 0.042)))
        inner = np.where((z < 1.00)[..., None], denim(p, 133, "2e3a4c", 0.35), inner)
        inner = np.where(((z < 1.015) & (z > 0.98))[..., None], black * 0.8, inner)
        inner = over(inner, rgb("c9c6bd"), 0.9 * (ax < 0.014) * (np.abs(z - 0.998) < 0.014))
        c = over(c, inner, front * smooth(0, 0.0015, gap))
        c = over(c, rgb("b9b6ae"), 0.85 * front * line(gap + 0.003, 0.004, 0.001) * (0.5 + 0.5 * (np.sin(z * 1500) > 0)))
        c = over(c, black * 1.9, 0.5 * front * line(gap + 0.040 * smooth(1.18, 1.36, z), 0.003, 0.003) * (z > 1.19))  # Revers
        for sx in (-1, 1):
            d, t = segment(p[..., [0, 2]], (sx * 0.078, 1.140), (sx * 0.135, 1.095))
            c = over(c, rgb("b9b6ae"), 0.9 * front * line(d, 0.004, 0.001))
        low = z < 0.975
        return np.where((low & (gap < 0))[..., None], denim(p, 133, "2e3a4c", 0.35), over(c, black * 0.3, 0.8 * line(z - 0.978, 0.004, 0.003) * (gap < 0)))
    parts.append(torso("jacket", jacket, MALE, 0.925, 0.017, square=0.006))

    def sleeve(p):
        c = leather(p, black, 135)
        for at in (0.93, 1.33):
            c = over(c, black * 0.3, 0.7 * line(p[..., 2] - at, 0.003, 0.003))
        return over(c, rgb("b9b6ae"), 0.8 * line(p[..., 1] + 0.022, 0.004, 0.001) * (p[..., 2] < 0.95) * (p[..., 0] > 0.25))
    parts += sleeves(sleeve, 0.019, rough=0.011)
    parts.append(shirt_collar(lambda p: leather(p, black, 136), 0.018, 0.030))
    parts += trousers(lambda p: denim(p, 133, "2e3a4c", 0.45, 1.4), SLIM, 0.10)

    def boots(p):
        x, y, z = np.moveaxis(p, -1, 0)
        c = plain_shoe("241f1e", "171514", lace="8a8478", edge=0.027)(p)
        return over(c, rgb("171514"), 0.9 * line(z - 0.135, 0.006, 0.002))
    parts += pair(shoe(boots, high=0.045, wide=1.05, sole=0.026), leg_weights)
    return parts


def sabine():
    """Kurzhaar, große Ohrringe, Blazer mit Schulterpolstern, Rock."""
    f = {**FACE, "jaw": 0.94, "nose": 0.034, "nosewide": 0.85, "hook": 1.1, "brow": 0.002, "cheek": 0.011, "hollow": 0.009, "lips": 0.007, "chin": 0.009,
         "droop": -0.001, "stubble": 0.0, "age": 0.40, "tired": 0.6, "lashes": 0.9, "lid": 0.62, "eye": 1.08, "iris": "3f5f86", "browsize": 0.8, "browtilt": 0.18, "wide": 0.90, "tall": 1.07,
         "hair": "3a2420", "lipstick": "a31f38", "shadow": "8a5a9a", "blush": 0.95, "hairline": hairline(0.178, 0.5, sideburn=0.088, burn_y=0.022, nape=0.05)}
    swept = lambda x, y, z: 0.020 * smooth(0.17, 0.23, z) * smooth(-0.04, 0.05, y) + 0.008 * smooth(0.0, 0.07, x) * smooth(0.15, 0.2, z)  # noqa: E731
    _, parts = person(f, "d9a98c", coif(f, 0.013, 0.028, 0.014, (50, 40, 20), extra=swept), slim=0.86, nails="a31f38")
    parts += earrings("d9b650", 0.021, 0.0036)
    red, blouse, skirt_c = rgb("a8323e"), rgb("ece6da"), rgb("26262c")

    def blazer(p):
        x, y, z = np.moveaxis(p, -1, 0)
        ax, front = np.abs(x), y > 0
        c = cloth(p, red, 141, depth=0.8)
        vee = np.where(front, 0.082 * smooth(1.120, 1.44, z) - ax, -1)
        lapel = np.where(front, 0.132 * smooth(1.110, 1.36, z) - ax - 0.02 * smooth(1.355, 1.375, z), -1)
        c = over(c, np.minimum(red * 1.12, 1), smooth(0, 0.001, lapel))
        c = over(c, red * 0.35, 0.8 * front * line(lapel, 0.003, 0.003) * (z > 1.125))
        inner = cloth(p, blouse, 142, depth=0.7, gloss=0.3)
        c = over(c, inner, smooth(0, 0.0015, vee))
        c = over(c, red * 0.3, 0.8 * line(vee, 0.003, 0.004) * (z > 1.125))
        shut = front & (z < 1.125)
        c = over(c, red * 0.35, 0.8 * shut * line(x - 0.020, 0.003, 0.003))
        for k in range(2):
            for sx in (-1, 1):
                c = button(c, p, (sx * 0.030 - 0.005, 1.095 - k * 0.075), "d9b650", 0.0085)
        for sx in (-1, 1):
            box = np.maximum(np.abs(x - sx * 0.100) - 0.040, np.abs(z - 0.985) - 0.012)
            c = over(c, red * 0.4, 0.8 * front * line(box, 0.003, 0.002))
        return c
    parts.append(torso("blazer", blazer, FEMALE, 0.830, 0.020, bust=0.018, square=0.040, size=(500, 300)))
    parts += sleeves(lambda p: over(cloth(p, red, 143, depth=0.9), rgb("d9b650"), line(p[..., 2] - 0.905, 0.008, 0.002) * (np.abs(p[..., 1] + 0.024) < 0.006)), 0.021, slim=0.004, puff=0.030)
    parts.append(shirt_collar(lambda p: cloth(p, red * 1.05, 144, depth=0.5), 0.008, 0.020))
    rows = [((0, 0, 0.525), 0.166, 0.112, 2.6), ((0, 0, 0.530), 0.174, 0.120, 2.6), ((0, 0, 0.60), 0.177, 0.124, 2.5), ((0, 0, 0.70), 0.180, 0.129, 2.4),
            ((0, 0, 0.80), 0.179, 0.127, 2.3), ((0, 0, 0.88), 0.172, 0.118, 2.3), ((0, 0, 0.95), 0.152, 0.104, 2.3)]
    parts.append(Part("skirt", crumple(tube(rows, 20, axis=(0, 0, 1)), 0.005, (12, 12, 8), 145), (330, 130), lambda p: cloth(p, skirt_c, 146, depth=0.8), gown_weights, LEGS))
    parts += stockings("5b463e", seams=True)
    parts += pair(shoe(plain_shoe("7d1f2c", "2a1416", skin="5b463e"), wide=0.88), leg_weights)
    return parts


def juergen():
    """Vollbart, Nickelbrille, Norwegerpullover, Cordhose."""
    f = {**FACE, "nose": 0.030, "nosewide": 1.35, "brow": 0.006, "jaw": 1.0, "wide": 0.98, "cheek": 0.007, "droop": -0.002, "stubble": 0.4, "age": 0.75, "lid": 0.7,
         "iris": "4d6b52", "browsize": 1.5, "browtilt": -0.10, "hair": "6b4226", "tall": 1.03, "hairline": hairline(0.190, 0.75, sideburn=0.080, burn_y=0.024)}
    base, parts = person(f, "d6a587", coif(f, 0.018, 0.030, 0.030, (48, 40, 26)), streak=(130, 130, 24))
    parts.append(beard(f, base, 0.021, 0.076, 0.95, length=0.028))
    parts.append(moustache("7a4c2c", 0.035, 0.0082, 0.016))
    parts += glasses("b9ab86", 0.0190, 0.0190, 2.0, 0.0015, metal=True)
    navy, cream, brick = rgb("2c3c58"), rgb("ddd3bd"), rgb("9c3a32")
    star = ["1000100010001", "0100111001000", "0010010010001", "0001010100010", "1111101111100", "0001010100010", "0010010010001", "0100111001000", "1000100010001"]
    star = np.array([[int(v) for v in row] for row in star])

    def pattern(p, c, radius, bands):
        """bands: (Unterkante, Art, Farbe) auf einem Maschenraster."""
        cell = 0.0068
        iu, z = np.floor(around(p, radius) / cell).astype(int), p[..., 2]
        for low, kind, tint in bands:
            iz = np.floor((z - low) / cell).astype(int)
            if kind == "star":
                on = (iz >= 0) & (iz < 9) & (star[np.clip(iz, 0, 8), iu % 13] > 0)
            elif kind == "zig":
                on = (iz >= 0) & (iz < 4) & ((np.abs(iu % 6 - 3) == iz) | (np.abs(iu % 6 - 3) == iz - 1))
            else:
                on = (iz >= 0) & (iz < 1) & (iu % 2 == 0)
            c = np.where(on[..., None], tint, c)
        return c

    def sweater(p):
        z = p[..., 2]
        c = np.where((z > 1.205)[..., None], cream, navy)
        c = pattern(p, c, 0.170, [(1.220, "zig", navy), (1.262, "star", brick), (1.335, "zig", navy), (1.375, "dots", brick), (1.392, "star", navy),
                                  (1.165, "zig", cream), (1.145, "dots", brick), (1.10, "dots", cream), (1.06, "dots", cream), (1.02, "dots", cream)])
        c = knit(p, c, 151, 0.0068, 0.170)
        ribs = 0.66 + 0.34 * np.abs(np.sin(around(p) * 330))
        return over(c, navy * ribs[..., None], smooth(0.962, 0.956, z))
    parts.append(torso("sweater", sweater, MALE, 0.915, 0.022, hem=(0.960, 0.013), belly=0.022))

    def sleeve(p):
        q = p - (0.236, 0, 0)
        c = np.where((p[..., 2] > 1.235)[..., None], cream, navy)
        c = pattern(q, c, 0.062, [(1.245, "zig", navy), (1.285, "star", brick), (1.195, "zig", cream), (0.930, "zig", cream), (1.10, "dots", cream), (1.03, "dots", cream)])
        c = knit(q, c, 152, 0.0068, 0.062)
        return over(c, navy * 0.6, 0.7 * smooth(0.905, 0.899, p[..., 2]))
    parts += sleeves(sleeve, 0.022, cuff=(0.902, 0.010))
    parts.append(roll_neck(lambda p: cream * (0.66 + 0.34 * np.abs(np.sin(around(p, 0.07) * 420)))[..., None], 1.520))

    def cord(p):
        c = cloth(p, rgb("8a6238"), 153, depth=0.9)
        return c * (0.78 + 0.26 * np.abs(np.sin(np.arctan2(np.abs(p[..., 0]) - 0.095, p[..., 1]) * 0.075 * np.pi / 0.0062)))[..., None]
    parts += trousers(cord, STRAIGHT, 0.055)
    parts += pair(shoe(plain_shoe("6d4a2e", "3a2a1c", lace="c9b28a"), high=0.01, wide=1.05), leg_weights)
    return parts


def kevin():
    """Bürstenschnitt, bunter Windbreaker, weite Jeans, hohe Turnschuhe."""
    f = {**FACE, "nose": 0.026, "nosewide": 1.3, "hook": 0.75, "brow": 0.004, "jaw": 0.98, "wide": 0.94, "chin": 0.008, "cheek": 0.004, "hollow": 0.002,
         "droop": -0.003, "stubble": 0.12, "age": 0.18, "tired": 0.5, "lid": 0.72, "eye": 1.05, "iris": "5b7f95", "browsize": 1.25, "browtilt": 0.04,
         "hair": "a67c46", "blush": 0.75, "tall": 1.0, "hairline": hairline(0.190, 0.45, sideburn=0.112, burn_y=0.012, nape=0.06, jag=0.004)}
    flat = lambda x, y, z: np.clip(0.256 + 0.05 * y - z, -0.008, 0.016) * smooth(0.212, 0.236, z)  # noqa: E731
    _, parts = person(f, "d9a587", coif(f, 0.001, 0.010, 0.005, (150, 150, 60), extra=flat), fringe=0, streak=(260, 260, 30))
    teal, pink, yellow, navy = rgb("1f9aa0"), rgb("d94f86"), rgb("e8c23c"), rgb("2b2f5e")

    def shell_jacket(p):
        x, y, z = np.moveaxis(p, -1, 0)
        ax = np.abs(x)
        diag = z - 1.225 - 0.75 * x * np.where(y > 0, 1, -1)
        c = np.where((diag > 0.055)[..., None], teal, np.where((diag > 0.018)[..., None], yellow, np.where((diag > -0.055)[..., None], pink, navy)))
        shapes = (noise(np.floor(p / 0.055), 1.0, 161) > 0.62) & (diag > 0.055)
        dx, dz = (x / 0.055) % 1 - 0.5, (z / 0.055) % 1 - 0.5
        c = over(c, yellow, 0.95 * shapes * (np.abs(dx) + np.abs(dz) < 0.26))
        c = folds(p, c, (9, 9, 14), 162, 1.4, 0.55)
        for at in (0.055, 0.018, -0.055):
            c = over(c, c * 0.4, 0.7 * line(diag - at, 0.002, 0.002))
        zipper = y > 0
        c = over(c, navy * 0.6, zipper * line(x, 0.016, 0.002))
        c = over(c, rgb("e9e4da"), zipper * line(x, 0.006, 0.001))
        return over(c, navy * (0.7 + 0.3 * np.abs(np.sin(around(p) * 300)))[..., None], smooth(0.968, 0.962, z))
    parts.append(torso("jacket", shell_jacket, MALE, 0.915, 0.030, hem=(0.965, 0.014), rough=0.014))

    def sleeve(p):
        z = p[..., 2]
        c = np.where((z > 1.20)[..., None], teal, np.where((z > 1.165)[..., None], yellow, np.where((z > 1.04)[..., None], pink, navy)))
        c = folds(p, c, (10, 10, 16), 163, 1.4, 0.55)
        for at in (1.20, 1.165, 1.04):
            c = over(c, c * 0.4, 0.7 * line(z - at, 0.002, 0.002))
        return over(c, navy * 0.7, smooth(0.905, 0.899, z))
    parts += sleeves(sleeve, 0.027, cuff=(0.902, 0.009), rough=0.014)
    parts.append(stand_collar(lambda p: over(folds(p, np.broadcast_to(navy, p.shape), (9, 9, 14), 164, 1.0, 0.5), pink, line(p[..., 2] - 1.525, 0.008, 0.001)),
                              ((0.098, 1.452), (0.092, 1.490), (0.090, 1.532), (0.083, 1.536), (0.078, 1.50), (0.076, 1.46))))
    parts += trousers(lambda p: stitch(denim(p, 165, "5f7fa6", 0.8), p[..., 2] - 0.075), WIDE, 0.060, rough=0.013)

    def hightop(p):
        x, y, z = np.moveaxis(p, -1, 0)
        c = plain_shoe("e6e2d8", "ddd8cc", toe="cfcac0", lace="d94f86")(p)
        return over(c, teal, 0.95 * line(z - 0.055 - 0.35 * (0.05 - y), 0.014, 0.002) * (np.abs(x - 0.106) > 0.026) * (y < 0.07) * (z > 0.03))
    parts += pair(shoe(hightop, high=0.03, wide=1.12, sole=0.024), leg_weights)
    return parts


def claudia():
    """Schwarzer Bob mit rot gefärbtem Pony, gemusterter Strickpullover, Leggings, Stulpen."""
    f = {**FACE, "jaw": 0.80, "nose": 0.020, "nosewide": 1.05, "hook": 0.65, "brow": 0.0, "cheek": 0.006, "hollow": 0.001, "lips": 0.008, "chin": 0.005,
         "droop": -0.0015, "stubble": 0.0, "age": 0.15, "tired": 0.35, "lashes": 1.0, "lid": 0.85, "eye": 1.16, "iris": "6a4a2c", "browsize": 0.7, "browtilt": 0.08,
         "hair": "241c22", "lipstick": "8f2450", "shadow": "b0578f", "blush": 0.7, "wide": 0.97, "tall": 0.98,
         "hairline": hairline(0.166, 0.10, ears=False, sideburn=0.055, burn_y=0.022, jag=0.010)}
    red = rgb("c4302e")
    straight = paint_hair(f["hair"], crown=HEAD + (0, -0.03, 0.12))

    def two_tone(p):
        q = p - HEAD
        pony = smooth(0.036, 0.044, q[..., 1]) * smooth(0.056, 0.050, np.abs(q[..., 0]))
        locks = 0.6 + 0.6 * fbm(q, (230, 40, 14), 171, 2)
        return over(straight(p), red * locks[..., None], pony)
    _, parts = person(f, "e2b79c", coif(f, 0.012, 0.018, 0.006, (60, 40, 14)), slim=0.86, nails="241c22", fringe=0.030, paint=two_tone)
    parts.append(curtain("bob", [(1.735, -0.010, 0.084, 0.108, 0.024), (1.680, -0.012, 0.096, 0.116, 0.028), (1.620, -0.014, 0.106, 0.120, 0.032),
                                 (1.565, -0.016, 0.110, 0.120, 0.032), (1.535, -0.016, 0.104, 0.114, 0.020)], 124, (300, 140), f["hair"], ragged=0.008, jag=0.005))
    parts += earrings("3fa7a0", 0.014, 0.004)
    base, a, b, c3 = rgb("3b2f63"), rgb("e2a63c"), rgb("3fa7a0"), rgb("cf4a6b")

    def motif(q, radius):
        """Zacken, Rauten und Blöcke auf dem Maschenraster."""
        cell = 0.0085
        iu, iz = np.floor(around(q, radius) / cell).astype(int), np.floor(q[..., 2] / cell).astype(int)
        band, row = (iz // 13) % 3, iz % 13
        c = np.broadcast_to(base, q.shape)
        dia = np.abs(iu % 12 - 6) + np.abs(row - 6)
        c = np.where(((band == 0) & (dia < 6))[..., None], a, c)
        c = np.where(((band == 0) & (dia < 3))[..., None], c3, c)
        zig = np.abs(row - 6 - (np.abs(iu % 10 - 5) - 2)) < 2
        c = np.where(((band == 1) & zig)[..., None], b, c)
        c = np.where(((band == 2) & (iu // 5 % 2 == row // 5 % 2) & (row > 1) & (row < 12))[..., None], c3, c)
        return np.where((row == 0)[..., None], a, c)

    def sweater(p):
        c = knit(p, motif(p, 0.170), 172, 0.0085, 0.170)
        return over(c, base * (0.62 + 0.4 * np.abs(np.sin(around(p) * 300)))[..., None], smooth(0.862, 0.856, p[..., 2]))
    parts.append(torso("sweater", sweater, FEMALE, 0.800, 0.034, hem=(0.860, 0.018), bust=0.012, rough=0.012, size=(520, 320)))

    def sleeve(p):
        q = p - (0.236, 0, 0)
        c = knit(q, motif(q, 0.066), 173, 0.0085, 0.066)
        return over(c, base * 0.7, smooth(0.925, 0.919, p[..., 2]))
    parts += sleeves(sleeve, 0.030, slim=0.006, cuff=(0.922, 0.012), rough=0.013)
    parts.append(roll_neck(lambda p: base * (0.62 + 0.4 * np.abs(np.sin(around(p, 0.07) * 380)))[..., None], 1.515, 0.070))

    def leggings(p):
        c = np.broadcast_to(rgb("26262b"), p.shape) * (0.85 + 0.25 * fbm(p, 24, 174))[..., None]
        return over(c, rgb("5a5a66"), 0.45 * bump(p[..., 1], 0.050, 0.018))
    parts += trousers(leggings, SLIM, 0.065, rough=0.0, size=(130, 230))

    def warmer(p):
        ribs = 0.62 + 0.42 * np.abs(np.sin(np.arctan2(p[..., 0] - 0.101, p[..., 1] + 0.01) * 17))
        c = np.where(((p[..., 2] * 100) % 9 < 2.5)[..., None], a, c3)
        return folds(p, c * ribs[..., None], (5, 5, 34), 175, 1.2)
    rows = []
    for z, r in ((0.392, 0.050), (0.385, 0.058), (0.34, 0.064), (0.29, 0.062), (0.24, 0.063), (0.19, 0.062), (0.145, 0.066), (0.105, 0.071), (0.080, 0.066), (0.082, 0.050)):
        rows.append(((np.interp(z, LEG[::-1, 0], LEG[::-1, 1]), np.interp(z, LEG[::-1, 0], LEG[::-1, 2]), z), r * 0.96, r * 1.06))
    grid = crumple(tube(rows, 14, axis=(0, 0, 1)), 0.012, (12, 12, 44), 176)
    parts += pair(Part("warmerR", grid, (170, 110), warmer, leg_weights("R"), GEAR), leg_weights)
    parts += pair(shoe(plain_shoe("ddd6ca", "c4bcae", lace="f0ece2"), wide=0.92), leg_weights)
    return parts


def herbert():
    """Älterer Mann, Schiebermütze, Karohemd, Hosenträger, Stoffhose."""
    f = {**FACE, "nose": 0.039, "nosewide": 1.65, "hook": 1.0, "brow": 0.007, "jaw": 1.10, "wide": 1.0, "chin": 0.004, "cheek": 0.010, "hollow": 0.002,
         "droop": 0.001, "stubble": 0.5, "age": 1.4, "tired": 1.2, "lid": 0.5, "eye": 0.94, "iris": "6f90a8", "browsize": 1.7, "browtilt": -0.20,
         "hair": "a5a099", "blush": 0.9, "tall": 0.98, "hairline": hairline(0.200, 0.4, sideburn=0.090, burn_y=0.018)}
    base, parts = person(f, "d39c80", coif(f, 0.007, 0.004, 0.006), fringe=0)
    parts.append(moustache("b8b2a8", 0.037, 0.0115, 0.013))
    tweed = rgb("6d6350")

    def paint_cap(p):
        q = p - HEAD
        c = tweed * (0.72 + 0.5 * noise(p, 520, 181))[..., None]
        u, v = q[..., 0] / 0.030, (q[..., 1] + q[..., 2]) / 0.030
        c = over(c, rgb("3d3a35"), 0.5 * (np.abs(u % 1 - 0.5) < 0.07) + 0.4 * (np.abs(v % 1 - 0.5) < 0.07))
        c = over(c, rgb("9a5a3c"), 0.35 * (np.abs((u + 0.5) % 1 - 0.5) < 0.04))
        seam = np.abs(q[..., 0]) - 0.034
        return folds(p, over(c, c * 0.5, 0.6 * line(seam, 0.002, 0.003) * (q[..., 2] > 0.2)), (9, 9, 9), 182, 0.7)

    def cap(x, y, z):
        edge = z - (0.180 - 0.16 * np.clip(-y, 0, 1) + 0.02 * smooth(0.0, 0.08, y))
        puff = 0.016 + 0.012 * bump(z, 0.215, 0.025) + 0.022 * smooth(0.02, 0.09, y) * bump(z, 0.215, 0.028) - 0.010 * smooth(0.235, 0.26, z)
        return -0.010 + smooth(-0.002, 0.006, edge) * (0.010 + puff)
    parts.append(shell("cap", f, base, cap, (300, 150), paint_cap, zone=GEAR))
    ring_a = np.radians(np.linspace(0, 360, 11))
    brim = []
    for t in np.linspace(-1, 1, 11):
        deep = 0.034 * math.sqrt(max(1 - t * t, 0)) + 0.001
        back = 0.092 - 0.040 * t * t
        y = back + deep * np.cos(ring_a) + deep * 0.6
        brim.append(np.stack([np.full(11, t * 0.066), y, 0.199 + 0.0042 * np.sin(ring_a) - 0.42 * (y - back) - 0.012 * t * t], axis=-1) + HEAD)
    parts.append(Part("brim", np.array(brim), (70, 90), paint_cap, only("head"), GEAR))

    red, cream = rgb("9c3b34"), rgb("d8cdb6")

    def shirt(p):
        x, y, z = np.moveaxis(p, -1, 0)
        ax, front = np.abs(x), y > 0
        c = folds(p, plaid(p, red, cream, rgb("2b3346"), 0.058), (8, 8, 12), 183, 0.9)
        c = over(c, c * 0.45, 0.7 * front * line(ax - 0.016, 0.002, 0.002))
        for k in range(6):
            c = button(c, p, (0, 1.045 + k * 0.066), "efe8d8", 0.0052)
        slacks = cloth(p, rgb("4b4a45"), 184, depth=0.8)
        c = np.where((z < 1.010)[..., None], slacks, c)
        c = over(c, c * 0.4, 0.8 * line(z - 1.010, 0.003, 0.003))
        c = over(c, rgb("33322f"), 0.6 * line(z - 0.975, 0.0025, 0.002))
        at = np.where(front, 0.074 + 0.018 * smooth(1.05, 1.42, z), 0.012 + 0.085 * smooth(1.10, 1.44, z))
        strap = np.abs(ax - at) - 0.0155
        c = over(c, c * 0.4, 0.6 * smooth(0.006, 0.0, strap) * (z > 0.985))
        band = rgb("3f5a3e") * (0.8 + 0.3 * (np.sin(ax * 1600) > 0))[..., None]
        c = over(c, band, smooth(0.001, -0.001, strap) * (z > 1.0))
        clip = np.maximum(np.abs(ax - at) - 0.013, np.abs(z - 1.020) - 0.017)
        return over(c, rgb("c9b27a"), 0.95 * front * smooth(0.001, -0.001, clip))
    parts.append(torso("shirt", shirt, MALE, 0.925, 0.014, belly=0.075, hem=(0.950, 0.004)))
    parts += sleeves(lambda p: over(folds(p, plaid(p - (0.236, 0, 0), red, cream, rgb("2b3346"), 0.058, 0.062), (8, 8, 12), 185, 1.1), red * 0.5, 0.7 * line(p[..., 2] - 0.915, 0.003, 0.003)),
                     0.017, cuff=(0.912, 0.012))
    parts.append(shirt_collar(lambda p: folds(p, plaid(p, red, cream, rgb("2b3346"), 0.040, 0.09), (8, 8, 12), 186, 0.6), -0.004, 0.018))
    parts += trousers(lambda p: cloth(p, rgb("4b4a45"), 184, depth=1.0), WIDE, 0.055)
    parts += pair(shoe(plain_shoe("3a2a22", lace="1e1512"), wide=1.02), leg_weights)
    return parts


def dieter():
    """Koteletten, Goldrandbrille, offener Trenchcoat über Rollkragen."""
    f = {**FACE, "nose": 0.034, "nosewide": 1.05, "hook": 0.9, "brow": 0.006, "jaw": 1.02, "wide": 0.94, "chin": 0.012, "cheek": 0.008, "hollow": 0.009,
         "droop": 0.003, "stubble": 0.4, "age": 0.95, "tired": 1.1, "lid": 0.6, "tall": 1.10, "iris": "4d4030", "browsize": 1.4, "browtilt": -0.12,
         "hair": "4a3022", "hairline": hairline(0.196, 0.8, sideburn=0.048, burn_y=0.034)}
    wing = lambda x, y, z: 0.012 * smooth(0.03, 0.06, np.abs(x)) * bump(z, 0.17, 0.03) + 0.010 * smooth(-0.03, 0.06, y) * smooth(0.18, 0.22, z)  # noqa: E731
    _, parts = person(f, "cf9d7e", coif(f, 0.010, 0.022, 0.012, (60, 34, 14), extra=wing))
    parts += glasses("c9a13c", 0.0245, 0.0205, 2.5, 0.0017, metal=True)
    khaki, ochre = rgb("a08a62"), rgb("a8532c")

    def coat(p):
        x, y, z = np.moveaxis(p, -1, 0)
        ax, front = np.abs(x), y > 0
        c = cloth(p, khaki, 191, (7, 7, 9), depth=1.0)
        gap = np.where(front, 0.052 + 0.022 * smooth(1.15, 1.42, z) - ax, -1)
        c = over(c, khaki * 0.45, 0.8 * front * line(gap + 0.062 * smooth(1.17, 1.36, z) - 0.02 * smooth(1.355, 1.375, z), 0.003, 0.003) * (z > 1.18))  # Revers
        c = over(c, khaki * 0.4, 0.7 * line(z - 1.285 - 0.12 * ax, 0.003, 0.003) * (ax > 0.09) * front)  # Sturmklappe
        for k in range(3):
            for sx in (-1, 1):
                c = button(c, p, (sx * 0.096, 1.215 - k * 0.098), "4a3626", 0.0085)
        belt = np.abs(z - 1.035) < 0.018
        c = np.where((belt & (gap < 0))[..., None], khaki * 0.80, c)
        c = over(c, khaki * 0.35, 0.8 * line(np.abs(z - 1.035) - 0.018, 0.003, 0.003) * (gap < 0))
        for sx in (-1, 1):
            d, _ = segment(p[..., [0, 2]], (sx * 0.105, 0.965), (sx * 0.135, 0.850))
            c = over(c, khaki * 0.4, 0.8 * front * line(d, 0.014, 0.002) - 0.5 * front * line(d, 0.009, 0.001))
        c = over(c, khaki * 0.4, 0.8 * (y < 0) * line(x, 0.003, 0.003) * (z < 0.86))  # Gehschlitz
        inner = knit(p, ochre, 192, 0.0075)
        inner = np.where((z < 1.005)[..., None], cloth(p, rgb("4d3b30"), 193), inner)
        inner = np.where((np.abs(z - 1.000) < 0.016)[..., None], rgb("2a1d16"), inner)
        inner = over(inner, rgb("c9a13c"), 0.9 * (ax < 0.017) * (np.abs(z - 1.0) < 0.014))
        c = over(c, inner, front * smooth(0, 0.0015, gap))
        c = over(c, khaki * 0.3, 0.9 * front * line(gap, 0.004, 0.005))
        return over(c, khaki * 0.5, 0.6 * line(z - 0.520, 0.003, 0.003))
    part = torso("coat", coat, MALE, 0.500, 0.026, flare=0.035, rough=0.010, size=(500, 380))
    mid = (part.grid[:-1, :-1] + part.grid[1:, 1:]) / 2  # unten offen, damit die Beine frei schwingen
    part.keep = ~((np.abs(mid[..., 0]) < 0.062) & (mid[..., 1] > 0) & (mid[..., 2] < 0.955))
    parts.append(part)

    def sleeve(p):
        c = cloth(p, khaki, 194, depth=1.1)
        strap = np.abs(p[..., 2] - 0.945) < 0.012
        c = np.where(strap[..., None], khaki * 0.8, c)
        return over(c, khaki * 0.35, 0.8 * line(np.abs(p[..., 2] - 0.945) - 0.012, 0.003, 0.002))
    parts += sleeves(sleeve, 0.027, low=0.868, puff=0.008, rough=0.010)
    parts.append(shirt_collar(lambda p: cloth(p, khaki * 1.04, 195, depth=0.6), 0.026, 0.034))
    parts.append(roll_neck(lambda p: ochre * (0.62 + 0.4 * np.abs(np.sin(around(p, 0.07) * 400)))[..., None], 1.540))
    flared = [(0.965, 0.070, 0.088), (0.865, 0.080, 0.100), (0.71, 0.071, 0.085), (0.48, 0.058, 0.066), (0.26, 0.060, 0.074), (0.05, 0.072, 0.098)]
    parts += trousers(lambda p: cloth(p, rgb("4d3b30"), 193), flared, 0.045)
    parts += pair(shoe(plain_shoe("5c3020", "1f1512"), wide=0.98), leg_weights)
    return parts


def nadja():
    """Undercut, Raver-Shirt, Latzhose, Plateauschuhe."""
    f = {**FACE, "jaw": 0.83, "nose": 0.022, "nosewide": 0.95, "hook": 0.8, "brow": 0.001, "cheek": 0.008, "hollow": 0.004, "lips": 0.008, "chin": 0.007,
         "droop": -0.004, "stubble": 0.0, "age": 0.12, "tired": 0.4, "lashes": 1.0, "lid": 0.8, "eye": 1.15, "iris": "3d8f86", "browsize": 0.8, "browtilt": 0.12,
         "hair": "3b2a20", "lipstick": "7a3550", "shadow": "e0a53a", "blush": 0.6, "wide": 0.95, "hairline": hairline(0.188, 0.5, sideburn=0.105, burn_y=0.012, nape=0.055, jag=0.003)}
    dye = rgb("4fae5a")

    def paint_top(p):
        q = p - HEAD
        locks = fbm(np.stack([q[..., 1], q[..., 0] * 0.15 + q[..., 2] * 0.1, q[..., 2] * 0], axis=-1), (190, 60, 1), 201, 2)
        c = dye * (0.50 + 0.80 * smooth(0.15, 0.85, locks))[..., None]
        c = over(c, np.minimum(dye * 1.4 + 0.08, 1), 0.5 * smooth(0.6, 0.85, locks))
        shaved = rgb("3b2a20") * (0.8 + 0.5 * noise(p, 600, 202))[..., None]
        return np.where((q[..., 2] < 0.176 - 0.4 * np.clip(q[..., 0] - 0.04, -0.2, 0.3) * 0)[..., None] & (q[..., 0] < 0.03)[..., None], shaved, c)
    # Oben lang und nach rechts gekämmt, linke Seite und Nacken rasiert
    flop = lambda x, y, z: smooth(0.178, 0.200, z) * (0.012 + 0.020 * smooth(-0.05, 0.05, x) + 0.010 * smooth(0, 0.08, y))  # noqa: E731
    base, parts = person(f, "c08c6c", coif(f, -0.0015, 0.010, 0.006, (90, 30, 30), extra=flop), slim=0.86, nails="e0a53a", fringe=0, paint=paint_top)
    a = np.linspace(-0.045, 0.082, 13)
    outer = [(0.235, 0.052), (0.205, 0.086), (0.165, 0.098), (0.125, 0.100), (0.088, 0.096), (0.070, 0.088)]
    sheet = []
    for dz, dx in outer + [(z, x - 0.020) for z, x in outer[::-1]]:
        y = a * (1.0 - 0.35 * (0.235 - dz) / 0.165)
        sheet.append(np.stack([dx - 2.2 * np.maximum(a - 0.045, 0) ** 1.3 - 1.5 * np.maximum(-a - 0.02, 0) ** 1.4, y,
                               dz - 0.020 * noise(np.stack([a, a * 0, a * 0], axis=-1), 90, 203) * (dz < 0.13)], axis=-1) + HEAD)
    sheet = crumple(np.array(sheet), 0.004, (60, 60, 20), 204)
    for col in (0, -1):
        sheet[:, col] = (sheet[:, col] + sheet[::-1, col]) / 2
    parts.append(Part("flop", sheet, (150, 130), paint_hair("4fae5a", (60, 210, 9)), only("head"), HAIR, closed=False))
    parts += earrings("c9c6bd", 0.011, 0.0022)
    neon, violet = rgb("d8e04a"), rgb("6a3fa0")

    def shirt_color(p, u):
        """Batik: Spirale in Neongelb und Violett."""
        z = p[..., 2] - 1.27
        r, t = np.hypot(u, z), np.arctan2(z, u)
        swirl = np.sin(3 * t + r * 95 + 3 * fbm(p, 22, 205))
        c = neon + (violet - neon) * smooth(-0.25, 0.25, swirl)[..., None]
        return folds(p, c, (8, 8, 12), 206, 0.9)

    def bib(p):
        x, y, z = np.moveaxis(p, -1, 0)
        ax, front = np.abs(x), y > 0
        c = shirt_color(p, around(p))
        blue = denim(p, 207, "3a4f78", 0.35)
        top = np.where(front, 1.300, 1.085 + 0.12 * smooth(0.10, 0.0, ax))
        half = np.where(front, 0.083 + 0.12 * smooth(1.13, 1.02, z), 9)
        edge = np.maximum(z - top, ax - half)
        strap = np.where(front, np.abs(ax - 0.074), np.abs(ax - 0.020 - 0.075 * smooth(1.15, 1.44, z))) - 0.0155
        strap = np.maximum(strap, -(z - top) - 0.004)
        cover = np.minimum(edge, strap)
        c = over(c, c * 0.4, 0.6 * smooth(0.007, 0.0, cover))
        c = over(c, blue, smooth(0.001, -0.001, cover))
        c = over(c, rgb("c48a4a"), 0.65 * line(edge + 0.007, 0.0014, 0.001))
        pocket = np.maximum(np.abs(x) - 0.046, np.abs(z - 1.215) - 0.042)
        c = over(c, c * 0.45, 0.8 * front * line(pocket, 0.003, 0.002))
        c = over(c, rgb("c48a4a"), 0.65 * front * line(pocket + 0.005, 0.0014, 0.001))
        for sx in (-1, 1):
            c = button(c, p, (sx * 0.074, 1.280), "c9b27a", 0.0085)
        return stitch(c, (z - 1.045) + (edge > 0) * 9)
    parts.append(torso("overall", bib, FEMALE, 0.925, 0.018, bust=0.014, hem=(0.950, 0.004)))
    parts += sleeves(lambda p: over(shirt_color(p, p[..., 1]), violet * 0.6, 0.7 * line(p[..., 2] - 1.135, 0.003, 0.003)), 0.024, low=1.115, slim=0.014, size=(200, 150))
    parts += bare_arms("c08c6c", slim=0.004)
    loose = [(0.965, 0.074, 0.092), (0.865, 0.088, 0.108), (0.71, 0.086, 0.100), (0.48, 0.076, 0.086), (0.26, 0.076, 0.088), (0.08, 0.074, 0.092)]
    parts += trousers(lambda p: stitch(denim(p, 207, "3a4f78", 0.4, 1.2), p[..., 2] - 0.105), loose, 0.088, rough=0.013)
    parts += pair(shoe(plain_shoe("2a2a30", "e8e3d6", lace="d8e04a", edge=0.049), high=0.022, wide=1.02, sole=0.046), leg_weights)
    return parts


PEOPLE = {p.__name__: p for p in (ronny, petra, guenter, erna, micha, sabine, juergen, kevin, claudia, herbert, dieter, nadja)}


def make(names=None):
    rig = skeleton()
    built = []
    for name in names or PEOPLE:
        obj = build(name, PEOPLE[name](), rig)
        shade(obj)
        obj.hide_render = True  # sonst beschatten sich die Personen am selben Ort gegenseitig
        built.append(obj)
    for obj in built:
        obj.hide_render = False
    return rig, built


if __name__ == "__main__":
    reset()
    make()
    export("people", export_attributes=True, export_skins=True, export_animations=False,
           export_image_format="JPEG", export_image_quality=88)
    if "--" in sys.argv:
        out = sys.argv[sys.argv.index("--") + 1]
        preview(f"{out}/front.png", (0.9, 3.4, 1.4), (0, 0, 0.92), fov=34, size=(800, 1100))
        preview(f"{out}/face.png", (0.25, 0.8, 1.68), (0, 0, 1.63), fov=30, size=(900, 900))
