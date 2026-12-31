export const MODELS = ["desk", "computer", "city", "tomatoes", "people", "bags"];
export const modelUrl = (name) => `${import.meta.env.BASE_URL}models/${name}.glb`;

/** Lädt die Modelle schon während des Aufstiegs in den Browser-Cache, ohne sie zu verarbeiten. */
export const preloadModels = () => {
  for (const name of MODELS) {
    fetch(modelUrl(name)).then((r) => r.blob()).catch(() => {}); // room.js meldet den Fehler
  }
};
