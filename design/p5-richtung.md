# Designrichtung: Persona-5-Menüs → pavelgagay.de

Stand: 08.12.2026. Kurzfassung für die Überarbeitung; Grundlage für Code in `index.html`, `css/stil.css`, `js/menue.js`.

## Quellen und ihre Grenzen

| Quelle | Was ich sehen konnte | Grenze |
|---|---|---|
| YouTube „PERSONA5 UI参考動画“ (ZjMRZlNvGFA) | Titel und Kapitelliste: **ursprüngliches Persona 5** (PS4). Standbilder bei 2:08 (Spielfeld), 2:11 und 2:13 (Hauptmenü), 2:16 (Skill-Untermenü). | Wiedergabe im eingebauten Browser blieb hängen (bei ¼ Tempo nur 0,05 s Fortschritt). **Keine durchgehende Bewegung beobachtet.** |
| spriters-resource (P5 PS3, P5R PS4) | nichts | Cloudflare-Botprüfung, nicht umgangen. **Royal-Sprites nicht gesehen.** |
| Lokale Referenzen `Bilder/Hilfestellung/referenz/1–3` + Anhänge aus dem Chat | Hauptmenü mit Hand (P5), Porträt mit Strahlen, Figur hinter Maschendraht, Equip-Menü, „COMMAND“-Schriftzug | Standbilder; ob P5 oder Royal, ist bei den Anhängen nicht sicher bestimmbar. |

**P5 vs. Royal:** Belegt ist nur, dass das Video P5 zeigt. Einen visuellen Unterschied zu Royal kann ich mit dem, was ich sehen konnte, nicht belegen – deshalb nenne ich keinen.
Sprites werden auf der Website **nicht** verwendet (Nutzungsrechte ungeklärt); alle Formen sind eigene SVGs.

## Beobachtete Gestaltungsprinzipien (Standbilder)

1. **Diagonale Teilung in drei Zonen** (Equip-Menü): hellgraue Zone mit Figur, breites schwarzes Diagonalband, Farbfläche mit Einträgen.
2. **Figur riesig und angeschnitten** (Hauptmenü, Porträt): Das Motiv sprengt den Rahmen, läuft aus dem Bild.
3. **Sternstrahlen** hinter dem Porträt: schwarz-weiße, keilförmige Strahlen von einem Punkt aus.
4. **Einträge als Etikett + Wertbalken** (Equip): weißes Schild mit schmaler Versalschrift und ★, Zeilen seitlich versetzt.
5. **Starker Hell-Dunkel-Kontrast, eine Akzentfarbe** (Rot); Schrift weiß mit schwarzer Kontur.

## Komposition für die Website

- **Hauptmenü bleibt** wie zuletzt freigegeben (Glas links, bewegtes Feld rechts, Sichel-Menü, eigene Figur).
- **Inhaltsseiten** übernehmen Prinzip 1–4: Hintergrund diagonal geteilt (hellgrau | schwarzes Band | Menüfarbe), eigene Figur groß auf der hellen Zone vor eigenen Sternstrahlen, Steckbrief-Zeilen als versetzte Schilder mit ★.
- Akzent bleibt die Menüfarbe pro Bereich plus Creme `#f5f3ee` und Tinte `#0b0b0b`.

## Motion-Spezifikation

Bewegung im Spiel wurde **nicht** beobachtet (siehe oben). „Beobachtung“ heißt hier: was die Standbilder zeigen. Alle Zeiten sind eigene Festlegungen, keine Messwerte aus dem Video.

| Bereich | Beobachtung (Standbild) | Auslöser | Umsetzung |
|---|---|---|---|
| Hintergrund im Ruhezustand | Hintergrund flächig, Bewegung nicht sichtbar | keiner (Dauerzustand) | Hauptmenü wie freigegeben: nur das rechte Feld bewegt sich. Inhaltsseiten: Sternstrahlen drehen sehr langsam (160 s/Umdrehung). |
| Hover / Fokus | Gewählter Eintrag liegt auf roter/schwarzer Form, Text invertiert | Maus, Tab, Pfeiltasten | Bestehend: rote + türkise Balken (220 ms), Wort kippt −3° und wächst. Neu: deutlich sichtbarer Fokusrahmen (Doppelkontur schwarz/weiß). |
| Auswahl bestätigen | – | Enter / Klick | Bestehend: Wort springt (380 ms), schwarzer Stern wächst über den Bildschirm (500 ms). |
| Öffnen | Untermenü: schwarzer Grund, Figuren links | Auswahl bestätigt | Diagonal-Zonen wischen herein (schwarzes Band zuerst), Figur fährt schräg nach (550 ms), Karte von rechts. |
| Schließen / Navigieren | – | Esc, „Zurück“ | Bestehend: Stern schrumpft zurück (400 ms), Fokus zurück auf den Menüpunkt. |
| Rund ums Artwork | Figur steht, Strahlen hinter dem Kopf | Ruhezustand, Menüwechsel, Mausbewegung | Figur „atmet“ (6 s, < 1 % Skalierung), Versatzschatten springt beim Menüwechsel kurz weiter aus, leichte Parallaxe zur Maus (max. 10 px, nur mit Maus). |

`prefers-reduced-motion: reduce` schaltet alle Animationen, Videos und die Parallaxe ab.

## Umsetzungsplan

1. Eigene SVGs: `img/formen/strahlen.svg`, `img/formen/teilung.svg`, `img/formen/stern.svg`.
2. Inhaltsseiten: Hintergrund aus `teilung.svg` + Strahlen hinter der Figur, Öffnen-Animation der Zonen.
3. Steckbrief als versetzte Schilder mit ★.
4. Bewegung ums Artwork: Atmen, Schattensprung, Parallaxe.
5. Barrierefreiheit: offene Seite als modaler Dialog (Rest `inert`), sichtbarer Fokus, Touch-Ziele ≥ 44 px.
6. Prüfung im Browser: 1440×900 und 375×812, Tastatur, reduzierte Bewegung, Konsole.

## Offene Annahmen

- Royal-spezifische Details sind nicht verifiziert.
- Das Hauptmenü bleibt in Aufbau und Inhalt wie zuletzt freigegeben; überarbeitet werden vor allem Inhaltsseiten, Artwork-Bewegung und Zugänglichkeit.
