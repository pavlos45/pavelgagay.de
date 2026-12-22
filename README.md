# PavelOS

Portfolio von Pavel Gagay als Desktop im Browser, mit einem ASCII-Drachen als Hintergrund und Menü.

Basiert auf [daedalOS](https://github.com/DustinBrett/daedalOS) von Dustin Brett (MIT-Lizenz, siehe `LICENSE`).
Eigene Texte liegen in `public/Users/Public/Documents`, die Verknüpfungen in `public/Users/Public/Desktop`.
Der Drache liegt in `components/system/Desktop/Wallpapers/Dragon`, sein Menü in `components/system/Desktop/DragonMenu`,
die Projekt-Galerie in `components/apps/Projects`, das Tippspiel in `components/apps/Tippdrache`.

## Lokal starten

```bash
npx yarn@1.22.22 install
npx yarn@1.22.22 build:fs:public
npx yarn@1.22.22 dev
```
