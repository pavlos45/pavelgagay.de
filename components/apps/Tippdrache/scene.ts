/* eslint-disable no-param-reassign -- Canvas contexts are set up by assignment */
import {
  type Colors,
  type Skin,
  type SpritePalette,
  type Theme,
} from "components/apps/Tippdrache/catalog";
import {
  GLYPH_ADVANCE,
  glyphPixels,
  textWidth,
} from "components/apps/Tippdrache/glyphs";
import {
  CLOUD,
  DRAGON_DEAD_EYE,
  FLAMES,
  LEGS,
  MOON,
  OBSTACLES,
  RUNNER_HEIGHT,
  RUNNER_WIDTH,
  type Sprite,
  type SpriteLayer,
  WINGS,
} from "components/apps/Tippdrache/sprites";

// Everything is measured in pixels of the pixel art
export type View = {
  context: CanvasRenderingContext2D;
  ground: number;
  height: number;
  scale: number;
  width: number;
};

export type Look = {
  skin: Skin;
  theme: Theme;
};

export type RunnerPose = {
  dead?: boolean;
  flame?: boolean;
  height?: number;
  // Way it ran, which moves the legs
  scroll: number;
  seconds: number;
};

const RUNNER_X = 22;
export const RUNNER_CENTER = RUNNER_X + RUNNER_WIDTH / 2;

// Below the word, which has to stay easy to read
const CLOUD_TOP = 70;
const GROUND_HEIGHT = 22;
const MIN_VIEW_HEIGHT = 130;
const MIN_VIEW_WIDTH = 200;
// Keeps the runner above the keyboard of a phone
const MAX_GROUND = 150;
const MOUTH_Y = 5;
const STEP_LENGTH = 9;

const OBSTACLE_PALETTE: SpritePalette = { "#": "ink", "+": "soft" };

// Always the same number between 0 and 1 for the same seed
const noise = (seed: number): number => {
  const value = Math.sin(seed * 127.1 + 11.7) * 43_758.5453;

  return value - Math.floor(value);
};

export const createView = (canvas: HTMLCanvasElement): undefined | View => {
  const context = canvas.getContext("2d");

  if (!context) return undefined;

  const scale = Math.max(
    1,
    Math.floor(
      Math.min(canvas.width / MIN_VIEW_WIDTH, canvas.height / MIN_VIEW_HEIGHT)
    )
  );
  const height = canvas.height / scale;

  context.setTransform(scale, 0, 0, scale, 0, 0);

  return {
    context,
    ground: Math.round(Math.min(height - GROUND_HEIGHT, MAX_GROUND)),
    height,
    scale,
    width: canvas.width / scale,
  };
};

// Whole device pixels stay sharp and still scroll smoothly
const snap = ({ scale }: View, value: number): number =>
  Math.round(value * scale) / scale;

const drawSprite = (
  view: View,
  sprite: Sprite,
  x: number,
  y: number,
  colors: Colors,
  palette: SpritePalette
): void => {
  const { context } = view;
  const left = snap(view, x);
  const top = snap(view, y);

  sprite.forEach((row, rowIndex) => {
    for (let start = 0; start < row.length;) {
      let end = start + 1;

      while (row[end] === row[start]) end += 1;

      const color = palette[row[start]];

      if (color) {
        context.fillStyle = colors[color];
        context.fillRect(left + start, top + rowIndex, end - start, 1);
      }

      start = end;
    }
  });
};

export const drawText = (
  view: View,
  text: string,
  x: number,
  y: number,
  color: string,
  size = 1
): void => {
  const { context } = view;
  const left = snap(view, x);
  const top = snap(view, y);

  context.fillStyle = color;
  [...text].forEach((character, index) =>
    glyphPixels(character).forEach(([pixelX, pixelY]) =>
      context.fillRect(
        left + (index * GLYPH_ADVANCE + pixelX) * size,
        top + pixelY * size,
        size,
        size
      )
    )
  );
};

export const drawCenteredText = (
  view: View,
  text: string,
  y: number,
  color: string,
  size = 1
): void =>
  drawText(
    view,
    text,
    Math.round((view.width - textWidth(text, size)) / 2),
    y,
    color,
    size
  );

const drawSky = (view: View, { sky }: Theme): void => {
  const { context, ground, width } = view;
  const band = ground / sky.length;

  sky.forEach((color, index) => {
    const top = Math.round(index * band);
    const bottom = Math.round((index + 1) * band);

    context.fillStyle = color;
    context.fillRect(0, top, width, bottom - top);

    // Dithers into the next band
    if (index + 1 < sky.length) {
      context.fillStyle = sky[index + 1];
      for (let x = 0; x < width; x += 2) {
        context.fillRect(x, bottom - 1, 1, 1);
        if (x % 4 === 0) context.fillRect(x + 1, bottom - 3, 1, 1);
      }
    }
  });
};

const drawStars = (view: View, { soft }: Colors, seconds: number): void => {
  const { context, ground, width } = view;

  context.fillStyle = soft;
  for (let index = 0; index < width / 9; index += 1) {
    if (Math.sin(seconds * (1 + noise(index)) + index * 5) > -0.6) {
      context.fillRect(
        Math.floor(noise(index + 0.3) * width),
        Math.floor(noise(index + 0.6) * ground * 0.7),
        1,
        1
      );
    }
  }
};

// Slices get thicker towards the horizon, like on old sci-fi covers
const drawSun = (view: View, color: string): void => {
  const { context, ground, width } = view;
  const radius = 26;
  const centerX = Math.round(width * 0.72);
  const centerY = ground - 16;

  context.fillStyle = color;
  for (let y = -radius; y < ground - centerY; y += 1) {
    const isGap = y > -8 && (y + 8) % 6 < 1 + (y + 8) / 9;

    if (!isGap) {
      const half = Math.round(Math.sqrt(radius ** 2 - y ** 2));

      context.fillRect(centerX - half, centerY + y, half * 2, 1);
    }
  }
};

const drawHills = (view: View, { hill }: Colors, scroll: number): void => {
  const { context, ground, width } = view;
  const offset = scroll * 0.25;
  const first = Math.floor(offset / 2);

  context.fillStyle = hill;
  for (let column = first; column * 2 - offset < width; column += 1) {
    const height = Math.round(
      14 + Math.sin(column * 0.045) * 8 + Math.sin(column * 0.13 + 2) * 4
    );

    context.fillRect(
      snap(view, column * 2 - offset),
      ground - height,
      2,
      height
    );
  }
};

const drawClouds = (view: View, colors: Colors, scroll: number): void => {
  const spacing = 95;
  const offset = scroll * 0.12;
  const palette: SpritePalette = { "#": "soft" };

  for (
    let index = Math.floor(offset / spacing) - 1;
    index * spacing - offset < view.width;
    index += 1
  ) {
    drawSprite(
      view,
      CLOUD,
      index * spacing + noise(index) * 60 - offset,
      CLOUD_TOP + noise(index + 0.5) * Math.max(view.ground - 104, 0),
      colors,
      palette
    );
  }
};

const drawGround = (
  view: View,
  { ground: color, ink, soft }: Colors,
  scroll: number
): void => {
  const { context, ground, height, width } = view;
  const cell = 11;

  context.fillStyle = color;
  context.fillRect(0, ground, width, height - ground);
  context.fillStyle = ink;
  context.fillRect(0, ground, width, 1);

  for (
    let index = Math.floor(scroll / cell);
    index * cell - scroll < width;
    index += 1
  ) {
    const x = snap(view, index * cell - scroll);
    const kind = noise(index);

    context.fillStyle = soft;
    context.fillRect(
      x + noise(index + 0.2) * 6,
      ground + 3 + Math.floor(noise(index + 0.4) * 7),
      1 + Math.floor(noise(index + 0.7) * 4),
      1
    );

    // A bump in the line
    if (kind > 0.93) {
      context.fillStyle = color;
      context.fillRect(x, ground, 6, 1);
      context.fillStyle = ink;
      context.fillRect(x, ground - 1, 1, 1);
      context.fillRect(x + 1, ground - 2, 4, 1);
      context.fillRect(x + 5, ground - 1, 1, 1);
    }
  }
};

export const drawWorld = (
  view: View,
  theme: Theme,
  scroll: number,
  seconds: number
): void => {
  const { backdrop, colors } = theme;

  drawSky(view, theme);

  if (backdrop === "moon") {
    drawStars(view, colors, seconds);
    drawSprite(view, MOON, view.width * 0.78, 24, colors, { "#": "dim" });
  } else if (backdrop === "sun") {
    drawStars(view, colors, seconds);
    drawSun(view, colors.glow);
  }

  drawClouds(view, colors, scroll);
  drawHills(view, colors, scroll);
  drawGround(view, colors, scroll);
};

export const drawScanlines = ({ context, height, width }: View): void => {
  context.fillStyle = "rgba(0, 0, 0, 0.22)";
  for (let y = 0; y < height; y += 2) context.fillRect(0, y, width, 1);
};

export const drawObstacle = (
  view: View,
  { colors }: Theme,
  kind: number,
  center: number
): void => {
  const sprite = OBSTACLES[kind];

  drawSprite(
    view,
    sprite,
    center - sprite[0].length / 2,
    view.ground + 1 - sprite.length,
    colors,
    OBSTACLE_PALETTE
  );
};

export const runnerTop = ({ ground }: View, height = 0): number =>
  ground + 1 - RUNNER_HEIGHT - height;

export const drawRunner = (
  view: View,
  { skin, theme: { colors } }: Look,
  { dead, flame, height = 0, scroll, seconds }: RunnerPose,
  x = RUNNER_X
): void => {
  const { body, extras, eye, hasWings, palette } = skin;
  const isFlying = height > 0;
  const stepIndex = Math.floor(scroll / STEP_LENGTH) % 2;
  // The body sinks a little with every other step
  const top = runnerTop(view, height) + (isFlying || dead ? 0 : stepIndex);
  const drawLayer = ({ rows, x: layerX, y }: SpriteLayer): void =>
    drawSprite(view, rows, x + layerX, top + y, colors, palette);

  drawSprite(
    view,
    LEGS[isFlying ? 2 : stepIndex],
    x,
    runnerTop(view, height) + RUNNER_HEIGHT - LEGS[0].length,
    colors,
    palette
  );
  drawLayer({ rows: body, x: 0, y: 0 });

  if (hasWings) {
    drawLayer(WINGS[isFlying ? 1 + (Math.floor(seconds * 9) % 2) : 0]);
  }

  if (eye) {
    const [eyeX, eyeY] = eye;

    if (dead) {
      drawSprite(view, DRAGON_DEAD_EYE, x + eyeX - 1, top + eyeY - 1, colors, {
        o: "panel",
      });
    } else if (seconds % 3.4 < 0.12) {
      view.context.fillStyle = colors[palette["#"]];
      view.context.fillRect(snap(view, x + eyeX), snap(view, top + eyeY), 1, 1);
    }
  }

  if (extras) drawLayer(extras[Math.floor(seconds * 7) % extras.length]);

  if (flame) {
    drawSprite(
      view,
      FLAMES[Math.floor(seconds * 14) % FLAMES.length],
      x + RUNNER_WIDTH + 1,
      top + MOUTH_Y - 2,
      colors,
      { "*": "glow" }
    );
  }
};

// Faster than the wind
export const drawSpeedLines = (
  view: View,
  { soft }: Colors,
  scroll: number
): void => {
  const { context, ground, width } = view;

  context.fillStyle = soft;
  for (let index = 0; index < 9; index += 1) {
    const length = 14 + noise(index) * 26;
    const span = width + length;
    const way = scroll * (1.3 + noise(index + 0.5)) + noise(index + 0.8) * span;

    context.fillRect(
      snap(view, width - (way % span)),
      Math.floor(ground * 0.45 + noise(index + 0.2) * ground * 0.5),
      length,
      1
    );
  }
};
