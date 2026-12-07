#!/bin/bash
# Macht aus einem Foto eine Menü-Figur im Stil von Persona 5 Royal als echte Vektorgrafik (SVG + PNG):
# Figur in Tusche-Schwarz und Hellgrau, schwarze Haare mit gepunkteten Lichtflächen, glatte Faltenlinien,
# Tusche-Kontur, gezackter weißer Sticker-Rand mit Versatzschatten, Collage-Hintergrund in Rot/Schwarz/Weiß.
# Läuft komplett lokal (macOS Vision + ImageMagick), ohne KI-Dienst.
#
# Aufruf: werkzeuge/p5r-vektor.sh [Optionen] <foto> <ausgabe-ohne-endung>
#   -t prozent   Schwelle Tusche/Hell für große Schattenflächen (Standard 38). Höher = mehr Schwarz.
#   -d prozent   Schwelle für Gesichtsdetails (Augen, Brauen, Mund; Standard 44)
#   -g cx,cy,rx,ry  Gesichts-Ellipse in % der Figur (nur dort werden feine Details gezeichnet)
#   -a x1,y1,... Vieleck in % der Figur, in dem Haare liegen dürfen (z. B. alles oberhalb der Ohren)
#   -l prozent   zusätzliche feine Tuschelinien im Gesicht (Brillengestell, Nase, Lider), z. B. 4; kleiner = mehr Linien
#   -k x1,y1,... Halsschatten als Vieleck in % der Figur: wird klar schwarz, die Oberkante ergibt eine saubere Kieferlinie
#   -h prozent   Schwelle für Haar (Standard 50). Höher = mehr zählt als Haar.
#   -L prozent   Haar heller als dieser Wert wird gepunktet (mehr Rasterpunkte bei kleinerem Wert)
#   -r x1,y1,... Fläche aus dem Foto entfernen (Vieleck in % des Fotos), z. B. Stuhl, fremde Hände. Mehrfach möglich.
#   -b prozent   dunkle Fotos aufhellen: Helligkeit bis zu diesem Wert auf voll strecken (z. B. 50)
#   -f           Figur waagerecht spiegeln
# Koordinaten „% der Figur“ beziehen sich auf das freigestellte, zugeschnittene Motiv (BEHALTEN=1 zeigt die Zwischenbilder).
set -euo pipefail

schwelle=38; detail=44; gesicht=""; haarzone=""; haarschwelle=50; radier=(); flop=0; hell=100; linien=0; haarlicht=""; kiefer=""
while getopts "t:d:g:a:h:r:b:l:L:k:f" o; do
  case $o in
    t) schwelle=$OPTARG ;; d) detail=$OPTARG ;; g) gesicht=$OPTARG ;; a) haarzone=$OPTARG ;;
    h) haarschwelle=$OPTARG ;; r) radier+=("$OPTARG") ;; b) hell=$OPTARG ;; f) flop=1 ;;
    l) linien=$OPTARG ;; L) haarlicht=$OPTARG ;; k) kiefer=$OPTARG ;;
    *) sed -n '2,21p' "$0"; exit 2 ;;
  esac
done
shift $((OPTIND - 1))
[[ $# -eq 2 ]] || { sed -n '2,21p' "$0"; exit 2; }
foto="$(cd "$(dirname "$1")" && pwd)/$(basename "$1")"
ziel="$(cd "$(dirname "$2")" && pwd)/$(basename "$2")"

hier="$(cd "$(dirname "$0")" && pwd)"
tmp="$(mktemp -d)"; [[ -n "${BEHALTEN:-}" ]] && echo "tmp: $tmp" || trap 'rm -rf "$tmp"' EXIT
for w in freistellen vektorisieren; do
  if [[ ! -x "$hier/.$w-bin" || "$hier/$w.swift" -nt "$hier/.$w-bin" ]]; then swiftc -O "$hier/$w.swift" -o "$hier/.$w-bin"; fi
done
V="$hier/.vektorisieren-bin"
vieleck() { # Prozent-Liste → "polygon x,y ..." in Pixeln von $1×$2
  awk -v W="$1" -v H="$2" -v l="$3" 'BEGIN{n=split(l,a,","); s="polygon";
    for(i=1;i<n;i+=2) s=s sprintf(" %.0f,%.0f", W*a[i]/100, H*a[i+1]/100); print s}'
}
cd "$tmp"

# 1) Freistellen, Störendes wegradieren, zuschneiden, auf 1400 px Höhe bringen
"$hier/.freistellen-bin" "$foto" voll.png >/dev/null
if ((${#radier[@]})); then
  read -r PW PH < <(magick identify -format "%w %h\n" voll.png)
  zeichnen=(); for r in "${radier[@]}"; do zeichnen+=(-draw "$(vieleck "$PW" "$PH" "$r")"); done
  magick voll.png -alpha extract -fill black "${zeichnen[@]}" -alpha off a.png
  magick voll.png a.png -alpha off -compose CopyOpacity -composite voll.png
fi
# kleine Reste (abgeschnittene Teile) entfernen: nur große zusammenhängende Flächen behalten
magick voll.png -alpha extract -threshold 50% -alpha off \
  -define connected-components:area-threshold=2000 -define connected-components:mean-color=true \
  -connected-components 8 -threshold 50% a.png
magick voll.png a.png -alpha off -compose CopyOpacity -composite -trim +repage -resize x1400 frei.png
if ((flop)); then magick frei.png -flop frei.png; fi
read -r W H < <(magick identify -format "%w %h\n" frei.png)

# 2) Tonflächen als Masken (weiß = Fläche)
magick frei.png -alpha extract -threshold 50% -alpha off maske.png
magick frei.png -background white -alpha remove -alpha off -colorspace Gray -level "0,$hell%" g0.png
magick g0.png -blur 0x2.5 -threshold "$schwelle%" -negate maske.png -fx 'u*v' dunkel.png
# Gesichtsdetails nur in der Gesichts-Ellipse
if [[ -n "$gesicht" ]]; then
  IFS=, read -r gx gy grx gry <<<"$gesicht"
  ell=$(awk -v W="$W" -v H="$H" -v a="$gx" -v b="$gy" -v c="$grx" -v d="$gry" 'BEGIN{printf "ellipse %.0f,%.0f %.0f,%.0f 0,360", W*a/100, H*b/100, W*c/100, H*d/100}')
  magick -size "${W}x${H}" xc:black -fill white -draw "$ell" -alpha off gesicht.png
  magick g0.png -blur 0x1.8 -threshold "$detail%" -negate gesicht.png -fx 'u*v' -morphology Open Disk:1.5 details.png
  if [[ "$linien" != 0 ]]; then
    # lokal dunklere, schmale Linien (Brillengestell, Lidfalten, Nasenflügel)
    magick g0.png -blur 0x1.2 \( g0.png -blur 0x7 \) -compose Minus_Dst -composite -level "0,$linien%" -threshold 50% \
      -morphology Open Disk:1 gesicht.png -fx 'u*v' linien.png
    magick details.png linien.png -fx 'max(u,v)' details.png
  fi
else
  magick -size "${W}x${H}" xc:black -alpha off details.png
fi
# Kieferlinie: Halsschatten als klare schwarze Fläche, darüber im Kinnbereich keine Krümel
if [[ -n "$kiefer" ]]; then
  magick -size "${W}x${H}" xc:black -fill white -draw "$(vieleck "$W" "$H" "$kiefer")" -alpha off -blur 0x3 -threshold 50% hals.png
  magick hals.png maske.png -fx 'u*v' hals.png
  magick hals.png -morphology Dilate Disk:45 kinn.png
  # im Kinnbereich nur große dunkle Flächen behalten, dann Hals dazu
  magick dunkel.png kinn.png -fx 'u*v' -define connected-components:area-threshold=2500 \
    -define connected-components:mean-color=true -connected-components 8 -threshold 50% d-kinn.png
  magick dunkel.png kinn.png d-kinn.png hals.png -fx 'max(u*(1-v) + u[2]*v, u[3])' dunkel.png
  magick details.png kinn.png -fx 'u*(1-v)' details.png
fi
# Faltenlinien: lokal hellere Streifen in dunklen Flächen, stark geglättet, nur lange Linien
magick dunkel.png -morphology Erode Disk:3 kern.png
magick g0.png -blur 0x3.5 \( g0.png -blur 0x22 \) -compose Minus_Src -composite -level 0,6% -threshold 50% \
  -morphology Open Disk:3 -blur 0x3 -threshold 55% falten-roh.png
# Haar: dunkle, zusammenhängende Fläche in der Haarzone
if [[ -n "$haarzone" ]]; then
  magick -size "${W}x${H}" xc:black -fill white -draw "$(vieleck "$W" "$H" "$haarzone")" -alpha off zone.png
  magick g0.png -blur 0x2 -threshold "$haarschwelle%" -negate maske.png zone.png -fx 'u*v*u[2]' kopf.png
  magick kopf.png -morphology Open Disk:4 -define connected-components:area-threshold=8000 \
    -define connected-components:mean-color=true -connected-components 8 -threshold 50% -morphology Close Disk:10 haar0.png
  # bis zur Kontur am Oberkopf auffüllen
  magick maske.png -morphology Erode Disk:28 innen.png
  magick maske.png innen.png zone.png -fx 'u*(1-v)*u[2]' band.png
  magick haar0.png -morphology Dilate Disk:30 hd.png
  magick haar0.png band.png hd.png -fx 'max(u, v*u[2])' -morphology Close Disk:6 haar.png
  magick haar.png -morphology Erode Disk:8 haar-innen.png
  magick dunkel.png -negate falten-roh.png -fx 'max(u,v)' l.png
  if [[ -n "$haarlicht" ]]; then
    magick g0.png -blur 0x1.5 -threshold "$haarlicht%" l.png -fx 'max(u,v)' l.png
  fi
  magick l.png haar-innen.png -fx 'u*v' -morphology Close Disk:7 -morphology Open Disk:3 haar-licht.png
  # Falten nicht im Haar
  magick falten-roh.png haar.png -fx 'u*(1-v)' falten-roh.png
else
  magick -size "${W}x${H}" xc:black -alpha off haar.png; cp haar.png haar-licht.png
fi
magick falten-roh.png kern.png -fx 'u*v' -blur 0x5 -threshold 58% \
  -define connected-components:area-threshold=1200 -define connected-components:mean-color=true \
  -connected-components 8 -threshold 50% falten.png
# keine Faltenlinien im Halsschatten
if [[ -n "$kiefer" ]]; then magick falten.png hals.png -fx 'u*(1-v)' falten.png; fi
magick maske.png -morphology Dilate Disk:18 -threshold 50% sticker.png
magick maske.png -morphology Dilate Disk:4 -threshold 50% kontur.png

# 3) Vektorisieren
STICKER=$("$V" sticker.png 7 eckig 400)
KONTUR=$("$V" kontur.png 1.5 rund 400)
FIGUR=$("$V" maske.png 1.5 rund 400)
DUNKEL=$("$V" dunkel.png 1.6 rund 60)
DETAILS=$("$V" details.png 1.2 rund 40)
FALTEN=$("$V" falten.png 3.5 rund 600)
HAAR=$("$V" haar.png 1.5 rund 400)
HAARLICHT=$("$V" haar-licht.png 1.5 rund 60)

# 4) Figur auf 1200×1500 setzen: höchstens 1000×1260, mittig, Unterkante bei y=1410
read -r S TX TY < <(awk -v W="$W" -v H="$H" 'BEGIN{s=1000/W; if(1260/H<s)s=1260/H; printf "%.4f %.1f %.1f\n", s, (1200-W*s)/2, 1410-H*s}')

cat > "$ziel.svg" <<EOF
<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="1500" viewBox="0 0 1200 1500">
<defs>
  <pattern id="punkte" width="17" height="17" patternUnits="userSpaceOnUse" patternTransform="rotate(30)">
    <circle cx="8.5" cy="8.5" r="5.2" fill="#dedad3"/></pattern>
  <pattern id="punkteRot" width="26" height="26" patternUnits="userSpaceOnUse" patternTransform="rotate(-20)">
    <circle cx="13" cy="13" r="5" fill="#111"/></pattern>
  <pattern id="zick" width="80" height="60" patternUnits="userSpaceOnUse" patternTransform="rotate(-28)">
    <path d="M0 15 L20 0 L40 15 L60 0 L80 15 L80 30 L60 15 L40 30 L20 15 L0 30Z" fill="#f4f1ea"/></pattern>
  <mask id="haarLicht"><path fill="#fff" fill-rule="evenodd" d="$HAARLICHT"/></mask>
</defs>
<rect width="1200" height="1500" fill="#d3121f"/>
<rect x="-200" y="560" width="1700" height="330" fill="url(#punkteRot)" transform="rotate(-24 600 750)"/>
<polygon points="0,0 520,0 300,520 0,700" fill="#111"/>
<polygon points="1200,180 1200,1500 760,1500 1040,820 880,760" fill="#111"/>
<polygon points="40,40 470,10 260,430" fill="url(#zick)"/>
<polygon points="1200,260 1200,760 960,700 1110,520" fill="url(#zick)"/>
<polygon points="0,980 330,860 180,1500 0,1500" fill="#f4f1ea"/>
<polygon points="0,1040 280,940 150,1500 0,1500" fill="#111"/>
<polygon points="640,0 900,0 700,260" fill="#f4f1ea"/>
<g transform="translate($TX $TY) scale($S)">
  <path transform="translate(22 16)" fill="#111" fill-rule="evenodd" d="$STICKER"/>
  <path fill="#fff" fill-rule="evenodd" d="$STICKER"/>
  <path fill="#111" fill-rule="evenodd" d="$KONTUR"/>
  <path fill="#dedad3" fill-rule="evenodd" d="$FIGUR"/>
  <path fill="#111" fill-rule="evenodd" d="$DUNKEL"/>
  <path fill="#111" fill-rule="evenodd" d="$DETAILS"/>
  <path fill="#bdbab4" fill-rule="evenodd" d="$FALTEN"/>
  <path fill="#111" fill-rule="evenodd" d="$HAAR"/>
  <rect width="$W" height="$H" fill="url(#punkte)" mask="url(#haarLicht)"/>
</g>
</svg>
EOF

# 5) PNG über QuickLook (WebKit) rendern
qlmanage -t -s 1500 -o . "$ziel.svg" >/dev/null 2>&1
magick "$(basename "$ziel").svg.png" -gravity center -crop 1200x1500+0+0 +repage "$ziel.png"
if [[ -n "${BEHALTEN:-}" ]]; then cp frei.png "$ziel-frei.png"; fi
echo "fertig: $ziel.svg  $ziel.png"
