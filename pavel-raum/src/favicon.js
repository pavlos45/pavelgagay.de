import { drawEye, MAX_X, MAX_Y, SIZE } from "./eye.js";

const TICK = 80;
const BLINK = [0.5, 0, 0.5];
const IDLE_AFTER = 4000;

const clamp = (value) => Math.max(-1, Math.min(1, value));
const between = (min, max) => min + Math.random() * (max - min);

// Animiert das Tab-Icon: Das Auge folgt der Maus, blinzelt und schläft im Hintergrund.
export const startFavicon = () => {
  const link = document.querySelector('link[rel="icon"]');
  const canvas = document.createElement("canvas");
  canvas.width = SIZE;
  canvas.height = SIZE;
  const context = canvas.getContext("2d");
  const images = new Map();
  const target = { x: 0, y: 0 };
  const gaze = { x: 0, y: 0 };
  let shown = "";
  let timer = 0;
  let nextBlink = performance.now() + 2000;
  let nextGlance = performance.now() + IDLE_AFTER;

  // Es gibt nur wenige Stellungen, deshalb wird jede nur einmal gezeichnet.
  const show = (open) => {
    const x = Math.round(gaze.x * MAX_X);
    const y = Math.round(gaze.y * MAX_Y);
    const key = open === 0 ? "zu" : `${x},${y},${open}`;
    if (key === shown) return;
    if (!images.has(key)) {
      context.putImageData(new ImageData(drawEye(x, y, open), SIZE), 0, 0);
      images.set(key, canvas.toDataURL("image/png"));
    }
    link.type = "image/png";
    link.href = images.get(key);
    shown = key;
  };

  const look = (x, y) => {
    target.x = clamp((x / innerWidth) * 2 - 1);
    target.y = clamp((y / innerHeight) * 2 - 1);
    nextGlance = performance.now() + IDLE_AFTER;
  };

  const tick = () => {
    const now = performance.now();
    if (now > nextGlance) {
      target.x = between(-1, 1);
      target.y = between(-1, 1);
      nextGlance = now + between(1200, 3500);
    }
    gaze.x += (target.x - gaze.x) * 0.5;
    gaze.y += (target.y - gaze.y) * 0.5;

    const step = Math.floor((now - nextBlink) / TICK);
    if (step >= BLINK.length) nextBlink = now + between(2500, 6000);
    show(BLINK[step] ?? 1);
  };

  const toggle = () => {
    clearInterval(timer);
    if (document.hidden) show(0);
    else timer = setInterval(tick, TICK);
  };

  addEventListener("pointermove", (e) => look(e.clientX, e.clientY));
  document.addEventListener("visibilitychange", toggle);
  toggle();

  // Über dem Monitor bekommt nur pavel-os die Maus. Das geht nur bei gleicher Herkunft.
  const watchFrame = (frame) => {
    if (new URL(frame.src).origin !== location.origin) return;
    frame.addEventListener("load", () =>
      frame.contentWindow.addEventListener("pointermove", (e) => {
        const box = frame.getBoundingClientRect();
        look(
          box.left + (e.clientX / frame.contentWindow.innerWidth) * box.width,
          box.top + (e.clientY / frame.contentWindow.innerHeight) * box.height,
        );
      }),
    );
  };

  new MutationObserver((_, observer) => {
    const frame = document.querySelector("#app iframe");
    if (!frame) return;
    observer.disconnect();
    watchFrame(frame);
  }).observe(document.querySelector("#app"), { childList: true, subtree: true });
};
