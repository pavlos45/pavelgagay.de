// Pause nach dem Aufstieg der Erde: Name und Aufforderung. Weiter geht es mit Klick, Tippen oder Taste.
const KEYS = ["Enter", " ", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Escape"];

const isStart = (event) => {
  // Impressum, Datenschutz und „Überspringen“ behalten ihre eigene Wirkung.
  const control = event.target.closest?.("a, #skip");
  if (event.type === "click") return !control;
  if (control && (event.key === "Enter" || (event.key === " " && control.id === "skip"))) return false;
  if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return false;
  return event.key.length === 1 || KEYS.includes(event.key);
};

/** Hört von Anfang an zu: Wer früh klickt, startet, sobald alles geladen ist. */
export const createWelcome = () => {
  const root = document.querySelector("#welcome");
  const button = root.querySelector("button");
  const touch = matchMedia("(pointer: coarse)").matches;
  let ready = false;
  let pressed = false;
  let start;
  const started = new Promise((resolve) => (start = resolve));

  const refresh = () => {
    root.classList.toggle("ready", ready);
    if (!ready) button.textContent = pressed ? "Gleich geht’s los …" : "Lädt …";
    else button.textContent = touch ? "Tippen zum Starten" : "Klicken oder Taste drücken";
    if (!ready || !pressed) return;
    removeEventListener("click", press);
    removeEventListener("keydown", press);
    root.classList.add("gone");
    root.inert = true;
    start();
  };
  const press = (event) => {
    if (!isStart(event)) return;
    pressed = true;
    refresh();
  };
  addEventListener("click", press);
  addEventListener("keydown", press);
  refresh();

  return {
    show: () => (root.hidden = false),
    /** Alles ist geladen. Löst auf, sobald der Besucher startet. */
    ready: () => {
      ready = true;
      refresh();
      return started;
    },
    remove: () => root.remove(),
  };
};
