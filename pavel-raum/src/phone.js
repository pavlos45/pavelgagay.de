// Ablauf auf Handys: Intro, ein fertiges Bild der Szene, Fahrt in den Monitor, pavel-os.
// Das Bild rendert tools/street.js aus der echten Szene, siehe README.md.
import { createIntro } from "./intro.js";

const MONITOR = "50.09% 54.22%"; // Mitte des Monitors im Bild
const LOOK = 2.8; // Sekunden, langsam auf den Tisch zu
const ZOOM = 0.9; // Sekunden, in den Monitor hinein
const PATIENCE = 20; // Sekunden, danach geht es auf jeden Fall weiter

export const startPhone = async (osUrl) => {
  // replace: „Zurück“ soll nicht wieder im Intro landen.
  const enter = () => location.replace(osUrl);
  setTimeout(enter, PATIENCE * 1000);

  const skip = document.createElement("button");
  skip.id = "skip";
  skip.textContent = "Überspringen";
  skip.addEventListener("click", enter);
  document.body.append(skip);

  try {
    const intro = createIntro(document.querySelector("#intro"), false);
    await intro.loaded;
    const street = new Image();
    street.className = "street";
    street.alt = "";
    street.src = `${import.meta.env.BASE_URL}phone/street.webp`;
    await street.decode();
    // pavel-os beginnt weiß, der Monitor auch: So geht das eine ins andere über.
    const white = document.createElement("div");
    white.className = "white";
    document.querySelector("#app").append(street, white);

    await intro.arrived;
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
