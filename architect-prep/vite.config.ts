/// <reference types="vitest/config" />
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv } from "vite";

export default defineConfig(({ mode }) => {
  // API_PORT may be set in .env; PORT (the web port) may be set by the environment that launches the dev server.
  const env = loadEnv(mode, process.cwd(), "");
  const apiPort = Number(env.API_PORT) || 8787;
  const webPort = Number(process.env.PORT) || 5173;
  return {
    plugins: [react(), tailwindcss()],
    // A second dev server (see .tools/preview-second.mjs one folder up) keeps its own dependency cache.
    ...(process.env.VITE_CACHE_DIR ? { cacheDir: process.env.VITE_CACHE_DIR } : {}),
    server: {
      port: webPort,
      strictPort: true,
      proxy: { "/api": { target: `http://127.0.0.1:${apiPort}`, changeOrigin: false } },
    },
    // Mermaid ships its ELK layout engine as a chunk of its own, 1,500.74 kB, which the browser fetches only on
    // demand. It is third-party code and already split out, so the limit sits just above it and the build does
    // not warn about it. The next largest chunk, the app itself with its content, is about 1,400 kB.
    build: { chunkSizeWarningLimit: 1600 },
    // The page tests walk a whole flow (a 45-minute round, a 33-question run) and take seconds when every core is busy.
    test: { testTimeout: 20000 },
  };
});
