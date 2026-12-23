import * as THREE from "three";

/**
 * Legt ein HTML-Element perspektivisch genau auf eine Fläche der 3D-Szene.
 * Ersetzt den CSS3DRenderer: Safari zeichnet iframes in dessen verschachtelten
 * 3D-Ebenen (preserve-3d) verschoben. Eine einzige Matrix auf dem Element stimmt überall.
 */
export const createFlatScreen = (element, { position, width, height }, pixels) => {
  const layer = document.createElement("div");
  layer.style.overflow = "hidden";
  layer.append(element);
  Object.assign(element.style, {
    position: "absolute",
    left: 0,
    top: 0,
    width: `${pixels}px`,
    height: `${(pixels * height) / width}px`,
    transformOrigin: "0 0",
  });

  // Vom Pixel des Elements (y nach unten) zum Punkt in der Szene.
  const scale = width / pixels;
  const toWorld = new THREE.Matrix4()
    .makeTranslation(position.x - width / 2, position.y + height / 2, position.z)
    .scale(new THREE.Vector3(scale, -scale, 1));
  const toWindow = new THREE.Matrix4();
  const matrix = new THREE.Matrix4();

  return {
    layer,
    render: (camera) => {
      const w = innerWidth / 2;
      const h = innerHeight / 2;
      // Tiefe auf 0: Das Element liegt flach hinter dem Canvas.
      toWindow.set(w, 0, 0, w, 0, -h, 0, h, 0, 0, 0, 0, 0, 0, 0, 1);
      matrix
        .multiplyMatrices(toWindow, camera.projectionMatrix)
        .multiply(camera.matrixWorldInverse)
        .multiply(toWorld);
      const e = matrix.elements;
      e[10] = 1; // sonst nicht umkehrbar, dann wird das Element unsichtbar
      element.style.transform = `matrix3d(${e.map((v) => (Math.abs(v) < 1e-10 ? 0 : v)).join()})`;
    },
  };
};
