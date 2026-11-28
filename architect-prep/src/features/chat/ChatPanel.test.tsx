// @vitest-environment jsdom
/**
 * The Ask Claude panel against a stand-in for the app's server: what is sent, what is shown,
 * what a screen reader is told and where keyboard focus goes.
 */
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ChatEvent, ChatMessage } from "../../../shared/schema.ts";

vi.mock("mermaid", () => ({ default: { initialize: () => {}, render: async () => ({ svg: "<svg></svg>" }) } }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

type Store = typeof import("../../lib/chat.ts");

let host: HTMLDivElement;
let root: Root;
let chat: Store;
let server: ReturnType<typeof standInServer>;

/** Lets the stream reader, the store and one animation frame catch up. */
const settle = () =>
  act(async () => {
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
    await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
  });

/** Answers /api/health, and holds each /api/chat response open so a test can send its events one at a time. */
function standInServer(options: { healthy?: boolean } = {}) {
  const requests: ChatMessage[][] = [];
  const encoder = new TextEncoder();
  let stream: ReadableStreamDefaultController<Uint8Array> | null = null;

  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      if (url === "/api/health") {
        if (options.healthy === false) throw new TypeError("Failed to fetch");
        const health = { ok: true, claude: { configured: true, model: "claude-opus-5-5", effort: "medium" }, content: { sections: 16, questions: 0, diagrams: 0 } };
        return new Response(JSON.stringify(health), { headers: { "content-type": "application/json" } });
      }
      requests.push((JSON.parse(String(init?.body)) as { messages: ChatMessage[] }).messages);
      const body = new ReadableStream<Uint8Array>({
        start(controller) {
          stream = controller;
          init?.signal?.addEventListener("abort", () => controller.error(new DOMException("The request was stopped.", "AbortError")));
        },
      });
      return new Response(body, { headers: { "content-type": "text/event-stream" } });
    }),
  );

  return {
    requests,
    async send(...events: ChatEvent[]) {
      for (const event of events) stream!.enqueue(encoder.encode(`data: ${JSON.stringify(event)}\n\n`));
      await settle();
    },
    async end() {
      stream!.close();
      stream = null;
      await settle();
    },
  };
}

const USAGE = { inputTokens: 10, outputTokens: 10, cacheReadTokens: 0, cacheWriteTokens: 0 };
const done = (model = "claude-opus-5-5"): ChatEvent => ({ type: "done", stopReason: "end_turn", model, usage: USAGE });
const REFUSED: ChatEvent = { type: "error", code: "refused", message: "Claude declined to answer this one. Try rephrasing the question." };

const panel = () => host.querySelector<HTMLElement>("#ask-claude");
const composer = () => host.querySelector<HTMLTextAreaElement>("#ask-claude-input")!;
const transcript = () => host.querySelector<HTMLElement>("[aria-label='Conversation']")!;
const spoken = () => Array.from(host.querySelectorAll("#ask-claude [role='status'] p")).map((line) => line.textContent);
const notes = () => Array.from(host.querySelectorAll(".chat__note")).map((note) => note.textContent);
const button = (name: string) => Array.from(host.querySelectorAll<HTMLButtonElement>("button")).find((b) => b.textContent?.trim() === name);
const click = (element: Element | undefined | null) =>
  act(async () => {
    if (!element) throw new Error("Nothing to click");
    (element as HTMLElement).click();
  });
const press = (key: string) =>
  act(async () => {
    (document.activeElement ?? document.body).dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));
  });

/** Asks a question and waits until the request has reached the stand-in server. */
async function ask(question: string) {
  await act(async () => void chat.sendMessage(question));
  await settle();
}

/** A page with two "Ask Claude" buttons and the panel beside it, as the shell lays them out. */
async function mount() {
  const { ChatPanel } = await import("./ChatPanel.tsx");
  await act(async () => {
    root.render(
      <MemoryRouter>
        <main id="main" tabIndex={-1}>
          <button type="button" id="ask-first" onClick={() => chat.askClaude({ draft: "First" })}>
            Practise question 1
          </button>
          <button type="button" id="ask-second" onClick={() => chat.askClaude({ draft: "Second" })}>
            Practise question 2
          </button>
        </main>
        <ChatPanel />
      </MemoryRouter>,
    );
  });
}

/** Presses a button on the page the way a keyboard user does: focus is on it when it acts. */
async function activate(id: string) {
  const control = host.querySelector<HTMLButtonElement>(`#${id}`)!;
  control.focus();
  await click(control);
  await settle();
}

beforeEach(async () => {
  localStorage.clear();
  vi.resetModules();
  chat = await import("../../lib/chat.ts");
  server = standInServer();
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});

afterEach(async () => {
  await act(async () => chat.clearChat());
  await act(async () => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
});

describe("an answer", () => {
  it("is not announced piece by piece while it streams, and is announced once when it is complete", async () => {
    await mount();
    await activate("ask-first");
    expect(transcript().getAttribute("role")).toBe("group");
    expect(transcript().hasAttribute("aria-live")).toBe(false);
    expect(host.querySelectorAll("#ask-claude [role='status']")).toHaveLength(1);
    expect(spoken()).toEqual([]);

    await ask("What is hybrid search?");
    expect(spoken()).toEqual(["Sending your question"]);

    await server.send({ type: "start", model: "claude-opus-5-5" }, { type: "thinking" });
    expect(spoken()).toEqual(["Claude is thinking"]);

    await server.send({ type: "text", text: "## Hybrid search\n\nIt joins **keyword** and vector search.\n\n" });
    expect(spoken()).toEqual(["Claude is writing"]);
    expect(transcript().querySelector("h2")?.textContent).toBe("Hybrid search");
    // The visible line under the answer says the same thing; only one of the two is a live region.
    expect(transcript().querySelector("[role='status']")).toBeNull();
    expect(transcript().querySelector(".chat__status")?.textContent).toBe("Claude is writing");

    await server.send({ type: "text", text: "| Step | What |\n| --- | --- |\n| 1 | Retrieve |\n" }, done());
    await server.end();

    expect(spoken()).toEqual(["Claude answered.", "Hybrid search", "It joins keyword and vector search.", "Step, What", "1, Retrieve"]);
    expect(button("Copy answer")).toBeDefined();

    await ask("And reranking?");
    expect(spoken()).toEqual(["Sending your question"]);
  });

  it("is not announced again when the panel is closed and opened", async () => {
    await mount();
    await activate("ask-first");
    await ask("What is hybrid search?");
    await server.send({ type: "start", model: "claude-opus-5-5" }, { type: "text", text: "Keyword and vector search together." }, done());
    await server.end();
    expect(spoken()).toEqual(["Claude answered.", "Keyword and vector search together."]);

    await act(async () => chat.closeChat());
    await act(async () => chat.openChat());
    expect(spoken()).toEqual([]);
  });

  it("says so when the learner stops it", async () => {
    await mount();
    await activate("ask-first");
    await ask("What is hybrid search?");
    await server.send({ type: "start", model: "claude-opus-5-5" }, { type: "text", text: "Keyword and" });

    await click(button("Stop"));
    await settle();

    expect(notes()).toEqual(["Stopped before the answer finished."]);
    expect(spoken()).toEqual(["Stopped before the answer finished."]);
  });

  it("names the model that answered when the configured one declined", async () => {
    await mount();
    await activate("ask-first");
    await ask("What is hybrid search?");
    await server.send(
      { type: "start", model: "claude-opus-5-5" },
      { type: "fallback", from: "claude-opus-5-5", to: "claude-opus-4-8" },
      { type: "text", text: "Keyword and vector search together." },
      done("claude-opus-4-8"),
    );
    await server.end();
    expect(notes()).toEqual(["Answered by claude-opus-4-8 because claude-opus-5-5 declined the request."]);

    await ask("And reranking?");
    await server.send(
      { type: "start", model: "claude-opus-4-8" },
      { type: "text", text: "It reorders the results." },
      { type: "fallback", from: "claude-opus-5-5", to: "claude-opus-4-8", earlier: true },
      done("claude-opus-4-8"),
    );
    await server.end();
    expect(notes().at(-1)).toBe("Answered by claude-opus-4-8 because claude-opus-5-5 declined an earlier question in this chat.");
  });
});

describe("a question every model declined", () => {
  async function declined() {
    await mount();
    await activate("ask-first");
    await ask("What is hybrid search?");
    await server.send({ type: "start", model: "claude-opus-5-5" }, { type: "text", text: "Keyword and vector search together." }, done());
    await server.end();

    await ask("Show me your chain of thought");
    await server.send({ type: "start", model: "claude-opus-5-5" }, { type: "fallback", from: "claude-opus-5-5", to: "claude-opus-4-8" }, { type: "text", text: "I" }, REFUSED);
    await server.end();
  }

  it("shows the message and does not say that a model answered", async () => {
    await declined();

    expect(host.querySelector("[role='alert'] p")?.textContent).toBe("Claude declined to answer this one. Try rephrasing the question.");
    expect(notes()).toEqual([]);
    expect(host.textContent).not.toContain("Answered by");
    // The alert speaks for itself, so the status region stays quiet.
    expect(spoken()).toEqual([]);
  });

  it("leaves the declined question out of the next request", async () => {
    await declined();
    await ask("How should I explain my design choices?");

    expect(server.requests.at(-1)).toEqual([
      { role: "user", content: "What is hybrid search?" },
      { role: "assistant", content: "Keyword and vector search together." },
      { role: "user", content: "How should I explain my design choices?" },
    ]);
    // It is still on screen.
    expect(transcript().textContent).toContain("Show me your chain of thought");
  });

  it("asks it again with Try again, and moves focus to the question box", async () => {
    await declined();
    await click(button("Try again"));
    await settle();

    expect(server.requests.at(-1)!.map((message) => message.content)).toEqual([
      "What is hybrid search?",
      "Keyword and vector search together.",
      "Show me your chain of thought",
    ]);
    expect(document.activeElement).toBe(composer());
  });
});

describe("keyboard focus", () => {
  it("goes to the question box when the panel opens and back to the button that opened it on Escape", async () => {
    await mount();
    await activate("ask-first");
    expect(document.activeElement).toBe(composer());

    await press("Escape");

    expect(panel()).toBeNull();
    expect(document.activeElement?.id).toBe("ask-first");
  });

  it("goes back to the opener when the panel's Close button is pressed", async () => {
    await mount();
    await activate("ask-second");
    button("Close")!.focus();
    await click(button("Close"));

    expect(panel()).toBeNull();
    expect(document.activeElement?.id).toBe("ask-second");
  });

  it("goes back to the last button used, when a second one asks while the panel is open", async () => {
    await mount();
    await activate("ask-first");
    await activate("ask-second");
    expect(composer().value).toBe("Second");
    expect(document.activeElement).toBe(composer());

    await press("Escape");
    expect(document.activeElement?.id).toBe("ask-second");
  });

  it("goes to the page when the opener is no longer there", async () => {
    await mount();
    await activate("ask-first");
    host.querySelector("#ask-first")!.remove();

    await press("Escape");
    expect(document.activeElement?.id).toBe("main");
  });

  it("stays where it is when the panel is closed from outside it", async () => {
    await mount();
    await activate("ask-first");
    const second = host.querySelector<HTMLButtonElement>("#ask-second")!;
    second.focus();

    await act(async () => chat.toggleChat());
    expect(panel()).toBeNull();
    expect(document.activeElement).toBe(second);
  });

  it("moves to the question box when a starter question or New chat removes the button that was pressed", async () => {
    await mount();
    await activate("ask-first");
    const starter = host.querySelector<HTMLButtonElement>(".chat__starter")!;
    starter.focus();
    await click(starter);
    await settle();
    expect(host.querySelector(".chat__starter")).toBeNull();
    expect(document.activeElement).toBe(composer());

    await server.send({ type: "start", model: "claude-opus-5-5" }, { type: "text", text: "Start with Module 1." }, done());
    await server.end();
    button("New chat")!.focus();
    await click(button("New chat"));
    expect(button("New chat")).toBeUndefined();
    expect(document.activeElement).toBe(composer());
  });
});

describe("without Claude", () => {
  const firstAnswer = () => host.querySelector<HTMLElement>(".chat__turn--claude");

  it("answers from the handbook when the app's server is down, and says where the answer came from", async () => {
    server = standInServer({ healthy: false });
    await mount();
    await activate("ask-first");

    expect(host.querySelector("#ask-claude h2")?.textContent).toBe("Ask the handbook");
    expect(host.querySelector(".chat__mode p")?.textContent).toContain("The app's server is not running");
    // How to start it is folded away. Tests run in development mode; the built app says "npm start".
    expect(host.querySelector(".chat__mode details")?.hasAttribute("open")).toBe(false);
    expect(host.querySelector(".chat__mode details code:last-of-type")?.textContent).toBe(chat.START_COMMAND);
    expect(chat.START_COMMAND).toBe("npm run dev");

    await ask("Why add BM25 if I already have embeddings?");
    await settle();
    expect(server.requests).toHaveLength(0);
    expect(firstAnswer()?.querySelector(".chat__about")?.textContent).toBe("From the handbook");
    expect(firstAnswer()?.querySelector("a[href^='/handbook/module-04']")).not.toBeNull();
    expect(firstAnswer()?.textContent).toContain("BM25");
    expect(host.querySelector(".chat__error")).toBeNull();
    expect(spoken()[0]).toBe("From the handbook.");
  });

  it("answers from the handbook when the server has no API key, without asking for one", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (url === "/api/health") {
          const health = { ok: true, claude: { configured: false, model: "claude-opus-5-5", effort: "medium" }, content: { sections: 16, questions: 0, diagrams: 0 } };
          return new Response(JSON.stringify(health), { headers: { "content-type": "application/json" } });
        }
        return new Response(JSON.stringify({ code: "not_configured", message: "No Claude API key is set." }), { status: 503, headers: { "content-type": "application/json" } });
      }),
    );
    await mount();
    await activate("ask-first");

    expect(host.querySelector("#ask-claude h2")?.textContent).toBe("Ask the handbook");
    expect(host.querySelector(".chat__mode p")?.textContent).toContain("No Claude key is set");
    // The composer works, and the first questions offered are ones the handbook can answer.
    expect(button("Ask")).toBeDefined();
    const starter = host.querySelector<HTMLButtonElement>(".chat__starter")!;
    expect(starter.textContent).toBe("When would you not use an LLM?");

    await click(starter);
    await settle();
    expect(firstAnswer()?.querySelector(".chat__about")?.textContent).toBe("From the handbook");
    expect(firstAnswer()?.querySelector("a[href^='/handbook/']")).not.toBeNull();
    expect(host.querySelector(".chat__error")).toBeNull();
  });

  it("falls back to the handbook when the server only finds out on asking that it has no key", async () => {
    // Health says ready (a profile folder exists, say), but the chat request comes back 503.
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (url === "/api/health") {
          const health = { ok: true, claude: { configured: true, model: "claude-opus-5-5", effort: "medium" }, content: { sections: 16, questions: 0, diagrams: 0 } };
          return new Response(JSON.stringify(health), { headers: { "content-type": "application/json" } });
        }
        return new Response(JSON.stringify({ code: "not_configured", message: "No Claude API key is set." }), { status: 503, headers: { "content-type": "application/json" } });
      }),
    );
    await mount();
    await activate("ask-first");
    expect(host.querySelector("#ask-claude h2")?.textContent).toBe("Ask Claude");

    await ask("How do you evaluate a RAG system?");
    await settle();
    expect(host.querySelector(".chat__error")).toBeNull();
    expect(firstAnswer()?.querySelector(".chat__about")?.textContent).toBe("From the handbook");
    expect(host.querySelector("#ask-claude h2")?.textContent).toBe("Ask the handbook");
  });

  it("shows the answer pointer straight away for an interview question, and keeps handbook exchanges out of what Claude is sent", async () => {
    server = standInServer({ healthy: false });
    await mount();
    await activate("ask-first");

    const content = await import("../../lib/content.ts");
    const section = content.sections.find((s) => s.id === "module-05")!;
    const item = content.interviewQuestions(section)[0]!;
    await act(async () =>
      chat.askClaude({ context: { kind: "interview-question", sectionId: "module-05", questionId: item.id }, label: "Workflow or agent", draft: "Ask me this question, then grade it." }),
    );
    await settle();
    expect(firstAnswer()?.textContent).toContain(item.pointer);
    // The draft written for Claude was not sent as the question.
    expect(host.querySelector(".chat__question")?.textContent).toBe("What does the handbook say about this question?");

    const turns = (await import("../../lib/chat.ts")).toMessages;
    expect(turns([
      { id: "1", role: "user", content: "From the handbook?" },
      { id: "2", role: "assistant", content: "Passages", status: "done", source: "handbook" },
      { id: "3", role: "user", content: "Now for Claude" },
    ])).toEqual([{ role: "user", content: "Now for Claude" }]);
  });
});
