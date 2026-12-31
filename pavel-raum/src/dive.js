import * as THREE from "three";

const HEIGHT = 95; // Meter über der Straße
export const TIME = 1.5; // Sekunden

/** Sturz von oben an den Platz, den die Kamerafahrt vorgibt. */
export const createDive = () => {
  const down = new THREE.Quaternion().setFromAxisAngle(
    new THREE.Vector3(1, 0, 0),
    -Math.PI / 2,
  );
  let time = 0;
  return {
    /** Ersetzt die Haltung der Kamera. Liefert true, sobald sie angekommen ist. */
    update: (dt, camera) => {
      time = Math.min(TIME, time + dt);
      const t = time / TIME;
      const fall = THREE.MathUtils.lerp(t * t * (3 - 2 * t), 1 - (1 - t) ** 3, 0.45);
      const tilt = THREE.MathUtils.smootherstep(t, 0.25, 1);
      const { x, y, z } = camera.position;
      // Höhe logarithmisch: gleichmäßiger Zoom statt Aufprall.
      camera.position.set(x, HEIGHT * (y / HEIGHT) ** fall, z - 3.2 * (1 - tilt));
      camera.quaternion.slerpQuaternions(down, camera.quaternion.clone(), tilt);
      camera.updateMatrixWorld();
      return t === 1;
    },
  };
};
