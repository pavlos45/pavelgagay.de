import { startFavicon } from "./favicon.js";
import { createIntro } from "./intro.js";
import { preloadModels } from "./models.js";
import { startPhone } from "./phone.js";
import { createWelcome } from "./welcome.js";

const OS_URL = import.meta.env.VITE_OS_URL;
if (!OS_URL) throw new Error("VITE_OS_URL fehlt (siehe README.md)");

const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;

const profile = document.querySelector("#profil");

// Bleibt auf /, statt umzuleiten: Sonst sehen Suchmaschinen ohne WebGL nur die Adresse von pavel-os.
const showProfile = () => {
  document.querySelector("#intro")?.remove();
  document.querySelector("#welcome")?.remove();
  document.querySelector("#app").replaceChildren();
  document.querySelector("#status").textContent = "";
  profile.hidden = false;
};

const boot = async () => {
  const root = document.querySelector("#intro");
  if (!reducedMotion) startFavicon();
  const intro = createIntro(root, reducedMotion);
  const welcome = createWelcome(intro, reducedMotion);
  intro.risen.then(welcome.show);
  try {
    // Erst das Intro laden, dann die Modelle. Die Szene entsteht erst, wenn das Bild steht:
    // Ihr Aufbau belegt Hauptthread und Grafikkarte und ließe die Bewegung ruckeln.
    await intro.loaded;
    welcome.progress(0.15);
    preloadModels((part) => welcome.progress(0.15 + 0.7 * part));
    await intro.risen;
    const { start } = await import("./main.js");
    await start(OS_URL, intro, welcome);
  } catch (error) {
    console.error("3D-Raum konnte nicht geladen werden:", error);
    showProfile();
  }
};

// Hochformat oder Querformat, dort ist nur die Höhe klein.
const isPhone = matchMedia(
  "(pointer: coarse) and (max-width: 820px), (pointer: coarse) and (max-height: 500px)",
).matches;
// three.js braucht WebGL 2. Es fehlt in alten Browsern und ohne Grafikbeschleunigung.
const hasWebGL = () => !!document.createElement("canvas").getContext("webgl2");

// Gleich zu Beginn merken: Bricht das Handy das Intro ab, öffnet sich danach direkt pavel-os.
const isFirstVisit = () => {
  try {
    const seen = localStorage.getItem("introSeen");
    localStorage.setItem("introSeen", "1");
    return !seen;
  } catch {
    return false; // Speicher gesperrt: lieber kein Intro als jedes Mal eins
  }
};

profile.hidden = true;
if (!hasWebGL()) {
  showProfile();
} else if (!isPhone) {
  boot();
} else if (!reducedMotion && isFirstVisit()) {
  startPhone(OS_URL);
} else {
  location.replace(OS_URL);
}
