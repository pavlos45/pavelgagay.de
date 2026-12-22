import * as THREE from "three";

// Kleine Verlet-Ragdoll aus dreizehn Punkten, mit Rucksack vierzehn. Maße einer Figur mit Größe 1, links ist -x.
const REST = [
  [0, 1.66, 0], // 0 Kopf
  [-0.21, 1.38, 0], [0.21, 1.38, 0], // 1, 2 Schultern
  [-0.095, 0.84, 0], [0.095, 0.84, 0], // 3, 4 Hüfte
  [-0.245, 0.8, 0], [0.245, 0.8, 0], // 5, 6 Hände
  [-0.095, 0.06, 0], [0.095, 0.06, 0], // 7, 8 Füße
  [-0.238, 1.115, 0.012], [0.238, 1.115, 0.012], // 9, 10 Ellenbogen
  [-0.1, 0.47, -0.008], [0.1, 0.47, -0.008], // 11, 12 Knie
];
const LINKS = [
  [1, 2, 1], [3, 4, 1], [1, 3, 1], [2, 4, 1], [1, 4, 1], [2, 3, 1],
  [0, 1, 1], [0, 2, 1], [0, 3, 0.35], [0, 4, 0.35],
  [1, 9, 1], [9, 5, 1], [2, 10, 1], [10, 6, 1],
  [3, 11, 1], [11, 7, 1], [4, 12, 1], [12, 8, 1],
  // Schwacher Zug zum gestreckten Glied, damit nichts in sich zusammenklappt
  [1, 5, 0.06], [2, 6, 0.06], [3, 7, 0.1], [4, 8, 0.1],
];
const RADIUS = [0.13, 0.11, 0.11, 0.11, 0.11, 0.06, 0.06, 0.06, 0.06, 0.06, 0.06, 0.08, 0.08];
// Knochen einer Figur aus people.glb: welcher Rahmen ihn führt
const FRAME = { hips: "torso", chest: "torso", handL: "foreL", handR: "foreR", footL: "shinL", footR: "shinR" };
// Knochen, an dem jeder Punkt beim Aufprall hängt
const HOLD = ["head", "chest", "chest", "hips", "hips", "foreL", "foreR", "shinL", "shinR", "armL", "armR", "legL", "legR"];
// Zusätzlicher Punkt für einen Rucksack: Lage, Verbindungen und Radius
const PACK = { rest: [0, 1.2, 0.25], links: [[13, 1, 1], [13, 2, 1], [13, 3, 1], [13, 4, 1]], radius: 0.09, hold: "chest" };
const STEP = 1 / 90;
const DESK = { x: 1.0, z: 0.6, y: 0.8 };

const mid = (p, a, b) => p[a].clone().add(p[b]).multiplyScalar(0.5);

// Lage der Knochen aus den Punkten: y zeigt am Knochen entlang, x zur rechten Seite.
const frame = (origin, up, side) => {
  const y = up.normalize();
  const x = side.addScaledVector(y, -side.dot(y)).normalize();
  return new THREE.Matrix4()
    .makeBasis(x, y, new THREE.Vector3().crossVectors(x, y))
    .setPosition(origin);
};
const boneFrames = (p) => {
  const shoulders = mid(p, 1, 2);
  const hips = mid(p, 3, 4);
  const across = () => p[2].clone().sub(p[1]);
  const limb = (top, end, side) => frame(p[top], p[top].clone().sub(p[end]), side);
  return {
    torso: frame(hips, shoulders.clone().sub(hips), across()),
    head: frame(shoulders, p[0].clone().sub(shoulders), across()),
    armL: limb(1, 9, across()),
    armR: limb(2, 10, across()),
    foreL: limb(9, 5, across()),
    foreR: limb(10, 6, across()),
    legL: limb(3, 11, p[4].clone().sub(p[3])),
    legR: limb(4, 12, p[4].clone().sub(p[3])),
    shinL: limb(11, 7, p[4].clone().sub(p[3])),
    shinR: limb(12, 8, p[4].clone().sub(p[3])),
  };
};

const scaledRest = (size, points = REST) => points.map((p) => new THREE.Vector3(...p).multiplyScalar(size));

export class Ragdoll {
  // matrices bewegt jeden Knochen aus der Ruhelage in die Welt.
  constructor(matrices, size, ground, packed) {
    this.ground = ground;
    this.rest = 0;
    const points = packed ? [...REST, PACK.rest] : REST;
    const links = packed ? [...LINKS, ...PACK.links] : LINKS;
    const holds = packed ? [...HOLD, PACK.hold] : HOLD;
    this.radius = packed ? [...RADIUS, PACK.radius] : RADIUS;
    const scaled = scaledRest(size, points);
    this.links = links.map(([a, b, stiff]) => [a, b, scaled[a].distanceTo(scaled[b]), stiff]);
    const rest = boneFrames(scaled);
    const grow = new THREE.Matrix4().makeScale(size, size, size);
    this.bones = Object.fromEntries(
      Object.keys(matrices).map((name) => {
        const bone = FRAME[name] ?? name;
        return [name, { frame: bone, matrix: rest[bone].clone().invert().multiply(grow) }];
      }),
    );
    this.p = points.map((p, i) => new THREE.Vector3(...p).applyMatrix4(matrices[holds[i]]));
    this.old = this.p.map((v) => v.clone());
  }

  // Stoß in m/s, am stärksten nahe der Trefferstelle.
  push(point, velocity, everywhere) {
    this.p.forEach((p, i) => {
      const k = Math.exp(-((p.distanceTo(point) / 0.45) ** 2));
      this.old[i].addScaledVector(velocity, -STEP * k);
      this.old[i].addScaledVector(everywhere, -STEP);
    });
  }

  update(dt) {
    this.rest += dt;
    while (this.rest >= STEP) {
      this.rest -= STEP;
      this.#step();
    }
  }

  #step() {
    const { p, old, links } = this;
    const v = new THREE.Vector3();
    for (let i = 0; i < p.length; i++) {
      v.subVectors(p[i], old[i]).multiplyScalar(0.992);
      old[i].copy(p[i]);
      p[i].add(v);
      p[i].y -= 9.81 * STEP * STEP;
    }
    for (let n = 0; n < 8; n++) {
      for (const [a, b, length, stiff] of links) {
        v.subVectors(p[b], p[a]);
        const d = v.length() || 1e-6;
        v.multiplyScalar(((d - length) / d) * 0.5 * stiff);
        p[a].add(v);
        p[b].sub(v);
      }
      for (let i = 0; i < p.length; i++) this.#collide(p[i], old[i], this.radius[i]);
    }
  }

  #collide(p, old, radius) {
    const floor = this.ground + radius;
    if (p.y < floor) {
      p.y = floor;
      // Reibung: am Boden kommt der Körper schnell zur Ruhe.
      old.x += (p.x - old.x) * 0.12;
      old.z += (p.z - old.z) * 0.12;
    }
    const dx = DESK.x - Math.abs(p.x);
    const dz = DESK.z - Math.abs(p.z);
    if (p.y < DESK.y && dx > 0 && dz > 0) {
      // Auch die alte Lage versetzen, sonst schleudert die Tischkante den Körper weg.
      if (dx < dz) old.x = p.x = Math.sign(p.x) * DESK.x;
      else old.z = p.z = Math.sign(p.z) * DESK.z;
    }
  }

  center(target) {
    return target.copy(this.p[3]).add(this.p[4]).multiplyScalar(0.5);
  }

  // Matrizen aller Knochen
  pose() {
    const frames = boneFrames(this.p);
    return Object.fromEntries(
      Object.entries(this.bones).map(([name, { frame, matrix }]) => [
        name,
        new THREE.Matrix4().multiplyMatrices(frames[frame], matrix),
      ]),
    );
  }
}
