// Ladebildschirm als Kommandozeile. Der Balken zeigt den echten Ladefortschritt.
// Danach wartet die Eingabezeile auf den Besucher: Klick, Tippen oder Taste.
const KEYS = ["Enter", " ", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Escape"];
const COMMAND = "ssh kudamm.berlin";
const TYPING = 32; // Millisekunden pro Zeichen
const SPEED = 130; // Prozent pro Sekunde, höchstens: So springt der Balken nie
const CELLS = 20;

const isStart = (event) => {
  // Impressum, Datenschutz und „Überspringen“ behalten ihre eigene Wirkung.
  const control = event.target.closest?.("a, #skip");
  if (!event.type.startsWith("key")) return !control;
  if (control && (event.key === "Enter" || (event.key === " " && control.id === "skip"))) return false;
  if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return false;
  return event.key.length === 1 || KEYS.includes(event.key);
};

const nextFrame = () => new Promise(requestAnimationFrame);

/**
 * weights: Anteil jedes Ladeschritts am Balken, zusammen 1.
 * Hört von Anfang an zu: Wer früh klickt, startet, sobald alles geladen ist.
 */
export const createWelcome = (weights, reducedMotion) => {
  const root = document.querySelector("#welcome");
  const [command, link, result, prompt] = root.querySelectorAll("p");
  const listening = new AbortController();
  const parts = {};
  let complete = false;
  let pressed = false;
  let asking = false;
  let start;
  const started = new Promise((resolve) => (start = resolve));

  const activate = (line) => {
    root.querySelector(".active")?.classList.remove("active");
    line.classList.add("active");
  };
  const loaded = () => {
    if (complete) return 100;
    let sum = 0;
    for (const name in parts) sum += weights[name] * parts[name];
    return Math.min(99, sum * 100);
  };
  const draw = (percent) => {
    const filled = Math.floor((percent / 100) * CELLS);
    link.textContent = `Verbinde [${"#".repeat(filled)}${".".repeat(CELLS - filled)}] ${Math.floor(percent)} %`;
  };

  const run = async () => {
    const output = command.querySelector("span");
    activate(command);
    const began = performance.now();
    while (!reducedMotion && output.textContent.length < COMMAND.length) {
      await nextFrame();
      output.textContent = COMMAND.slice(0, Math.floor((performance.now() - began) / TYPING));
    }
    output.textContent = COMMAND;

    activate(link);
    let shown = 0;
    let last = performance.now();
    draw(shown);
    while (shown < 100) {
      await nextFrame();
      const now = performance.now();
      const step = reducedMotion ? 100 : (SPEED * Math.min(now - last, 50)) / 1000;
      last = now;
      shown = Math.max(shown, Math.min(loaded(), shown + step));
      draw(shown);
    }

    result.textContent = "Verbunden. 52,50° N, 13,33° O";
    activate(prompt);
    root.classList.add("ready");
    asking = true;
    if (pressed) leave();
  };

  const leave = () => {
    listening.abort();
    root.classList.add("gone");
    root.inert = true;
    start();
  };
  const trigger = (event) => {
    if (!isStart(event)) return;
    pressed = true;
    if (asking) leave();
    else result.textContent = "Landung vorgemerkt.";
  };
  const on = (type, handler) => addEventListener(type, handler, { signal: listening.signal });
  // Die Taste gibt schon beim Drücken nach, nicht erst beim Loslassen.
  on("pointerdown", (event) => root.classList.toggle("down", isStart(event)));
  on("pointerup", () => root.classList.remove("down"));
  on("pointercancel", () => root.classList.remove("down"));
  on("click", trigger);
  on("keydown", trigger);

  if (matchMedia("(pointer: coarse)").matches) prompt.querySelector("kbd").textContent = "Tippen";
  root.hidden = false;
  const asked = run();

  return {
    text: root.querySelector(".terminal"),
    /** Meldet, wie weit ein Ladeschritt ist (0 bis 1). */
    progress: (name, part) => (parts[name] = part),
    /** Alles ist geladen. Löst auf, sobald der Besucher startet. */
    ready: async () => {
      complete = true;
      await asked;
      return started;
    },
    remove: () => root.remove(),
  };
};
