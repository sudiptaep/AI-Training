/**
 * Architect Prep API, as an Express app that is not yet listening.
 *
 *   GET  /api/health   is Claude configured, and how much content is loaded
 *   POST /api/chat     one tutor turn, streamed as server-sent events (see ChatEvent in shared/schema.ts)
 *
 * server/index.ts loads .env, creates the app and listens. The tests create their own apps.
 */
import fs from "node:fs";
import path from "node:path";
import express, { type Express, type NextFunction, type Request, type Response } from "express";
import { ChatRequestSchema, type ChatEvent, type HealthResponse } from "../shared/schema.ts";
import { hasCredentials, settings, streamReply, toChatError } from "./claude.ts";
import { appRoot, getContent } from "./content.ts";

/** Guardrails for a single-user local app: bounded request size, request rate and concurrency. */
export const LIMITS = {
  bodyBytes: 256 * 1024,
  conversationChars: 150_000,
  requestsPerMinute: 20,
  concurrentStreams: 2,
};

const LOCAL_HOST = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/;

/**
 * Builds the app. Each app keeps its own rate-limit state.
 * With `production`, it also serves the built front end from dist/ and throws when there is no build.
 * `distDir` names another folder to serve the build from; the tests use it.
 */
export function createApp(options: { production: boolean; distDir?: string }): Express {
  const app = express();
  app.disable("x-powered-by");

  /* ---- Only this machine's browser may use the server ---- */

  // Every route, the built app included. A page on another site can point its own host name at this port (DNS
  // rebinding) and would then read whatever is served here as its own: the API, and the handbook text in the bundle.
  app.use((req: Request, res: Response, next: NextFunction) => {
    const host = req.headers.host ?? "";
    if (!LOCAL_HOST.test(host)) return void res.status(403).json({ code: "invalid_request", message: "Requests must be addressed to localhost." });
    next();
  });

  app.use("/api", (req: Request, res: Response, next: NextFunction) => {
    // A page on another site could otherwise POST to this port and spend the API key. Reject anything that comes
    // from another origin.
    const origin = req.headers.origin;
    if (origin) {
      let originHost = "";
      try {
        originHost = new URL(origin).host;
      } catch {
        /* malformed origin falls through to the rejection below */
      }
      if (!LOCAL_HOST.test(originHost)) return void res.status(403).json({ code: "invalid_request", message: "Cross-origin requests are not allowed." });
    }
    if (req.method === "POST" && !req.is("application/json"))
      return void res.status(415).json({ code: "invalid_request", message: "Send JSON with Content-Type: application/json." });
    next();
  });

  app.use("/api", express.json({ limit: LIMITS.bodyBytes }));

  /* ---- Health ---- */

  app.get("/api/health", (_req, res) => {
    const content = getContent();
    const config = settings();
    const body: HealthResponse = {
      ok: true,
      claude: { configured: hasCredentials(), model: config.model, effort: config.effort },
      content: { sections: content.sections.length, questions: content.questions.size, diagrams: content.diagrams.length },
    };
    res.json(body);
  });

  /* ---- Chat ---- */

  const recentRequests: number[] = [];
  let activeStreams = 0;

  app.post("/api/chat", async (req: Request, res: Response) => {
    const parsed = ChatRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      return void res.status(400).json({ code: "invalid_request", message: `Invalid request: ${issue?.path.join(".")} ${issue?.message}` });
    }
    const { messages } = parsed.data;
    if (messages[0]?.role !== "user" || messages[messages.length - 1]?.role !== "user")
      return void res.status(400).json({ code: "invalid_request", message: "A conversation starts and ends with a user message." });
    const size = messages.reduce((total, m) => total + m.content.length, 0);
    if (size > LIMITS.conversationChars)
      return void res.status(413).json({ code: "invalid_request", message: "This conversation is too long. Start a new chat to continue." });

    if (!hasCredentials())
      return void res.status(503).json({
        code: "not_configured",
        message: "No Claude API key is set, so the app answers from the handbook. To have Claude answer, add ANTHROPIC_API_KEY to .env and restart the server.",
      });

    const now = Date.now();
    while (recentRequests.length > 0 && now - recentRequests[0]! > 60_000) recentRequests.shift();
    if (recentRequests.length >= LIMITS.requestsPerMinute)
      return void res.status(429).json({ code: "rate_limited", message: "Too many questions in the last minute. Wait a moment, then try again." });
    if (activeStreams >= LIMITS.concurrentStreams)
      return void res.status(429).json({ code: "rate_limited", message: "Claude is still answering another question. Wait for it to finish, or stop it." });
    recentRequests.push(now);

    res.writeHead(200, {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    });

    const controller = new AbortController();
    let finished = false;
    res.on("close", () => {
      if (!finished) controller.abort();
    });
    const emit = (event: ChatEvent) => {
      if (!res.writableEnded) res.write(`data: ${JSON.stringify(event)}\n\n`);
    };

    activeStreams++;
    try {
      await streamReply(messages, getContent(), emit, controller.signal);
    } catch (error) {
      if (!controller.signal.aborted) {
        const mapped = toChatError(error);
        console.error(`[chat] ${mapped.code}: ${error instanceof Error ? error.message : String(error)}`);
        emit({ type: "error", ...mapped });
      }
    } finally {
      activeStreams--;
      finished = true;
      res.end();
    }
  });

  app.use("/api", (_req, res) => {
    res.status(404).json({ code: "invalid_request", message: "Unknown API route." });
  });

  /* ---- Built app (npm start) ---- */

  if (options.production) {
    const dist = options.distDir ?? path.join(appRoot, "dist");
    if (!fs.existsSync(path.join(dist, "index.html"))) throw new Error("No build found. Run `npm run build` first.");
    app.use(express.static(dist, { index: false, maxAge: "1h" }));
    app.use((req, res, next) => {
      if (req.method !== "GET") return next();
      // With `root`, only the name is checked for dot-files. Given one absolute path, a dot-folder anywhere above
      // the project (~/.local/src, say) would turn every page into a 404.
      res.sendFile("index.html", { root: dist });
    });
  }

  app.use((error: unknown, _req: Request, res: Response, _next: NextFunction) => {
    const status = typeof (error as { status?: unknown })?.status === "number" ? (error as { status: number }).status : 500;
    const message =
      status === 413
        ? "The request is too large."
        : status === 400
          ? "The request body is not valid JSON."
          : status < 500
            ? "The request could not be read. Send JSON encoded as UTF-8."
            : "The app's server hit an error. Check the server log.";
    if (status >= 500) console.error(error);
    if (res.headersSent) return void res.end();
    res.status(status).json({ code: status >= 500 ? "server" : "invalid_request", message });
  });

  return app;
}
