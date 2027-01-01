// AVIF ist bei gleicher Qualität deutlich kleiner als WebP. Ältere Browser (Safari vor 16.4,
// Chrome vor 85, Firefox vor 93) bekommen weiter WebP. Beide Fassungen erzeugt tools/images.mjs.
const PROBE = "AAAAHGZ0eXBhdmlmAAAAAG1pZjFhdmlmbWlhZgAAAXBtZXRhAAAAAAAAACFoZGxyAAAAAAAAAABwaWN0AAAAAAAAAAAAAAAAAAAAADRpbG9jAAAAAERAAAIAAQAAAAABlAABAAAAAAAAAB0AAgAAAAABsQABAAAAAAAAABAAAAA4aWluZgAAAAAAAgAAABVpbmZlAgAAAAABAABhdjAxAAAAABVpbmZlAgAAAAACAABhdjAxAAAAAA5waXRtAAAAAAABAAAAr2lwcnAAAACKaXBjbwAAAAxhdjFDgSACAAAAABRpc3BlAAAAAAAAAAEAAAABAAAAEHBpeGkAAAAAAwgICAAAAAxhdjFDgQAcAAAAAA5waXhpAAAAAAEIAAAAOGF1eEMAAAAAdXJuOm1wZWc6bXBlZ0I6Y2ljcDpzeXN0ZW1zOmF1eGlsaWFyeTphbHBoYQAAAAAdaXBtYQAAAAAAAAACAAEDgQIDAAIEhAIFhgAAABppcmVmAAAAAAAAAA5hdXhsAAIAAQABAAAANW1kYXQSAAoHOAAGkBDQaTIQGUJjBMAANAAAkEDJHGFClhIACgQYAAYVMgYYAAABQA8=";

// onload statt decode(): decode() wartet in Hintergrund-Tabs, bis der Tab sichtbar wird.
const hasAvif = new Promise((resolve) => {
  const image = new Image();
  image.onload = () => resolve(image.width === 1);
  image.onerror = () => resolve(false);
  image.src = `data:image/avif;base64,${PROBE}`;
});

/** Adresse eines Bildes aus public, path ohne Endung: "intro/earth" */
export const imageUrl = async (path) =>
  `${import.meta.env.BASE_URL}${path}.${(await hasAvif) ? "avif" : "webp"}`;
