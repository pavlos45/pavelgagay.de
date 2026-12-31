import { readdirSync, statSync } from "node:fs";
import { defineConfig } from "vite";

// Größe der Modelle für den Ladebalken. Der Server komprimiert und nennt sie nicht.
const folder = new URL("./public/models/", import.meta.url);
const modelBytes = Object.fromEntries(
  readdirSync(folder).map((file) => [file.replace(".glb", ""), statSync(new URL(file, folder)).size]),
);

export default defineConfig({
  define: { __MODEL_BYTES__: JSON.stringify(modelBytes) },
  server: { port: 5174, strictPort: true },
  build: {
    // Wie pavel-os: Syntax und CSS-Präfixe auch für ältere Browser.
    target: ["chrome80", "edge80", "firefox78", "safari14"],
    chunkSizeWarningLimit: 800,
  },
});
