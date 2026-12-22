/* eslint-disable no-param-reassign -- Particles move every frame, copies would only make garbage */
import { type Colors } from "components/apps/Tippdrache/catalog";
import {
  GLYPH_ADVANCE,
  glyphPixels,
  textWidth,
} from "components/apps/Tippdrache/glyphs";
import {
  drawText,
  RUNNER_CENTER,
  type View,
} from "components/apps/Tippdrache/scene";

type Particle = {
  age: number;
  color: keyof Colors;
  life: number;
  size: number;
  // Where it ends, or how fast it flies
  toX?: number;
  toY?: number;
  velocityX: number;
  velocityY: number;
  x: number;
  y: number;
};

type Popup = {
  age: number;
  color: keyof Colors;
  text: string;
  x: number;
  y: number;
};

export type Effects = {
  particles: Particle[];
  popups: Popup[];
};

const GRAVITY = 160;
const POPUP_SECONDS = 1;

const between = (min: number, max: number): number =>
  min + Math.random() * (max - min);

export const createEffects = (): Effects => ({ particles: [], popups: [] });

export const addPopup = (
  { popups }: Effects,
  text: string,
  y: number,
  color: keyof Colors
): void => {
  popups.push({
    age: 0,
    color,
    text,
    x: RUNNER_CENTER - textWidth(text) / 2,
    y,
  });
};

export const addDust = (
  { particles }: Effects,
  { ground }: View,
  count: number
): void => {
  for (let index = 0; index < count; index += 1) {
    particles.push({
      age: 0,
      color: "soft",
      life: between(0.25, 0.5),
      size: Math.random() > 0.6 ? 2 : 1,
      velocityX: between(-70, -10),
      velocityY: between(-40, -8),
      x: RUNNER_CENTER + between(-8, 6),
      y: ground - 1,
    });
  }
};

export const addCrash = ({ particles }: Effects, { ground }: View): void => {
  for (let index = 0; index < 26; index += 1) {
    particles.push({
      age: 0,
      color: index % 3 === 0 ? "ink" : "hero",
      life: between(0.4, 0.9),
      size: Math.random() > 0.5 ? 2 : 1,
      velocityX: between(-60, 70),
      velocityY: between(-110, -20),
      x: RUNNER_CENTER + 12,
      y: ground - 12,
    });
  }
};

// The dragon swallows the pixels of a word that is done
export const addWordBurst = (
  { particles }: Effects,
  view: View,
  word: string,
  top: number,
  size: number
): void => {
  const left = Math.round((view.width - textWidth(word, size)) / 2);

  [...word].forEach((letter, index) =>
    glyphPixels(letter).forEach(([x, y]) =>
      particles.push({
        age: -index * 0.018 - Math.random() * 0.06,
        color: "accent",
        life: between(0.3, 0.42),
        size,
        toX: RUNNER_CENTER + 14,
        toY: view.ground - 18,
        velocityX: 0,
        velocityY: 0,
        x: left + (index * GLYPH_ADVANCE + x) * size,
        y: top + y * size,
      })
    )
  );
};

export const stepEffects = (effects: Effects, seconds: number): void => {
  effects.particles = effects.particles.filter((particle) => {
    particle.age += seconds;

    if (particle.toX === undefined) {
      particle.velocityY += GRAVITY * seconds;
      particle.x += particle.velocityX * seconds;
      particle.y += particle.velocityY * seconds;
    }

    return particle.age < particle.life;
  });
  effects.popups = effects.popups.filter((popup) => {
    popup.age += seconds;

    return popup.age < POPUP_SECONDS;
  });
};

export const drawEffects = (
  { particles, popups }: Effects,
  view: View,
  colors: Colors
): void => {
  const { context, scale } = view;

  particles.forEach(({ age, color, life, size, toX, toY, x, y }) => {
    const progress = Math.max(age, 0) / life;
    const pull = progress ** 2.4;
    const currentX = toX === undefined ? x : x + (toX - x) * pull;
    const currentY = toY === undefined ? y : y + (toY - y) * pull;
    const currentSize = progress > 0.75 ? Math.max(size - 1, 1) : size;

    context.fillStyle = colors[color];
    context.fillRect(
      Math.round(currentX * scale) / scale,
      Math.round(currentY * scale) / scale,
      currentSize,
      currentSize
    );
  });
  popups.forEach(({ age, color, text, x, y }) => {
    // Blinks away at the end
    if (age < POPUP_SECONDS * 0.7 || Math.floor(age * 20) % 2 === 0) {
      drawText(view, text, x, y - 14 * (1 - (1 - age) ** 3), colors[color]);
    }
  });
};
