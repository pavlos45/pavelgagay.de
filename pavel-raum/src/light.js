// Ladeanzeige: Ein Lichtsaum wandert wie ein Sonnenaufgang um den Rand der Erde.
const RADIUS = 346; // Rand der Atmosphäre in intro/earth.webp, bei 1000 Einheiten Bildhöhe
const SVG = "http://www.w3.org/2000/svg";

const node = (name, attributes, parent) => {
  const element = document.createElementNS(SVG, name);
  for (const key in attributes) element.setAttribute(key, attributes[key]);
  parent.append(element);
  return element;
};

/** Liegt in der Bühne des Intros und bewegt sich deshalb mit der Erde. */
export const createLight = (stage) => {
  const root = node("svg", { viewBox: "0 0 1600 1000", class: "light" }, stage);
  const defs = node("defs", {}, root);
  const gradient = node("radialGradient", { id: "sun" }, defs);
  node("stop", { offset: 0, "stop-color": "#fff" }, gradient);
  node("stop", { offset: 0.18, "stop-color": "#fff", "stop-opacity": 0.85 }, gradient);
  node("stop", { offset: 0.45, "stop-color": "#a9d2ff", "stop-opacity": 0.3 }, gradient);
  node("stop", { offset: 1, "stop-color": "#6fb1ff", "stop-opacity": 0 }, gradient);
  const arcs = ["haze", "wide", "mid", "soft", "core"].map((name) => node("path", { class: name, pathLength: 1 }, root));
  const sun = node("g", { class: "sun" }, root);
  node("circle", { cx: 800, cy: 500 - RADIUS, r: 46, fill: "url(#sun)" }, sun);

  // Ragt die Erde seitlich aus dem Fenster, läuft das Licht nur über den sichtbaren Horizont.
  const place = () => {
    const scale = new DOMMatrix(getComputedStyle(root).transform).a;
    const unit = (Math.max(innerWidth * 0.625, innerHeight) / 1000) * scale;
    const half = innerWidth / 2 / unit;
    const reach = half < RADIUS ? Math.asin(half / RADIUS) : Math.PI - 0.0001;
    const x = Math.sin(reach) * RADIUS;
    const y = 500 - Math.cos(reach) * RADIUS;
    const large = reach > Math.PI / 2 ? 1 : 0;
    const d = `M${800 - x} ${y}A${RADIUS} ${RADIUS} 0 ${large} 1 ${800 + x} ${y}`;
    for (const arc of arcs) arc.setAttribute("d", d);
    root.style.setProperty("--reach", `${reach}rad`);
  };

  return {
    /** Setzt das Licht auf die stehende Erde. */
    show: (transform) => {
      root.style.transform = transform;
      place();
      addEventListener("resize", place);
      root.classList.add("on");
    },
    /** Ladefortschritt von 0 bis 1. Bei 1 schließt sich der Kreis und leuchtet auf. */
    progress: (value) => {
      root.style.setProperty("--progress", value);
      root.classList.toggle("full", value === 1);
    },
    hide: () => {
      removeEventListener("resize", place);
      root.classList.remove("on");
    },
    remove: () => root.remove(),
  };
};
