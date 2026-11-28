// @vitest-environment jsdom
/**
 * The guard against a real Ask Claude store: a quiz question pinned by an "Ask Claude" button must not
 * outlive the moment it was pinned for. The stand-in server has a key: without one the app asks the handbook
 * straight away and no pin is left waiting.
 */
import { StrictMode, act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ChatContext } from "../../../shared/schema.ts";
import { askClaude, clearPinned, useChat } from "../../lib/chat.ts";
import { StalePinGuard } from "./StalePinGuard.tsx";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let pinned: ChatContext | null = null;
function Probe() {
  pinned = useChat().pinned?.context ?? null;
  return null;
}

let container: HTMLDivElement;
let root: Root;

/** Shows the guard as a session would (a question on screen) or as the results page would (`questionId` null). */
async function show(questionId: string | null, revealed: boolean) {
  await act(async () => {
    root.render(
      <StrictMode>
        <Probe />
        <StalePinGuard questionId={questionId} revealed={revealed} />
      </StrictMode>,
    );
  });
}

/** What an "Ask Claude" button on a quiz question does. */
async function pin(questionId: string, revealed: boolean) {
  await act(async () => {
    askClaude({ context: { kind: "quiz-question", questionId, revealed }, label: "Quiz question on RAG architecture", draft: "A draft" });
  });
}

beforeEach(async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn(
      async () =>
        new Response(JSON.stringify({ ok: true, claude: { configured: true, model: "claude-opus-5-5", effort: "medium" }, content: { sections: 16, questions: 0, diagrams: 0 } }), {
          headers: { "content-type": "application/json" },
        }),
    ),
  );
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  await act(async () => clearPinned());
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
});

describe("in a session", () => {
  it("keeps a pin that matches the question on screen", async () => {
    await show("module-04-q01", false);
    await pin("module-04-q01", false);
    expect(pinned).toEqual({ kind: "quiz-question", questionId: "module-04-q01", revealed: false });
  });

  it("drops a hint pin once the answer is shown, so the tutor may discuss it", async () => {
    await show("module-04-q01", false);
    await pin("module-04-q01", false);
    await show("module-04-q01", true);
    expect(pinned).toBeNull();
  });

  it("drops a pin when the quiz moves on to another question", async () => {
    await show("module-04-q01", true);
    await pin("module-04-q01", true);
    expect(pinned).not.toBeNull();
    await show("module-04-q02", false);
    expect(pinned).toBeNull();
  });

  it("drops a pin that says the answer is out when the same question is being retried", async () => {
    await pin("module-04-q01", true);
    await show("module-04-q01", false);
    expect(pinned).toBeNull();
  });
});

describe("on the results page", () => {
  it("drops a hint pin left over from the session", async () => {
    await pin("module-04-q03", false);
    await show(null, true);
    expect(pinned).toBeNull();
  });

  it("keeps the pin of a question being looked back at", async () => {
    await show(null, true);
    await pin("module-04-q03", true);
    expect(pinned).toEqual({ kind: "quiz-question", questionId: "module-04-q03", revealed: true });
  });
});

it("leaves a pin made elsewhere in the app alone", async () => {
  await act(async () => {
    askClaude({ context: { kind: "section", sectionId: "module-04" }, label: "Module 4", draft: "A draft" });
  });
  await show("module-04-q01", false);
  await show(null, true);
  expect(pinned).toEqual({ kind: "section", sectionId: "module-04" });
});
