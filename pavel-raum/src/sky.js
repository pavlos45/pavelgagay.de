import * as THREE from "three";

// Himmel zur goldenen Stunde. Die Sonne steht links hinter dem Betrachter, vor ihm liegt
// das tiefe Blau mit rosafarbenem Band und angestrahlten Wolken.
export const createSky = (sun) => {
  const time = { value: 0 };
  const mesh = new THREE.Mesh(
    new THREE.SphereGeometry(350, 32, 20),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: { sun: { value: sun.clone().normalize() }, time },
      vertexShader: `
        varying vec3 dir;
        void main() {
          dir = position;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: `
        uniform vec3 sun;
        uniform float time;
        varying vec3 dir;

        float hash(vec2 p) {
          vec3 q = fract(p.xyx * 0.1031);
          q += dot(q, q.yzx + 33.33);
          return fract((q.x + q.y) * q.z);
        }
        float noise(vec2 p) {
          vec2 i = floor(p), f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x),
                     mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
        }
        float fbm(vec2 p) {
          float sum = 0.0, k = 0.5;
          for (int i = 0; i < 5; i++) {
            sum += k * noise(p);
            p = mat2(1.6, 1.2, -1.2, 1.6) * p;
            k *= 0.5;
          }
          return sum;
        }

        void main() {
          vec3 d = normalize(dir);
          float h = max(d.y, 0.0);
          float toSun = 0.5 + 0.5 * dot(normalize(d.xz), normalize(sun.xz));
          vec3 low = mix(vec3(1.15, 0.50, 0.28), vec3(1.0, 0.68, 0.30), toSun);
          vec3 mid = mix(vec3(0.62, 0.42, 0.55), vec3(0.95, 0.70, 0.48), toSun);
          vec3 high = mix(vec3(0.02, 0.20, 0.42), vec3(0.10, 0.34, 0.56), toSun);
          vec3 color = mix(low, mid, smoothstep(0.0, 0.17, h));
          color = mix(color, high, smoothstep(0.08, 0.42, h));

          // Wolkenbänder: Unterseite glüht, Oberseite liegt im Blau.
          vec2 plane = d.xz / (h + 0.12);
          vec2 drift = vec2(time * 0.006, 0.0);
          vec2 p = plane * vec2(0.55, 1.15) + drift;
          float cloud = fbm(p + 0.6 * fbm(p * 1.7));
          float lit = cloud - fbm(p + 0.6 * fbm(p * 1.7) - normalize(sun.xz) * 0.22);
          float cover = smoothstep(0.57, 0.80, cloud) * smoothstep(0.015, 0.12, h);
          vec3 shade = mix(vec3(0.50, 0.30, 0.38), vec3(0.18, 0.25, 0.40), smoothstep(0.05, 0.5, h));
          vec3 glow = mix(vec3(1.25, 0.62, 0.34), vec3(1.35, 0.86, 0.55), toSun);
          color = mix(color, mix(shade, glow, smoothstep(-0.10, 0.13, lit)), cover * 0.88);

          float s = max(dot(d, sun), 0.0);
          color += vec3(1.0, 0.62, 0.28) * (0.55 * pow(s, 10.0) + 7.0 * pow(s, 900.0));
          gl_FragColor = vec4(color, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }),
  );
  return { mesh, update: (dt) => (time.value += dt) };
};
