# Stilregeln: P5-Hauptmenü-Nachbau

Referenz: `Persona5 Menu Animation.mp4` (1280×720, 29,97 fps → 1 Frame ≈ 33 ms).
Koordinaten in dieser Datei beziehen sich auf das 1280×720-Referenzbild.

## Arbeitsweise (Nutzerentscheidungen)
- Eine Ebene nach der anderen. Ebene 1 = Hintergrund: rote Fläche, Joker, Sterne, Zähler.
- Weggelassen: „Dont look at me“, „Like that“, „The Muchos“, „Menu: Main / Select a command“.
- Nach jeder Änderung ein Vergleichsbild: Original links, unsere Seite rechts.
- Animationen mit GSAP (`js/vendor/gsap.min.js`).
- **Kein Playwright.** Der Nutzer vergleicht selbst.

## Ebene 1: Hintergrund
### Bühne
- Eine feste 16:9-Bühne (1280×720-Raster), die das Fenster füllt (cover). Alle Teile von Ebene 1 sind in Prozent dieses Rasters gesetzt.

### Rote Fläche
- Quelle: **`Hintergrundbild_unscharf.JPG`** (Foto des Nutzers), rot eingefärbt.
- Einfärbung als Duoton: dunkel `#570002` → hell `#d00012` (gemessen links im Video, 2–98 %-Perzentil).
- Kein Grün-Anteil, kaum Blau.

### Joker
- Sprite: Hand-Pose aus `PlayStation 3 - Persona 5 - HUD - Menu Portraits.png`, Ausschnitt 906×805 ab (3195, 2045) → `img/joker-hand.png`.
- Maßstab 1:1 zu 720p. Lage: links 380 px, oben −3 px.
- Weiß im Video ≈ `#d0d0d0` → Sprite mit `brightness(.84)` abdunkeln.
- Unten rechts schneidet die Sternfläche den Mantel ab: gerissene Kante von ca. (1055, 465) bis (1244, 720), **grauer** Rand (`#d5d6d5`) ≈ 24 px, beide Seiten unregelmäßig.
  Umsetzung: Joker per `clip-path` beschneiden, **nicht** eine zweite Sternkopie davorlegen (die erzeugt eine sichtbare Naht).

### Ebenen (hinten → vorn)
rote Fläche → Sterne → grauer Schnittrand → Zähler-Box → Joker (Box liegt **hinter** dem Joker, aber **über** dem grauen Rand – keine graue Linie durch die Box; Nutzerentscheidung)

### Sterne
- Quelle: **`sterne.svg`** (eigene SVG des Nutzers, Ringverhältnis 1,12).
- Mittelpunkt bei etwa (1230, 355), 1 SVG-Einheit = 1 px bei 720p.
- Bewegung: Skalierung 1 → 1,2544 (= 1,12²), linear, Endlosschleife, **Periode 3,003 s** (90 Frames, per Bilddifferenz gemessen).
- Oben beginnt die Fläche **direkt an der rechten Kante des Mittelfingers** (x ≈ 762). Kein rotes Dreieck dazwischen. Danach läuft die Kante hinter Finger und Kopf.
- Die Fläche wird links von einer Kante begrenzt, die hinter dem Joker liegt. Ränder der Sternfläche sind **grau `#d5d6d5`, nicht weiß** (Nutzer: „Fläche/Kante“ nachjustieren).
- Bei `prefers-reduced-motion: reduce` stehen die Sterne still.

### Zähler
- **Neu aufgebaut (Nutzerentscheidung):** nur die Ziffern-Sprites in einer **einfachen schwarz-weißen Box**. Keine nachgebauten Karten, Keile oder Dreiecke aus dem Original.
- **Geht bis höchstens 05** (01–05 = die fünf Menüpunkte bzw. Abschnitte).
- Ziffern: Schablonen-Ziffern aus `PlayStation 3 - Persona 5 - HUD - Other.png` (Zeile y 1324–1434) → `img/zaehler/0.png` … `5.png`, **schwarz** eingefärbt.
- Box: weiß `#f8f9f7`, schwarzer Rand (≈ 6 px bei 720p), um −4° gedreht, links oben bei ≈ (980, 317). Ziffernhöhe ≈ 130 px.
- Jede Ziffer hat eine feste Zellbreite, damit die Box beim Zahlwechsel gleich groß bleibt.
- **Wechsel ohne Animation:** harter Schnitt in genau einem Frame (gemessen bei Frame 35 und 88). Kein Pop, kein Fade.
- Der Zähler springt, sobald ein anderer Abschnitt die Bildschirmmitte erreicht.
