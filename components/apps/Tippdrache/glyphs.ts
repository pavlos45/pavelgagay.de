export const GLYPH_HEIGHT = 7;
const GLYPH_WIDTH = 5;
export const GLYPH_ADVANCE = GLYPH_WIDTH + 1;

// One hex pair per row, the lowest five bits are the pixels
const GLYPHS: Record<string, string> = {
  "-": "0000000e000000",
  ",": "00000000060408",
  ":": "00060600060600",
  "!": "04040404040004",
  "?": "0e110102040004",
  ".": "00000000000606",
  "·": "00000006060000",
  "/": "00010204081000",
  "%": "18190204081303",
  "+": "0004041f040400",
  "×": "00110a040a1100",
  "0": "0e11131519110e",
  "1": "040c040404040e",
  "2": "0e11010204081f",
  "3": "1f02040201110e",
  "4": "02060a121f0202",
  "5": "1f101e0101110e",
  "6": "0608101e11110e",
  "7": "1f010204080808",
  "8": "0e11110e11110e",
  "9": "0e11110f01020c",
  A: "0e11111f111111",
  Ä: "110e11111f1111",
  B: "1e11111e11111e",
  C: "0e11101010110e",
  D: "1e11111111111e",
  E: "1f10101e10101f",
  F: "1f10101e101010",
  G: "0e11101711110e",
  H: "1111111f111111",
  I: "0e04040404040e",
  J: "0702020202120c",
  K: "11121418141211",
  L: "1010101010101f",
  M: "111b1515111111",
  N: "11111915131111",
  O: "0e11111111110e",
  Ö: "110e111111110e",
  P: "1e11111e101010",
  Q: "0e11111115120d",
  R: "1e11111e141211",
  S: "0f10100e01011e",
  T: "1f040404040404",
  U: "1111111111110e",
  Ü: "0a00111111110e",
  V: "11111111110a04",
  W: "1111111515150a",
  X: "11110a040a1111",
  Y: "11110a04040404",
  Z: "1f01020408101f",
};

export type Pixel = readonly [x: number, y: number];

const cache = new Map<string, Pixel[]>();

export const glyphPixels = (character: string): Pixel[] => {
  const key = character.toUpperCase();
  const cached = cache.get(key);

  if (cached) return cached;

  const pixels: Pixel[] = [];
  const rows = GLYPHS[key] ?? "";

  for (let y = 0; y < rows.length / 2; y += 1) {
    const row = Number.parseInt(rows.slice(y * 2, y * 2 + 2), 16);

    for (let x = 0; x < GLYPH_WIDTH; x += 1) {
      if (Math.floor(row / 2 ** (GLYPH_WIDTH - 1 - x)) % 2 === 1) {
        pixels.push([x, y]);
      }
    }
  }

  cache.set(key, pixels);

  return pixels;
};

export const textWidth = (text: string, size = 1): number =>
  Math.max(text.length * GLYPH_ADVANCE - 1, 0) * size;
