# Ku'damm-Szene: Aufteilung

Alles in Metern, Blender Z oben. Der Betrachter steht bei -Y und schaut nach +Y, links ist -X.
Kamera (0.4, -3.6, 1.55), Blick auf (0, 0, 1.3), vertikaler Winkel 45 Grad.
Jeder Teil ist ein Skript, das ohne Oberfläche läuft und genau ein GLB schreibt:

    /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup --python blender/<teil>.py

| Karte | Besitzer | Dateien | Maße und Vertrag | Limit |
| --- | --- | --- | --- | --- |
| desk | Hauptsession | `blender/desk.py`, `public/models/desk.glb` | Ursprung am Boden in der Mitte. 1,80 x 0,95, Oberseite genau z = 0,78. Schubladen zeigen nach -Y. | 40k Dreiecke, 6 MB |
| computer | Agent Computer | `blender/computer.py`, `public/models/computer.glb` | z = 0 ist die Tischoberfläche. Grundfläche in x ±0,72, y -0,40 bis +0,38, nur das Netzkabel läuft hinten über die Kante. Enthält ein eigenes Mesh `Screen` (siehe unten). | 60k Dreiecke, 3 MB |
| city | Agent Stadt | `blender/city.py`, `public/models/city.glb` | Boden z = 0. Bereich x ±3, y -5 bis +3 bleibt flacher, freier Asphalt. | 80k Dreiecke, 4 MB |
| people | Hauptsession | `blender/people.py` (zwölf Personen), `blender/figure.py` (Baukasten), `public/models/people.glb` | Ein Skelett für alle, je Person ein Mesh. Füße auf z = 0, Blick nach +Y, 1,81 m hoch. Knochennamen und Gelenke wie in `src/ragdoll.js`. | 7,5k Dreiecke je Person, 5 MB |
| bags | Agent Taschen | `blender/bags.py`, `public/models/bags.glb` | Ohne Skelett. `plastic`, `dederon`, `suitcase`: Ursprung am Griff, hängen nach -Z. `backpack` und `phone`: in Ruhelage der Person modelliert (Rücken, rechte Hand). | 1,2k Dreiecke je Stück, 0,6 MB |
| integration | Hauptsession | `src/*`, `blender/common.py`, diese Datei | lädt die GLBs, Licht, Himmel, Kamera | Zoom, Klick und Rückweg funktionieren |

`Screen`: ein senkrechtes Rechteck aus 2 Dreiecken, 0,60 x 0,3375 (16:9), Normale nach -Y, Objekt-Ursprung
in der Rechteckmitte, Rotation 0, Skalierung 1. Davor liegt keine Geometrie. Dort erscheint pavel-os.

## Stil

- Tisch und Computer: fotorealistisch, PBR, Materialscans von Poly Haven (CC0), in Cycles gebackene Kontaktschatten.
- Licht: goldene Stunde nach Regen, Sonne tief links hinter dem Betrachter, nasser Asphalt.
- Stadt: Low-Poly, flache Flächen, grobe Pixel-Texturen (Nearest), leicht entsättigte Farben.
- Passanten: weich schattierte Low-Poly-Figuren mit gemalten Texturen und überzeichneten Köpfen,
  Berliner Alltagsmode um 1990, nichts Militärisches.
- Eigene Entwürfe: keine echten Firmenlogos oder Marken, keine Modelle, Texturen oder Figuren aus
  Spielen. Schilder tragen erfundene Namen. Das Street-View-Bild ist nur Vorlage für die Anordnung,
  nie Textur.

## Abnahme je Karte

Skript läuft ohne Fehler, GLB hält Limit und Maße ein, gerenderte Vorschau wurde angesehen.

## Schnittstelle Stadt und Webseite

- Leere Objekte `Lens_<main|cross>_<0 grün, 1 gelb, 2 rot>_n`, `Blink_n` und `Glint_n` markieren Lichter.
- Die Materialien `asphalt`, `shade`, `gloss`, `slab` und `shop` ersetzt oder ändert `src/room.js`.
- Die Sonnenrichtung steht in `src/room.js` (`SUN`) und `blender/city.py` (`SHADOW`), immer beide ändern.
