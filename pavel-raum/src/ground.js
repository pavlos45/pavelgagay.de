import * as THREE from "three";
import { imageUrl } from "./images.js";

const REFLECTION_SCALE = 0.5; // Auflösung des Spiegelbilds gegenüber dem Bild

// Wie nass der Boden an einer Stelle ist: 0 trocken, ab etwa 0,53 steht Wasser.
const WETNESS = `
  float groundHash(vec2 p) {
    vec3 q = fract(p.xyx * 0.1031);
    q += dot(q, q.yzx + 33.33);
    return fract((q.x + q.y) * q.z);
  }
  float groundNoise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(groundHash(i), groundHash(i + vec2(1, 0)), f.x),
               mix(groundHash(i + vec2(0, 1)), groundHash(i + vec2(1, 1)), f.x), f.y);
  }
  float groundWetness(vec2 at) {
    return 0.55 * groundNoise(at * vec2(0.42, 0.60) + 3.7)
      + 0.30 * groundNoise(at * 1.25 + 9.1) + 0.15 * groundNoise(at * 3.9);
  }
  float groundWater(float wetness) { return smoothstep(0.50, 0.565, wetness); }`;

/** Schatten dunkeln Asphalt ab, aber kaum das Spiegelbild im Wasser. */
export const dryShade = (material) => {
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec2 vGround;")
      .replace("#include <project_vertex>", `#include <project_vertex>
        vec4 onGround = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          onGround = instanceMatrix * onGround;
        #endif
        vGround = (modelMatrix * onGround).xz;`);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>\nvarying vec2 vGround;${WETNESS}`)
      .replace("#include <map_fragment>", "diffuseColor.a *= 1.0 - 0.8 * groundWater(groundWetness(vGround));");
  };
  return material;
};

/**
 * Nasser Asphalt: am Tisch gescannt, in der Ferne grob wie die Stadt. Das Wasser spiegelt
 * die Szene wirklich, dazu wird sie einmal von unterhalb des Bodens aus gerendert.
 *
 * mesh: Boden aus city.glb, hidden: alles, was flach auf dem Boden liegt
 */
export const createGround = async (mesh, hidden) => {
  const loader = new THREE.TextureLoader();
  const load = async (name) => {
    const texture = await loader.loadAsync(await imageUrl(`textures/${name}`));
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.anisotropy = 8;
    return texture;
  };
  const [scan, relief] = await Promise.all(["asphalt_diff", "asphalt_nor"].map(load));
  scan.colorSpace = THREE.SRGBColorSpace;

  const target = new THREE.WebGLRenderTarget(4, 4, {
    type: THREE.HalfFloatType,
    generateMipmaps: true,
    minFilter: THREE.LinearMipmapLinearFilter,
  });
  const uniforms = {
    scan: { value: scan },
    relief: { value: relief },
    mirror: { value: target.texture },
    mirrorMatrix: { value: new THREE.Matrix4() },
    mirrorOn: { value: 0 },
  };

  const material = mesh.material;
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>
        uniform mat4 mirrorMatrix;
        varying vec4 vMirror;
        varying vec3 vGround;`)
      .replace("#include <project_vertex>", `#include <project_vertex>
        vGround = (modelMatrix * vec4(position, 1.0)).xyz;
        vMirror = mirrorMatrix * vec4(vGround, 1.0);`);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>
        uniform sampler2D scan, relief, mirror;
        uniform float mirrorOn;
        varying vec4 vMirror;
        varying vec3 vGround;
        ${WETNESS}`)
      .replace("#include <map_fragment>", `#include <map_fragment>
        vec2 at = vGround.xz;
        float far = length(at - vec2(0.0, 0.6));
        float wetness = groundWetness(at);
        float damp = smoothstep(0.24, 0.52, wetness);
        float water = groundWater(wetness);
        vec3 grit = texture2D(scan, at / 2.35).rgb;
        grit = mix(grit, vec3(dot(grit, vec3(0.33))), 0.75) * vec3(0.92, 0.97, 1.06) * 0.72;
        diffuseColor.rgb = mix(grit, diffuseColor.rgb, 0.18 + 0.72 * smoothstep(3.0, 13.0, far));
        diffuseColor.rgb *= mix(1.0, 0.42, damp) * mix(1.0, 0.55, water);`)
      .replace("#include <roughnessmap_fragment>", `
        float roughnessFactor = mix(mix(0.92, 0.42, damp), 0.05, water);`)
      .replace("#include <normal_fragment_maps>", `
        vec3 bump = texture2D(relief, at / 2.35).xyz * 2.0 - 1.0;
        bump.xy *= mix(1.0, 0.03, water) * (1.0 - 0.8 * smoothstep(2.0, 14.0, far));
        vec3 groundNormal = normalize(vec3(bump.x, bump.z, -bump.y));
        normal = normalize((viewMatrix * vec4(groundNormal, 0.0)).xyz);`)
      .replace("#include <lights_fragment_end>", `#include <lights_fragment_end>
        if (mirrorOn > 0.5) {
          vec2 uv = vMirror.xy / vMirror.w + groundNormal.xz * 0.045;
          float blur = mix(4.2, 0.0, water);
          float spread = mix(0.030, 0.0012, water);
          vec3 image = vec3(0.0);
          // Nasser Asphalt zieht Spiegelbilder in die Länge.
          for (int k = -3; k <= 3; k++) {
            image += textureLod(mirror, uv + vec2(0.0, float(k) * spread), blur).rgb;
          }
          float facing = saturate(dot(geometryViewDir, normal));
          float fresnel = 0.035 + 0.965 * pow(1.0 - facing, 4.0);
          reflectedLight.indirectSpecular = image / 7.0 * fresnel * mix(0.10, mix(0.42, 1.0, water), damp);
        }`);
  };
  material.needsUpdate = true;

  const eye = new THREE.PerspectiveCamera();
  const forward = new THREE.Vector3();
  const flip = (v) => v.set(v.x, -v.y, v.z);
  const size = new THREE.Vector2();
  const was = [];

  /** Rendert das Spiegelbild. swap: [Mesh, Material], das nur darin gilt. */
  const reflect = (renderer, scene, camera, [screen, stand]) => {
    renderer.getDrawingBufferSize(size).multiplyScalar(REFLECTION_SCALE).floor();
    if (target.width !== size.x || target.height !== size.y) target.setSize(size.x, size.y);

    flip(eye.position.setFromMatrixPosition(camera.matrixWorld));
    flip(forward.setFromMatrixColumn(camera.matrixWorld, 2)).negate();
    flip(eye.up.setFromMatrixColumn(camera.matrixWorld, 1));
    eye.lookAt(forward.add(eye.position));
    eye.updateMatrixWorld();
    eye.projectionMatrix.copy(camera.projectionMatrix);
    eye.projectionMatrixInverse.copy(camera.projectionMatrixInverse);
    uniforms.mirrorMatrix.value
      .set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1)
      .multiply(eye.projectionMatrix)
      .multiply(eye.matrixWorldInverse);

    const flat = [mesh, ...hidden];
    flat.forEach((o, i) => ((was[i] = o.visible), (o.visible = false)));
    const { material: real } = screen;
    screen.material = stand;
    renderer.setRenderTarget(target);
    renderer.clear();
    renderer.render(scene, eye);
    renderer.setRenderTarget(null);
    screen.material = real;
    flat.forEach((o, i) => (o.visible = was[i]));
    uniforms.mirrorOn.value = 1;
  };
  return { reflect };
};
