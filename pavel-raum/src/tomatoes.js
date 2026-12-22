import * as THREE from "three";
import { Spring } from "./cameraRig.js";
import { groundAt } from "./crowd.js";

const GRAVITY = 9.81;
const MAX_SPLATS = 90;
const MAX_BITS = 180;
const RELOAD = 0.28; // Sekunden zwischen zwei Würfen
const LIFT_TIME = 0.42; // Sekunden, um die Kiste zu heben oder abzustellen
// Getragene Kiste, von der Kamera aus gesehen. Halb so groß und halb so weit weg sieht sie
// gleich aus, aber niemand läuft durch sie hindurch.
const CARRY = new THREE.Vector3(0, -0.152, -0.4);
const CARRY_SCALE = 0.5;
const CARRY_TILT = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), 0.42);
const FORWARD = new THREE.Vector3(0, 0, 1);

// Klecks als grobes Pixelbild: Saftfläche, Spritzer am Rand, ein paar Kerne.
export const splatTexture = () => {
  const n = 48;
  const data = new Uint8Array(n * n * 4);
  const dot = (cx, cy, radius, [r, g, b]) => {
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        if (Math.hypot(x + 0.5 - cx, y + 0.5 - cy) > radius) continue;
        data.set([r, g, b, 255], (y * n + x) * 4);
      }
    }
  };
  const juice = [176, 32, 18];
  const flesh = [214, 62, 34];
  dot(24, 24, 11, juice);
  for (let i = 0; i < 15; i++) {
    const a = i * 2.399;
    const far = 9 + ((i * 7) % 11);
    dot(24 + Math.cos(a) * far, 24 + Math.sin(a) * far, 4.6 - far * 0.17, juice);
  }
  for (let i = 0; i < 7; i++) {
    const a = i * 2.1 + 0.5;
    dot(24 + Math.cos(a) * (3 + i), 24 + Math.sin(a) * (3 + i), 3.1, flesh);
  }
  for (let i = 0; i < 9; i++) {
    const a = i * 2.7;
    dot(24 + Math.cos(a) * (2 + i), 24 + Math.sin(a) * (2 + i), 0.8, [236, 190, 92]);
  }
  const texture = new THREE.DataTexture(data, n, n);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
};

/**
 * crate: tomatoes.glb, fertig auf dem Tisch platziert
 * targets: alles, woran Tomaten zerplatzen, screen: das Bildschirm-Mesh
 * refreshShadows: berechnet die festen Schatten neu
 */
export const createTomatoes = ({ crate, crowd, targets, screen, refreshShadows }) => {
  const template = new THREE.Group();
  for (const node of [...crate.children]) {
    if (node.name.startsWith("Tomato_")) template.add(node);
  }
  // Die Tomaten in der Kiste, jede mit Frucht und Stiel. Geworfen wird von hinten nach vorn.
  const stock = [];
  for (const node of crate.children) {
    const index = node.name.match(/^tomato(\d)_/)?.[1];
    if (index !== undefined) (stock[index] ??= []).push(node);
  }
  const home = {
    position: crate.position.clone(),
    quaternion: crate.quaternion.clone(),
  };
  const lift = new Spring(1); // 0 auf dem Tisch, 1 getragen
  const sway = new THREE.Quaternion(); // Blickrichtung, der die Kiste leicht nachhängt
  const setShadow = (on) => {
    crate.traverse((n) => (n.castShadow = on));
    refreshShadows();
  };

  const group = new THREE.Group();

  const splats = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.MeshStandardMaterial({
      map: splatTexture(),
      alphaTest: 0.5,
      roughness: 0.25,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -4,
    }),
    MAX_SPLATS,
  );
  const bits = new THREE.InstancedMesh(
    new THREE.BoxGeometry(1, 1, 1),
    new THREE.MeshStandardMaterial({ color: 0xc93420, roughness: 0.3 }),
    MAX_BITS,
  );
  const nothing = new THREE.Matrix4().makeScale(0, 0, 0);
  for (const mesh of [splats, bits]) {
    mesh.frustumCulled = false;
    for (let i = 0; i < mesh.count; i++) mesh.setMatrixAt(i, nothing);
    group.add(mesh);
  }
  splats.renderOrder = 3;

  const flying = [];
  const pieces = Array.from({ length: MAX_BITS }, () => ({
    life: 0,
    size: 0,
    position: new THREE.Vector3(),
    velocity: new THREE.Vector3(),
  }));
  const onScreen = new Set();
  let nextSplat = 0;
  let nextPiece = 0;
  let armed = false;
  let reload = 0;

  const raycaster = new THREE.Raycaster();
  const matrix = new THREE.Matrix4();
  const quaternion = new THREE.Quaternion();
  const scale = new THREE.Vector3();
  const vector = new THREE.Vector3();
  const position = new THREE.Vector3();

  const solid = (hit) => !["shade", "Gold"].includes(hit.object.material.name);

  // Steht der Klecks über eine Kante hinaus, wird er kleiner.
  const fitSize = (point, normal, size, object) => {
    quaternion.setFromUnitVectors(FORWARD, normal);
    const down = normal.clone().negate();
    for (const [x, y] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      vector.set(x * size * 0.36, y * size * 0.36, 0.12).applyQuaternion(quaternion).add(point);
      raycaster.set(vector, down);
      raycaster.far = 0.3;
      if (!raycaster.intersectObject(object).length) return size * 0.42;
    }
    return size;
  };

  const splat = ({ point, normal, size, object }) => {
    quaternion.setFromUnitVectors(FORWARD, normal);
    quaternion.multiply(
      new THREE.Quaternion().setFromAxisAngle(FORWARD, Math.random() * 6.283),
    );
    position.copy(point).addScaledVector(normal, 0.004 + (nextSplat % 9) * 0.0004);
    splats.setMatrixAt(nextSplat, matrix.compose(position, quaternion, scale.setScalar(size)));
    splats.instanceMatrix.needsUpdate = true;
    if (object === screen) onScreen.add(nextSplat);
    else onScreen.delete(nextSplat);
    nextSplat = (nextSplat + 1) % MAX_SPLATS;
  };

  const burst = (point, direction, size) => {
    for (let i = 0; i < 16; i++) {
      const b = pieces[nextPiece];
      nextPiece = (nextPiece + 1) % MAX_BITS;
      b.life = 0.5 + Math.random() * 0.6;
      b.size = (0.012 + Math.random() * 0.026) * size;
      b.position.copy(point).addScaledVector(direction, 0.03);
      b.velocity
        .set(Math.random() - 0.5, Math.random() * 0.8, Math.random() - 0.5)
        .multiplyScalar(3.4)
        .addScaledVector(direction, 1.2 + Math.random() * 1.4);
    }
  };

  const throwAt = (pointer, camera) => {
    if (!armed || reload > 0 || !stock.length || lift.value[0] < 0.9) return;
    reload = RELOAD;
    raycaster.setFromCamera(pointer, camera);
    raycaster.far = Infinity;
    const ray = raycaster.ray.clone();
    const wall = raycaster.intersectObjects(targets).find(solid);
    const person = crowd.raycast(ray);
    const taken = stock.pop();
    for (const node of taken) node.visible = false;
    crate.updateMatrixWorld();
    const fruit = taken.find((n) => n.name.endsWith("_Tomate"));
    const from = new THREE.Box3().setFromObject(fruit).getCenter(new THREE.Vector3());
    const aim = new THREE.Vector3();
    let impact = null;

    const time = (distance) => THREE.MathUtils.clamp(distance / 15, 0.2, 1.8);
    let duration;
    if (person && (!wall || person.distance < wall.distance)) {
      duration = time(person.distance);
      // Auf die Stelle zielen, an der die Person beim Aufprall sein wird.
      aim.copy(person.point).addScaledVector(person.walker.velocity, duration);
    } else if (wall) {
      duration = time(wall.distance);
      aim.copy(wall.point);
      const normal = wall.face.normal.clone().transformDirection(wall.object.matrixWorld);
      if (normal.dot(ray.direction) > 0) normal.negate();
      const wanted = THREE.MathUtils.clamp(0.13 + wall.distance * 0.03, 0.15, 1.5);
      impact = {
        point: wall.point.clone(),
        normal,
        object: wall.object,
        wanted,
      };
    } else {
      duration = 1.8;
      ray.at(38, aim);
    }
    const velocity = aim.sub(from).divideScalar(duration);
    velocity.y += 0.5 * GRAVITY * duration;

    const mesh = template.clone();
    mesh.scale.setScalar(CARRY_SCALE);
    mesh.position.copy(from);
    group.add(mesh);
    flying.push({
      mesh, from, velocity, duration, impact,
      time: 0,
      last: from.clone(),
      spin: new THREE.Vector3(Math.random(), Math.random(), Math.random()).normalize(),
    });
  };

  // true, sobald die Tomate zerplatzt ist
  const fly = (f, dt) => {
    f.time += dt;
    const t = f.impact ? Math.min(f.time, f.duration) : f.time;
    position.copy(f.from).addScaledVector(f.velocity, t);
    position.y -= 0.5 * GRAVITY * t * t;

    // In kleinen Schritten prüfen, damit schnelle Tomaten niemanden überspringen.
    const steps = Math.ceil(position.distanceTo(f.last) / 0.15);
    for (let i = 1; i <= steps; i++) {
      vector.lerpVectors(f.last, position, i / steps);
      const walker = crowd.touch(vector);
      if (!walker) continue;
      const speed = f.velocity.clone();
      speed.y -= GRAVITY * t;
      const point = vector.clone();
      crowd.hit(walker, point, speed);
      burst(point, speed.normalize().negate(), 1.25);
      return true;
    }
    f.last.copy(position);
    f.mesh.position.copy(position);
    f.mesh.scale.setScalar(Math.min(1, CARRY_SCALE + f.time * 3));
    f.mesh.quaternion.setFromAxisAngle(f.spin, f.time * 9);

    if (f.impact && f.time >= f.duration) {
      const { point, normal, wanted, object } = f.impact;
      f.impact.size = fitSize(point, normal, wanted, object);
      splat(f.impact);
      burst(f.impact.point, f.impact.normal, THREE.MathUtils.clamp(f.impact.size * 2.4, 0.6, 2.5));
      return true;
    }
    const ground = groundAt(position.x, position.z);
    if (!f.impact && position.y < ground) {
      const point = position.clone().setY(ground);
      const normal = new THREE.Vector3(0, 1, 0);
      splat({ point, normal, size: 0.8, object: null });
      burst(point, normal, 1.5);
      return true;
    }
    return false;
  };

  const carry = (dt, camera, clock) => {
    if (!armed && lift.value[0] === 0) return;
    if (lift.value[0] < 0.01) sway.copy(camera.quaternion);
    else sway.slerp(camera.quaternion, 1 - Math.exp(-18 * dt));
    lift.step([armed ? 1 : 0], LIFT_TIME, dt);
    if (!armed && lift.value[0] < 0.001) {
      lift.snap([0]);
      setShadow(true);
    }
    const t = lift.value[0];
    position.copy(CARRY);
    position.y += Math.sin(clock * 1.9) * 0.0016;
    position.applyQuaternion(sway).add(camera.position);
    crate.position.lerpVectors(home.position, position, t);
    crate.position.y += Math.sin(Math.PI * Math.min(t, 1)) * 0.12; // über den Tisch heben
    quaternion.copy(sway).multiply(CARRY_TILT);
    crate.quaternion.slerpQuaternions(home.quaternion, quaternion, t);
    crate.scale.setScalar(THREE.MathUtils.lerp(1, CARRY_SCALE, t));
  };

  const updateBits = (dt) => {
    for (let i = 0; i < MAX_BITS; i++) {
      const b = pieces[i];
      if (b.life <= 0) continue;
      b.life -= dt;
      b.velocity.y -= GRAVITY * dt;
      b.position.addScaledVector(b.velocity, dt);
      if (b.position.y < 0.012) {
        b.position.y = 0.012;
        b.velocity.set(0, 0, 0);
      }
      const size = b.life > 0 ? b.size * Math.min(1, b.life * 5) : 0;
      bits.setMatrixAt(i, matrix.makeScale(size, size, size).setPosition(b.position));
      bits.instanceMatrix.needsUpdate = true;
    }
  };

  return {
    group,
    throwAt,
    // Kiste nehmen oder abstellen
    arm: (on) => {
      if (on && !armed) setShadow(false);
      armed = on;
      reload = 0;
    },
    left: () => stock.length,
    // Trifft der Zeiger die getragene Kiste?
    touches: (raycaster) =>
      lift.value[0] > 0.9 && raycaster.intersectObject(crate).length > 0,
    // Alles geworfen und gelandet
    spent: () => !stock.length && !flying.length,
    // Läuft noch eine Bewegung, die vor dem Stillstand zu Ende gehen soll?
    moving: () =>
      flying.length > 0 || (!armed && lift.value[0] > 0) || pieces.some((b) => b.life > 0),
    // Für freie Sicht auf pavel-os die Kleckse vom Bildschirm wischen.
    wipeScreen: () => {
      for (const i of onScreen) splats.setMatrixAt(i, nothing);
      splats.instanceMatrix.needsUpdate = true;
      onScreen.clear();
      // Auch was gerade noch auf den Bildschirm zufliegt, soll dort nicht mehr landen.
      for (let i = flying.length - 1; i >= 0; i--) {
        if (flying[i].impact?.object !== screen) continue;
        group.remove(flying[i].mesh);
        flying.splice(i, 1);
      }
    },
    update: (dt, camera, clock) => {
      reload = Math.max(0, reload - dt);
      carry(dt, camera, clock);
      for (let i = flying.length - 1; i >= 0; i--) {
        if (!fly(flying[i], dt)) continue;
        group.remove(flying[i].mesh);
        flying.splice(i, 1);
      }
      updateBits(dt);
    },
  };
};
