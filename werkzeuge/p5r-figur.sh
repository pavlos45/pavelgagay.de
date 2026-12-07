#!/bin/bash
# Verwandelt ein Foto in eine Menü-Figur im Stil von Persona 5 Royal:
# zweifarbig (Tusche + Hellgrau), Rasterpunkt-Fleck, gezackter weißer Aufkleberrand,
# farbiger Hintergrund mit Collage.
#
# Aufruf: werkzeuge/p5r-figur.sh [Optionen] <foto> <ausgabe.png>
#   -t prozent     Schwelle Tusche/Hell (Standard 40). Höher = mehr Schwarz.
#   -z x1,y1,x2,y2,delta  Zone (in % der Figur) mit eigener Schwelle: delta negativ = heller
#                  (Gesicht offen und freundlich), positiv = dunkler (Haare als Tuschefläche).
#                  Rechteck mit 4 Zahlen oder Ellipse mit „e“ davor: e,cx,cy,rx,ry,delta. Mehrfach möglich.
#   -p x1,y1,...   Vieleck (in % der Figur), das Tusche wird – z. B. die Haare. Mehrfach möglich.
#   -d x,y,r       Rasterpunkt-Fleck (Mitte in % der Figur, Radius in % der Figurhöhe)
#   -r x1,y1,...   Fläche wegradieren (Rechteck mit 4 Zahlen, sonst Vieleck), in % des Fotos
#   -b stil        Hintergrund: rot | gruen | collage (Standard rot)
#   -x prozent     waagerechte Lage der Figur auf der Fläche (Standard 30)
#   -s prozent     Figurhöhe in % der Fläche (Standard 108, ragt unten raus)
#   -w winkel      Figur leicht drehen (Grad, Standard 0)
#   -f             waagerecht spiegeln
set -euo pipefail

schwelle=40; zonen=(); flaechen=(); fleck=""; radier=(); stil=rot; lage=30; skala=108; winkel=0; flop=0
while getopts "t:z:p:d:r:b:x:s:w:f" o; do
  case $o in
    t) schwelle=$OPTARG ;; z) zonen+=("$OPTARG") ;; p) flaechen+=("$OPTARG") ;; d) fleck=$OPTARG ;; r) radier+=("$OPTARG") ;;
    b) stil=$OPTARG ;; x) lage=$OPTARG ;; s) skala=$OPTARG ;; w) winkel=$OPTARG ;; f) flop=1 ;;
    *) sed -n '2,19p' "$0"; exit 2 ;;
  esac
done
shift $((OPTIND - 1))
foto="$1"; ausgabe="$2"

hier="$(cd "$(dirname "$0")" && pwd)"
tmp="$(mktemp -d)"; [[ -n "${BEHALTEN:-}" ]] && echo "tmp: $tmp" || trap 'rm -rf "$tmp"' EXIT
groesse() { magick identify -format "%w %h\n" "$1"; }
vieleck() { # Prozent-Liste x1,y1,x2,y2,... → "polygon x,y ..." in Pixeln von $W×$H
  awk -v W="$W" -v H="$H" -v l="$1" 'BEGIN{n=split(l,a,","); s="polygon";
    for(i=1;i<n;i+=2) s=s sprintf(" %.0f,%.0f", W*a[i]/100, H*a[i+1]/100); print s}'
}
tusche="#111111"; hell="#e9e7e2"
BW=1600; BH=1000   # Fläche

# --- 1) Freistellen ---
werkzeug="$hier/.freistellen-bin"
if [[ ! -x "$werkzeug" || "$hier/freistellen.swift" -nt "$werkzeug" ]]; then
  swiftc -O "$hier/freistellen.swift" -o "$werkzeug"
fi
"$werkzeug" "$foto" "$tmp/frei.png" >/dev/null
read -r W H < <(groesse "$tmp/frei.png")
magick "$tmp/frei.png" -alpha extract "$tmp/maske.png"
for r in "${radier[@]+"${radier[@]}"}"; do
  IFS=, read -r -a z <<<"$r"
  if (( ${#z[@]} == 4 )); then
    form="rectangle $((W*z[0]/100)),$((H*z[1]/100)),$((W*z[2]/100)),$((H*z[3]/100))"
  else
    form="polygon"; for ((i = 0; i < ${#z[@]}; i += 2)); do form+=" $((W*z[i]/100)),$((H*z[i+1]/100))"; done
  fi
  magick "$tmp/maske.png" -fill black -draw "$form" "$tmp/maske.png"
done
magick "$tmp/frei.png" -type TrueColorAlpha \( "$tmp/maske.png" -alpha copy \) -compose DstIn -composite \
  -compose Over -trim +repage -filter Lanczos -resize "x1100" -bordercolor none -border 50 "$tmp/figur.png"
(( flop )) && magick "$tmp/figur.png" -flop "$tmp/figur.png"
read -r W H < <(groesse "$tmp/figur.png")
magick "$tmp/figur.png" -alpha extract -threshold 50% \
  -define connected-components:area-threshold=4000 -define connected-components:mean-color=true \
  -connected-components 8 -morphology Close Disk:4 "$tmp/maske.png"

# --- 2) Graustufen mit lokalem Kontrast, zu flachen Flächen geglättet ---
magick "$tmp/figur.png" -background gray60 -alpha remove -colorspace gray \
  -clahe 12x12%+128+2.2 -auto-level -kuwahara 4 "$tmp/grau.png"

# Schwellenkarte: überall $schwelle, in Zonen verschoben (weich überblendet)
magick -size ${W}x$H xc:"gray($schwelle%)" "$tmp/schwelle.png"
for zz in "${zonen[@]+"${zonen[@]}"}"; do
  IFS=, read -r -a z <<<"$zz"
  if [[ ${z[0]} == e ]]; then
    form="ellipse $((W*z[1]/100)),$((H*z[2]/100)) $((W*z[3]/100)),$((H*z[4]/100)) 0,360"; dl=${z[5]}
  else
    form="roundrectangle $((W*z[0]/100)),$((H*z[1]/100)),$((W*z[2]/100)),$((H*z[3]/100)) 50,50"; dl=${z[4]}
  fi
  magick "$tmp/schwelle.png" \( -size ${W}x$H xc:black -fill white -draw "$form" -blur 0x18 \) \
    -compose Mathematics -define compose:args="0,${dl}e-2,1,0" -composite "$tmp/schwelle.png"
done
# Gesichtszonen (Schwelle gesenkt): dort feine Details behalten, sonst grob vereinfachen
magick -size ${W}x$H xc:"gray($schwelle%)" "$tmp/schwelle.png" -compose Minus_Src -composite \
  -threshold 3% -morphology Dilate Disk:6 -alpha off "$tmp/m-gesicht.png"
# Hell dort, wo Grau über der Schwelle liegt
magick "$tmp/grau.png" "$tmp/schwelle.png" -compose Minus_Src -composite -threshold 0 -alpha off "$tmp/m-roh.png"
magick "$tmp/m-roh.png" -morphology Open Disk:3 -morphology Close Disk:3 \
  -define connected-components:area-threshold=1500 -define connected-components:mean-color=true \
  -connected-components 8 -alpha off "$tmp/m-grob.png"
magick "$tmp/m-roh.png" -morphology Close Disk:1 \
  -define connected-components:area-threshold=60 -define connected-components:mean-color=true \
  -connected-components 8 -alpha off "$tmp/m-fein.png"
magick "$tmp/m-grob.png" "$tmp/m-fein.png" "$tmp/m-gesicht.png" -composite -alpha off "$tmp/m-hell.png"

# Haare & Co.: feste Tuscheflächen
for v in "${flaechen[@]+"${flaechen[@]}"}"; do
  magick "$tmp/m-hell.png" -alpha off -fill black -draw "$(vieleck "$v")" -alpha off "$tmp/m-hell.png"
done

# Konturlinien (Hände, Kragen …) – nicht in aufgehellten Zonen (Gesicht), dort zeichnen
# die dunklen Flächen allein Augen, Brauen und Mund: ruhiger und freundlicher
magick "$tmp/grau.png" -blur 0x1.4 -canny 0x2+12%+30% -morphology Dilate Disk:1.5 \
  -define connected-components:area-threshold=90 -define connected-components:mean-color=true \
  -connected-components 8 "$tmp/m-linie.png"
# Im Gesicht nur die kräftigsten Linien (Augen, Lidfalte, Mundwinkel), keine Krümel
magick "$tmp/grau.png" -blur 0x1.2 -canny 0x1.5+18%+40% -morphology Dilate Disk:1 \
  -define connected-components:area-threshold=70 -define connected-components:mean-color=true \
  -connected-components 8 -alpha off "$tmp/m-linie-fein.png"
magick "$tmp/m-linie.png" "$tmp/m-linie-fein.png" "$tmp/m-gesicht.png" -composite -alpha off "$tmp/m-linie.png"

# --- 3) Rasterpunkt-Fleck: helle Punkte auf Tusche, in einer runden Fläche ---
magick -size 18x18 xc:black -fill white -draw "circle 4.5,4.5 4.5,8.3" -draw "circle 13.5,13.5 13.5,17.3" "$tmp/kachel.png"
magick -size ${W}x$H tile:"$tmp/kachel.png" "$tmp/punkte.png"
if [[ -n "$fleck" ]]; then
  IFS=, read -r fx fy fr <<<"$fleck"
  magick -size ${W}x$H xc:black -fill white \
    -draw "circle $((W*fx/100)),$((H*fy/100)) $((W*fx/100 + H*fr/100)),$((H*fy/100))" \
    -spread 4 -blur 0x1 -threshold 50% "$tmp/m-fleck.png"
  magick "$tmp/m-fleck.png" \( "$tmp/m-hell.png" -negate \) "$tmp/punkte.png" \
    -alpha off -evaluate-sequence Min -alpha off "$tmp/m-punkte.png"
else
  magick -size ${W}x$H xc:black "$tmp/m-punkte.png"
fi

# --- 4) Ebenen: Tusche → Hell → Linien → Punkte → Umriss ---
magick "$tmp/maske.png" -morphology EdgeIn Disk:4 "$tmp/m-umriss.png"
magick -size ${W}x$H xc:"$tusche" \
  \( -size ${W}x$H xc:"$hell" \) "$tmp/m-hell.png" -composite \
  \( -size ${W}x$H xc:"$tusche" \) "$tmp/m-linie.png" -composite \
  \( -size ${W}x$H xc:"$hell" \) "$tmp/m-punkte.png" -composite \
  \( -size ${W}x$H xc:"$tusche" \) "$tmp/m-umriss.png" -composite \
  "$tmp/maske.png" -compose CopyOpacity -composite "$tmp/zwei.png"

# --- 5) Gezackter weißer Aufkleberrand mit dünner Außenlinie ---
magick "$tmp/maske.png" -morphology Dilate Disk:14 -spread 9 -blur 0x1.5 -threshold 50% "$tmp/m-rand.png"
magick "$tmp/m-rand.png" -morphology Dilate Disk:3 "$tmp/m-aussen.png"
magick -size ${W}x$H xc:none \
  \( -size ${W}x$H xc:"$tusche" "$tmp/m-aussen.png" -compose CopyOpacity -composite \) -compose Over -composite \
  \( -size ${W}x$H xc:white "$tmp/m-rand.png" -compose CopyOpacity -composite \) -compose Over -composite \
  "$tmp/zwei.png" -compose Over -composite \
  -background none -rotate "$winkel" "$tmp/aufkleber.png"
cp "$tmp/aufkleber.png" "${ausgabe%.*}-figur.png"

# --- 6) Hintergrund ---
zickzack() { # $1 Breite, $2 Höhe, $3 Grundfarbe, $4 Linienfarbe, $5 Ausgabe
  local d="" y x
  for ((y = -40; y < $2 + 80; y += 46)); do
    d+=" polyline"; for ((x = -60; x < $1 + 60; x += 60)); do d+=" $x,$y $((x+30)),$((y+28))"; done
  done
  magick -size "$1x$2" xc:"$3" -fill none -stroke "$4" -strokewidth 13 -draw "$d" "$5"
}
stern() { # $1 cx, $2 cy, $3 Radius, $4 Drehung → polygon-Punkte
  awk -v cx="$1" -v cy="$2" -v r="$3" -v w="$4" 'BEGIN{pi=atan2(0,-1); s="polygon";
    for(i=0;i<10;i++){a=(w-90+i*36)*pi/180; rr=(i%2?r*0.42:r); s=s sprintf(" %.0f,%.0f",cx+rr*cos(a),cy+rr*sin(a))} print s}'
}

case $stil in
  rot|collage)
    if [[ $stil == rot ]]; then grund="#a80c0c"; else grund="#b9b6ae"; fi
    magick -size ${BW}x$BH xc:"$grund" \( -size 400x1 xc: +noise Uniform -colorspace gray -scale ${BW}x$BH! \
      +level 44%,56% \) -compose Overlay -composite "$tmp/grund.png"
    zickzack 1300 1500 white "$tusche" "$tmp/zz.png"
    magick "$tmp/zz.png" -fill white -stroke "$tusche" -strokewidth 14 \
      -draw "$(stern 380 420 230 8)" -draw "$(stern 900 1050 300 -14)" \
      -fill "$tusche" -stroke none -draw "$(stern 380 420 115 8)" -draw "$(stern 900 1050 150 -14)" \
      -background white -rotate -18 -gravity center -crop 900x1100+0+0 +repage "$tmp/zz.png"
    magick -size 900x1100 xc:none -fill white \
      -draw "polygon 260,0 900,0 900,1100 0,1100 140,620 70,560 210,300" -spread 3 "$tmp/zz-maske.png"
    magick "$tmp/zz.png" "$tmp/zz-maske.png" -alpha off -compose CopyOpacity -composite "$tmp/zz.png"
    magick "$tmp/zz.png" -alpha extract -morphology Dilate Disk:7 "$tmp/zz-rand.png"
    magick -size 900x1100 xc:"$tusche" "$tmp/zz-rand.png" -alpha off -compose CopyOpacity -composite \
      "$tmp/zz.png" -compose Over -composite "$tmp/zz.png"
    magick "$tmp/grund.png" "$tmp/zz.png" -geometry +$((BW - 860))-40 -compose Over -composite "$tmp/grund.png"
    magick "$tmp/grund.png" -fill "$tusche" \
      -draw "polygon $((BW*lage/100 - 420)),$BH $((BW*lage/100 + 140)),40 $((BW*lage/100 + 620)),$BH" "$tmp/grund.png"
    ;;
  gruen)
    magick -size ${BW}x$BH radial-gradient:"#2fa52f-#0c3d10" \
      \( -size ${BW}x$BH xc: +noise Random -colorspace gray -blur 0x12 -level 30%,70% \) \
      -compose SoftLight -composite "$tmp/grund.png"
    # Maschendrahtzaun – hinter der Figur, damit sie nicht „eingesperrt“ wirkt
    d=""; for ((x = -1080; x < BW + BH; x += 120)); do
      d+=" line $x,0 $((x + BH)),$BH line $x,0 $((x - BH)),$BH"; done
    k=""; for ((y = 0; y <= BH; y += 60)); do for ((x = -120; x <= BW + 120; x += 120)); do
      xx=$(( x + ( (y / 60) % 2 ? 60 : 0 ) )); k+=" circle $xx,$y $((xx + 8)),$y"; done; done
    magick "$tmp/grund.png" -fill none -stroke "#64e650" -strokewidth 6 -draw "$d" \
      -fill "#64e650" -stroke none -draw "$k" "$tmp/grund.png"
    ;;
  *) echo "Unbekannter Hintergrund: $stil" >&2; exit 2 ;;
esac

# --- 7) Figur aufsetzen (unten bündig, ragt leicht raus) ---
zielh=$((BH * skala / 100))
magick "$tmp/aufkleber.png" -filter Lanczos -resize "x$zielh" "$tmp/aufkleber.png"
read -r FW FH < <(groesse "$tmp/aufkleber.png")
px=$((BW * lage / 100 - FW / 2)); py=$((BH - FH + FH * 6 / 100))
magick "$tmp/grund.png" "$tmp/aufkleber.png" -geometry +$px+$py -compose Over -composite "$tmp/bild.png"

magick "$tmp/bild.png" -strip -define png:compression-level=9 "$ausgabe"
echo "fertig: $ausgabe"
