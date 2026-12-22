import * as THREE from "three";

// Kleine Verlet-Ragdoll aus neun Punkten. Maße einer Figur mit Größe 1, links ist -x.
const REST = [
  [0, 1.66, 0], // 0 Kopf
  [-0.21, 1.38, 0], [0.21, 1.38, 0], // 1, 2 Schultern
  [-0.095, 0.84, 0], [0.095, 0.84, 0], // 3, 4 Hüfte
  [-0.245, 0.8, 0], [0.245, 0.8, 0], // 5, 6 Hände
  [-0.095, 0.06, 0], [0.095, 0.06, 0], // 7, 8 Füße
];
const LINKS = [
  [1, 2, 1], [3, 4, 1], [1, 3, 1], [2, 4, 1], [1, 4, 1], [2, 3, 1],
  [0, 1, 1], [0, 2, 1], [0, 3, 0.35], [0, 4, 0.35],
  [1, 5, 1], [2, 6, 1], [3, 7, 1], [4, 8, 1],
];
const RADIUS = [0.13, 0.11, 0.11, 0.11, 0.11, 0.06, 0.06, 0.06, 0.06];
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
    armL: limb(1, 5, across()),
    armR: limb(2, 6, across()),
    legL: limb(3, 7, p[4].clone().sub(p[3])),
    legR: limb(4, 8, p[4].clone().sub(p[3])),
  };
};

// Zu welchem Knochen ein Körperteil gehört. null: Hund und Koffer bleiben stehen.
export const boneOf = ({ at, joint, head }) => {
  if (head) return "head";
  const side = at[0] < 0 ? "L" : "R";
  if (joint?.y === 0.84) return `leg${side}`;
  if (joint?.y === 1.38) return `arm${side}`;
  if (joint || Math.abs(at[0]) >= 0.3 || at[2] > 0.35) return null;
  return "torso";
};

export class Ragdoll {
  // body: Weltmatrix der Figur, swings: aktuelle Ausschläge von Armen und Beinen
  constructor(parts, body, size, swings, ground) {
    this.ground = ground;
    this.rest = 0;
    const scaled = REST.map((p) => new THREE.Vector3(...p).multiplyScalar(size));
    const inverse = Object.fromEntries(
      Object.entries(boneFrames(scaled)).map(([k, m]) => [k, m.invert()]),
    );
    this.offsets = parts.map((p) => {
      const bone = boneOf(p);
      return bone && {
        bone,
        matrix: new THREE.Matrix4()
          .makeScale(...p.size.map((s) => s * size))
          .setPosition(...p.at.map((v) => v * size))
          .premultiply(inverse[bone]),
      };
    });
    this.links = LINKS.map(([a, b, stiff]) => [a, b, scaled[a].distanceTo(scaled[b]), stiff]);

    const pose = REST.map((p) => new THREE.Vector3(...p));
    const xAxis = new THREE.Vector3(1, 0, 0);
    for (const [end, top, angle] of [
      [5, 1, swings.armL], [6, 2, swings.armR], [7, 3, swings.legL], [8, 4, swings.legR],
    ]) {
      pose[end].sub(pose[top]).applyAxisAngle(xAxis, angle).add(pose[top]);
    }
    this.p = pose.map((v) => v.applyMatrix4(body));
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
      for (let i = 0; i < p.length; i++) this.#collide(p[i], old[i], RADIUS[i]);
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

  // Weltmatrizen aller Körperteile (null, wo die Laufpose weiter gilt)
  matrices() {
    const bones = boneFrames(this.p);
    return this.offsets.map(
      (o) => o && new THREE.Matrix4().multiplyMatrices(bones[o.bone], o.matrix),
    );
  }
}
