// Die Erde aus Textzeichen: Das Terminal druckt sie, danach wird aus den Zeichen das Foto.
// Alles wird beim Laden fertig gezeichnet. Später bewegen sich nur noch ganze Ebenen.
const RAMP = ".,:;=+*oO#%@"; // von dunkel nach hell
const GROUPS = 5; // verschwinden nacheinander, das wirkt wie einzelne Zeichen
const SAMPLE = [640, 400];

const clamp = (v, low, high) => Math.min(high, Math.max(low, v));
const random = (x, y) => {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5;
  return s - Math.floor(s);
};

const createCanvas = (width, height) => {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return canvas;
};

/** Verkleinerte Kopie eines Intro-Bildes, aus der die Zeichen entstehen. */
export const createSample = (bitmap) => {
  const canvas = createCanvas(...SAMPLE);
  canvas.getContext("2d").drawImage(bitmap, 0, 0, ...SAMPLE);
  return canvas;
};

/** place rechnet eine Stelle im Sternenbild (je 0 bis 1) in Fensterpixel um. */
export const createPrint = (earth, stars, place) => {
  const size = clamp(innerHeight / 64, 8, 15);
  const step = size * 0.6;
  const columns = Math.ceil(innerWidth / step);
  const rows = Math.ceil(innerHeight / size);
  const density = Math.min(devicePixelRatio, 2);

  const element = document.createElement("div");
  element.className = "print";
  const groups = Array.from({ length: GROUPS }, () => {
    const canvas = createCanvas(innerWidth * density, innerHeight * density);
    const context = canvas.getContext("2d");
    context.scale(density, density);
    context.font = `${size}px ui-monospace, "SF Mono", Menlo, Consolas, monospace`;
    element.append(canvas);
    return { canvas, context };
  });
  const put = (column, row, sign, color) => {
    const { context } = groups[Math.floor(random(column, row) * GROUPS)];
    context.fillStyle = color;
    context.fillText(sign, column * step, (row + 0.8) * size);
  };

  // Die stehende Erde ist so hoch wie das Fenster, siehe wide in intro.js.
  const grid = createCanvas(columns, rows).getContext("2d");
  const width = (innerHeight * 1.6) / step;
  grid.drawImage(earth, (innerWidth / step - width) / 2, 0, width, innerHeight / size);
  const pixels = grid.getImageData(0, 0, columns, rows).data;
  const covered = (column, row) => pixels[(row * columns + column) * 4 + 3] > 76;
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      if (!covered(column, row)) continue;
      const [r, g, b] = pixels.subarray((row * columns + column) * 4);
      const light = clamp(((r * 0.3 + g * 0.59 + b * 0.11) / 255) * 1.25, 0, 0.999);
      const color = [r, g, b].map((v) => Math.min(255, Math.round(v * 1.25 + 45)));
      put(column, row, RAMP[Math.floor(light * RAMP.length)], `rgb(${color})`);
    }
  }

  // Zeichen stehen genau dort, wo gleich ein heller Stern leuchtet.
  const [w, h] = SAMPLE;
  const sky = stars.getContext("2d").getImageData(0, 0, w, h).data;
  for (let i = 0; i < w * h; i++) {
    if (sky[i * 4] < 120 || random(i, 3) > 0.35) continue;
    const [x, y] = place((i % w) / w, Math.floor(i / w) / h);
    const column = Math.floor(x / step);
    const row = Math.floor(y / size);
    if (column < 0 || row < 0 || column >= columns || row >= rows || covered(column, row)) continue;
    put(column, row, sky[i * 4] > 190 ? "*" : ".", "#c8c8c4");
  }
  return { element, groups: groups.map(({ canvas }) => canvas), size, height: rows * size };
};
