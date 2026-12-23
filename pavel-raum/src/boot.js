import { startFavicon } from "./favicon.js";
import { createIntro } from "./intro.js";

const OS_URL = import.meta.env.VITE_OS_URL;
if (!OS_URL) throw new Error("VITE_OS_URL fehlt (siehe README.md)");

const boot = async () => {
  const root = document.querySelector("#intro");
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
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

const isPhone = matchMedia("(pointer: coarse) and (max-width: 820px)").matches;
// three.js braucht WebGL 2. Es fehlt in alten Browsern und ohne Grafikbeschleunigung.
const hasWebGL = () => !!document.createElement("canvas").getContext("webgl2");

// Auf Handys und ohne WebGL direkt zur OS-Seite, ohne 3D.
if (isPhone || !hasWebGL()) {
  location.replace(OS_URL);
} else {
  boot();
}
