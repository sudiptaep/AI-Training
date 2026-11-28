// A stand-in for the Anthropic Messages API, for checking the app's streaming path without a key.
// Usage: node stub-anthropic.mjs [port]   (default 9911)
import http from "node:http";

const port = Number(process.argv[2] ?? 9911);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const ANSWER = `Hybrid search runs **two retrievers** over the same question and merges their results.

| Retriever | Good at | Weak at |
| --- | --- | --- |
| BM25 (keywords) | exact terms, product codes, names | paraphrases |
| Dense vectors | meaning | rare tokens and IDs |

The two ranked lists are fused with *Reciprocal Rank Fusion*, then a reranker keeps the top 3-8 (Module 4, hybrid search).

\`\`\`mermaid
flowchart LR
  q["Question"] --> bm25["BM25"]
  q --> dense["Dense vectors"]
  bm25 --> rrf["RRF fusion"]
  dense --> rrf
  rrf --> rerank["Reranker"]
  rerank --> ctx["Top 3-8 chunks"]
\`\`\`

Say it like this: "Hybrid search plus a reranker is my default before anything fancier."`;

http
  .createServer(async (req, res) => {
    let body = "";
    for await (const chunk of req) body += chunk;
    if (req.method !== "POST" || !req.url.startsWith("/v1/messages")) {
      res.writeHead(404, { "content-type": "application/json" });
      return res.end(JSON.stringify({ type: "error", error: { type: "not_found_error", message: "not found" } }));
    }
    const request = JSON.parse(body || "{}");
    const roles = (request.messages ?? []).map((m) => m.role).join(",");
    console.log(`[stub] model=${request.model} beta=${req.headers["anthropic-beta"] ?? "-"} fallbacks=${JSON.stringify(request.fallbacks)} roles=${roles} system_chars=${JSON.stringify(request.system ?? "").length}`);
    for (const m of request.messages ?? []) if (m.role === "system") console.log(`[stub] system note: ${JSON.stringify(m.content).slice(0, 400)}`);

    res.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-cache" });
    const send = (event, data) => res.write(`event: ${event}\ndata: ${JSON.stringify({ type: event, ...data })}\n\n`);
    const usage = { input_tokens: 42, output_tokens: 0, cache_creation_input_tokens: 0, cache_read_input_tokens: 21000 };
    send("message_start", { message: { id: "msg_stub", type: "message", role: "assistant", model: request.model, content: [], stop_reason: null, stop_sequence: null, usage } });
    send("content_block_start", { index: 0, content_block: { type: "thinking", thinking: "", signature: "" } });
    await sleep(900);
    send("content_block_delta", { index: 0, delta: { type: "signature_delta", signature: "stub" } });
    send("content_block_stop", { index: 0 });
    send("content_block_start", { index: 1, content_block: { type: "text", text: "" } });
    for (const piece of ANSWER.match(/[\s\S]{1,14}/g)) {
      if (res.destroyed) return;
      send("content_block_delta", { index: 1, delta: { type: "text_delta", text: piece } });
      await sleep(25);
    }
    send("content_block_stop", { index: 1 });
    send("message_delta", { delta: { stop_reason: "end_turn", stop_sequence: null }, usage: { output_tokens: 180 } });
    send("message_stop", {});
    res.end();
  })
  .listen(port, "127.0.0.1", () => console.log(`[stub] Anthropic stand-in on http://127.0.0.1:${port}`));
