import * as THREE from "three";
import { dryShade } from "./ground.js";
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

const SKIN = [0xc99a78, 0x8d5f42, 0xe0b594, 0x6b4630, 0xb58362];
const TOMATO = 0xc22a1a;
const STAINS = 3; // Kleckse je Figur, danach wird der älteste ersetzt
const RISE_TIME = 0.95; // Sekunden zum Aufstehen
const HAIR = [0x2c2320, 0x5c4028, 0x9a7440, 0x8c8a86, 0x1c1c20, 0x8a4326];
const TOPS = [0xb4483a, 0x3f6f8a, 0xd8d2c2, 0xd09a3c, 0x4f7a55, 0x6e4f80, 0x2f3640, 0xc97b84];
const LEGS = [0x3e5273, 0x2b2f36, 0xb5a585, 0x5d5f52];
const BAGS = [0xd8b25a, 0xc4553f, 0x2f7d78, 0xe6e0d2];

const random = (() => {
  let seed = 4501;
  return () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
})();
const pick = (list) => list[Math.floor(random() * list.length)];

// Ein Körperteil: Größe, Mitte, Farbe, optional Gelenk (Höhe, Ausschlag) und Schrittphase.
const part = (size, at, color, joint) => ({ size, at, color, joint });

const createFigure = (kind) => {
  const top = pick(TOPS);
  const legs = pick(LEGS);
  const skin = pick(SKIN);
  const hair = pick(HAIR);
  const accent = pick(BAGS);
  const parts = [
    part([0.38, 0.56, 0.22], [0, 1.13, 0], top),
    part([0.34, 0.12, 0.21], [0, 0.84, 0], legs),
    part([0.1, 0.1, 0.1], [0, 1.44, 0], skin),
    { ...part([0.2, 0.25, 0.22], [0, 1.59, 0], skin), head: true },
    { ...part([0.23, 0.1, 0.25], [0, 1.73, 0.01], hair), head: true },
    { ...part([0.23, 0.18, 0.06], [0, 1.62, 0.11], hair), head: true },
  ];
  for (const side of [-1, 1]) {
    parts.push(
      part([0.15, 0.76, 0.17], [side * 0.095, 0.46, 0], legs, { y: 0.84, swing: side * 0.52 }),
      part([0.14, 0.09, 0.28], [side * 0.095, 0.045, -0.05], 0x26262a, { y: 0.84, swing: side * 0.52 }),
      part([0.1, 0.54, 0.13], [side * 0.245, 1.11, 0], top, { y: 1.38, swing: -side * 0.42 }),
      part([0.085, 0.1, 0.1], [side * 0.245, 0.8, 0], skin, { y: 1.38, swing: -side * 0.42 }),
    );
  }
  if (kind === "shopper") {
    for (const side of [-1, 1]) {
      parts.push(part([0.13, 0.34, 0.3], [side * 0.29, 0.56, 0], side < 0 ? accent : pick(BAGS), { y: 1.38, swing: -side * 0.16 }));
    }
  } else if (kind === "traveller") {
    parts.push(
      part([0.36, 0.56, 0.22], [0.3, 0.36, 0.5], accent),
      part([0.03, 0.46, 0.03], [0.3, 0.82, 0.4], 0x3a3a3e),
    );
  } else if (kind === "backpack") {
    parts.push(part([0.3, 0.42, 0.17], [0, 1.16, 0.19], accent));
  } else if (kind === "phone") {
    // Rechter Arm angewinkelt mit Telefon vor dem Gesicht
    parts.splice(10, 4,
      part([0.1, 0.28, 0.13], [0.245, 1.25, 0], top),
      part([0.09, 0.1, 0.3], [0.2, 1.15, -0.18], skin),
      part([0.08, 0.15, 0.02], [0.17, 1.24, -0.33], 0x17181b));
  } else if (kind === "dog") {
    const fur = pick([0x9a6a3c, 0xd9cdb8, 0x3a332e]);
    const x = 0.62;
    parts.push(
      part([0.2, 0.22, 0.52], [x, 0.4, -0.35], fur),
      part([0.17, 0.19, 0.2], [x, 0.6, -0.68], fur),
      part([0.1, 0.09, 0.12], [x, 0.56, -0.82], 0x2a2422),
      part([0.05, 0.2, 0.05], [x, 0.58, -0.08], fur),
      part([0.012, 0.012, 0.75], [0.44, 0.7, -0.3], 0xb23a30),
    );
    for (const [dx, dz, sign] of [[-0.07, -0.54, 1], [0.07, -0.54, -1], [-0.07, -0.16, -1], [0.07, -0.16, 1]]) {
      parts.push(part([0.06, 0.32, 0.07], [x + dx, 0.16, dz], fur, { y: 0.32, swing: sign * 0.6, rate: 1.7, z: dz }));
    }
  } else if (kind === "sunhat") {
    parts.push({ ...part([0.46, 0.03, 0.46], [0, 1.76, 0], 0xe2d3a4), head: true });
  }
  // Reserve für Tomatenkleckse, unsichtbar bis zum ersten Treffer
  for (let i = 0; i < STAINS; i++) {
    parts.push({ ...part([0, 0, 0], [0, 1.1, 0], TOMATO), stain: true });
  }
  return parts;
};

// Figur und Nummer des Wegs in PATHS
const CAST = [
  ["shopper", 0], ["plain", 2], ["traveller", 5], ["dog", 3], ["phone", 1], ["backpack", 6],
  ["sunhat", 5], ["shopper", 4], ["plain", 2], ["backpack", 6], ["phone", 5], ["plain", 0],
  ["traveller", 3], ["sunhat", 6], ["plain", 1], ["shopper", 2], ["backpack", 0], ["shopper", 1],
  ["phone", 3], ["sunhat", 2], ["dog", 5], ["plain", 6], ["traveller", 1], ["shopper", 5],
  ["plain", 3], ["backpack", 5],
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

export const createCrowd = (sun, shadeStencil, canWalk) => {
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

  const walkers = CAST.map(([kind, path], i) => {
    const route = curves[path];
    // Beide Laufrichtungen, außer auf Wegen mit Ampel.
    const reverse = route.marks.length === 0 && i % 2 === 1;
    return {
      parts: createFigure(kind),
      route,
      reverse,
      travelled: route.rare ? -14 : random() * route.length * 0.9,
      speed: 1.05 + random() * 0.55,
      side: (random() - 0.5) * 0.7,
      size: 0.93 + random() * 0.14,
      stride: random() * 6,
      pace: 1,
      curious: random() < 0.5,
      y: null,
      look: 0,
      now: new THREE.Vector3(),
      velocity: new THREE.Vector3(),
      body: new THREE.Matrix4(),
      shift: new THREE.Vector2(), // Versatz zum Weg nach einem Sturz
      shiftGoal: new THREE.Vector2(),
      hurry: 0,
      stains: 0,
      visible: false,
      fall: null,
    };
  });

  const count = walkers.reduce((sum, w) => sum + w.parts.length, 0);
  const box = new THREE.BoxGeometry(1, 1, 1);
  const people = new THREE.InstancedMesh(
    box,
    new THREE.MeshStandardMaterial({ map: grain(), roughness: 0.85 }),
    count,
  );
  const shadows = new THREE.InstancedMesh(
    box,
    dryShade(new THREE.MeshBasicMaterial({
      color: 0x0a1c2c,
      opacity: 0.55,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      ...shadeStencil,
    })),
    count,
  );
  for (const mesh of [people, shadows]) {
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.frustumCulled = false;
  }
  shadows.renderOrder = 1;
  const color = new THREE.Color();
  let n = 0;
  for (const w of walkers) {
    for (const p of w.parts) people.setColorAt(n++, color.set(p.color));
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
      const gap = m - w.travelled + w.side * 0.6;
      return gap > 0 && gap < 0.5 && !canWalk();
    });
    w.pace = THREE.MathUtils.damp(w.pace, waiting || w.fall ? 0 : 1, w.fall ? 14 : 7, dt);
    w.hurry = Math.max(0, w.hurry - dt);
    const step = w.speed * (w.hurry > 0 ? 1.65 : 1) * w.pace * dt;
    w.travelled += step;
    w.stride += (step / w.size) * 4.3;
    // Wer am Wegende getroffen wird, steht erst auf und beginnt dann von vorn.
    if (w.travelled > route.length && !w.fall) {
      w.shift.set(0, 0);
      w.travelled = route.rare ? -(22 + random() * 20) : -random() * 6;
      w.y = null;
      w.stains = 0;
      for (const p of w.parts) if (p.stain) p.size = [0, 0, 0];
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

  const dollPose = [new THREE.Vector3(), new THREE.Quaternion(), new THREE.Vector3()];
  const walkPose = [new THREE.Vector3(), new THREE.Quaternion(), new THREE.Vector3()];
  // Vom Liegen zurück in die Laufpose überblenden.
  const blend = (matrix, doll, t) => {
    if (t === 0) return matrix.copy(doll);
    doll.decompose(...dollPose);
    matrix.decompose(...walkPose);
    dollPose[0].lerp(walkPose[0], t);
    dollPose[1].slerp(walkPose[1], t);
    return matrix.compose(dollPose[0], dollPose[1], walkPose[2]);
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
      const bob = Math.abs(Math.cos(w.stride)) * 0.035 * gait;
      body.makeRotationY(heading).scale(ahead.set(w.size, w.size, w.size));
      body.setPosition(at.x, w.y + bob * w.size, at.z);
      w.now.set(at.x, w.y, at.z);
      w.body.copy(body);
      setFlatten(ground);
      const upright = w.fall ? updateFall(w, dt) : 1;
      const doll = w.fall ? w.fall.doll.matrices() : null;

      // Neugierige drehen im Vorbeigehen den Kopf zum Tisch.
      let look = 0;
      if (w.curious && Math.hypot(at.x, at.z) < 7) {
        look = Math.atan2(at.x, at.z) - heading;
        look = Math.atan2(Math.sin(look), Math.cos(look));
        look = Math.abs(look) < 2 ? THREE.MathUtils.clamp(look, -1.1, 1.1) : 0;
      }
      w.look = THREE.MathUtils.damp(w.look, look, 5, dt);

      for (let k = 0; k < w.parts.length; k++) {
        const p = w.parts[k];
        if (!visible) {
          people.setMatrixAt(i, hidden);
          shadows.setMatrixAt(i++, hidden);
          continue;
        }
        const [x, y, z] = p.at;
        if (p.joint) {
          const { y: jy, swing, rate = 1, z: jz = 0 } = p.joint;
          turn.makeRotationX(Math.sin(w.stride * rate) * swing * gait);
          turn.setPosition(x, jy, jz);
          local.makeScale(...p.size).setPosition(0, y - jy, z - jz);
          local.premultiply(turn);
        } else if (p.head) {
          turn.makeRotationY(w.look);
          local.makeScale(...p.size).setPosition(x, y, z).premultiply(turn);
        } else {
          local.makeScale(...p.size).setPosition(x, y, z);
        }
        local.premultiply(body);
        if (doll?.[k]) blend(local, doll[k], upright);
        people.setMatrixAt(i, local);
        shadows.setMatrixAt(i++, local.premultiply(flatten));
      }
    }
    people.instanceMatrix.needsUpdate = true;
    shadows.instanceMatrix.needsUpdate = true;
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

  const stain = (w, point) => {
    const spare = w.parts.filter((p) => p.stain);
    const p = spare[w.stains++ % STAINS];
    const hit = low.copy(point).applyMatrix4(turn.copy(w.body).invert());
    const onHead = hit.y > 1.47;
    // Auf die nächste Körperseite setzen: vorn, hinten oder seitlich.
    const [halfX, halfZ] = onHead ? [0.12, 0.145] : [0.195, 0.115];
    const sideways = Math.abs(hit.x) / halfX > Math.abs(hit.z) / halfZ;
    const height = onHead
      ? THREE.MathUtils.clamp(hit.y, 1.54, 1.68)
      : THREE.MathUtils.clamp(hit.y, 0.95, 1.33);
    const wide = onHead ? 0.15 : 0.17 + random() * 0.07;
    const along = (value, half) => THREE.MathUtils.clamp(value, -half, half) * 0.5;
    p.head = onHead;
    if (sideways) {
      p.size = [0.03, wide * 0.9, wide * 0.8];
      p.at = [Math.sign(hit.x) * halfX, height, along(hit.z, halfZ)];
    } else {
      p.size = [wide, wide * 0.9, 0.03];
      p.at = [along(hit.x, halfX), height, Math.sign(hit.z) * halfZ];
    }
  };

  const push = new THREE.Vector3();
  const drift = new THREE.Vector3();
  const hit = (w, point, velocity) => {
    if (w.fall?.rising) return; // wer gerade aufsteht, bleibt auf den Beinen
    if (!w.fall) {
      stain(w, point);
      const swing = Math.sin(w.stride) * w.pace;
      w.fall = {
        doll: new Ragdoll(
          w.parts,
          w.body,
          w.size,
          { legL: -swing * 0.52, legR: swing * 0.52, armL: swing * 0.42, armR: -swing * 0.42 },
          groundAt(w.now.x, w.now.z),
        ),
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

  const group = new THREE.Group();
  group.add(people, shadows);
  return { group, shadows, update, raycast, touch, hit };
};
