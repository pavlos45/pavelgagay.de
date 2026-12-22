import * as THREE from "three";

// Figuren aus people.glb. Sie blicken nach -z, rechts ist +x, die Füße stehen auf y = 0.
// Jeder Knochen hat eine Matrix, die die Ruhelage der Figur direkt in die Welt bewegt.

export const CYCLE = 1.1; // Meter je Doppelschritt bei Größe 1
const STANCE = 0.6; // Anteil des Schritts, in dem der Fuß am Boden steht
const TOE = 0.12; // Abstand Knöchel zu Ballen
const HEEL = 0.085; // Abstand Knöchel zu Ferse
const ANKLE = 0.08; // Höhe des Knöchels über der Sohle
const HIP_DROP = 0.024;

const { clamp, lerp, smoothstep } = THREE.MathUtils;

// Weg eines Fußes über einen Doppelschritt: f nach vorn, y Höhe des Knöchels, pitch Fußneigung.
// Am Boden wandert er genau so schnell nach hinten, wie der Körper vorankommt.
// Beim Aufsetzen rollt der Fuß um die Ferse ab, beim Abstoßen um den Ballen.
const footPath = (p) => {
  const front = 0.46 * STANCE * CYCLE;
  if (p < STANCE) {
    const roll = 0.85 * smoothstep(p, 0.32, STANCE);
    const land = 0.3 * (1 - smoothstep(p, 0, 0.11));
    return {
      f: front - p * CYCLE + TOE * (1 - Math.cos(roll)) - HEEL * (1 - Math.cos(land)) + ANKLE * Math.sin(roll - land),
      y: TOE * Math.sin(roll) + HEEL * Math.sin(land) - ANKLE * (2 - Math.cos(roll) - Math.cos(land)),
      pitch: land - roll,
    };
  }
  const t = (p - STANCE) / (1 - STANCE);
  const start = footPath(STANCE - 1e-4);
  const end = footPath(0);
  const e = t * t * (3 - 2 * t);
  return {
    f: lerp(start.f, end.f, e),
    y: lerp(start.y, end.y, e) + 0.055 * Math.sin(Math.PI * t) * (1 - 0.4 * t),
    pitch: lerp(start.pitch, end.pitch, smoothstep(t, 0, 0.75)),
  };
};

// Reihenfolge der Zonen im Vertex-Attribut _ZONE, siehe blender/figure.py
const ZONES = ["skin", "top", "legs", "hair", "gear"];

// Färbt die Zonen einer Figur um. variant: je Zone [Farbton in Grad, Sättigung, Helligkeit]
const dye = (material, variant) => {
  const look = material.clone();
  const zones = {
    value: ZONES.map((zone) => {
      const [hue, saturation, light] = variant[zone] ?? [0, 1, 1];
      return new THREE.Vector3(THREE.MathUtils.degToRad(hue), saturation, light);
    }),
  };
  look.onBeforeCompile = (shader) => {
    shader.uniforms.zones = zones;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nattribute float _zone;\nvarying float vZone;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvZone = _zone;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying float vZone;\nuniform vec3 zones[5];")
      .replace("#include <map_fragment>", `#include <map_fragment>
        {
          vec3 zone = zones[int(vZone + 0.5)];
          vec3 c = diffuseColor.rgb;
          // Drehung um die Grauachse
          c = c * cos(zone.x) + cross(vec3(0.57735), c) * sin(zone.x)
            + vec3(dot(c, vec3(1.0)) / 3.0) * (1.0 - cos(zone.x));
          c = mix(vec3(dot(c, vec3(0.2126, 0.7152, 0.0722))), c, zone.y) * zone.z;
          diffuseColor.rgb = clamp(c, 0.0, 1.0);
        }`);
  };
  look.customProgramCacheKey = () => "zones";
  return look;
};

// Griff in Ruhelage und Maße der getragenen Taschen
const GRIP = { L: new THREE.Vector3(-0.252, 0.76, -0.018), R: new THREE.Vector3(0.252, 0.76, -0.018) };
// Telefon am Ohr: Drehungen von Oberarm, Unterarm und Hand
const CALL = { arm: [1.03, 0.6, 0], fore: [2.54, 0.25, 0], hand: [-0.03, 0.3, 0.12] };

export const createPeople = (scene, bags, splatTexture) => {
  const models = {};
  const pivots = {}; // Gelenk je Knochen in Ruhelage
  let names;
  scene.updateMatrixWorld(true);
  scene.traverse((node) => {
    if (!node.isSkinnedMesh) return;
    models[node.name] = node;
    node.material.color.setScalar(0.62); // sonst überstrahlt die tiefe Sonne die gemalten Falten
    node.material.map.anisotropy = 8; // Muster flimmern sonst aus der Ferne
    names = node.skeleton.bones.map((b) => b.name);
    for (const bone of node.skeleton.bones) {
      pivots[bone.name] ??= new THREE.Vector3().setFromMatrixPosition(bone.matrixWorld);
    }
  });
  const goods = {};
  bags.traverse((node) => {
    if (!node.isMesh) return;
    node.material.color.setScalar(0.62);
    node.geometry.computeBoundingBox();
    goods[node.name] = node;
  });
  const identity = new THREE.Matrix4();
  const thigh = pivots.legR.distanceTo(pivots.shinR);
  const shin = pivots.shinR.distanceTo(pivots.footR);

  const splatMaterial = new THREE.MeshStandardMaterial({
    map: splatTexture,
    alphaTest: 0.5,
    roughness: 0.25,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -4,
  });

  /** variant: Umfärbung, siehe dye. bag: Name aus bags.glb, hand: "L" oder "R" für getragene Taschen */
  const spawn = (name, variant, { bag, hand }, shadowMaterial) => {
    const { geometry, material } = models[name];
    const matrices = Object.fromEntries(names.map((n) => [n, new THREE.Matrix4()]));
    const bones = names.map((n) => Object.assign(new THREE.Bone(), { matrixWorld: matrices[n] }));
    const skeleton = new THREE.Skeleton(bones, names.map(() => identity));
    // Die Knochen liefern schon Weltkoordinaten, die Matrix des Meshes kommt nur noch obendrauf.
    const skinned = (shape, look) => {
      const mesh = new THREE.SkinnedMesh(shape, look);
      mesh.bindMode = THREE.DetachedBindMode;
      mesh.bind(skeleton, identity);
      mesh.matrixAutoUpdate = mesh.matrixWorldAutoUpdate = false;
      mesh.frustumCulled = false;
      return mesh;
    };
    const mesh = skinned(geometry, dye(material, variant));
    const shadow = skinned(geometry, shadowMaterial);
    shadow.renderOrder = 1;
    const person = { mesh, shadow, matrices, skinned, geometry, hand, calls: bag === "phone", splats: [] };
    if (goods[bag]) {
      const attach = (parent, look) => {
        const item = new THREE.Mesh(goods[bag].geometry, look);
        item.matrixAutoUpdate = item.matrixWorldAutoUpdate = false;
        parent.add(item);
        return item;
      };
      person.bag = attach(mesh, goods[bag].material);
      person.bagShadow = attach(shadow, shadowMaterial);
      person.bagShadow.renderOrder = 1;
      person.bagBone = { backpack: "chest", phone: "handR" }[bag];
    }
    return person;
  };

  const local = new THREE.Matrix4();
  const shift = new THREE.Matrix4();
  const base = new THREE.Matrix4();
  const euler = new THREE.Euler();
  // Dreht einen Knochen um sein Gelenk, ausgehend von der Bewegung des Elternteils.
  const bend = (matrices, name, parent, x, y = 0, z = 0) => {
    const pivot = pivots[name];
    local.makeRotationFromEuler(euler.set(x, y, z)).setPosition(pivot);
    local.multiply(shift.makeTranslation(-pivot.x, -pivot.y, -pivot.z));
    matrices[name].multiplyMatrices(parent, local);
  };

  /** Laufpose. body: Weltmatrix, stride: Phase in rad, gait: 0 steht, 1 läuft, look: Kopfdrehung */
  const walk = ({ matrices, hand, calls }, body, stride, gait, look) => {
    const swing = Math.cos(stride) * gait; // 1, wenn der rechte Fuß vorn aufsetzt
    const lean = Math.sin(stride - 0.31) * gait; // 1, wenn das rechte Bein trägt
    const drop = -0.008 - gait * (HIP_DROP - 0.008 + 0.018 * Math.cos(2 * stride - 0.63));

    base.multiplyMatrices(body, shift.makeTranslation(0.016 * lean, drop, 0));
    bend(matrices, "hips", base, 0, 0.1 * swing, 0.025 * lean);
    bend(matrices, "chest", matrices.hips, -0.01 - 0.035 * gait, -0.2 * swing, -0.03 * lean);
    bend(matrices, "head", matrices.chest, 0.03 * gait, look + 0.1 * swing);

    for (const [side, sign] of [["L", -1], ["R", 1]]) {
      if (calls && side === "R") {
        bend(matrices, "armR", matrices.chest, ...CALL.arm);
        bend(matrices, "foreR", matrices.armR, ...CALL.fore);
        bend(matrices, "handR", matrices.foreR, ...CALL.hand);
      } else {
        const loaded = hand === side; // mit Tasche hängt der Arm fast gestreckt
        const forward = -sign * swing * (loaded ? 0.3 : 1);
        bend(matrices, `arm${side}`, matrices.chest, 0.02 + 0.36 * forward, 0, sign * (loaded ? 0.1 : 0.045));
        bend(matrices, `fore${side}`, matrices[`arm${side}`], loaded ? 0.12 : 0.16 + 0.24 * gait + 0.2 * forward);
        bend(matrices, `hand${side}`, matrices[`fore${side}`], 0.05);
      }

      // Bein aus Fuß- und Hüftlage berechnen, damit die Füße nicht rutschen.
      const phase = stride / (Math.PI * 2) + (sign > 0 ? 0 : 0.5);
      const foot = footPath(phase - Math.floor(phase));
      const f = foot.f * gait;
      const down = pivots[`leg${side}`].y + drop - pivots[`foot${side}`].y - foot.y * gait;
      const d = clamp(Math.hypot(f, down), 0.3, (thigh + shin) * 0.9985);
      const upper = Math.atan2(f, down) + Math.acos((thigh ** 2 + d * d - shin ** 2) / (2 * thigh * d));
      const knee = Math.acos((thigh ** 2 + shin ** 2 - d * d) / (2 * thigh * shin)) - Math.PI;
      bend(matrices, `leg${side}`, base, upper);
      bend(matrices, `shin${side}`, matrices[`leg${side}`], knee);
      bend(matrices, `foot${side}`, matrices[`shin${side}`], foot.pitch * gait - upper - knee);
    }
  };

  const before = [new THREE.Vector3(), new THREE.Quaternion(), new THREE.Vector3()];
  const after = [new THREE.Vector3(), new THREE.Quaternion(), new THREE.Vector3()];
  /** Mischt gestürzte Lage (t = 0) und Laufpose (t = 1), jeden Knochen um sein Gelenk. */
  const mix = ({ matrices }, fallen, t) => {
    for (const name of names) {
      const pivot = pivots[name];
      const m = matrices[name];
      if (t === 0) {
        m.copy(fallen[name]);
        continue;
      }
      shift.makeTranslation(pivot.x, pivot.y, pivot.z);
      local.multiplyMatrices(fallen[name], shift).decompose(...before);
      m.multiply(shift).decompose(...after);
      m.compose(before[0].lerp(after[0], t), before[1].slerp(after[1], t), after[2]);
      m.multiply(shift.makeTranslation(-pivot.x, -pivot.y, -pivot.z));
    }
  };

  const grip = new THREE.Vector3();
  /** Griffpunkt einer Hand in der Welt */
  const gripOf = ({ matrices }, side, target) => target.copy(GRIP[side]).applyMatrix4(matrices[`hand${side}`]);

  /** Tasche an Hand oder Rücken und alle Schatten nachführen, nach walk und mix aufrufen. */
  const settle = (person, heading, stride, gait, ground, size, flatten) => {
    const { bag, bagShadow, bagBone, matrices, hand, shadow } = person;
    shadow.matrixWorld.copy(flatten);
    if (!bag) return;
    if (bagBone) {
      bag.matrixWorld.copy(matrices[bagBone]);
    } else {
      // Hängt lotrecht am Griff. Liegt die Hand tiefer als die Tasche hoch ist, kippt sie zur Seite.
      const { min, max } = bag.geometry.boundingBox;
      const flat = max.x * size;
      gripOf(person, hand, grip);
      const room = clamp((grip.y - ground - flat) / (-min.y * size), 0, 1);
      const tip = Math.acos(room) * (hand === "R" ? 1 : -1);
      euler.set(0.07 * Math.sin(stride - 0.9) * gait, heading, tip + 0.02 * Math.sin(stride) * gait, "YXZ");
      bag.matrixWorld.makeRotationFromEuler(euler).scale(vertex.setScalar(size));
      euler.order = "XYZ";
      bag.matrixWorld.setPosition(grip.setY(Math.max(grip.y, ground + flat)));
    }
    bagShadow.matrixWorld.multiplyMatrices(flatten, bag.matrixWorld);
  };

  const vertex = new THREE.Vector3();
  const part = new THREE.Vector3();
  const sum = new THREE.Vector3();
  // Punkt der Oberfläche in Ruhelage, der dem Weltpunkt gerade am nächsten ist
  const nearest = ({ geometry, matrices }, point) => {
    const { position, skinIndex, skinWeight } = geometry.attributes;
    let best = 0;
    let shortest = Infinity;
    for (let i = 0; i < position.count; i++) {
      vertex.fromBufferAttribute(position, i);
      sum.set(0, 0, 0);
      for (let k = 0; k < 4; k++) {
        const weight = skinWeight.getComponent(i, k);
        if (weight === 0) continue;
        part.copy(vertex).applyMatrix4(matrices[names[skinIndex.getComponent(i, k)]]);
        sum.addScaledVector(part, weight);
      }
      const distance = sum.distanceToSquared(point);
      if (distance < shortest) [shortest, best] = [distance, i];
    }
    return best;
  };

  /** Klebt einen Klecks auf die Kleidung: die getroffenen Dreiecke mit eigener Textur darüber. */
  const splat = (person, point, size, limit) => {
    const { attributes, index } = person.geometry;
    const { position, normal } = attributes;
    const best = nearest(person, point);
    const center = new THREE.Vector3().fromBufferAttribute(position, best);
    const out = new THREE.Vector3().fromBufferAttribute(normal, best);
    const right = new THREE.Vector3(0, 1, 0).cross(out);
    if (right.lengthSq() < 0.01) right.set(1, 0, 0);
    right.normalize().applyAxisAngle(out, Math.random() * 6.283);
    const up = new THREE.Vector3().crossVectors(out, right);

    const uv = new Float32Array(position.count * 2);
    const near = new Uint8Array(position.count);
    for (let i = 0; i < position.count; i++) {
      vertex.fromBufferAttribute(position, i).sub(center);
      uv[i * 2] = 0.5 + vertex.dot(right) / size;
      uv[i * 2 + 1] = 0.5 + vertex.dot(up) / size;
      if (vertex.length() < size * 1.3 && part.fromBufferAttribute(normal, i).dot(out) > 0.1) near[i] = 1;
    }
    const faces = [];
    for (let i = 0; i < index.count; i += 3) {
      const [a, b, c] = index.array.subarray(i, i + 3);
      if (near[a] && near[b] && near[c]) faces.push(a, b, c);
    }
    const { skinIndex, skinWeight } = attributes;
    const geometry = new THREE.BufferGeometry();
    Object.assign(geometry.attributes, { position, normal, skinIndex, skinWeight });
    geometry.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
    geometry.setIndex(faces);
    const mesh = person.skinned(geometry, splatMaterial);
    person.mesh.add(mesh);
    person.splats.push(mesh);
    if (person.splats.length > limit) person.splats.shift().removeFromParent();
  };
  const clean = (person) => {
    for (const mesh of person.splats) mesh.removeFromParent();
    person.splats.length = 0;
  };

  return { spawn, walk, mix, settle, gripOf, splat, clean };
};
