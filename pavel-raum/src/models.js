export const MODELS = ["desk", "computer", "city", "tomatoes", "people", "bags"];
const modelUrl = (name) => `${import.meta.env.BASE_URL}models/${name}.glb`;

const preloaded = {};

/** Lädt die Modelle und meldet dabei jedes Stück. room.js holt sie mit takeModel ab. */
export const preloadModels = (onProgress) => {
  const total = MODELS.reduce((sum, name) => sum + __MODEL_BYTES__[name], 0);
  let received = 0;
  return Promise.all(
    MODELS.map(async (name) => {
      try {
        const response = await fetch(modelUrl(name));
        if (!response.ok) return;
        const reader = response.body.getReader();
        const chunks = [];
        for (let chunk; !(chunk = await reader.read()).done; ) {
          chunks.push(chunk.value);
          received += chunk.value.length;
          onProgress(Math.min(1, received / total));
        }
        preloaded[name] = await new Blob(chunks).arrayBuffer();
      } catch {
        // takeModel versucht es noch einmal und meldet den Fehler
      }
    }),
  );
};

/** Inhalt eines Modells. Direkt weitergereicht: Auf den Browser-Cache ist kein Verlass, sonst lädt alles doppelt. */
export const takeModel = async (name) => {
  const data = preloaded[name];
  delete preloaded[name];
  if (data) return data;
  const response = await fetch(modelUrl(name));
  if (!response.ok) throw new Error(`${response.status} ${response.url}`);
  return response.arrayBuffer();
};
