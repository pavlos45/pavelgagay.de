// Pause nach dem Aufstieg der Erde: Ladering und Aufforderung. Weiter geht es mit Klick, Tippen oder Taste.
const KEYS = ["Enter", " ", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Escape"];

const isStart = (event) => {
  // Impressum, Datenschutz und „Überspringen“ behalten ihre eigene Wirkung.
  const control = event.target.closest?.("a, #skip");
  if (!event.type.startsWith("key")) return !control;
  if (control && (event.key === "Enter" || (event.key === " " && control.id === "skip"))) return false;
  if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return false;
  return event.key.length === 1 || KEYS.includes(event.key);
};

/** Hört von Anfang an zu: Wer früh klickt, startet, sobald alles geladen ist. */
export const createWelcome = (intro, reducedMotion) => {
  const root = document.querySelector("#welcome");
  const label = root.querySelector("span");
  const touch = matchMedia("(pointer: coarse)").matches;
  const listening = new AbortController();
  let ready = false;
  let pressed = false;
  let start;
  const started = new Promise((resolve) => (start = resolve));

  // Welle vom Klickpunkt aus, bei Tasten vom Ring aus.
  const wave = (event) => {
    if (reducedMotion) return;
    const ring = root.querySelector("svg").getBoundingClientRect();
    const byPointer = event.type === "click" && event.detail > 0;
    const element = document.createElement("i");
    element.className = "wave";
    element.style.left = `${byPointer ? event.clientX : ring.left + ring.width / 2}px`;
    element.style.top = `${byPointer ? event.clientY : ring.top + ring.height / 2}px`;
    element.addEventListener("animationend", () => element.remove());
    document.body.append(element);
  };

  const refresh = () => {
    root.classList.toggle("ready", ready);
    if (!ready) label.textContent = pressed ? "Gleich geht’s los" : "Lädt";
    else label.textContent = touch ? "Tippen zum Starten" : "Klicken oder Taste drücken";
    if (!ready || !pressed) return;
    listening.abort();
    root.classList.add("gone");
    root.inert = true;
    start();
  };
  const trigger = (event) => {
    if (!isStart(event)) return;
    pressed = true;
    if (!root.hidden) wave(event);
    refresh();
  };
  const on = (type, handler) => addEventListener(type, handler, { signal: listening.signal });
  // Die Erde gibt schon beim Drücken nach, nicht erst beim Loslassen.
  on("pointerdown", (event) => !root.hidden && isStart(event) && intro.press());
  on("pointerup", () => intro.release());
  on("pointercancel", () => intro.release());
  on("click", trigger);
  on("keydown", trigger);
  refresh();

  return {
    show: () => (root.hidden = false),
    /** Ladefortschritt von 0 bis 1. */
    progress: (value) => root.style.setProperty("--progress", value),
    /** Alles ist geladen. Löst auf, sobald der Besucher startet. */
    ready: () => {
      ready = true;
      root.style.setProperty("--progress", 1);
      refresh();
      return started;
    },
    remove: () => root.remove(),
  };
};
