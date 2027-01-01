import * as THREE from "three";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { createCrowd } from "./crowd.js";
import { createGround, dryShade } from "./ground.js";
import { createLights } from "./lights.js";
import { createSky } from "./sky.js";
import { createSkyTitle } from "./skyTitle.js";
import { MODELS, takeModel } from "./models.js";
import { createPeople } from "./people.js";
import { createTomatoes, splatTexture } from "./tomatoes.js";

// Oberkante des Schreibtischs, siehe blender/TEAM.md.
const DESK_HEIGHT = 0.78;
const SUN = new THREE.Vector3(-12, 6.6, 7.5); // auch in blender/city.py als SHADOW

// Schatten dunkeln jede Stelle nur einmal ab.
const SHADE_STENCIL = {
  stencilWrite: true,
  stencilRef: 1,
  stencilFunc: THREE.NotEqualStencilFunc,
  stencilZPass: THREE.ReplaceStencilOp,
};

// Zwei Sonnen aus derselben Richtung teilen sich die Szene: Die erste hat eine feine
// Schattenkarte nur für den Tisch, die zweite eine weite für die Straße. Jeder Punkt
// bekommt genau eine davon.
THREE.ShaderChunk.lights_fragment_begin = THREE.ShaderChunk.lights_fragment_begin.replace(
  /(getDirectionalLightInfo\( directionalLight, directLight \);)/,
  `$1
    #if NUM_DIR_LIGHTS == 2
      #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS == 2
      {
        vec2 desk = abs( vDirectionalShadowCoord[ 0 ].xy / vDirectionalShadowCoord[ 0 ].w - 0.5 );
        float inside = step( max( desk.x, desk.y ), 0.495 );
        directLight.color *= UNROLLED_LOOP_INDEX == 0 ? inside : 1.0 - inside;
      }
      #elif UNROLLED_LOOP_INDEX == 0
        directLight.color *= 0.0;
      #endif
    #endif`,
);

const createSun = (reach, target, radius) => {
  const sun = new THREE.DirectionalLight(0xffa552, 8.5);
  sun.target.position.copy(target);
  sun.position.copy(SUN).normalize().multiplyScalar(45).add(target);
  sun.castShadow = true;
  sun.shadow.mapSize.set(4096, 4096);
  sun.shadow.bias = -0.00015;
  sun.shadow.normalBias = reach * 0.0006;
  sun.shadow.radius = radius;
  Object.assign(sun.shadow.camera, {
    left: -reach,
    right: reach,
    top: reach,
    bottom: -reach,
    near: 1,
    far: 90,
  });
  return [sun, sun.target];
};

export const loadRoom = async (renderer) => {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder); // siehe tools/pack.mjs
  const load = async (name) => {
    const { scene } = await loader.parseAsync(await takeModel(name), "");
    scene.traverse((node) => {
      if (node.isMesh) node.castShadow = node.receiveShadow = true;
    });
    return scene;
  };
  const [desk, computer, city, crate, figures, bags] = await Promise.all(
    MODELS.map(load),
  );
  computer.position.y = DESK_HEIGHT;
  crate.position.set(0.61, DESK_HEIGHT, -0.12);
  crate.rotation.y = -0.1;

  const room = new THREE.Scene();
  room.fog = new THREE.Fog(0xd99a78, 45, 330);
  const sky = createSky(SUN);

  const pmrem = new THREE.PMREMGenerator(renderer);
  const skyScene = new THREE.Scene();
  skyScene.add(sky.mesh);
  room.environment = pmrem.fromScene(skyScene, 0, 1, 500).texture;
  room.environmentIntensity = 0.9;

  const special = {};
  city.traverse((node) => {
    if (node.isMesh) special[node.material.name] = node;
  });
  const { asphalt, shade, gloss, slab, shop } = special;
  shade.material = dryShade(new THREE.MeshBasicMaterial({
    color: 0x0a1c2c,
    opacity: 0.55,
    transparent: true,
    depthWrite: false,
    ...SHADE_STENCIL,
  }));
  shade.renderOrder = 1;
  shade.castShadow = shade.receiveShadow = false;
  Object.assign(gloss.material, { roughness: 0.08, metalness: 0.35 });
  Object.assign(slab.material, { roughness: 0.14, metalness: 0.55 });
  Object.assign(shop.material, { roughness: 0.16, metalness: 0.4 });

  const flat = [shade]; // liegt auf dem Boden und fehlt deshalb im Spiegelbild
  const ground = await createGround(asphalt, flat);
  room.add(
    sky.mesh,
    city,
    ...createSun(1.25, new THREE.Vector3(0, 0.75, 0), 1.6),
    ...createSun(24, new THREE.Vector3(2, 0, -6), 1),
  );
  room.updateMatrixWorld(true);

  // Einmalige Rundum-Aufnahme der Straße: Lack und Glas spiegeln die echte Umgebung.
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

  const title = createSkyTitle();
  room.add(title.mesh);
  const lights = createLights(city);
  const people = createPeople(figures, bags, splatTexture());
  const crowd = createCrowd(SUN, SHADE_STENCIL, lights.canWalk, people);
  flat.push(crowd.shadows);
  const tomatoes = createTomatoes({
    crate,
    crowd,
    targets: [desk, computer, city],
    screen: computer.getObjectByName("Screen"),
    refreshShadows: () => (renderer.shadowMap.needsUpdate = true),
  });
  // Der Bildschirm leuchtet schwach auf Tastatur und Leder. Das iframe selbst kann das nicht.
  const glow = new THREE.PointLight(0xdfe8ff, 0.16, 1.1, 1.6);
  glow.position.set(0, DESK_HEIGHT + 0.3, 0.1);
  room.add(glow);
  room.add(desk, computer, crate, lights.group, crowd.group, tomatoes.group);
  room.updateMatrixWorld(true);

  const reflectedScreen = new THREE.MeshBasicMaterial({ color: 0xdfe3e8 });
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
  let titleShown = false;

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
    // Vor jedem Bild: Spiegelbild der Szene im nassen Boden.
    reflect: (camera) => ground.reflect(renderer, room, camera, [screen, reflectedScreen]),
    update: (dt, camera, closeness) => {
      glare.value = 1 - closeness;
      sky.update(dt);
      if (titleShown) title.update(dt);
      lights.update(dt, camera);
      // Wer den Computer bedient, hat Ruhe: Passanten halten beim Heranfahren an.
      crowd.update(dt * (1 - closeness), camera);
      clock += dt;
      tomatoes.update(dt, camera, clock);
    },
    showTitle: () => (titleShown = true),
    screenArea: {
      width: size.x,
      height: size.y,
      position: screen.getWorldPosition(new THREE.Vector3()),
    },
  };
};
