import { startFavicon } from "./favicon.js";
import { createIntro } from "./intro.js";
import { startPhone } from "./phone.js";

const OS_URL = import.meta.env.VITE_OS_URL;
if (!OS_URL) throw new Error("VITE_OS_URL fehlt (siehe README.md)");

const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;

const boot = async () => {
  const root = document.querySelector("#intro");
  if (!reducedMotion) startFavicon();
  const intro = createIntro(root, reducedMotion);
  try {
    // Erst das Intro laden, dann three.js und die Modelle.
    await intro.loaded;
    const { start } = await import("./main.js");
    await start(OS_URL, intro);
  } catch (error) {
    // Ohne 3D-Raum bleibt immer noch die eigentliche Website.
    console.error("3D-Raum konnte nicht geladen werden:", error);
    location.replace(OS_URL);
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

if (!hasWebGL()) {
  location.replace(OS_URL);
} else if (!isPhone) {
  boot();
} else if (!reducedMotion && isFirstVisit()) {
  startPhone(OS_URL);
} else {
  location.replace(OS_URL);
}
