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

## Ebene 2: Hauptmenü
### Inhalt
- 5 Punkte, deutsch, aus der bestehenden `<nav>`: Über mich, Projekte, Skills, Lebenslauf, Kontakt. Klick springt vorerst nur zum Abschnitt (Panels kommen in einer späteren Ebene).
- Echter Text bleibt für Screenreader/Suche erhalten (`.unsichtbar`), die Deko-Buchstaben sind `aria-hidden`.

### Buchstaben-Kärtchen (Neuaufbau, Nutzerwunsch: „kohärent und gut aussehend, Schrift muss nicht 1:1 wie im Spiel sein“)
- **Ein Schriftsystem statt Zufallsmix:** alle Buchstaben in **Anton** (Großbuchstaben), nur die **Initiale** in **Abril Fatface**.
- Jeder Buchstabe ist ein eigenes **schwarzes Kärtchen** mit weißem Zeichen; die Kärtchen überlappen leicht.
- Initiale: **weißes Kärtchen**, schwarzes Zeichen, ×1,3, −7° gekippt.
- Drehung der Kärtchen im festen Rhythmus −4 / 3 / −2 / 4 / −1 / 2,5° (kein Zufall).
- Weißer Aufkleber-Rand (≈ 2 px bei 720p) um alle Kärtchen.
- Zeilen abwechselnd −1,5° / +1° gekippt.
- Schriften lokal in `fonts/` (nur noch Anton und Abril Fatface).

### Lage (720p)
- Rechtsbündige Treppe, rechte Kanten 724 / 702 / 676 / 650 / 640 px (aus dem Video), Zeilen ab y 116, **Abstand 66 px**, Schriftgröße 6,6 % der Bühnenhöhe.

### Farben (gemessen)
- Normal: Buchstaben weiß `#f8f8f8` auf Schwarz `#010101`.
- Ausgewählt: Buchstaben **mint `#e4fbdc`**, dazu Rot `#fc0024` und **Türkis `#18f8f8`** (Nutzerentscheidung: Türkis wie im Original).

### Auswahl / Hover (GSAP, gemessen an Frame 34–41, 1 Frame = 33 ms, nur harte Sprünge)
- Auslöser: Maus-Hover (`pointermove`, nur Maus), Tastaturfokus, Scrollen zum Abschnitt. Der Zähler (Ebene 1) springt mit.
- Frame 0: Wort ×1,3, −4°, Störung: Zeichen rot mit weißem Versatz nach oben, Initiale rot. Altes Wort springt sofort zurück.
- Frame 1: ×1,45, weiter geteilt, türkiser Strich links.
- Frame 2: ×1,2, Buchstaben weiß, Strich weg.
- ab Frame 3: Ruhe ×1,2, mint. Rotes Papier hinter dem ganzen Wort (wächst mit, ragt nach oben/links, nicht in die nächste Zeile) und türkiser Keil rechts oben springen alle 3 Frames hart zwischen zwei Lagen (`steps(1)`, Endlosschleife).
- `prefers-reduced-motion`: keine Animation, nur Endzustand.

### Ebene 2 fertig (Nutzer 2026-12-09), in `index.html` übernommen: `css/ebene2.css` + `js/ebene2.js`, Demo: `Ebene 2/demo.html`
- Menüpunkte sind echte Links (`<a href="#abschnitt">`); ohne JavaScript bleibt der Linktext sichtbar (`.menue.bereit` blendet ihn erst aus).
- Scrollen zu einem Abschnitt wählt den Menüpunkt aus: `js/menue.js` schickt `menue-waehle` (1–5) an `ebene2.js`.
- Schriften alle lokal in `fonts/` (Nutzerentscheidung, Datenschutz): Anton, Abril Fatface, Alfa Slab One, Archivo Black,
  Bebas Neue, Playfair Display Black. Kein Google-Fonts-Abruf. Das alte Menü B (Anton-Kärtchen, `.hauptmenue`) ist entfernt.
- Hover-Farben (Nutzerwerte): Rot **`#FE022F`**, Blau **`#18FFFD`**, Buchstaben Weiß → Beige **`#EAFEE4`**.
- **Gleichmäßige Treppe** (Nutzerwunsch: nicht gestreut), Block **mittig auf der Hand** (heller Handschwerpunkt ≈ 565/382):
  rechte Wortkante 700 → 604 px (je −24), Zeilenmitte 295 → 463 px (je +42, Abstand vom Nutzer bestätigt). Schriftgröße 5,6 % der Bühnenhöhe.
- Wörter gerade (keine Zufallsneigung), Buchstaben springen nur halb so stark wie vorher.
- **Ein gemeinsamer schwarzer Hintergrund** für alle Einträge wie im Spiel: folgt den Buchstaben (kein Rechteck pro Wort),
  **lückenlos** (Nutzerwunsch): keine Spalten zwischen Zeilen, Wörtern oder Buchstaben.
  Umsetzung: stumme Kopie der Liste (`ul.schatten`, inert) hinter der echten, schwarz gefärbt und per `drop-shadow` geweitet
  (Umriss 0,1 em, nach oben/unten zusätzlich 0,2 em). Hinter jedem Wort ein eingerückter schwarzer Balken (28 % oben/unten,
  0,4 em links/rechts) füllt Wortabstände; der Außenrand bleibt so an den Buchstaben.
- **Hover-Balken (Rot/Türkis) bekommen keine schwarze Kontur** (Nutzerentscheidung); sie liegen über dem Schwarz, unter den Buchstaben.
  Vergleich: `design/vergleich/ebene2-v8-lueckenlos.png`.
- **Hochformat (Handy):** Alle Bühnen zentrieren auf die Hand (`--buehne-fokus: 43.75%` statt 50 %, gemeinsam in `ebene1.css`).
  Ist das Fenster dann noch zu schmal, verkleinert `ebene2.js` das Menü um seine Mitte (`--zoom`), bis es mit 4 % Rand passt (375 px: 0,86).
- **Zähler folgt der Auswahl:** `ebene2.js` meldet jede Auswahl als Ereignis `menue-auswahl` (1–5); `js/menue.js` setzt damit die Ziffern, harter Schnitt.
- Ebene-1-Stile liegen in `css/ebene1.css` (von `menue.css` importiert, von `Ebene 2/demo.html` direkt geladen).

## Screen 2: Inhalts-Panels (2026-12-09)

- Entwurf `Screen 2/entwurf.html` freigegeben, umgesetzt in `css/panels.css` + `js/panels.js`.
- Jeder `main > section` wird per JS zum Panel: schwarzes, schräg gerissenes Papier rechts mit rotem Streifen, Nummer 01–05 aus den Zähler-Ziffern, Titel im Erpresserbrief-Stil (`erpresserbrief()` aus `js/ebene2.js`, Saat 11 + Index).
- Inhalte (Karten, Steckbrief, Lebenslauf-Stationen) = cremefarbene Papierschnipsel mit Klebestreifen und rotem Versatzschatten; Fließtext bleibt Systemschrift.
- Öffnen: Klick auf Menüpunkt → 230 ms Wort-Sprung → Übergang (siehe unten), Adresse wird `#abschnitt` (direkte Links und Browser-Zurück funktionieren). Schließen: Esc, „Zurück“, Browser-Zurück; Fokus kehrt zum Menüpunkt zurück. Kopf und Fuß sind dabei `inert`.
- Ohne JavaScript: normale Textseite mit allen Abschnitten.

### Animationen (GSAP, js/panels.js)

- Rein (~0,55 s): roter Streifen schneidet von rechts ins Bild (0,16 s, power4.out), schwarzes Papier knallt mit Überschwingen hinterher (0,26 s, back.out), Nummer fällt gedreht herein, Titel poppt in harten Schritten 1.3 → 1.45 → 1.15 → 1 (je ~33 ms), Inhalte werden nacheinander von rechts gekippt „hingeklatscht“ (Abstand 45 ms), „Zurück“ rutscht herein.
- Raus (~0,3 s): Inhalte reißen nach rechts weg, Papier und Streifen hinterher; danach schnappen die Menüeinträge gekippt von links zurück (Schatten-Liste läuft je Zeile synchron mit).
- Auftakt beim Laden: Menüeinträge schnappen herein, Zähler fällt gedreht von oben, der Name schiebt sich von links rein. Startet erst nach `document.fonts.ready`, weil ebene2.js dann die Menübreite misst.
- Papier/Streifen sind echte Elemente (`.flaeche`, `.streifen`, von js/panels.js angelegt), GSAP schiebt sie per transform (xPercent/skewX). Keine CSS-Variablen animieren: das zwingt den ganzen Panel-Inhalt in jedem Frame zur Stil-Neuberechnung.
- Fokussierbares (Menülinks, Panel-Titel) nur über `opacity` ausblenden, nie `autoAlpha`/visibility, sonst geht der Fokus verloren.
- `prefers-reduced-motion` oder kein GSAP: harte Schnitte ohne Animation.
- Einzelbilder: `design/vergleich/screen2-animation-oeffnen.png`.

## Leistung (2026-12-09)

- Studienzeile oben links entfernt (Nutzerwunsch), nur der Name bleibt.
- Sterne: `.sterne img` hat eine eigene Grafikebene (`will-change: transform`), ist ×1,2544 größer angelegt und läuft von 1/1,2544 auf 1 (einmal scharf gerastert). Joker ebenfalls eigene Ebene, damit sein Helligkeitsfilter nicht pro Frame neu berechnet wird.
- Messen nicht im Browser-Fenster der Claude-App: das schafft selbst bei einer leeren Seite nur ~30 fps. In Safari/Chrome prüfen.
