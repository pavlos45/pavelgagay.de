import * as THREE from "three";

// Deutsche Ampelfolge, "main" und "cross" laufen gegengleich.
// Je Phase: Dauer in Sekunden, leuchtende Linsen (0 grün, 1 gelb, 2 rot).
const PHASES = [
  { time: 9, main: [2], cross: [0] },
  { time: 2, main: [2], cross: [1] },
  { time: 1.5, main: [2], cross: [2] },
  { time: 1.2, main: [1, 2], cross: [2] },
  { time: 9, main: [0], cross: [2] },
  { time: 2, main: [1], cross: [2] },
  { time: 1.5, main: [2], cross: [2] },
  { time: 1.2, main: [2], cross: [1, 2] },
];
const COLORS = [0x3dffa8, 0xffc02e, 0xff3b24];

const glowTexture = () => {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext("2d");
  const gradient = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  gradient.addColorStop(0, "rgba(255,255,255,1)");
  gradient.addColorStop(0.16, "rgba(255,255,255,0.55)");
  gradient.addColorStop(0.45, "rgba(255,255,255,0.13)");
  gradient.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(canvas);
};

// Sonnenblitz: heller Kern mit vier schmalen Strahlen.
const glintTexture = () => {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext("2d");
  const image = ctx.createImageData(128, 128);
  for (let i = 0; i < 128 * 128; i++) {
    const x = Math.abs((i % 128) - 63.5) / 64;
    const y = Math.abs(Math.floor(i / 128) - 63.5) / 64;
    const fade = Math.max(0, 1 - Math.hypot(x, y));
    const rays = Math.exp(-x * 45) + Math.exp(-y * 45);
    const core = Math.exp(-(x * x + y * y) * 90);
    image.data.fill(255, i * 4, i * 4 + 3);
    image.data[i * 4 + 3] = 255 * Math.min(1, rays * fade ** 2.2 * 0.7 + core);
  }
  ctx.putImageData(image, 0, 0);
  return new THREE.CanvasTexture(canvas);
};

export const createLights = (city, puddleStencil) => {
  const group = new THREE.Group();
  const glow = glowTexture();
  const glint = glintTexture();
  const disc = new THREE.CircleGeometry(0.115, 12);

  const sprite = (map, color, size, position) => {
    const s = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map,
        color,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
        fog: false,
      }),
    );
    s.position.copy(position);
    s.scale.setScalar(size);
    group.add(s);
    return s;
  };

  // Spiegelbild unter dem Boden, nur dort sichtbar, wo eine Pfütze liegt.
  const mirrored = (color, size, position) => {
    const s = sprite(glow, color, size, position);
    s.position.y *= -1;
    s.scale.set(size * 0.8, size * 2.4, 1);
    Object.assign(s.material, puddleStencil, { depthTest: false });
    s.renderOrder = 4;
    return s;
  };

  const lenses = [];
  const blinkers = [];
  const glints = [];
  const position = new THREE.Vector3();
  city.traverse((node) => {
    const [kind, ...rest] = node.name.split("_");
    if (!["Lens", "Blink", "Glint"].includes(kind)) return;
    node.getWorldPosition(position);
    if (kind === "Glint") {
      const far = position.length();
      const s = sprite(glint, 0xfff6dd, 0.45 + far * 0.036, position);
      s.renderOrder = 5;
      glints.push({ s, phase: position.x * 1.7 + position.y });
      return;
    }
    const lens = kind === "Lens";
    const color = lens ? COLORS[rest[1]] : 0xffb020;
    const bulb = new THREE.Mesh(
      disc,
      new THREE.MeshBasicMaterial({ color, toneMapped: false, fog: false }),
    );
    node.matrixWorld.decompose(bulb.position, bulb.quaternion, bulb.scale);
    if (!lens) bulb.scale.setScalar(0.8);
    group.add(bulb);
    const parts = [
      bulb,
      sprite(glow, color, lens ? 1.9 : 1.3, position),
      mirrored(color, lens ? 1.9 : 1.2, position),
    ];
    if (lens) lenses.push({ parts, group: rest[0], index: Number(rest[1]) });
    else blinkers.push({ parts, phase: blinkers.length * 0.37 });
  });

  let phase = 0;
  let left = PHASES[0].time;
  let clock = 0;
  const show = () => {
    for (const { parts, group: name, index } of lenses) {
      const on = PHASES[phase][name].includes(index);
      for (const part of parts) part.visible = on;
    }
  };
  show();

  return {
    group,
    // Fußgänger dürfen, wenn die Hauptrichtung Rot hat und noch genug Zeit bleibt.
    canWalk: () => phase === 0 && left > 3,
    update: (dt, camera) => {
      clock += dt;
      left -= dt;
      if (left <= 0) {
        phase = (phase + 1) % PHASES.length;
        left += PHASES[phase].time;
        show();
      }
      for (const { parts, phase: offset } of blinkers) {
        const on = (clock + offset) % 1.1 < 0.5;
        for (const part of parts) part.visible = on;
      }
      // Blitze hängen vom Blickwinkel ab, deshalb funkeln sie beim Umschauen.
      for (const { s, phase: offset } of glints) {
        const angle =
          camera.position.x * 5 + camera.position.y * 3 + clock * 0.25 + offset;
        s.material.opacity = 0.12 + 0.88 * Math.max(0, Math.sin(angle)) ** 6;
      }
    },
  };
};
