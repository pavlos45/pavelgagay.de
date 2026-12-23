// Rendert das Berlin-Bild für Handys (public/phone/street.webp) aus der echten Szene.
// Aufruf siehe README.md. Quadratisch: Hoch- und Querformat schneiden daraus ihren Teil.
import * as THREE from "three";
import { loadRoom } from "../src/room.js";
import screenUrl from "./screen.webp";

const SIZE = 2560;
const PHONE = 390 / 844; // Seitenverhältnis, für das der Bildausschnitt gewählt ist
const TITLE = { scale: 0.74, x: -5 }; // schmaler als am Computer, sonst wird „Berlin“ abgeschnitten
const seconds = Number(new URLSearchParams(location.search).get("t") ?? 26); // Zeitpunkt der Passanten

const renderer = new THREE.WebGLRenderer({
  alpha: true,
  antialias: true,
  stencil: true,
  preserveDrawingBuffer: true,
});
renderer.shadowMap.enabled = true;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;
renderer.setSize(SIZE, SIZE, false);

const { room, screenArea, update, reflect, showTitle } = await loadRoom(renderer);

// Dieselbe Übersicht wie in src/main.js, im Hochformat.
const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 500);
camera.position.set(0.4, 1.55, 2.3 / PHONE / (2 * Math.tan(Math.PI / 8)));
camera.lookAt(0, 1.3, 0);
camera.updateMatrixWorld();

const STEP = 1 / 30;
const TITLE_TIME = 4;
for (let t = 0; t < seconds; t += STEP) {
  if (t >= seconds - TITLE_TIME) showTitle();
  update(STEP, camera, 0);
}
room.traverse((node) => {
  if (!node.material?.uniforms?.letters) return;
  node.scale.setScalar(TITLE.scale);
  node.position.x += TITLE.x;
});
room.updateMatrixWorld(true);
reflect(camera);
renderer.render(room, camera);

const result = document.createElement("canvas");
result.width = result.height = SIZE;
const ctx = result.getContext("2d");

// Das Monitorglas ist durchsichtig. Dahinter kommt ein Bild von pavel-os.
const picture = await new THREE.TextureLoader().loadAsync(screenUrl);
picture.colorSpace = THREE.SRGBColorSpace;
picture.anisotropy = 16;
const plane = new THREE.Mesh(
  new THREE.PlaneGeometry(screenArea.width, screenArea.height),
  new THREE.MeshBasicMaterial({ map: picture }),
);
plane.position.copy(screenArea.position);
const behind = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
behind.setSize(SIZE, SIZE, false);
behind.render(new THREE.Scene().add(plane), camera);
ctx.drawImage(behind.domElement, 0, 0);
ctx.drawImage(renderer.domElement, 0, 0);

// Mitte und Breite des Monitors im Bild, für MONITOR in src/phone.js.
const corner = (side) =>
  screenArea.position.clone().add(new THREE.Vector3((side * screenArea.width) / 2, 0, 0)).project(camera);
const [left, right] = [corner(-1), corner(1)];
const percent = (v) => ((v + 1) * 50).toFixed(2);
window.monitor = {
  x: percent((left.x + right.x) / 2),
  y: percent(-(left.y + right.y) / 2),
  width: ((right.x - left.x) * 50).toFixed(2),
};
window.result = result;

const link = document.createElement("a");
link.download = "street.png";
link.href = URL.createObjectURL(await new Promise((resolve) => result.toBlob(resolve)));
link.textContent = "street.png speichern";
document.querySelector("#info").replaceChildren(link, ` Monitor in %: ${JSON.stringify(window.monitor)}`);
document.body.append(result);
