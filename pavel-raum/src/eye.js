// Das Tab-Icon als Pixelauge. Reine Bildberechnung, läuft im Browser und in Node.
export const SIZE = 32;
export const MAX_X = 6;
export const MAX_Y = 3;

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const NONE = [0, 0, 0, 0];
const LINE = [15, 10, 18, 255];
const LID = [120, 20, 50, 255];
const WHITE = [240, 235, 225, 255];
const GLINT = [255, 255, 255, 255];
const PUPIL = [0, 0, 0, 255];
const RIM = [30, 60, 0, 255];
const IRIS_DARK = [90, 200, 20, 255];
const IRIS_LIGHT = [215, 255, 40, 255];

const pixel = (x, y, gazeX, gazeY, open) => {
  const dx = x - (SIZE - 1) / 2;
  const dy = y - (SIZE - 1) / 2;
  const height = 11.5 * (1 - (dx * dx) / 250);
  if (height <= 0 || Math.abs(dy) > height + 1.5) return NONE;
  if (Math.abs(dy) > height * open - 0.5)
    return Math.abs(dy) > height - 0.5 ? LINE : LID;

  const ix = dx - gazeX;
  const iy = dy - gazeY;
  if (Math.hypot(ix + 2.5, iy + 3) < 1.4) return GLINT;
  const radius = Math.hypot(ix, iy);
  if (radius >= 8) return WHITE;
  if (Math.abs(ix) < 1.8 * (1 - Math.abs(iy) / 8) + 0.5) return PUPIL;
  if (radius > 6.8) return RIM;
  const threshold = (BAYER[(y & 3) * 4 + (x & 3)] + 0.5) / 16;
  return radius / 8 > threshold ? IRIS_DARK : IRIS_LIGHT;
};

// gazeX/gazeY in Pixeln, open von 0 (zu) bis 1 (offen).
export const drawEye = (gazeX, gazeY, open) => {
  const data = new Uint8ClampedArray(SIZE * SIZE * 4);
  for (let y = 0; y < SIZE; y++)
    for (let x = 0; x < SIZE; x++)
      data.set(pixel(x, y, gazeX, gazeY, open), (y * SIZE + x) * 4);
  return data;
};
