#!/bin/bash
# Verwandelt ein Foto in eine Pop-Art-Figur (Comic-Raster, Tusche-Konturen, gezackter weißer Rand).
#
# Aufruf: werkzeuge/pop-art.sh [Optionen] <foto> <ausgabe.png>
#   -s t1,t2,t3   Helligkeitsgrenzen in % (Standard 22,40,68):
#                 unter t1 = schwarze Tusche, t1–t2 = Flächenfarbe (Kleidung),
#                 t2–t3 = Rasterpunkte (Haut), über t3 = Weiß
#   -r x1,y1,...  Fläche wegradieren (Rechteck mit 4 Zahlen, sonst Vieleck), in % des Fotos.
#                 Mehrfach möglich, z. B. für Nebenpersonen.
#   -m a,x1,y1,x2,y2  Spiegel-Ergänzung: Rechteck x1..x2/y1..y2 (in %) an der senkrechten
#                 Achse a (in %) spiegeln und rechts anfügen, z. B. für eine abgeschnittene Schulter
#   -c x1,y1,x2,y2  Ausschnitt (in % der fertigen Figur), z. B. nur Kopf
#   -f            waagerecht spiegeln
#   -h hoehe      Ausgabehöhe in Pixel (Standard 1100)
#   -k farbe      Flächenfarbe (Standard #1d3aa8, Kleidung)
#   -p farbe      Punktfarbe (Standard #e5191c, Haut)
#   -l stufe      Konturstärke: 0 = keine, 1 = fein, 2 = kräftig (Standard 1)
set -euo pipefail

stufen="22,40,68"; radier=(); spiegel=""; ausschnitt=""; flop=0; hoehe=1100
flaeche="#1d3aa8"; punkt="#e5191c"; hell="#fff6e6"; tusche="#111111"; kontur=1
while getopts "s:r:m:c:fh:k:p:l:" o; do
  case $o in
    s) stufen=$OPTARG ;; r) radier+=("$OPTARG") ;; m) spiegel=$OPTARG ;; c) ausschnitt=$OPTARG ;;
    f) flop=1 ;; h) hoehe=$OPTARG ;; k) flaeche=$OPTARG ;; p) punkt=$OPTARG ;; l) kontur=$OPTARG ;;
    *) sed -n '2,20p' "$0"; exit 2 ;;
  esac
done
shift $((OPTIND - 1))
foto="$1"; ausgabe="$2"
IFS=, read -r t1 t2 t3 <<<"$stufen"

hier="$(cd "$(dirname "$0")" && pwd)"
tmp="$(mktemp -d)"; trap 'rm -rf "$tmp"' EXIT
groesse() { magick identify -format "%w %h\n" "$1"; }

# --- 1) Freistellen (Werkzeug einmal kompilieren, dann wiederverwenden) ---
werkzeug="$hier/.freistellen-bin"
if [[ ! -x "$werkzeug" || "$hier/freistellen.swift" -nt "$werkzeug" ]]; then
  swiftc -O "$hier/freistellen.swift" -o "$werkzeug"
fi
"$werkzeug" "$foto" "$tmp/frei.png" >/dev/null
read -r W H < <(groesse "$tmp/frei.png")

# --- 2) Nebenpersonen wegradieren (auf der Maske) ---
magick "$tmp/frei.png" -alpha extract "$tmp/maske.png"
magick "$tmp/frei.png" -alpha off "$tmp/rgb.png"
for r in "${radier[@]+"${radier[@]}"}"; do
  IFS=, read -r -a z <<<"$r"
  if (( ${#z[@]} == 4 )); then
    form="rectangle $((W*z[0]/100)),$((H*z[1]/100)),$((W*z[2]/100)),$((H*z[3]/100))"
  else
    form="polygon"; for ((i = 0; i < ${#z[@]}; i += 2)); do form+=" $((W*z[i]/100)),$((H*z[i+1]/100))"; done
  fi
  magick "$tmp/maske.png" -fill black -draw "$form" "$tmp/maske.png"
done
magick "$tmp/rgb.png" "$tmp/maske.png" -compose CopyOpacity -composite "$tmp/figur.png"

# --- 3) Spiegel-Ergänzung (z. B. abgeschnittene Schulter) ---
if [[ -n "$spiegel" ]]; then
  IFS=, read -r a x1 y1 x2 y2 <<<"$spiegel"
  px1=$((W*x1/100)); py1=$((H*y1/100)); px2=$((W*x2/100)); py2=$((H*y2/100)); pa=$((W*a/100))
  ziel_x=$((2*pa - px2)); neu_w=$(( 2*pa - px1 > W ? 2*pa - px1 : W ))
  magick "$tmp/figur.png" -crop $((px2-px1))x$((py2-py1))+$px1+$py1 +repage -flop "$tmp/stueck.png"
  magick -size ${neu_w}x$H xc:none "$tmp/stueck.png" -geometry +$ziel_x+$py1 -composite \
    "$tmp/figur.png" -composite "$tmp/figur.png"
fi

# --- 4) Rand lassen, damit Kontur und Umriss nicht abgeschnitten werden, auf Arbeitshöhe bringen ---
magick "$tmp/figur.png" -trim +repage -filter Lanczos -resize "x$((hoehe - 80))" \
  -bordercolor none -border 40 "$tmp/figur.png"
(( flop )) && magick "$tmp/figur.png" -flop "$tmp/figur.png"
read -r W H < <(groesse "$tmp/figur.png")
magick "$tmp/figur.png" -alpha extract -threshold 50% \
  -define connected-components:area-threshold=3000 -define connected-components:mean-color=true \
  -connected-components 8 -morphology Close Disk:3 "$tmp/maske.png"

# --- 5) Helligkeit: lokaler Kontrast (Gesichtsdetails), dann zu flachen Flächen glätten ---
magick "$tmp/figur.png" -background gray50 -alpha remove -colorspace gray \
  -clahe 16x16%+128+2.4 -auto-level -kuwahara 3 "$tmp/grau.png"

stufe() { # weiß, wo Helligkeit unter $1 %, mit geglätteten Kanten
  magick "$tmp/grau.png" -threshold "$1%" -negate -morphology Open Disk:2 -morphology Close Disk:2 "$2"
}
stufe "$t3" "$tmp/m-punkt.png"
stufe "$t2" "$tmp/m-flaeche.png"
stufe "$t1" "$tmp/m-tusche.png"

# Rasterpunkte (Ben-Day): diagonales Punktmuster
magick -size 14x14 xc:"$hell" -fill "$punkt" \
  -draw "circle 3.5,3.5 3.5,6.4" -draw "circle 10.5,10.5 10.5,13.4" "$tmp/kachel.png"
magick -size ${W}x$H tile:"$tmp/kachel.png" "$tmp/punkte.png"

# Konturen: Kanten im geglätteten Bild als Tuschelinien
if (( kontur > 0 )); then
  dicke=$(( kontur == 1 ? 1 : 2 ))
  magick "$tmp/grau.png" -blur 0x1.5 -canny 0x2+10%+28% -morphology Dilate "Disk:$dicke" \
    -define connected-components:area-threshold=60 -define connected-components:mean-color=true \
    -connected-components 8 "$tmp/m-kontur.png"
else
  magick -size ${W}x$H xc:black "$tmp/m-kontur.png"
fi
# Umrisslinie der Figur
magick "$tmp/maske.png" -morphology EdgeIn Disk:3 "$tmp/m-umriss.png"

# --- 6) Ebenen stapeln: Weiß → Punkte → Fläche → Tusche → Konturen ---
magick -size ${W}x$H xc:"$hell" \
  "$tmp/punkte.png" "$tmp/m-punkt.png" -composite \
  \( -size ${W}x$H xc:"$flaeche" \) "$tmp/m-flaeche.png" -composite \
  \( -size ${W}x$H xc:"$tusche" \) "$tmp/m-tusche.png" -composite \
  \( -size ${W}x$H xc:"$tusche" \) "$tmp/m-kontur.png" -composite \
  \( -size ${W}x$H xc:"$tusche" \) "$tmp/m-umriss.png" -composite \
  "$tmp/maske.png" -compose CopyOpacity -composite "$tmp/bunt.png"

# --- 7) Gezackter weißer Rand mit feiner schwarzer Außenlinie (Persona-Aufkleber) ---
magick "$tmp/maske.png" -morphology Dilate Disk:16 -spread 6 -blur 0x2 -threshold 50% "$tmp/m-rand.png"
magick "$tmp/m-rand.png" -morphology Dilate Disk:3 "$tmp/m-aussen.png"
magick -size ${W}x$H xc:none \
  \( -size ${W}x$H xc:"$tusche" "$tmp/m-aussen.png" -compose CopyOpacity -composite \) -compose Over -composite \
  \( -size ${W}x$H xc:white "$tmp/m-rand.png" -compose CopyOpacity -composite \) -compose Over -composite \
  "$tmp/bunt.png" -compose Over -composite "$tmp/fertig.png"

# --- 8) Ausschnitt, beschneiden, speichern ---
if [[ -n "$ausschnitt" ]]; then
  IFS=, read -r c1 c2 c3 c4 <<<"$ausschnitt"
  magick "$tmp/fertig.png" -crop $((W*(c3-c1)/100))x$((H*(c4-c2)/100))+$((W*c1/100))+$((H*c2/100)) +repage "$tmp/fertig.png"
fi
magick "$tmp/fertig.png" -trim +repage -resize "x$hoehe>" -strip -define png:compression-level=9 "$ausgabe"
echo "fertig: $ausgabe ($(magick identify -format %wx%h "$ausgabe"))"
