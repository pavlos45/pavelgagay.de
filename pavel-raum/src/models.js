export const MODELS = ["desk", "computer", "city", "tomatoes", "people", "bags"];
export const modelUrl = (name) => `${import.meta.env.BASE_URL}models/${name}.glb`;

/** Lädt die Modelle in den Browser-Cache und meldet dabei jedes Stück. room.js verarbeitet sie. */
export const preloadModels = (onProgress) => {
  const total = MODELS.reduce((sum, name) => sum + __MODEL_BYTES__[name], 0);
  let received = 0;
  return Promise.all(
    MODELS.map(async (name) => {
      try {
        const reader = (await fetch(modelUrl(name))).body.getReader();
        for (let chunk; !(chunk = await reader.read()).done; ) {
          received += chunk.value.length;
          onProgress(Math.min(1, received / total));
        }
      } catch {
        // room.js meldet den Fehler
      }
    }),
  );
};
