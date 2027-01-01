// Erzeugt die AVIF-Fassungen: node tools/images.mjs <Ordner mit verlustfreien PNGs> [name …]
// Die WebP-Fassungen daneben bleiben für ältere Browser, siehe src/images.js.
import { existsSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

// Gemessen: Jedes Bild liegt näher am Original als seine WebP-Fassung.
const LAYERS = ["earth", "europe", "germany", "region", "berlin"];
const IMAGES = {
  ...Object.fromEntries(LAYERS.map((name) => [name, { to: `intro/${name}`, quality: 50 }])),
  region: { to: "intro/region", quality: 54 },
  berlin: { to: "intro/berlin", quality: 52 },
  ...Object.fromEntries([...LAYERS, "district"].map((name) => [`${name}-blur`, { to: `intro/${name}-blur`, quality: 50 }])),
  stars: { to: "intro/stars", quality: 55 },
  "berlin-outline": { to: "intro/berlin-outline", quality: 60 },
  street: { to: "phone/street", quality: 45 },
  asphalt_diff: { to: "textures/asphalt_diff", quality: 55 },
  asphalt_nor: { to: "textures/asphalt_nor", quality: 55, chromaSubsampling: "4:4:4" }, // Farbe trägt die Neigung
};

const [source, ...only] = process.argv.slice(2);
if (!source) throw new Error("Aufruf: node tools/images.mjs <Ordner> [name …]");
for (const name of only.length ? only : Object.keys(IMAGES)) {
  const { to, ...options } = IMAGES[name];
  const file = join(source, `${name}.png`);
  if (!existsSync(file)) {
    console.log(`${name}.png fehlt, übersprungen`);
    continue;
  }
  const target = fileURLToPath(new URL(`../public/${to}.avif`, import.meta.url));
  await sharp(file).avif({ effort: 6, chromaSubsampling: "4:2:0", ...options }).toFile(target);
  console.log(`${to}.avif: ${statSync(target).size >> 10} KB`);
}
