import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { createCrowd } from "./crowd.js";
import { createLights } from "./lights.js";
import { createTomatoes } from "./tomatoes.js";

// Oberkante des Schreibtischs, siehe blender/TEAM.md.
const DESK_HEIGHT = 0.78;
const SUN = new THREE.Vector3(-9, 14, 10); // auch in blender/city.py als SHADOW

// Schatten dunkeln jede Stelle nur einmal ab, Pfützen merken sich ihre Fläche.
const SHADE_STENCIL = {
  stencilWrite: true,
  stencilRef: 1,
  stencilFunc: THREE.NotEqualStencilFunc,
  stencilZPass: THREE.ReplaceStencilOp,
};
const PUDDLE = { ...SHADE_STENCIL, stencilRef: 2, stencilFunc: THREE.AlwaysStencilFunc };
const IN_PUDDLE = { stencilWrite: true, stencilRef: 2, stencilFunc: THREE.EqualStencilFunc };

const createSky = () =>
  new THREE.Mesh(
    new THREE.SphereGeometry(350, 24, 16),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        top: { value: new THREE.Color(0x2f7bd0) },
        horizon: { value: new THREE.Color(0xc6e0f4) },
      },
      vertexShader: `
        varying vec3 dir;
        void main() {
          dir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: `
        uniform vec3 top;
        uniform vec3 horizon;
        varying vec3 dir;
        void main() {
          float h = pow(clamp(normalize(dir).y, 0.0, 1.0), 0.55);
          gl_FragColor = vec4(mix(horizon, top, h), 1.0);
          #include <colorspace_fragment>
        }`,
    }),
  );

const createSun = () => {
  const sun = new THREE.DirectionalLight(0xffe9c8, 4.2);
  sun.position.copy(SUN);
  sun.castShadow = true;
  sun.shadow.mapSize.set(4096, 4096);
  sun.shadow.bias = -0.0002;
  sun.shadow.normalBias = 0.01;
  Object.assign(sun.shadow.camera, {
    left: -20,
    right: 20,
    top: 20,
    bottom: -20,
    near: 1,
    far: 70,
  });
  return sun;
};

export const loadRoom = async (renderer) => {
  const loader = new GLTFLoader();
  const load = async (name) => {
    const { scene } = await loader.loadAsync(
      `${import.meta.env.BASE_URL}models/${name}.glb`,
    );
    scene.traverse((node) => {
      if (node.isMesh) node.castShadow = node.receiveShadow = true;
    });
    return scene;
  };
  const [desk, computer, city, crate] = await Promise.all(
    ["desk", "computer", "city", "tomatoes"].map(load),
  );
  computer.position.y = DESK_HEIGHT;
  crate.position.set(0.61, DESK_HEIGHT, -0.12);
  crate.rotation.y = -0.1;

  const room = new THREE.Scene();
  room.fog = new THREE.Fog(0xb9d8f2, 110, 340);
  const sky = createSky();

  const pmrem = new THREE.PMREMGenerator(renderer);
  const skyScene = new THREE.Scene();
  skyScene.add(sky);
  room.environment = pmrem.fromScene(skyScene, 0, 1, 500).texture;
  room.environmentIntensity = 0.75;

  const special = {};
  city.traverse((node) => {
    if (node.isMesh) special[node.material.name] = node;
  });
  const { shade, puddle, gloss, slab, shop } = special;
  shade.material = new THREE.MeshBasicMaterial({
    color: 0x0b1420,
    opacity: 0.5,
    transparent: true,
    depthWrite: false,
    ...SHADE_STENCIL,
  });
  shade.renderOrder = 1;
  puddle.material = new THREE.MeshStandardMaterial({
    color: 0x9fb2c0,
    roughness: 0.04,
    metalness: 0.85,
    transparent: true,
    opacity: 0.86,
    ...PUDDLE,
  });
  puddle.renderOrder = 2;
  shade.castShadow = puddle.castShadow = false;
  shade.receiveShadow = puddle.receiveShadow = false;
  Object.assign(gloss.material, { roughness: 0.08, metalness: 0.35 });
  Object.assign(slab.material, { roughness: 0.14, metalness: 0.55 });
  Object.assign(shop.material, { roughness: 0.16, metalness: 0.4 });

  room.add(sky, city, createSun());
  room.updateMatrixWorld(true);

  // Einmalige Rundum-Aufnahme der Straße: Lack, Glas und Pfützen spiegeln die echte Umgebung.
  puddle.visible = false;
  const capture = new THREE.WebGLCubeRenderTarget(512, { type: THREE.HalfFloatType });
  const eye = new THREE.CubeCamera(0.2, 500, capture);
  eye.position.set(0, 0.9, 0);
  room.add(eye);
  eye.updateMatrixWorld(true);
  eye.update(renderer, room);
  room.remove(eye);
  room.environment = pmrem.fromCubemap(capture.texture).texture;
  room.environmentIntensity = 0.95;
  capture.dispose();
  pmrem.dispose();
  puddle.visible = true;

  const lights = createLights(city, IN_PUDDLE);
  const crowd = createCrowd(SUN, SHADE_STENCIL, lights.canWalk);
  const tomatoes = createTomatoes({
    crate,
    crowd,
    targets: [desk, computer, city],
    screen: computer.getObjectByName("Screen"),
    refreshShadows: () => (renderer.shadowMap.needsUpdate = true),
  });
  room.add(desk, computer, crate, lights.group, crowd.group, tomatoes.group);
  room.updateMatrixWorld(true);

  // Schreibt Alpha 0 und gibt so den Blick auf den iframe hinter dem Canvas frei.
  const screen = computer.getObjectByName("Screen");
  // glare legt aus der Ferne einen schwachen Sonnenschimmer auf das Glas.
  const glare = { value: 1 };
  screen.material = new THREE.ShaderMaterial({
    uniforms: { glare },
    blending: THREE.NoBlending,
    vertexShader: `
      varying vec2 p;
      void main() {
        p = position.xy;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      uniform float glare;
      varying vec2 p;
      void main() {
        float d = p.x * 2.2 - p.y * 2.6;
        float band = smoothstep(-0.95, -0.35, d) * (1.0 - smoothstep(-0.34, -0.3, d));
        float shine = (0.05 + 0.2 * band) * glare;
        gl_FragColor = vec4(shine);
      }`,
  });
  screen.castShadow = false;
  screen.geometry.computeBoundingBox();
  const size = screen.geometry.boundingBox.getSize(new THREE.Vector3());

  const crateBox = new THREE.Box3().setFromObject(crate);
  let clock = 0;

  return {
    room,
    tomatoes,
    // Was liegt unter dem Zeiger: "crate", "screen" oder null. Beim Tragen zählt nur die Kiste.
    pick: (raycaster, carrying) => {
      if (carrying) return tomatoes.touches(raycaster) ? "crate" : null;
      if (tomatoes.left() && raycaster.ray.intersectsBox(crateBox)) return "crate";
      return raycaster.intersectObject(screen).length ? "screen" : null;
    },
    // closeness: 0 in der Übersicht, 1 direkt vor dem Bildschirm
    update: (dt, camera, closeness) => {
      glare.value = 1 - closeness;
      lights.update(dt, camera);
      // Wer den Computer bedient, hat Ruhe: Passanten halten beim Heranfahren an.
      crowd.update(dt * (1 - closeness), camera);
      clock += dt;
      tomatoes.update(dt, camera, clock);
    },
    screenArea: {
      width: size.x,
      height: size.y,
      position: screen.getWorldPosition(new THREE.Vector3()),
    },
  };
};
