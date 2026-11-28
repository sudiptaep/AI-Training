// Runs the app against a stand-in for the Anthropic API, to check the chat path without a key.
// Starts: the stand-in (9911), the API server (8788) pointed at it, and Vite on $PORT (default 5180).
import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const app = path.resolve(here, "..", "architect-prep");
const webPort = process.env.PORT || "5180";
const children = [];
const run = (name, command, args, env, cwd) => {
  const child = spawn(command, args, { cwd, env: { ...process.env, ...env }, shell: true, stdio: ["ignore", "pipe", "pipe"] });
  const tag = (data) => String(data).split("\n").filter(Boolean).forEach((line) => console.log(`[${name}] ${line}`));
  child.stdout.on("data", tag);
  child.stderr.on("data", tag);
  child.on("exit", (code) => console.log(`[${name}] exited ${code}`));
  children.push(child);
};
run("stub", "node", [JSON.stringify(path.join(here, "stub-anthropic.mjs")), "9911"], {}, here);
run("api", "npx", ["tsx", "server/index.ts"], { API_PORT: "8788", ANTHROPIC_API_KEY: "stub-key", ANTHROPIC_BASE_URL: "http://127.0.0.1:9911" }, app);
run("web", "npx", ["vite", "--port", webPort, "--strictPort"], { API_PORT: "8788", PORT: webPort }, app);
const stop = () => children.forEach((c) => c.kill());
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
process.on("exit", stop);
