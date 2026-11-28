/**
 * Architect Prep API: the entry point. Loads .env, creates the app (server/app.ts) and listens on localhost.
 *
 * `npm run dev` runs this next to Vite. `npm start` (after `npm run build`) also serves the built app.
 */
import path from "node:path";
import dotenv from "dotenv";
import type { Express } from "express";
import { createApp } from "./app.ts";
import { hasCredentials, settings } from "./claude.ts";
import { appRoot, getContent } from "./content.ts";

dotenv.config({ path: path.join(appRoot, ".env"), quiet: true });

const PORT = Number(process.env.API_PORT) || 8787;
const HOST = "127.0.0.1";
const production = process.argv.includes("--prod");

let app: Express;
try {
  app = createApp({ production });
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
}

app.listen(PORT, HOST, (error?: Error) => {
  // Express calls this when the server could not start too (a taken port, for one), with the error as its argument.
  if (error) {
    const taken = "code" in error && error.code === "EADDRINUSE";
    console.error(
      taken
        ? `Port ${PORT} is already in use, so the API server did not start. Stop the other process, or set API_PORT in .env to a free port.`
        : `The API server could not start: ${error.message}`,
    );
    process.exit(1);
  }
  const content = getContent();
  const config = settings();
  console.log(`Architect Prep API on http://${HOST}:${PORT}`);
  console.log(`  content: ${content.sections.length} sections, ${content.questions.size} quiz questions, ${content.diagrams.length} diagrams`);
  console.log(
    hasCredentials()
      ? `  Claude: ${config.model}, effort ${config.effort}, refusal fallback ${config.refusalFallback ? "on" : "off"}`
      : "  Claude: no API key, so the Ask panel answers from the handbook. A key is optional: add ANTHROPIC_API_KEY to .env to have Claude answer.",
  );
  // The SDK honours ANTHROPIC_BASE_URL, and a shell can set it without the owner noticing. Say so when it points elsewhere.
  const baseUrl = process.env.ANTHROPIC_BASE_URL?.trim();
  if (baseUrl) {
    let host = baseUrl;
    try {
      host = new URL(baseUrl).host;
    } catch {
      /* not a URL: shown as written */
    }
    if (host !== "api.anthropic.com") console.log(`  Claude requests go to ${host} (ANTHROPIC_BASE_URL), not to api.anthropic.com.`);
  }
  if (production) console.log(`  app: http://localhost:${PORT}`);
});
