import * as THREE from "three";

const LINES = ["Located in", "Berlin"];
const DELAY = 0.8; // Sekunden nach dem Start
const FADE_IN = 1.6;
const HOLD = 6;
const FADE_OUT = 2.6;
const DRIFT = 1.1; // Meter pro Sekunde, die Schrift zieht langsam in die Ferne
// Unter- und Oberkante der Schriftfläche: unten nah, oben fern, wie der Vorspann von Star Wars.
const NEAR = new THREE.Vector3(-8, 32.5, -170);
const FAR = new THREE.Vector3(-15, 99, -330);
const WIDTH = 84;

const drawText = () => {
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 2048;
  const ctx = canvas.getContext("2d");
  ctx.font = '800 400px "Franklin Gothic Demi", "Helvetica Neue", Arial, sans-serif';
  ctx.fillStyle = "#fff";
  const row = canvas.height / LINES.length;
  LINES.forEach((line, i) => {
    // Jede Zeile füllt die volle Breite, so entsteht der geschlossene Block.
    const m = ctx.measureText(line);
    const left = m.actualBoundingBoxLeft;
    const up = m.actualBoundingBoxAscent;
    ctx.setTransform(
      (canvas.width - 24) / (left + m.actualBoundingBoxRight), 0,
      0, (row * 0.8) / (up + m.actualBoundingBoxDescent),
      12, row * (i + 0.1),
    );
    ctx.fillText(line, left, up);
  });
  const texture = new THREE.CanvasTexture(canvas);
  texture.anisotropy = 16;
  return texture;
};

/** Gelber Schriftzug, der nach dem Start kurz wie eine Wolke hinter den Gebäuden steht. */
export const createSkyTitle = () => {
  const uniforms = {
    letters: { value: drawText() },
    show: { value: 0 },
  };
  const slope = FAR.clone().sub(NEAR);
  const along = slope.clone().normalize();
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(WIDTH, slope.length()),
    new THREE.ShaderMaterial({
      uniforms,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      // Tiefe ganz hinten: Alles außer dem Himmel verdeckt die Schrift.
      vertexShader: `
        varying vec2 at;
        void main() {
          at = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          gl_Position.z = gl_Position.w * 0.99999;
        }`,
      fragmentShader: `
        uniform sampler2D letters;
        uniform float show;
        varying vec2 at;
        float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float noise(vec2 p) {
          vec2 i = floor(p), f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x),
                     mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
        }
        void main() {
          // Löst sich beim Ein- und Ausblenden in Schwaden auf.
          vec2 p = at * vec2(5.0, 9.0);
          float mist = 0.65 * noise(p) + 0.35 * noise(p * 2.7);
          float alpha = texture2D(letters, at).a * smoothstep(mist, mist + 0.35, show * 1.35);
          gl_FragColor = vec4(1.0, 0.80, 0.013, alpha);
          #include <colorspace_fragment>
        }`,
    }),
  );
  const right = new THREE.Vector3(1, 0, 0).addScaledVector(along, -along.x).normalize();
  mesh.quaternion.setFromRotationMatrix(
    new THREE.Matrix4().makeBasis(right, along, right.clone().cross(along)),
  );
  const middle = NEAR.clone().lerp(FAR, 0.5);
  mesh.position.copy(middle);
  mesh.frustumCulled = false;
  mesh.visible = false;

  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let time = -DELAY;
  const update = (dt) => {
    if (time > FADE_IN + HOLD + FADE_OUT) return;
    time += dt;
    const rise = THREE.MathUtils.smoothstep(time, 0, FADE_IN);
    const fall = THREE.MathUtils.smoothstep(time, FADE_IN + HOLD, FADE_IN + HOLD + FADE_OUT);
    uniforms.show.value = rise * (1 - fall);
    mesh.visible = uniforms.show.value > 0;
    if (!still) mesh.position.copy(middle).addScaledVector(along, Math.max(time, 0) * DRIFT);
  };
  return { mesh, update };
};
