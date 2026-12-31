// Ladebildschirm: vom All in Sprüngen bis über Berlin, wie der Figurenwechsel in GTA 5.
// Fertige Bilder und reine transform/opacity-Animationen laufen im Compositor weiter,
// auch wenn der Aufbau der 3D-Szene den Hauptthread blockiert.

import { createLight } from "./light.js";

// Bildhöhe am Boden in Kilometern, siehe blender/intro.py.
const LAYERS = [
  { name: "earth", extent: 15030 },
  { name: "europe", extent: 3600 },
  { name: "germany", extent: 1200 },
  { name: "region", extent: 230 },
  { name: "berlin", extent: 60 },
];
const PASSING = { name: "district-blur", extent: 6 }; // Straßennetz, huscht nur im Sturz vorbei
const RISE = { at: 1.2, time: 1.5 }; // Sekunden: Die Erde gleitet von unten herein
const PAUSE = RISE.at + RISE.time; // Sekunden: Hier wartet das Intro auf den Besucher
const WINDUP = 0.22; // Sekunden: Nach dem Start weicht das Bild erst zurück und holt Schwung
// Vom Start bis auf die Straße gut 5 Sekunden: diese Sprünge und TIME in dive.js.
const JUMPS = [
  { at: PAUSE + WINDUP, time: 0.8, to: "europe" },
  { at: PAUSE + WINDUP + 1.0, time: 0.8, to: "germany" },
  { at: PAUSE + WINDUP + 2.0, time: 0.95, to: "berlin" },
];
const LAST_JUMP = JUMPS[JUMPS.length - 1];
const LANDED = LAST_JUMP.at + LAST_JUMP.time;
const END = LANDED;
const LANDING = 0.86; // knapp innerhalb des Bildes, damit der weiche Rand draußen bleibt
const DRIFT = 0.035; // so weit zoomt das Bild pro Sekunde zwischen den Sprüngen weiter
const DIVE = 1.1; // Sekunden, Ausblenden in die 3D-Szene
const STEP = 1 / 60;

const clamp = (v) => Math.min(1, Math.max(0, v));
const smooth = (from, to, v) => {
  const t = clamp((v - from) / (to - from));
  return t * t * (3 - 2 * t);
};
// Reißt sofort los und bremst lange ab.
const snap = (t) => (t < 0.3 ? 5.38 * t ** 2.6 * 1.17 : 1 - 0.725 * ((1 - t) / 0.7) ** 4);
const wait = (seconds) => new Promise((resolve) => setTimeout(resolve, seconds * 1000));

const extentOf = (name) => LAYERS.find((layer) => layer.name === name).extent;

/** Höhe des sichtbaren Ausschnitts in km zum Zeitpunkt t, dazu die Stärke der Unschärfe. */
const viewAt = (t, wide) => {
  let extent = extentOf("earth") * wide;
  let since = 0;
  for (const { at, time, to } of JUMPS) {
    if (t < at) break;
    const from = extent * Math.exp(-DRIFT * (at - since));
    const goal = extentOf(to) * LANDING;
    const p = clamp((t - at) / time);
    if (p < 1) {
      return {
        extent: from * (goal / from) ** snap(p),
        blur: smooth(0, 0.18, p) * (1 - smooth(0.55, 0.95, p)),
      };
    }
    extent = goal;
    since = at + time;
  }
  return { extent: extent * Math.exp(-DRIFT * (t - since)), blur: 0 };
};

const OUTLINE = "berlin-outline"; // gelbe Stadtgrenze, erscheint beim Ankommen über Berlin

/** Keyframes aller Ebenen, vorab berechnet. */
const keyframes = () => {
  // Breiter als 16:10 ragen die Bilder oben und unten hinaus. Die Erde beginnt dann kleiner.
  const wide = Math.max(1, (innerWidth * 0.625) / innerHeight);
  const frames = { stars: [], [OUTLINE]: [] };
  for (const { name } of LAYERS) frames[name] = [];
  for (const { name } of LAYERS) frames[`${name}-blur`] = [];
  const steps = Math.round(END / STEP);
  for (let i = 0; i <= steps; i++) {
    const offset = i / steps;
    const { extent, blur } = viewAt(offset * END, wide);
    const p = clamp((offset * END - RISE.at) / RISE.time);
    const rise = 1 - (1 - p) ** 4;
    // Die Unschärfe des nächsten Bildes kommt früh und rund aus der Mitte, das scharfe Bild
    // erst, wenn seine Kanten fast am Rand liegen.
    const arriving = (from, to) =>
      LAYERS.map((layer, n) => (n ? 1 - smooth(from, to, extent / layer.extent) : p > 0 ? 1 : 0));
    const sharp = arriving(1, 1.3);
    const soft = arriving(1.6, 4);
    LAYERS.forEach(({ name, extent: own }, n) => {
      const covered = n + 1 < LAYERS.length && extent < LAYERS[n + 1].extent * 0.9;
            const y = name === "earth" ? ((1 - rise) * 92) / wide : 0;
      const transform = `translateY(${y}%) scale(${own / extent})`;
      frames[name].push({ offset, transform, opacity: covered ? 0 : sharp[n] });
      frames[`${name}-blur`].push({ offset, transform, opacity: covered ? 0 : soft[n] * blur });
    });
    frames[OUTLINE].push({
      offset,
      transform: frames.berlin[i].transform,
      opacity: smooth(LANDED - 0.25, LANDED, offset * END),
    });
    frames.stars.push({
      offset,
      transform: `translateY(${4 - rise * 8}%) scale(${1.12 + (offset * END) * 0.006})`,
      opacity: extent < extentOf("europe") ? 0 : 1,
    });
  }
  return frames;
};

// Für „Bewegung reduzieren“: nur Überblendungen.
const calmKeyframes = () => {
  const frames = {};
  const fade = (name, at, scale) => {
    frames[name] = [0, at / END, (at + 0.9) / END, 1].map((offset, i) => ({
      offset,
      opacity: i < 2 ? 0 : 1,
      transform: `scale(${scale})`,
    }));
  };
  frames.stars = [{ opacity: 1 }, { opacity: 1 }];
  fade("earth", 1.2, Math.min(1, innerHeight / (innerWidth * 0.625)));
  fade("berlin", PAUSE, 1 / LANDING);
  fade(OUTLINE, PAUSE + 0.3, 1 / LANDING);
  return frames;
};

export const createIntro = (root, reducedMotion) => {
  const frames = reducedMotion ? calmKeyframes() : keyframes();
  const names = Object.keys(frames);
  const canvases = {};
  const stage = document.createElement("div");
  stage.className = "stage";
  // Reihenfolge im Stapel: von weit nach nah, Unschärfe direkt über ihrem Bild.
  for (const name of ["stars", ...LAYERS.flatMap((l) => [l.name, `${l.name}-blur`]), OUTLINE]) {
    if (!frames[name]) continue;
    const canvas = document.createElement("canvas");
    if (!/^(stars|earth)/.test(name) && name !== OUTLINE) canvas.className = name.endsWith("-blur") ? "round" : "soft";
    canvases[name] = canvas;
    stage.append(canvas);
  }
  const passing = document.createElement("canvas");
  passing.className = "round";
  canvases[PASSING.name] = passing;
  if (!reducedMotion) stage.append(passing);
  root.append(stage);
  const light = createLight(stage);

  // Dekodiert abseits des Hauptthreads und legt das Bild fertig auf die Grafikkarte.
  const load = async (name) => {
    try {
      const response = await fetch(`${import.meta.env.BASE_URL}intro/${name}.webp`);
      if (!response.ok) throw new Error(`${response.status} ${response.url}`);
      const bitmap = await createImageBitmap(await response.blob());
      const canvas = canvases[name];
      canvas.width = bitmap.width;
      canvas.height = bitmap.height;
      canvas.getContext("bitmaprenderer").transferFromImageBitmap(bitmap);
    } catch (error) {
      // Ein fehlendes Bild soll die Seite nicht aufhalten.
      console.error("Intro-Bild fehlt:", error);
    }
  };

  // Der Reihe nach laden, damit die ersten Bilder zuerst da sind.
  const loads = {};
  let queue = Promise.all(["stars", "earth"].map((name) => (loads[name] = load(name))));
  const first = queue;
  for (const { name } of LAYERS) {
    const group = [name, `${name}-blur`, `${name}-outline`].filter((n) => frames[n] && !loads[n]);
    queue = queue.then(() => Promise.all(group.map(load)));
    loads[name] = queue;
  }
  if (!reducedMotion) queue = queue.then(() => load(PASSING.name));

  const animations = first.then(() =>
    names.map((name) => canvases[name].animate(frames[name], { duration: END * 1000, fill: "both" })),
  );

  // Die Erde steht. Hier wartet das Bild, während die Szene lädt.
  const rise = async () => {
    const all = await animations;
    while (all[0].currentTime < PAUSE * 1000) {
      await wait((PAUSE * 1000 - all[0].currentTime) / 1000);
    }
    for (const a of all) {
      a.pause();
      a.currentTime = PAUSE * 1000;
    }
    light.show(getComputedStyle(canvases.earth).transform);
  };

  // Nachgeben beim Drücken. Liegt auf der Bühne, die Zoom-Animationen liegen auf den Bildern.
  const press = (to, duration, easing) => {
    if (reducedMotion) return;
    const from = getComputedStyle(stage).transform;
    stage.animate([{ transform: from }, { transform: `scale(${to})` }], { duration, easing, fill: "forwards" });
  };

  return {
    press: () => press(0.97, 140, "cubic-bezier(.2,.8,.3,1)"),
    release: () => press(1, 420, "cubic-bezier(.3,1.8,.5,1)"),
    progress: light.progress,
    loaded: queue,
    risen: rise(),
    /** Zoomt von der Erde bis über Berlin. */
    zoom: async () => {
      const all = await animations;
      light.hide();
      for (const a of all) a.play();
      if (!reducedMotion) {
        stage.animate(
          [
            { transform: getComputedStyle(stage).transform, easing: "cubic-bezier(.3,0,.3,1)" },
            { transform: "scale(.94)", offset: 0.25, easing: "cubic-bezier(.5,0,.3,1)" },
            { transform: "scale(1)" },
          ],
          { duration: WINDUP * 4000, fill: "forwards" },
        );
      }
      await all[0].finished;
      light.remove();
      // Alles Verdeckte freigeben, die Grafikkarte wird jetzt für die Szene gebraucht.
      for (const name of names) if (!name.startsWith("berlin")) canvases[name].remove();
    },
    /** Stürzt durch das letzte Bild hindurch und gibt den Blick auf die Szene frei. */
    dive: async () => {
      const timing = { duration: DIVE * 1000, fill: "forwards" };
      if (!reducedMotion) {
        stage.animate(
          [
            { transform: "scale(1)", easing: "cubic-bezier(.6,0,.75,.35)" },
            { transform: "scale(16)" },
          ],
          timing,
        );
        canvases["berlin-blur"].className = ""; // füllt jetzt das ganze Fenster
        canvases["berlin-blur"].animate(
          [{ opacity: 0 }, { opacity: 1, offset: 0.35 }, { opacity: 1 }],
          timing,
        );
        canvases[OUTLINE].animate(
          [{ opacity: 1 }, { opacity: 0, offset: 0.3 }, { opacity: 0 }],
          timing,
        );
        const transform = `scale(${PASSING.extent / (extentOf("berlin") * LANDING)})`;
        passing.animate(
          [
            { transform, opacity: 0 },
            { transform, opacity: 0, offset: 0.4 },
            { transform, opacity: 1, offset: 0.7 },
            { transform, opacity: 1 },
          ],
          timing,
        );
      }
      await root.animate(
        [{ opacity: 1 }, { opacity: 1, offset: 0.5 }, { opacity: 0 }],
        timing,
      ).finished;
      stage.remove();
    },
    /** Gibt die Seite für Eingaben frei. */
    remove: () => root.remove(),
  };
};
