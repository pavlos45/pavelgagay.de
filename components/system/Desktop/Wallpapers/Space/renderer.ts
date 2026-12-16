export type SpaceConfig = { speed: number };

export type SpaceRenderer = {
  destroy: () => void;
  resize: (width: number, height: number) => void;
  setTilt: (x: number, y: number) => void;
  setVisible: (visible: boolean) => void;
};

type AnyCanvas = HTMLCanvasElement | OffscreenCanvas;
type AnyContext = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

const NEAR_STARS = 520;
const FAR_STARS = 2600;
const BAND_STARS = 7000;
const NEBULA = [
  [40, 80, 170],
  [20, 120, 150],
  [140, 50, 110],
];
// Minimal reaction: the layers shift by a few pixels with the pointer
const STAR_SHIFT = 22;
const SMOOTHING = 2.5;
const SHOOTING_STAR_EVERY = 14; // seconds, on average

const makeCanvas = (width: number, height: number): AnyCanvas =>
  typeof OffscreenCanvas === "undefined"
    ? Object.assign(document.createElement("canvas"), { height, width })
    : new OffscreenCanvas(width, height);

const gauss = (): number =>
  (Math.random() + Math.random() + Math.random() - 1.5) / 1.5;

/** Static deep space: gradient, nebula clouds, a diagonal star band, far stars. */
const paintSpace = (width: number, height: number): AnyCanvas => {
  const space = makeCanvas(width, height);
  const ctx = space.getContext("2d") as AnyContext;
  const base = ctx.createLinearGradient(0, 0, width, height);

  base.addColorStop(0, "#02030a");
  base.addColorStop(0.55, "#060b1d");
  base.addColorStop(1, "#020208");
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, width, height);
  ctx.globalCompositeOperation = "lighter";

  for (let i = 0; i < 22; i++) {
    // Clouds cluster along the band from lower left to upper right
    const t = Math.random();
    const x = t * width + gauss() * width * 0.15;
    const y = (1 - t) * height * 0.9 + gauss() * height * 0.15;
    const r = (0.12 + Math.random() * 0.3) * Math.max(width, height);
    const [cr, cg, cb] = NEBULA[i % NEBULA.length];
    const cloud = ctx.createRadialGradient(x, y, 0, x, y, r);

    cloud.addColorStop(
      0,
      `rgba(${cr},${cg},${cb},${0.05 + Math.random() * 0.08})`
    );
    cloud.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = cloud;
    ctx.fillRect(0, 0, width, height);
  }

  const dot = Math.max(1, width / 1600);
  const star = (x: number, y: number, alpha: number, size: number): void => {
    ctx.globalAlpha = alpha;
    ctx.fillRect(x, y, size, size);
  };

  ctx.fillStyle = "#dfe8ff";
  for (let i = 0; i < BAND_STARS; i++) {
    const t = Math.random();
    star(
      t * width + gauss() * width * 0.06,
      (1 - t) * height * 0.9 + gauss() * height * 0.08,
      Math.random() * 0.4,
      dot
    );
  }
  for (let i = 0; i < FAR_STARS; i++) {
    star(
      Math.random() * width,
      Math.random() * height,
      Math.random() * 0.6,
      dot
    );
  }

  return space;
};

export const createSpaceRenderer = (
  canvas: AnyCanvas,
  config?: Partial<SpaceConfig>
): SpaceRenderer => {
  const ctx = canvas.getContext("2d", { alpha: false });

  if (!ctx) throw new Error("Space: getContext failed");

  const speed = config?.speed ?? 1;
  // Near stars: x, y in 0..1, depth 0..1, twinkle phase
  const stars = Float32Array.from({ length: NEAR_STARS * 4 }, (_, index) =>
    index % 4 === 3 ? Math.random() * Math.PI * 2 : Math.random()
  );
  let { height, width } = canvas;
  let space = paintSpace(width, height);
  let tiltX = 0;
  let tiltY = 0;
  let targetX = 0;
  let targetY = 0;
  let visible = true;
  let frame = 0;
  let last = 0;
  let time = 0;
  // Shooting star: start x, y, direction angle, age in seconds (< 0 = idle)
  let shooting = { age: -1, angle: 0, x: 0, y: 0 };

  const draw = (now: number): void => {
    const dt = Math.min(0.1, (now - last) / 1000 || 0);

    last = now;
    time += dt * speed;
    tiltX += (targetX - tiltX) * Math.min(1, dt * SMOOTHING);
    tiltY += (targetY - tiltY) * Math.min(1, dt * SMOOTHING);

    const shift = (STAR_SHIFT * width) / 1920;

    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = 1;
    // Drawn slightly oversized so the shifted layer never shows an edge
    ctx.drawImage(
      space,
      -shift - tiltX * shift * 0.3,
      -shift - tiltY * shift * 0.3,
      width + shift * 2,
      height + shift * 2
    );

    ctx.globalCompositeOperation = "lighter";
    ctx.fillStyle = "#eef3ff";
    for (let i = 0; i < NEAR_STARS; i++) {
      const o = i * 4;
      const depth = stars[o + 2];
      const size = Math.max(1, (0.6 + depth * 1.6) * (width / 1920) * 1.5);

      ctx.globalAlpha =
        (0.25 + depth * 0.6) *
        (0.75 + 0.25 * Math.sin(time * 1.3 + stars[o + 3]));
      ctx.fillRect(
        stars[o] * width - tiltX * shift * (0.5 + depth),
        stars[o + 1] * height - tiltY * shift * (0.5 + depth),
        size,
        size
      );
    }

    if (
      shooting.age < 0 &&
      speed >= 1 &&
      Math.random() < dt / SHOOTING_STAR_EVERY
    ) {
      shooting = {
        age: 0,
        angle: Math.PI * (0.15 + Math.random() * 0.2),
        x: Math.random() * width,
        y: Math.random() * height * 0.5,
      };
    }
    if (shooting.age >= 0) {
      shooting.age += dt;
      const life = shooting.age / 0.9;
      const travel = life * width * 0.35;
      const tail = width * 0.08;
      const dx = Math.cos(shooting.angle);
      const dy = Math.sin(shooting.angle);
      const headX = shooting.x + dx * travel;
      const headY = shooting.y + dy * travel;
      const trail = ctx.createLinearGradient(
        headX,
        headY,
        headX - dx * tail,
        headY - dy * tail
      );

      trail.addColorStop(0, "rgba(255,255,255,0.9)");
      trail.addColorStop(1, "rgba(255,255,255,0)");
      ctx.globalAlpha = Math.sin(Math.PI * Math.min(1, life));
      ctx.strokeStyle = trail;
      ctx.lineWidth = Math.max(1, width / 1200);
      ctx.beginPath();
      ctx.moveTo(headX, headY);
      ctx.lineTo(headX - dx * tail, headY - dy * tail);
      ctx.stroke();
      if (life >= 1) shooting.age = -1;
    }
  };

  const loop = (now: number): void => {
    // ~30 fps keeps the fan quiet; a wallpaper needs no more
    if (now - last >= 33 || !last) draw(now);
    if (visible) frame = requestAnimationFrame(loop);
  };

  frame = requestAnimationFrame(loop);

  return {
    destroy: () => {
      visible = false;
      cancelAnimationFrame(frame);
    },
    resize: (newWidth, newHeight) => {
      width = Math.floor(newWidth);
      height = Math.floor(newHeight);
      Object.assign(canvas, { height, width });
      space = paintSpace(width, height);
      if (!visible) draw(last);
    },
    setTilt: (x, y) => {
      targetX = x;
      targetY = y;
    },
    setVisible: (isVisible) => {
      if (isVisible === visible) return;
      visible = isVisible;
      cancelAnimationFrame(frame);
      if (visible) {
        last = 0;
        frame = requestAnimationFrame(loop);
      }
    },
  };
};
