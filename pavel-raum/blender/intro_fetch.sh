#!/bin/sh
# Lädt die Quellbilder für blender/intro.py nach blender/intro-src (nicht im Repo).
# earth, clouds: NASA, gemeinfrei. germany, region, berlin: EOxCloudless 2016, CC BY 4.0.
# district, border: Geoportal Berlin, TrueDOP 2024 und ALKIS-Landesgrenze, dl-de/zero-2-0.
set -e
mkdir -p "$(dirname "$0")/intro-src"
cd "$(dirname "$0")/intro-src"
# Mitte: Kurfürstendamm / Joachimsthaler Straße in EPSG:3857
wms() { # datei adresse ebene bildhöhe_in_metern breite höhe
  box=$(awk -v h="$4" -v p="$5" -v q="$6" 'BEGIN { h /= 0.6088; w = h * p / q
    printf "%.1f,%.1f,%.1f,%.1f", 1484040 - w / 2, 6891746 - h / 2, 1484040 + w / 2, 6891746 + h / 2 }')
  curl -fsS -m 120 -o "$1.jpg" "$2?SERVICE=WMS&VERSION=1.1.1&REQUEST=GetMap&LAYERS=$3&STYLES=&SRS=EPSG:3857&BBOX=$box&WIDTH=$5&HEIGHT=$6&FORMAT=image/jpeg"
}
EOX=https://tiles.maps.eox.at/wms
DOP=https://gdi.berlin.de/services/wms/truedop_2024
wms germany $EOX s2cloudless_3857 1500000 4096 2560
wms region $EOX s2cloudless_3857 230000 2560 1600
wms berlin $EOX s2cloudless_3857 60000 2560 1600
wms district $DOP truedop_2024 6000 2560 1600
curl -fsS -m 60 -o border.json "https://gdi.berlin.de/services/wfs/alkis_land?SERVICE=WFS&VERSION=2.0.0&REQUEST=GetFeature&TYPENAMES=alkis_land:landesgrenze&SRSNAME=EPSG:4326&OUTPUTFORMAT=application/json"
curl -fsS -m 300 -o earth.jpg "https://assets.science.nasa.gov/content/dam/science/esd/eo/images/bmng/bmng-topography-bathymetry/july/world.topo.bathy.200407.3x21600x10800.jpg"
curl -fsS -m 120 -o clouds.jpg "https://gibs.earthdata.nasa.gov/wms/epsg4326/best/wms.cgi?SERVICE=WMS&REQUEST=GetMap&VERSION=1.1.1&LAYERS=VIIRS_NOAA20_CorrectedReflectance_TrueColor&STYLES=&SRS=EPSG:4326&BBOX=-180,-90,180,90&WIDTH=4096&HEIGHT=2048&FORMAT=image/jpeg&TIME=2024-07-15"
