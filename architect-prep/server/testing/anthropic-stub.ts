/**
 * A stand-in for the Anthropic Messages API, for the server tests.
 *
 * It listens on an ephemeral localhost port, answers POST /v1/messages with a server-sent-event stream in the
 * real wire format (or with an API error), and records the body and headers of every request it receives.
 * `useStubEnvironment` points the SDK at it. No test ever talks to the real API.
 */
import fs from "node:fs";
import http from "node:http";
import type { AddressInfo } from "node:net";
import os from "node:os";
import path from "node:path";

/* ------------------------------------------------------------------ */
/* What the stub records                                                */
/* ------------------------------------------------------------------ */

export type RecordedMessage = { role: string; content: string | { type: string; text?: string }[] };

/** The fields of a Messages request that the tests look at. Anything else the SDK sends is kept as-is. */
export type RecordedBody = {
  model?: string;
  max_tokens?: number;
  stream?: boolean;
  thinking?: { type: string };
  output_config?: { effort?: string };
  system?: { type: string; text: string; cache_control?: { type: string; ttl?: string } }[];
  cache_control?: { type: string; ttl?: string };
  messages: RecordedMessage[];
  fallbacks?: unknown;
  [key: string]: unknown;
};

export type RecordedRequest = {
  method: string;
  path: string;
  headers: http.IncomingHttpHeaders;
  body: RecordedBody;
  /** True once the client has closed the connection before the stub finished answering. */
  abandoned: boolean;
};

/* ------------------------------------------------------------------ */
/* What the stub answers                                                */
/* ------------------------------------------------------------------ */

/** One server-sent event. `type` is also the SSE event name, as on the real API. */
export type StreamEvent = { type: string; [key: string]: unknown };

export type StubReply =
  /**
   * HTTP 200 and the events. What happens after the last event: "end" (the default) closes the response normally,
   * "hold" leaves it open as a slow answer would, "drop" resets the connection as a network failure would.
   */
  | { kind: "stream"; events: StreamEvent[]; ending?: "end" | "hold" | "drop" }
  /** An API error response: `{ type: "error", error: { type, message } }` with the given status. */
  | { kind: "error"; status: number; errorType: string; message: string };

export type Responder = (request: RecordedRequest, index: number) => StubReply;

export type StubUsage = {
  input_tokens: number;
  output_tokens: number;
  cache_read_input_tokens: number;
  cache_creation_input_tokens: number;
};

export type StubBlock =
  | { type: "thinking" }
  | { type: "text"; deltas: string[] }
  | { type: "fallback"; from: string; to: string };

/**
 * One entry of `usage.iterations`: a model that ran on this turn. "fallback_message" is the entry of a fallback
 * model that served the response, which is how the API says so when the turn has no fallback block.
 */
export type StubIteration = { type: "message" | "fallback_message"; model: string };

const DEFAULT_USAGE: StubUsage = { input_tokens: 12, output_tokens: 34, cache_read_input_tokens: 5600, cache_creation_input_tokens: 0 };

/**
 * The events of one streamed message: message_start, then content_block_start / content_block_delta /
 * content_block_stop per block, then message_delta and message_stop.
 */
export function messageEvents(options: {
  blocks: StubBlock[];
  model?: string;
  stopReason?: "end_turn" | "max_tokens" | "refusal";
  usage?: Partial<StubUsage>;
  /** Sent as `usage.iterations` with the final counts. Left out of the usage when not given. */
  iterations?: StubIteration[];
}): StreamEvent[] {
  const model = options.model ?? "claude-opus-5-5";
  const stopReason = options.stopReason ?? "end_turn";
  const usage = { ...DEFAULT_USAGE, ...options.usage };

  const events: StreamEvent[] = [
    {
      type: "message_start",
      message: {
        id: "msg_stub_0001",
        type: "message",
        role: "assistant",
        model,
        content: [],
        stop_reason: null,
        stop_sequence: null,
        stop_details: null,
        container: null,
        context_management: null,
        // As on the real API: input counts are known at the start, the output count arrives with message_delta.
        usage: {
          input_tokens: usage.input_tokens,
          cache_creation_input_tokens: usage.cache_creation_input_tokens,
          cache_read_input_tokens: usage.cache_read_input_tokens,
          output_tokens: 1,
          service_tier: "standard",
        },
      },
    },
    { type: "ping" },
  ];

  options.blocks.forEach((block, index) => {
    if (block.type === "thinking") {
      // Thinking display is "omitted" by default on current models: the block streams with empty text and a signature.
      events.push(
        { type: "content_block_start", index, content_block: { type: "thinking", thinking: "", signature: "" } },
        { type: "content_block_delta", index, delta: { type: "signature_delta", signature: "c3R1Yi1zaWduYXR1cmU=" } },
        { type: "content_block_stop", index },
      );
    } else if (block.type === "fallback") {
      events.push(
        {
          type: "content_block_start",
          index,
          content_block: {
            type: "fallback",
            from: { model: block.from },
            to: { model: block.to },
            trigger: { type: "refusal", category: null },
          },
        },
        { type: "content_block_stop", index },
      );
    } else {
      events.push({ type: "content_block_start", index, content_block: { type: "text", text: "", citations: null } });
      for (const text of block.deltas) events.push({ type: "content_block_delta", index, delta: { type: "text_delta", text } });
      events.push({ type: "content_block_stop", index });
    }
  });

  events.push(
    {
      type: "message_delta",
      delta: {
        stop_reason: stopReason,
        stop_sequence: null,
        stop_details: stopReason === "refusal" ? { type: "refusal", category: null, explanation: null } : null,
        container: null,
      },
      usage: {
        input_tokens: usage.input_tokens,
        cache_creation_input_tokens: usage.cache_creation_input_tokens,
        cache_read_input_tokens: usage.cache_read_input_tokens,
        output_tokens: usage.output_tokens,
        ...(options.iterations ? { iterations: options.iterations.map((iteration) => ({ ...iteration, ...usage, cache_creation: null })) } : {}),
      },
      context_management: null,
    },
    { type: "message_stop" },
  );
  return events;
}

/** A plain answer: optional thinking block, then one text block. */
export function textReply(deltas: string[], options: { thinking?: boolean; usage?: Partial<StubUsage>; model?: string } = {}): StubReply {
  const blocks: StubBlock[] = options.thinking ? [{ type: "thinking" }, { type: "text", deltas }] : [{ type: "text", deltas }];
  return { kind: "stream", events: messageEvents({ blocks, usage: options.usage, model: options.model }) };
}

/** The events of a one-block answer up to and including its first text delta. */
function openingEvents(firstText: string): StreamEvent[] {
  const events = messageEvents({ blocks: [{ type: "text", deltas: [firstText] }] });
  return events.slice(0, events.findIndex((event) => event.type === "content_block_delta") + 1);
}

/**
 * A stream that sends its first text delta and nothing after it. By default the response then stays open, as a slow
 * answer would; pass "drop" to reset the connection, or "end" to close it cleanly without finishing the message.
 */
export function interruptedReply(firstText: string, ending: "hold" | "drop" | "end" = "hold"): StubReply {
  return { kind: "stream", events: openingEvents(firstText), ending };
}

/** A stream that starts normally and then carries an `error` event, as the API sends when it fails mid-answer. */
export function midStreamErrorReply(firstText: string, errorType: string, message: string): StubReply {
  return { kind: "stream", events: [...openingEvents(firstText), { type: "error", error: { type: errorType, message } }] };
}

export function errorReply(status: number, errorType: string, message: string): StubReply {
  return { kind: "error", status, errorType, message };
}

/* ------------------------------------------------------------------ */
/* The server                                                           */
/* ------------------------------------------------------------------ */

export type AnthropicStub = {
  /** Base URL to give the SDK, e.g. http://127.0.0.1:53124 */
  url: string;
  /** Every request received since the last reset, oldest first. */
  requests: RecordedRequest[];
  /** Sets the answer for the requests that follow: one reply for all of them, or a function of the request. */
  reply(reply: StubReply | Responder): void;
  /** Forgets the recorded requests and goes back to the default answer. */
  reset(): void;
  close(): Promise<void>;
};

const DEFAULT_REPLY: StubReply = textReply(["Stub answer."]);

export async function startAnthropicStub(): Promise<AnthropicStub> {
  const requests: RecordedRequest[] = [];
  let responder: Responder = () => DEFAULT_REPLY;
  let served = 0;

  const server = http.createServer((req, res) => {
    const chunks: Buffer[] = [];
    req.on("data", (chunk: Buffer) => chunks.push(chunk));
    req.on("end", () => {
      const requestId = `req_stub_${String(++served).padStart(4, "0")}`;
      const url = new URL(req.url ?? "/", "http://stub");

      if (req.method !== "POST" || url.pathname !== "/v1/messages") {
        res.writeHead(404, { "content-type": "application/json", "request-id": requestId });
        res.end(JSON.stringify({ type: "error", error: { type: "not_found_error", message: `The stub has no route ${req.method} ${url.pathname}` }, request_id: requestId }));
        return;
      }

      const record: RecordedRequest = {
        method: req.method,
        path: req.url ?? "",
        headers: req.headers,
        body: JSON.parse(Buffer.concat(chunks).toString("utf8")) as RecordedBody,
        abandoned: false,
      };
      requests.push(record);
      res.on("close", () => {
        if (!res.writableEnded) record.abandoned = true;
      });

      const reply = responder(record, requests.length - 1);
      if (reply.kind === "error") {
        res.writeHead(reply.status, {
          "content-type": "application/json",
          "request-id": requestId,
          // The SDK would otherwise retry 429 and 5xx twice with backoff. The API sends this header when a retry
          // cannot help; here it keeps the tests fast and leaves the SDK's retry setting as it is in production.
          "x-should-retry": "false",
        });
        res.end(JSON.stringify({ type: "error", error: { type: reply.errorType, message: reply.message }, request_id: requestId }));
        return;
      }

      res.writeHead(200, { "content-type": "text/event-stream; charset=utf-8", "cache-control": "no-cache", "request-id": requestId });
      for (const event of reply.events) res.write(`event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`);
      if (reply.ending === "drop") setTimeout(() => res.destroy(), 20);
      else if (reply.ending !== "hold") res.end();
    });
  });

  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address() as AddressInfo;

  return {
    url: `http://127.0.0.1:${port}`,
    requests,
    reply(reply) {
      responder = typeof reply === "function" ? reply : () => reply;
    },
    reset() {
      requests.length = 0;
      responder = () => DEFAULT_REPLY;
    },
    close() {
      return new Promise<void>((resolve) => {
        server.close(() => resolve());
        server.closeAllConnections();
      });
    },
  };
}

/* ------------------------------------------------------------------ */
/* Environment                                                          */
/* ------------------------------------------------------------------ */

/** Every variable that decides where the SDK sends requests, which credentials it uses, or how the tutor is set up. */
const MANAGED_VARIABLES = [
  "ANTHROPIC_BASE_URL",
  "ANTHROPIC_API_KEY",
  "ANTHROPIC_AUTH_TOKEN",
  "ANTHROPIC_PROFILE",
  "ANTHROPIC_CONFIG_DIR",
  "ANTHROPIC_FEDERATION_RULE_ID",
  "ANTHROPIC_ORGANIZATION_ID",
  "ANTHROPIC_IDENTITY_TOKEN",
  "ANTHROPIC_IDENTITY_TOKEN_FILE",
  "TUTOR_MODEL",
  "TUTOR_EFFORT",
  "TUTOR_MAX_TOKENS",
  "TUTOR_REFUSAL_FALLBACK",
  "TUTOR_CACHE_TTL",
] as const;

export const STUB_API_KEY = "stub-key-not-a-real-credential";

/**
 * Points the SDK at the stub with a dummy key, hides any real credentials or profile on this machine, and clears
 * the TUTOR_* settings so the defaults apply. Call it before the module under test creates its client.
 * Returns a function that puts the environment back.
 */
export function useStubEnvironment(stubUrl: string): () => void {
  const saved = new Map<string, string | undefined>(MANAGED_VARIABLES.map((name) => [name, process.env[name]]));
  const emptyConfigDir = fs.mkdtempSync(path.join(os.tmpdir(), "architect-prep-test-"));

  for (const name of MANAGED_VARIABLES) delete process.env[name];
  process.env.ANTHROPIC_BASE_URL = stubUrl;
  process.env.ANTHROPIC_API_KEY = STUB_API_KEY;
  process.env.ANTHROPIC_CONFIG_DIR = path.join(emptyConfigDir, "no-profile-here");

  return () => {
    for (const [name, value] of saved) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
    fs.rmSync(emptyConfigDir, { recursive: true, force: true });
  };
}
