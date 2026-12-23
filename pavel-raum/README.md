# pavel-raum

3D-Raum, auf dessen Monitor `pavel-os` als iframe läuft.

- `npm run dev`: http://localhost:5174 (`pavel-os` muss auf Port 3000 laufen)
- `VITE_OS_URL=https://… npm run build`: Produktions-Build mit der Adresse von `pavel-os`

`src/boot.js` startet den Ladebildschirm und lädt erst danach three.js und die Szene. Handys und Browser ohne WebGL 2 leitet es zu `pavel-os` weiter, ebenso bei einem Ladefehler.
`src/intro.js` zeigt den Zoom vom All bis über Berlin. Zeiten stehen in `RISE`, `JUMPS` und `END`. Es animiert nur fertige Bilder mit `transform` und `opacity`, damit der Aufbau der Szene es nicht anhält.
`src/dive.js` lässt die Kamera danach aus 95 m Höhe an ihren Platz stürzen.
`src/room.js` lädt die sechs Modelle aus `public/models` und setzt das Licht (goldene Stunde).
`src/sky.js` zeichnet den Himmel, `src/ground.js` den nassen Asphalt mit echtem Spiegelbild.
`src/skyTitle.js` blendet nach dem Start kurz „Located in Berlin“ im Himmel ein.
`src/lights.js` schaltet Ampeln und Warnlampen und setzt Sonnenblitze.
`src/crowd.js` enthält die Passanten: `PATHS` sind die Wege, `CAST` ist die Besetzung mit Gepäck und Hunden, `VARIANTS` die Farbvarianten.
`src/people.js` bewegt die Figuren mit Skelett: Gang, Kopfdrehung, Umfärben, Gepäck und Tomatenflecken auf der Kleidung.
Bedienung: Klick auf den Monitor öffnet ihn, Klick daneben oder Esc führt zurück.
Tomaten: Kiste anklicken, zielen, klicken. Es gibt sieben. Esc oder ein Klick auf die Kiste stellt sie ab.
`src/tomatoes.js` enthält Tomatenwurf, Flugbahn und Kleckse, `src/ragdoll.js` den Sturz der Getroffenen.
`src/cameraRig.js` bewegt die Kamera: gefedert, der Cursor lenkt den Blick.
`src/flatScreen.js` legt das iframe perspektivisch auf den Monitor (kein `CSS3DRenderer`, den zeichnet Safari falsch).
`src/main.js` enthält die drei Ansichten (Übersicht, Tisch, Bildschirm), Eingaben und iframe.

Veröffentlichung: Jeder Push auf `version/desktop` baut über `.github/workflows/website.yml` beide Teile und stellt sie auf pavelgagay.de.

Die Modelle entstehen aus Skripten in `blender/` (Maße und Stil: `blender/TEAM.md`).
Nach einer Änderung neu erzeugen, `<teil>` ist `desk`, `computer`, `city`, `tomatoes`, `people` oder `bags`:

    /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup --python blender/<teil>.py

`desk` nach `computer` erzeugen: Der Computer wirft gebackene Kontaktschatten auf das Leder.
Holz-, Leder- und Asphaltscans in `blender/textures` und `public/textures` stammen von Poly Haven (CC0).

Die Bilder des Ladebildschirms in `public/intro` entstehen aus Satellitendaten (Quellen: `public/intro/quellen.txt`):

    sh blender/intro_fetch.sh
    /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup --python blender/intro.py

`-- europe berlin` am Ende erzeugt nur diese Stufen. Die EOX-Bilder (CC BY 4.0) verlangen eine Quellenangabe auf der veröffentlichten Seite.
