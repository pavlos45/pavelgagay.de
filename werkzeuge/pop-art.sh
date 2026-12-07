#!/bin/bash
# Verwandelt ein Foto in eine Schwarz-Weiß-Pop-Art-Figur mit gezacktem weißem Rand.
# Aufruf: werkzeuge/pop-art.sh <foto> <ausgabe.png> [schwelle%=50] [randstaerke=22] [radieren...]
#   schwelle:  höher = mehr Schwarz, niedriger = mehr Weiß
#   radieren:  optionale Flächen in % der Bildgröße, die entfernt werden (z. B. Nebenpersonen):
#              Rechteck "x1,y1,x2,y2" oder Vieleck "x1,y1,x2,y2,x3,y3,..."
set -euo pipefail

foto="$1"; ausgabe="$2"; schwelle="${3:-50}"; rand="${4:-22}"
shift $(( $# < 4 ? $# : 4 ))
hier="$(cd "$(dirname "$0")" && pwd)"
tmp="$(mktemp -d)"; trap 'rm -rf "$tmp"' EXIT

# 1) Freistellen (Werkzeug einmal kompilieren, dann wiederverwenden)
werkzeug="$hier/.freistellen-bin"
if [[ ! -x "$werkzeug" || "$hier/freistellen.swift" -nt "$werkzeug" ]]; then
  swiftc -O "$hier/freistellen.swift" -o "$werkzeug"
fi
"$werkzeug" "$foto" "$tmp/frei.png" >/dev/null

# 2) Einheitliche Höhe, Nebenpersonen wegradieren
magick "$tmp/frei.png" -filter Lanczos -resize x1400 "$tmp/a.png"
w=$(magick identify -format %w "$tmp/a.png"); h=$(magick identify -format %h "$tmp/a.png")
magick "$tmp/a.png" -alpha extract "$tmp/roh.png"
for r in "$@"; do
  IFS=, read -r -a z <<<"$r"
  if (( ${#z[@]} == 4 )); then
    form="rectangle $((w*z[0]/100)),$((h*z[1]/100)),$((w*z[2]/100)),$((h*z[3]/100))"
  else  # Vieleck: x1,y1,x2,y2,x3,y3,...
    form="polygon"
    for ((i = 0; i < ${#z[@]}; i += 2)); do form+=" $((w*z[i]/100)),$((h*z[i+1]/100))"; done
  fi
  magick "$tmp/roh.png" -fill black -draw "$form" "$tmp/roh.png"
done
# Maske säubern: kleine abgetrennte Fetzen entfernen
magick "$tmp/roh.png" -threshold 50% \
  -define connected-components:area-threshold=4000 -define connected-components:mean-color=true \
  -connected-components 8 "$tmp/maske.png"

# 3) Zweifarbiger Comic-Look: Graustufen, Kontrast, harte Schwelle, Flecken glätten
magick "$tmp/a.png" -background gray50 -alpha remove -colorspace gray \
  -auto-level -auto-gamma -sigmoidal-contrast 6,50% -unsharp 0x2+1.2 \
  -threshold "$schwelle%" -morphology Open Disk:1.5 -morphology Close Disk:1.5 \
  "$tmp/sw.png"
magick "$tmp/sw.png" -alpha off "$tmp/maske.png" -compose CopyOpacity -composite "$tmp/figur.png"

# 4) Gezackter weißer Rand: Maske weiten, aufrauen, wieder hart machen
magick "$tmp/maske.png" -morphology Dilate "Disk:$rand" -spread 7 -blur 0x2 -threshold 50% \
  -background white -alpha copy -fill white -colorize 100 "$tmp/rand.png"

# 5) Zusammensetzen, beschneiden, speichern
magick "$tmp/rand.png" "$tmp/figur.png" -compose Over -composite \
  -trim +repage -define png:compression-level=9 "$ausgabe"
echo "fertig: $ausgabe ($(magick identify -format %wx%h "$ausgabe"))"
