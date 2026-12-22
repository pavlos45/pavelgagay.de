import * as THREE from "three";
import { dryShade } from "./ground.js";
import { CYCLE } from "./people.js";
import { Ragdoll } from "./ragdoll.js";

// Koordinaten wie auf der Webseite: x rechts, z zum Betrachter. Der Tisch steht bei 0/0,
// die Kamera blickt nie weiter zurück als z = 4. Dort beginnen und enden die Wege.
const ISLAND = { z0: -12.2, z1: -9.1, x0: -9.5, x1: -1.4 };
const KERB = 0.15;
export const groundAt = (x, z) => {
  const corner = Math.hypot(x - 10.8, z + 1) < 6 || (x > 10.8 && z < 5 && z > -7);
  const island = x > ISLAND.x0 && x < ISLAND.x1 && z > ISLAND.z0 && z < ISLAND.z1;
  return corner || island || z < -20.5 ? KERB : 0;
};

// stop: Abschnitt (0..1), an dem bei Rot gewartet wird.
const PATHS = [
  // dicht am Betrachter vorbei in die Straße hinein
  { points: [[2.3, 8], [2.0, 3], [1.75, 0], [1.2, -3.4], [-1.5, -6.6], [-3.6, -8.4], [-4.6, -10.4], [-5.2, -14], [-6.5, -21.5], [-9, -26.5], [-20, -24.5], [-34, -20], [-52, -14]], stops: [-8.2, -11.9] },
  { points: [[-2.6, 8], [-2.1, 3], [-1.85, 0.4], [-2.9, -3], [-4.4, -6], [-5.6, -8.4], [-6, -10.6], [-6.4, -14], [-7.6, -21.5], [-5, -28], [-3.6, -40], [-4.6, -52], [-9, -73]], stops: [-8.2, -11.9] },
  // quer hinter dem Tisch
  { points: [[-11, 7], [-8, 1], [-4.5, -2], [0, -2.7], [3.3, -2.4], [6, -1], [8.6, 2], [10, 8]] },
  { points: [[-14, 6], [-9, -1.5], [-4, -4], [0.4, -4.6], [3.4, -3.8], [6.6, -2.2], [10, 1.5], [13, 8]] },
  // direkt vor dem Betrachter, nur selten
  { points: [[-8, 6], [-4.5, 2.7], [0, 2.3], [4.2, 2.5], [8, 6.5]], rare: true },
  // Platz vor der Kirche
  { points: [[-50, -14], [-26, -20.6], [-17, -22.4], [-9, -26], [-3.4, -31], [-3.4, -44], [-5, -56], [-9, -74]] },
  { points: [[-46, -42], [-27, -36], [-13, -30], [-7, -34], [-3.6, -44], [-5, -58], [-10, -75]] },
];

const STAINS = 3; // Kleckse je Figur, danach wird der älteste ersetzt
const RISE_TIME = 0.95; // Sekunden zum Aufstehen
const FUR = [0x9a6a3c, 0xd9cdb8, 0x3a332e];
const DOG_PACE = (4.3 * CYCLE) / (Math.PI * 2); // Schritte des Hundes je Schritt seines Menschen
const LEASH = 0xb23a30;
const NECK = new THREE.Vector3(0.62, 0.62, -0.58); // Halsband des Hundes neben seinem Menschen

const random = (() => {
  let seed = 4501;
  return () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
})();
const pick = (list) => list[Math.floor(random() * list.length)];

// Ein Körperteil des Hundes: Größe, Mitte, Farbe, optional Gelenk (Höhe, Ausschlag, Tempo).
const part = (size, at, color, joint) => ({ size, at, color, joint });

const createDog = () => {
  const fur = pick(FUR);
  const x = 0.62;
  const parts = [
    part([0.2, 0.22, 0.52], [x, 0.4, -0.35], fur),
    part([0.17, 0.19, 0.2], [x, 0.6, -0.68], fur),
    part([0.1, 0.09, 0.12], [x, 0.56, -0.82], 0x2a2422),
    part([0.05, 0.2, 0.05], [x, 0.58, -0.08], fur),
    { color: LEASH, leash: true },
  ];
  for (const [dx, dz, sign] of [[-0.07, -0.54, 1], [0.07, -0.54, -1], [-0.07, -0.16, -1], [0.07, -0.16, 1]]) {
    parts.push(part([0.06, 0.32, 0.07], [x + dx, 0.16, dz], fur, { y: 0.32, swing: sign * 0.6, rate: 1.7, z: dz }));
  }
  return parts;
};

// Körpergröße je Person, mal 1,78 m
const SIZES = {
  ronny: 1.01, petra: 0.96, guenter: 0.98, erna: 0.94, micha: 1.04, sabine: 0.98,
  juergen: 1.03, kevin: 1.02, claudia: 0.95, herbert: 0.97, dieter: 1.05, nadja: 0.97,
};

// Andere Kleidung für den zweiten und dritten Auftritt: je Zone [Farbton in Grad, Sättigung, Helligkeit]
const VARIANTS = {
  ronny: [{ top: [150, 0.9, 1], legs: [150, 0.9, 1], hair: [0, 0.7, 0.6] }],
  petra: [
    { top: [170, 0.55, 0.75], legs: [0, 0.25, 0.55], hair: [-12, 1.1, 0.65] },
    { top: [0, 0.1, 1.25], legs: [10, 0.9, 0.7], hair: [0, 0.5, 0.5], skin: [0, 1, 0.9] },
  ],
  guenter: [{ top: [170, 0.6, 0.6], legs: [0, 0.6, 1.3], hair: [0, 0.4, 1.5] }],
  erna: [{ top: [130, 0.8, 1.05], hair: [0, 1.6, 0.8] }],
  micha: [{ top: [0, 1.2, 1.7], legs: [0, 0.2, 0.6], hair: [0, 1.3, 1.7] }],
  sabine: [{ top: [-140, 0.75, 0.8], legs: [0, 1, 1.6], hair: [10, 1.2, 1.6] }],
  juergen: [{ top: [125, 0.8, 0.95], legs: [150, 0.5, 0.75], hair: [0, 0.35, 0.8] }],
  kevin: [
    { top: [120, 0.85, 1], legs: [0, 0.3, 0.6], hair: [0, 0.8, 0.5] },
    { top: [-75, 0.9, 0.95], legs: [0, 0.9, 0.65], hair: [0, 0.9, 1.2], skin: [0, 1, 0.8] },
  ],
  claudia: [{ top: [110, 0.8, 1.05], legs: [0, 1, 1.6], gear: [140, 0.8, 1] }],
  herbert: [{ top: [165, 0.7, 0.95], legs: [0, 2, 1.25], gear: [0, 0.5, 0.75] }],
  dieter: [{ top: [165, 0.5, 0.6], legs: [0, 0.3, 0.9], hair: [0, 0.4, 1.5] }],
  nadja: [{ top: [-65, 0.9, 1], legs: [0, 0.2, 0.7], hair: [165, 0.9, 1.1] }],
};

// Person aus people.glb, Fassung (0 = Original), Weg in PATHS und Gepäck. Dieselbe Person kommt
// nie auf benachbarten Wegen vor. Rucksäcke nur bei kurzem Haar und ohne großen Kragen.
const CAST = [
  ["petra", 0, 0, { bag: "plastic", hand: "L" }],
  ["ronny", 0, 2],
  ["juergen", 1, 5, { bag: "backpack" }],
  ["guenter", 0, 3, { dog: true, hand: "R" }],
  ["dieter", 0, 1, { bag: "phone" }],
  ["nadja", 1, 2, { bag: "plastic", hand: "L" }],
  ["sabine", 1, 5, { bag: "dederon", hand: "R" }],
  ["nadja", 0, 4, { bag: "plastic", hand: "R" }],
  ["herbert", 1, 2, { bag: "backpack" }],
  ["micha", 1, 6, { bag: "plastic", hand: "R" }],
  ["kevin", 2, 5, { bag: "phone" }],
  ["herbert", 0, 0],
  ["juergen", 0, 3, { bag: "suitcase", hand: "R" }],
  ["claudia", 1, 6],
  ["claudia", 0, 1],
  ["petra", 1, 6, { bag: "dederon", hand: "R" }],
  ["kevin", 0, 0, { bag: "backpack" }],
  ["erna", 0, 1, { bag: "dederon", hand: "L" }],
  ["dieter", 1, 3, { bag: "phone" }],
  ["micha", 0, 2],
  ["erna", 1, 5, { dog: true, hand: "R" }],
  ["ronny", 1, 6],
  ["sabine", 0, 1, { bag: "suitcase", hand: "L" }],
  ["petra", 2, 5, { bag: "plastic", hand: "R" }],
  ["kevin", 1, 3],
  ["guenter", 1, 5, { bag: "suitcase", hand: "L" }],
];

const grain = () => {
  const data = new Uint8Array(16 * 16 * 4);
  for (let i = 0; i < 256; i++) {
    data.fill(225 + random() * 30, i * 4, i * 4 + 3);
    data[i * 4 + 3] = 255;
  }
  const texture = new THREE.DataTexture(data, 16, 16);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
};

export const createCrowd = (sun, shadeStencil, canWalk, people) => {
  const curves = PATHS.map(({ points, stops = [], rare }) => {
    const curve = new THREE.CatmullRomCurve3(
      points.map(([x, z]) => new THREE.Vector3(x, 0, z)),
      false,
      "centripetal",
    );
    curve.arcLengthDivisions = 400;
    const length = curve.getLength();
    // Haltelinien liegen auf einer z-Höhe, gesucht ist die Stelle auf dem Weg.
    const marks = stops.map((z) => {
      for (let d = 0; d < length; d += 0.1) {
        if (curve.getPointAt(d / length).z < z) return d;
      }
      return Infinity;
    });
    return { curve, length, marks, rare };
  });

  const shade = dryShade(new THREE.MeshBasicMaterial({
    color: 0x0a1c2c,
    opacity: 0.55,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    ...shadeStencil,
  }));
  const walkers = CAST.map(([name, version, path, load = {}], i) => {
    const route = curves[path];
    const companions = CAST.filter((c) => c[2] === path);
    const place = companions.indexOf(CAST[i]); // der Wievielte auf diesem Weg
    // Beide Laufrichtungen, außer auf Wegen mit Ampel.
    const reverse = route.marks.length === 0 && i % 2 === 1;
    return {
      person: people.spawn(name, VARIANTS[name][version - 1] ?? {}, load, shade),
      dog: load.dog ? createDog() : [],
      route,
      reverse,
      travelled: route.rare ? -14 : ((place + random() * 0.6) / companions.length) * route.length * 0.95,
      queue: place * 0.55, // Abstand zur Haltelinie, damit sich Wartende nicht überdecken
      speed: 1.05 + random() * 0.55,
      side: (random() - 0.5) * 0.7,
      size: SIZES[name],
      stride: random() * 6,
      pace: 1,
      curious: random() < 0.5 && load.bag !== "phone",
      y: null,
      look: 0,
      now: new THREE.Vector3(),
      velocity: new THREE.Vector3(),
      shift: new THREE.Vector2(), // Versatz zum Weg nach einem Sturz
      shiftGoal: new THREE.Vector2(),
      hurry: 0,
      visible: false,
      fall: null,
    };
  });

  const count = walkers.reduce((sum, w) => sum + w.dog.length, 0);
  const box = new THREE.BoxGeometry(1, 1, 1);
  const blocks = new THREE.InstancedMesh(
    box,
    new THREE.MeshStandardMaterial({ map: grain(), roughness: 0.85 }),
    count,
  );
  const blockShadows = new THREE.InstancedMesh(
    box,
    shade,
    count,
  );
  for (const mesh of [blocks, blockShadows]) {
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.frustumCulled = false;
  }
  blockShadows.renderOrder = 1;
  const color = new THREE.Color();
  let n = 0;
  for (const w of walkers) {
    for (const p of w.dog) blocks.setColorAt(n++, color.set(p.color));
  }

  // Drückt alles entlang der Sonnenrichtung flach auf die Höhe y des Bodens.
  const flatten = new THREE.Matrix4();
  const setFlatten = (y) => {
    const kx = -sun.x / sun.y;
    const kz = -sun.z / sun.y;
    flatten.set(1, kx, 0, -kx * y, 0, 0.0001, 0, y + 0.022, 0, kz, 1, -kz * y, 0, 0, 0, 1);
  };

  const body = new THREE.Matrix4();
  const local = new THREE.Matrix4();
  const turn = new THREE.Matrix4();
  const hidden = new THREE.Matrix4().makeScale(0, 0, 0);
  const at = new THREE.Vector3();
  const ahead = new THREE.Vector3();

  const move = (w, dt) => {
    const { route } = w;
    const waiting = route.marks.some((m) => {
      const gap = m - w.queue - w.travelled;
      return gap > 0 && gap < 0.5 && !canWalk();
    });
    w.pace = THREE.MathUtils.damp(w.pace, waiting || w.fall ? 0 : 1, w.fall ? 14 : 7, dt);
    w.hurry = Math.max(0, w.hurry - dt);
    const step = w.speed * (w.hurry > 0 ? 1.65 : 1) * w.pace * dt;
    w.travelled += step;
    w.stride += (step / w.size) * ((Math.PI * 2) / CYCLE);
    // Wer am Wegende getroffen wird, steht erst auf und beginnt dann von vorn.
    if (w.travelled > route.length && !w.fall) {
      w.shift.set(0, 0);
      w.travelled = route.rare ? -(22 + random() * 20) : -random() * 6;
      w.y = null;
      people.clean(w.person);
    }
    // Nach dem Aufstehen allmählich auf den Weg zurückfinden.
    const back = w.fall ? 6 : 0.7;
    w.shift.x = THREE.MathUtils.damp(w.shift.x, w.shiftGoal.x, back, dt);
    w.shift.y = THREE.MathUtils.damp(w.shift.y, w.shiftGoal.y, back, dt);
  };

  const center = new THREE.Vector3();
  const updateFall = (w, dt) => {
    const { fall } = w;
    fall.time += dt;
    if (fall.time < fall.lie) {
      fall.doll.update(dt);
      return 0;
    }
    if (!fall.rising) {
      fall.rising = true;
      fall.doll.center(center);
      w.shiftGoal.set(center.x - w.now.x + w.shift.x, center.z - w.now.z + w.shift.y);
    }
    const t = (fall.time - fall.lie) / RISE_TIME;
    if (t < 1) return t * t * (3 - 2 * t);
    w.fall = null;
    w.shiftGoal.set(0, 0);
    w.hurry = 3.5;
    return 1;
  };

  const hand = new THREE.Vector3();
  const neck = new THREE.Vector3();
  const upwards = new THREE.Vector3(0, 1, 0);
  // Leine als dünner Quader von der Hand zum Halsband
  const stretchLeash = (w) => {
    people.gripOf(w.person, "R", hand);
    neck.copy(NECK).applyMatrix4(body);
    local.lookAt(hand, neck, upwards).scale(ahead.set(0.012, 0.012, hand.distanceTo(neck)));
    local.setPosition(hand.lerp(neck, 0.5));
  };

  const update = (dt, camera) => {
    let i = 0;
    for (const w of walkers) {
      move(w, dt);
      const { curve, length } = w.route;
      const near = THREE.MathUtils.clamp(w.travelled / length, 0, 1);
      const t = w.reverse ? 1 - near : near;
      curve.getPointAt(t, at);
      curve.getTangentAt(t, ahead);
      if (w.reverse) ahead.negate();
      at.x -= ahead.z * w.side;
      at.z += ahead.x * w.side;
      at.x += w.shift.x;
      at.z += w.shift.y;
      const ground = groundAt(at.x, at.z);
      w.y = w.y === null ? ground : THREE.MathUtils.damp(w.y, ground, 12, dt);

      // Nicht mitten durch die Kamera laufen.
      const clear = Math.hypot(at.x - camera.position.x, at.z - camera.position.z) > 0.75;
      const visible = w.travelled > 0 && (clear || w.fall !== null);
      if (dt > 0) w.velocity.set(at.x - w.now.x, 0, at.z - w.now.z).divideScalar(dt);
      if (!w.visible || w.velocity.length() > 4) w.velocity.set(0, 0, 0);
      w.visible = visible;

      const heading = Math.atan2(-ahead.x, -ahead.z);
      const gait = w.pace;
      body.makeRotationY(heading).scale(ahead.set(w.size, w.size, w.size));
      body.setPosition(at.x, w.y, at.z);
      w.now.set(at.x, w.y, at.z);
      setFlatten(ground);
      const upright = w.fall ? updateFall(w, dt) : 1;

      // Neugierige drehen im Vorbeigehen den Kopf zum Tisch.
      let look = 0;
      if (w.curious && Math.hypot(at.x, at.z) < 7) {
        look = Math.atan2(at.x, at.z) - heading;
        look = Math.atan2(Math.sin(look), Math.cos(look));
        look = Math.abs(look) < 2 ? THREE.MathUtils.clamp(look, -1.1, 1.1) : 0;
      }
      w.look = THREE.MathUtils.damp(w.look, look, 5, dt);

      const { person } = w;
      person.mesh.visible = person.shadow.visible = visible;
      if (visible) {
        people.walk(person, body, w.stride, gait, w.look);
        if (w.fall) people.mix(person, w.fall.doll.pose(), upright);
        people.settle(person, heading, w.stride, gait, ground, w.size, flatten);
      }
      for (const p of w.dog) {
        if (!visible) {
          local.copy(hidden);
        } else if (p.leash) {
          stretchLeash(w);
        } else {
          const [x, y, z] = p.at;
          local.makeScale(...p.size);
          if (p.joint) {
            const { y: jy, swing, rate, z: jz } = p.joint;
            turn.makeRotationX(Math.sin(w.stride * DOG_PACE * rate) * swing * gait).setPosition(x, jy, jz);
            local.setPosition(0, y - jy, z - jz).premultiply(turn);
          } else {
            local.setPosition(x, y, z);
          }
          local.premultiply(body);
        }
        blocks.setMatrixAt(i, local);
        blockShadows.setMatrixAt(i++, local.premultiply(flatten));
      }
    }
    blocks.instanceMatrix.needsUpdate = true;
    blockShadows.instanceMatrix.needsUpdate = true;
  };

  const TALL = 1.78;
  const REACH = 0.33;
  const low = new THREE.Vector3();
  const high = new THREE.Vector3();
  const onRay = new THREE.Vector3();

  // Figur, auf die gezielt wird
  const raycast = (ray) => {
    let best = null;
    for (const w of walkers) {
      if (!w.visible) continue;
      low.copy(w.now).setY(w.now.y + 0.1);
      high.copy(w.now).setY(w.now.y + (w.fall ? 0.4 : TALL * w.size - 0.15));
      if (w.fall) low.copy(w.fall.doll.center(center));
      const reach = w.fall ? 0.6 : REACH;
      if (ray.distanceSqToSegment(low, high, onRay) > reach * reach) continue;
      const distance = onRay.distanceTo(ray.origin);
      if (!best || distance < best.distance) best = { walker: w, distance, point: onRay.clone() };
    }
    return best;
  };

  // Trifft die Tomate an dieser Stelle jemanden?
  const touch = (point) =>
    walkers.find((w) => {
      if (!w.visible) return false;
      if (w.fall) return w.fall.doll.center(center).distanceTo(point) < 0.6;
      const height = point.y - w.now.y;
      return (
        height > 0 &&
        height < TALL * w.size + 0.05 &&
        Math.hypot(point.x - w.now.x, point.z - w.now.z) < REACH
      );
    });

  const push = new THREE.Vector3();
  const drift = new THREE.Vector3();
  const hit = (w, point, velocity) => {
    if (w.fall?.rising) return; // wer gerade aufsteht, bleibt auf den Beinen
    if (!w.fall) {
      const ground = groundAt(w.now.x, w.now.z);
      people.splat(w.person, point, 0.26, STAINS);
      w.fall = {
        doll: new Ragdoll(w.person.matrices, w.size, ground, w.person.bagBone === "chest"),
        time: 0,
        lie: 0,
        rising: false,
      };
      drift.copy(w.velocity).multiplyScalar(0.8);
    } else {
      drift.set(0, 0.8, 0);
      w.fall.time = 0;
    }
    w.fall.lie = 1.7 + random() * 0.7;
    push.copy(velocity).setY(0).normalize().multiplyScalar(3.6).setY(0.9);
    drift.addScaledVector(push, 0.16);
    w.fall.doll.push(point, push, drift);
  };

  const persons = walkers.map((w) => w.person);
  const shadows = new THREE.Group();
  shadows.add(blockShadows, ...persons.map((p) => p.shadow));
  const group = new THREE.Group();
  group.add(blocks, shadows, ...persons.map((p) => p.mesh));
  return { group, shadows, update, raycast, touch, hit };
};
