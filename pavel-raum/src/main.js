import * as THREE from "three";
import {
  CSS3DObject,
  CSS3DRenderer,
} from "three/addons/renderers/CSS3DRenderer.js";
import { createCameraRig } from "./cameraRig.js";
import { createDive } from "./dive.js";
import { loadRoom } from "./room.js";

const SCREEN_PIXELS = 1706; // bei 16:9 sind das 960 Zeilen
const MAX_PIXELS = 4_000_000;
const LEAVE_MARGIN = 28; // Pixel neben dem Bildschirm, die noch dazugehören
const LEAVE_DELAY = 220; // Millisekunden

const loadFrame = (parent, url) => {
  const frame = document.createElement("iframe");
  frame.src = url;
  frame.title = "Pavel OS";
  parent.append(frame);
  // Vor dem Start laden, damit die erste Fahrt nicht ruckelt. Höchstens 8 s warten.
  return Promise.race([
    new Promise((resolve) => frame.addEventListener("load", resolve)),
    new Promise((resolve) => setTimeout(resolve, 8000)),
  ]);
};

/** Baut die Szene hinter dem Ladebildschirm auf und übernimmt dann von ihm. */
export const start = async (osUrl, intro) => {
  const app = document.querySelector("#app");

  const cssScene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 500);

  const cssRenderer = new CSS3DRenderer();
  const renderer = new THREE.WebGLRenderer({
    alpha: true,
    antialias: true,
    stencil: true,
    powerPreference: "high-performance",
  });
  renderer.shadowMap.enabled = true;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  app.append(cssRenderer.domElement, renderer.domElement);
  const canvas = renderer.domElement;

  const { room, pick, tomatoes, screenArea, update, reflect, showTitle } = await loadRoom(renderer);
  // Tisch, Computer und Stadt stehen still (Passanten bringen eigene Schatten mit), also reicht eine einmalige Schattenberechnung.
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;

  const screenElement = document.createElement("div");
  screenElement.className = "screen";
  screenElement.style.width = `${SCREEN_PIXELS}px`;
  screenElement.style.height = `${(SCREEN_PIXELS * screenArea.height) / screenArea.width}px`;
  screenElement.inert = true;
  const cssScreen = new CSS3DObject(screenElement);
  cssScreen.position.copy(screenArea.position);
  cssScreen.scale.setScalar(screenArea.width / SCREEN_PIXELS);
  cssScene.add(cssScreen);

  // Abstand, bei dem eine Fläche w x h vollständig ins Bild passt.
  const fit = (w, h) =>
    Math.max(h, w / camera.aspect) /
    (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));

  const { x, y, z } = screenArea.position;
  const views = {
    room: () => ({
      position: [0.4, 1.55, Math.max(3.6, fit(2.3, 1.7))],
      target: [0, 1.3, 0],
      look: [2.1, 0.95],
      shift: [0.45, 0.22],
      drift: 1,
    }),
    desk: () => ({
      position: [0.12, 1.42, Math.max(1.75, fit(1.35, 0.9))],
      target: [0, 1.08, 0],
      look: [0.75, 0.42],
      shift: [0.3, 0.16],
      drift: 0.35,
    }),
    screen: () => ({
      position: [x, y, z + fit(screenArea.width, screenArea.height) * 1.2],
      target: [x, y, z],
      look: [0, 0],
      shift: [0, 0],
      drift: 0,
    }),
  };
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const rig = createCameraRig(camera, views, reducedMotion);
  let dive = reducedMotion ? null : createDive();

  let view = "room";
  let mouse = null; // letzte Mausposition über dem 3D-Bild
  let hoverArmed = true; // erst wieder hineinfahren, wenn der Zeiger den Monitor verlassen hat
  let inFrame = false;
  let leaveTimer = 0;
  let resting = false;
  let armed = false; // Kiste in den Händen: Klicks werfen, statt die Ansicht zu wechseln

  const setArmed = (on) => {
    armed = on;
    hoverArmed = false;
    tomatoes.arm(on);
  };

  const goTo = (name) => {
    view = name;
    resting = false;
    inFrame = false;
    clearTimeout(leaveTimer);
    leaveTimer = 0;
    const inScreen = name === "screen";
    if (inScreen) {
      setArmed(false);
      tomatoes.wipeScreen();
    }
    screenElement.inert = !inScreen;
    canvas.style.pointerEvents = inScreen ? "none" : "auto";
    rig.setView(name);
  };

  const raycaster = new THREE.Raycaster();
  const toPointer = (clientX, clientY) =>
    new THREE.Vector2(
      (clientX / innerWidth) * 2 - 1,
      1 - (clientY / innerHeight) * 2,
    );
  const under = (clientX, clientY) => {
    raycaster.setFromCamera(toPointer(clientX, clientY), camera);
    return pick(raycaster, armed);
  };

  const checkHover = () => {
    if (view === "screen" || !mouse) return;
    const thing = under(mouse.x, mouse.y);
    if (armed) {
      canvas.style.cursor = thing ? "pointer" : "default";
      return;
    }
    const over = thing === "screen";
    if (!over) hoverArmed = true;
    canvas.style.cursor = thing || view === "room" ? "pointer" : "default";
    if (over && hoverArmed && view === "desk") goTo("screen");
  };

  const checkLeave = ({ clientX, clientY }) => {
    if (!inFrame) return;
    const r = screenElement.getBoundingClientRect();
    const outside =
      clientX < r.left - LEAVE_MARGIN ||
      clientX > r.right + LEAVE_MARGIN ||
      clientY < r.top - LEAVE_MARGIN ||
      clientY > r.bottom + LEAVE_MARGIN;
    if (!outside) {
      clearTimeout(leaveTimer);
      leaveTimer = 0;
    } else if (!leaveTimer) {
      leaveTimer = setTimeout(() => goTo("desk"), LEAVE_DELAY);
    }
  };

  addEventListener("pointermove", (e) => {
    if (e.pointerType !== "mouse") return;
    rig.point(
      (e.clientX / innerWidth) * 2 - 1,
      1 - (e.clientY / innerHeight) * 2,
    );
    mouse = e.target === canvas ? { x: e.clientX, y: e.clientY } : null;
    if (view === "screen" && rig.distance() < 0.05) checkLeave(e);
  });
  document.documentElement.addEventListener("pointerleave", () => {
    mouse = null;
    if (view !== "screen") rig.point(0, 0);
  });
  screenElement.addEventListener("pointerenter", () => {
    inFrame = true;
    clearTimeout(leaveTimer);
    leaveTimer = 0;
  });

  canvas.addEventListener("click", (e) => {
    const thing = under(e.clientX, e.clientY);
    if (armed) {
      if (thing) setArmed(false);
      else tomatoes.throwAt(toPointer(e.clientX, e.clientY), camera);
      return;
    }
    if (thing === "crate") setArmed(true);
    else if (thing === "screen") goTo("screen");
    else goTo(view === "room" ? "desk" : "room");
  });
  const back = () => {
    hoverArmed = false;
    goTo(view === "screen" ? "desk" : "room");
  };
  // Klick neben den Bildschirm führt zurück. Vor dem Canvas-Klick prüfen, der ihn erst öffnet.
  addEventListener(
    "click",
    (e) => {
      if (view === "screen" && !screenElement.contains(e.target)) back();
    },
    true,
  );
  addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    if (armed) setArmed(false);
    else if (view !== "room") back();
  });

  const render = () => {
    reflect(camera);
    renderer.render(room, camera);
    cssRenderer.render(cssScene, camera);
  };

  const resize = () => {
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
    // Auf großen Monitoren die Auflösung begrenzen, damit die Bewegung flüssig bleibt.
    const sharpest = Math.sqrt(MAX_PIXELS / (innerWidth * innerHeight));
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2, sharpest));
    renderer.setSize(innerWidth, innerHeight);
    cssRenderer.setSize(innerWidth, innerHeight);
    rig.setView(view);
    rig.snap();
    dive?.update(0, camera);
    update(0, camera, view === "screen" ? 1 : 0);
    render();
  };
  addEventListener("resize", resize);
  resize();

  await loadFrame(screenElement, osUrl);

  // Hinter dem Ladebildschirm einmal aus jeder Höhe zeichnen: Danach liegen alle Shader
  // und Texturen auf der Grafikkarte und der Sturz ruckelt nicht.
  const nextFrame = () => new Promise(requestAnimationFrame);
  const rehearsal = createDive();
  for (let i = 0; i < 8; i++) {
    await nextFrame();
    rig.snap();
    rehearsal.update(i ? 0.38 : 0, camera);
    update(0, camera, 0);
    render();
  }
  await intro.arrived;
  const land = () => {
    dive = null;
    intro.remove();
    showTitle();
    document.querySelector("#status").textContent = "";
  };
  const uncovered = intro.dive();
  if (!dive) uncovered.then(land);

  let last = performance.now();
  renderer.setAnimationLoop((now) => {
    const dt = Math.min((now - last) / 1000, 0.1);
    last = now;
    // Am Bildschirm angekommen steht das Bild still, das spart Rechenzeit für pavel-os.
    if (resting) return;
    if (view === "screen" && rig.distance() < 0.0002 && !tomatoes.moving()) {
      rig.snap();
      resting = true;
    } else {
      rig.update(dt);
      if (dive?.update(dt, camera)) land();
      const near = camera.position.z - screenArea.position.z;
      update(dt, camera, THREE.MathUtils.clamp((1.6 - near) / 1.1, 0, 1));
      if (armed && tomatoes.spent()) setArmed(false);
      checkHover();
    }
    render();
  });
};
