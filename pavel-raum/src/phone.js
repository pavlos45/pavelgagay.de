// Ablauf auf Handys: Intro, ein fertiges Bild der Szene, Fahrt in den Monitor, pavel-os.
// Das Bild rendert tools/street.js aus der echten Szene, siehe README.md.
import { imageUrl } from "./images.js";
import { createIntro } from "./intro.js";
import { createWelcome } from "./welcome.js";

const MONITOR = "50.09% 54.22%"; // Mitte des Monitors im Bild
const LOOK = 1.2; // Sekunden, langsam auf den Tisch zu
const ZOOM = 0.9; // Sekunden, in den Monitor hinein
const PATIENCE = 20; // Sekunden, danach geht es auch ohne fertige Bilder weiter

export const startPhone = async (osUrl) => {
  // replace: „Zurück“ soll nicht wieder im Intro landen.
  const enter = () => location.replace(osUrl);

  const skip = document.createElement("button");
  skip.id = "skip";
  skip.textContent = "Überspringen";
  skip.addEventListener("click", enter);
  document.body.append(skip);

  try {
    const welcome = createWelcome({ images: 0.75, street: 0.25 }, false);
    const intro = createIntro(document.querySelector("#intro"), {
      reducedMotion: false,
      text: welcome.text,
      onProgress: (part) => welcome.progress("images", part),
    });
    const street = new Image();
    const load = async () => {
      await intro.loaded;
      street.className = "street";
      street.alt = "";
      street.src = await imageUrl("phone/street");
      await street.decode();
      welcome.progress("street", 1);
      return true;
    };
    const patience = new Promise((resolve) => setTimeout(resolve, PATIENCE * 1000));
    const complete = await Promise.race([load(), patience]);
    await welcome.ready();
    if (!complete) return enter();
    setTimeout(enter, 11000); // falls eine Animation hängt
    // pavel-os beginnt weiß, der Monitor auch: So geht das eine ins andere über.
    const white = document.createElement("div");
    white.className = "white";
    document.querySelector("#app").append(street, white);

    await intro.zoom();
    intro.dive();
    const total = LOOK + ZOOM;
    street.style.transformOrigin = MONITOR;
    const drive = street.animate(
      [
        { transform: "scale(1)", easing: "cubic-bezier(.2,.6,.4,1)" },
        { transform: "scale(1.15)", offset: LOOK / total, easing: "cubic-bezier(.7,0,.84,.3)" },
        { transform: "scale(14)" },
      ],
      { duration: total * 1000, fill: "forwards" },
    );
    white.animate([{ opacity: 0 }, { opacity: 1 }], {
      delay: (LOOK + ZOOM * 0.55) * 1000,
      duration: ZOOM * 0.45 * 1000,
      fill: "forwards",
    });
    await drive.finished;
  } catch (error) {
    console.error("Intro konnte nicht gezeigt werden:", error);
  }
  enter();
};
