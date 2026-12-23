import { defineConfig } from "vite";

export default defineConfig({
  server: { port: 5174, strictPort: true },
  build: {
    // Wie pavel-os: Syntax und CSS-Präfixe auch für ältere Browser.
    target: ["chrome80", "edge80", "firefox78", "safari14"],
    chunkSizeWarningLimit: 800,
  },
});
