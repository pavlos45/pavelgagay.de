// Ladebildschirm: vom All in Sprüngen bis über Berlin, wie der Figurenwechsel in GTA 5.
// Fertige Bilder und reine transform/opacity-Animationen laufen im Compositor weiter,
// auch wenn der Aufbau der 3D-Szene den Hauptthread blockiert.

import { imageUrl } from "./images.js";
import { createPrint, createSample } from "./print.js";

// Bildhöhe am Boden in Kilometern, siehe blender/intro.py.
const LAYERS = [
  { name: "earth", extent: 15030 },
  { name: "europe", extent: 3600 },
  { name: "germany", extent: 1200 },
  { name: "region", extent: 230 },
  { name: "berlin", extent: 60 },
];
const PASSING = { name: "district-blur", extent: 6 }; // Straßennetz, huscht nur im Sturz vorbei
const PRINT = { at: 0.05, time: 1.35 }; // Sekunden: Das Terminal druckt die Erde und scrollt dabei nach oben
const MORPH = { at: 1.2, time: 0.75 }; // Sekunden: Aus den Zeichen wird das Foto
const PAUSE = 1.75; // Sekunden: Der Zoom beginnt, während die letzten Zeichen verschwinden
const WINDUP = 0.22; // Sekunden: Das Bild weicht erst zurück und holt Schwung
// Vom Start bis auf die Straße gut 7 Sekunden: Druck: diese Sprünge und TIME in dive.js.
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
  let since = MORPH.at; // vorher steht das Bild deckungsgleich unter den Zeichen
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
  return { extent: extent * Math.exp(-DRIFT * Math.max(0, t - since)), blur: 0 };
};

const OUTLINE = "berlin-outline"; // gelbe Stadtgrenze, erscheint beim Ankommen über Berlin

const STARS = { shift: -0.04, scale: 1.12, drift: 0.006 }; // drift: Vergrößerung pro Sekunde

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
    // Die Unschärfe des nächsten Bildes kommt früh und rund aus der Mitte, das scharfe Bild
    // erst, wenn seine Kanten fast am Rand liegen.
    const arriving = (from, to) =>
      LAYERS.map((layer, n) => (n ? 1 - smooth(from, to, extent / layer.extent) : 1));
    const sharp = arriving(1, 1.3);
    const soft = arriving(1.6, 4);
    LAYERS.forEach(({ name, extent: own }, n) => {
      const covered = n + 1 < LAYERS.length && extent < LAYERS[n + 1].extent * 0.9;
      const transform = `scale(${own / extent})`;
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
      transform: `translateY(${STARS.shift * 100}%) scale(${STARS.scale + offset * END * STARS.drift})`,
      opacity: extent < extentOf("europe") ? 0 : 1,
    });
  }
  return frames;
};

/** Keyframes für den Druck: Zeichen und Terminaltext rücken zeilenweise gemeinsam hoch. */
const printKeyframes = ({ size, height, groups }) => {
  const frames = { sheet: [], text: [], paper: [], groups: groups.map(() => []) };
  const steps = Math.round(END / STEP);
  for (let i = 0; i <= steps; i++) {
    const offset = i / steps;
    const t = offset * END;
    const left = (1 - clamp((t - PRINT.at) / PRINT.time)) ** 4;
    const y = Math.round((left * height) / size) * size;
    const morph = clamp((t - MORPH.at) / MORPH.time);
    const tint = smooth(0, 0.5, morph);
    frames.sheet.push({
      offset,
      transform: `translateY(${y}px) scale(${Math.exp(DRIFT * Math.max(0, t - MORPH.at))})`,
      filter: `grayscale(${1 - tint}) brightness(${1.5 - tint * 0.5})`,
    });
    frames.text.push({ offset, transform: `translateY(${y - height}px)` });
    frames.paper.push({ offset, opacity: 1 - smooth(0, 0.65, morph) });
    groups.forEach((_, n) => {
      const from = 0.2 + (n / groups.length) * 0.55;
      frames.groups[n].push({ offset, opacity: 1 - smooth(from, from + 0.36, morph) });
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
  fade("earth", 0.25, Math.min(1, innerHeight / (innerWidth * 0.625)));
  fade("berlin", PAUSE + 0.4, 1 / LANDING);
  fade(OUTLINE, PAUSE + 0.7, 1 / LANDING);
  return frames;
};

/** Lädt die Bilder und meldet den Fortschritt. text ist der Terminaltext, er scrollt nach zoom() mit weg. */
export const createIntro = (root, { reducedMotion, onProgress, text }) => {
  const setup = reducedMotion ? calmKeyframes : keyframes;
  const names = Object.keys(setup());
  const canvases = {};
  const stage = document.createElement("div");
  stage.className = "stage";
  // Reihenfolge im Stapel: von weit nach nah, Unschärfe direkt über ihrem Bild.
  for (const name of ["stars", ...LAYERS.flatMap((l) => [l.name, `${l.name}-blur`]), OUTLINE]) {
    if (!names.includes(name)) continue;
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
  const images = stage.children.length;

  const samples = {}; // Vorlagen für die Zeichen

  // Dekodiert abseits des Hauptthreads und legt das Bild fertig auf die Grafikkarte.
  let done = 0;
  const load = async (name) => {
    try {
      const response = await fetch(await imageUrl(`intro/${name}`));
      if (!response.ok) throw new Error(`${response.status} ${response.url}`);
      const bitmap = await createImageBitmap(await response.blob());
      if (!reducedMotion && (name === "stars" || name === "earth")) samples[name] = createSample(bitmap);
      const canvas = canvases[name];
      canvas.width = bitmap.width;
      canvas.height = bitmap.height;
      canvas.getContext("bitmaprenderer").transferFromImageBitmap(bitmap);
    } catch (error) {
      // Ein fehlendes Bild soll die Seite nicht aufhalten.
      console.error("Intro-Bild fehlt:", error);
    }
    onProgress(++done / images);
  };

  // Der Reihe nach laden, damit die ersten Bilder zuerst da sind.
  const loads = {};
  let queue = Promise.all(["stars", "earth"].map((name) => (loads[name] = load(name))));
  const first = queue;
  for (const { name } of LAYERS) {
    const group = [name, `${name}-blur`, `${name}-outline`].filter((n) => names.includes(n) && !loads[n]);
    queue = queue.then(() => Promise.all(group.map(load)));
    loads[name] = queue;
  }
  if (!reducedMotion) queue = queue.then(() => load(PASSING.name));

  const paper = document.createElement("div");
  paper.className = "paper";
  if (!reducedMotion) stage.append(paper);
  let print;
  let animations = [];
  const animate = (element, keyframes) => {
    const animation = element.animate(keyframes, { duration: END * 1000, fill: "both" });
    animation.pause();
    animations.push(animation);
  };
  /** Legt alles für die aktuelle Fenstergröße bereit. */
  const prepare = () => {
    for (const animation of animations) animation.cancel();
    animations = [];
    const frames = setup();
    for (const name of names) animate(canvases[name], frames[name]);
    print?.element.remove();
    print = null;
    if (reducedMotion) {
      animate(text, [{ opacity: 1 }, { opacity: 0, offset: 0.06 }, { opacity: 0 }]);
      return;
    }
    if (!samples.earth || !samples.stars) {
      // Ohne Vorlage (Ladefehler) weicht das Terminal einfach.
      const away = "translateY(-110vh)";
      animate(paper, [{ opacity: 1 }, { opacity: 0, offset: 0.2 }, { opacity: 0 }]);
      animate(text, [{ transform: "none" }, { transform: away, offset: 0.2 }, { transform: away }]);
      return;
    }
    const height = Math.max(innerWidth * 0.625, innerHeight);
    const scale = STARS.scale + MORPH.at * STARS.drift;
    print = createPrint(samples.earth, samples.stars, (x, y) => [
      innerWidth / 2 + (x - 0.5) * height * 1.6 * scale,
      innerHeight / 2 + (y - 0.5) * height * scale + STARS.shift * height,
    ]);
    stage.append(print.element);
    const printed = printKeyframes(print);
    animate(paper, printed.paper);
    animate(print.element, printed.sheet);
    print.groups.forEach((group, n) => animate(group, printed.groups[n]));
    animate(text, printed.text);
  };
  const prepared = first.then(prepare);
  const refit = () => prepared.then(() => listening && prepare());
  let listening = true;
  addEventListener("resize", refit);

  return {
    loaded: queue,
    /** Druckt die Erde, macht sie echt und zoomt bis über Berlin. */
    zoom: async () => {
      await prepared;
      listening = false;
      removeEventListener("resize", refit);
      const all = animations;
      for (const a of all) a.play();
      if (!reducedMotion) {
        stage.animate(
          [
            { transform: "scale(1)", easing: "cubic-bezier(.3,0,.3,1)" },
            { transform: "scale(.94)", offset: 0.25, easing: "cubic-bezier(.5,0,.3,1)" },
            { transform: "scale(1)" },
          ],
          { delay: PAUSE * 1000, duration: WINDUP * 4000 },
        );
      }
      await all[0].finished;
      paper.remove();
      print?.element.remove();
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
