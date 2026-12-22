import * as THREE from "three";

// Kritisch gedämpfte Feder: läuft weich an, schwingt nicht über und behält ihre
// Geschwindigkeit, wenn sich das Ziel mitten in der Bewegung ändert.
export class Spring {
  constructor(size) {
    this.value = new Float64Array(size);
    this.velocity = new Float64Array(size);
  }

  step(goal, time, dt) {
    const omega = 2 / time;
    const decay = Math.exp(-omega * dt);
    for (let i = 0; i < goal.length; i++) {
      const offset = this.value[i] - goal[i];
      const push = (this.velocity[i] + omega * offset) * dt;
      this.value[i] = goal[i] + (offset + push) * decay;
      this.velocity[i] = (this.velocity[i] - omega * push) * decay;
    }
  }

  snap(goal) {
    this.value.set(goal);
    this.velocity.fill(0);
  }
}

const TRAVEL_TIME = 0.62; // Sekunden, Fahrt zwischen den Ansichten
const LOOK_TIME = 0.34; // Sekunden, Nachziehen hinter dem Cursor

/**
 * views: Name -> () => ({ position, target, look, shift, drift })
 *   look:  [x, y] so weit wandert der Blickpunkt mit dem Cursor (Meter)
 *   shift: [x, y] so weit wandert die Kamera selbst mit
 *   drift: Stärke der ruhigen Eigenbewegung
 */
export const createCameraRig = (camera, views, reducedMotion) => {
  // Position, Blickpunkt, look, shift, drift werden gemeinsam überblendet.
  const travel = new Spring(11);
  const look = new Spring(2);
  const pointer = [0, 0];
  const target = new THREE.Vector3();
  let goal;
  let clock = 0;

  const setView = (name) => {
    const v = views[name]();
    goal = [...v.position, ...v.target, ...v.look, ...v.shift, v.drift];
    if (reducedMotion) goal.fill(0, 6);
  };

  const place = () => {
    const [px, py, pz, tx, ty, tz, lx, ly, sx, sy, drift] = travel.value;
    const [x, y] = look.value;
    camera.position.set(
      px + x * sx + Math.sin(clock * 0.31) * 0.09 * drift,
      py + y * sy + Math.sin(clock * 0.43 + 1) * 0.035 * drift,
      pz,
    );
    target.set(tx + x * lx, ty + y * ly, tz);
    camera.lookAt(target);
    camera.updateMatrixWorld();
  };

  return {
    setView,
    point: (x, y) => {
      pointer[0] = x;
      pointer[1] = y;
    },
    snap: () => {
      travel.snap(goal);
      place();
    },
    update: (dt) => {
      clock += dt;
      if (reducedMotion) travel.snap(goal);
      else travel.step(goal, TRAVEL_TIME, dt);
      look.step(pointer, LOOK_TIME, dt);
      place();
    },
    // Wie weit die Fahrt noch vom Ziel entfernt ist (Meter).
    distance: () => {
      let max = 0;
      for (let i = 0; i < 6; i++) {
        max = Math.max(max, Math.abs(travel.value[i] - goal[i]));
      }
      return max;
    },
  };
};
