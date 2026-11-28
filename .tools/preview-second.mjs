// A second Vite dev server for checking the app from this session while the owner's own `npm run dev` is running.
// It uses its own dependency cache and port, and proxies /api to the API server that is already up (8787).
import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const app = path.resolve(here, "..", "architect-prep");
const port = process.env.PORT || "5181";
const child = spawn("npx", ["vite", "--port", port, "--strictPort", "--bypass-lock"], {
  cwd: app,
  env: { ...process.env, PORT: port, VITE_CACHE_DIR: "node_modules/.vite-preview" },
  shell: true,
  stdio: "inherit",
});
const stop = () => child.kill();
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
process.on("exit", stop);
child.on("exit", (code) => process.exit(code ?? 0));
