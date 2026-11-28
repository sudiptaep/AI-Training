/**
 * The Ask Claude conversation: one store for the whole app.
 *
 * Pages use three things from here:
 *   useScreenContext(context, label)   tell the tutor what is on screen (attached to the next question)
 *   askClaude({ draft, context, label, send })   open the panel from an "Ask Claude" button
 *   useChat()                          read the state (the panel does this)
 *
 * Claude is optional. With no API key, or with the app's server not running, questions are answered from the
 * handbook itself (src/lib/handbookSearch.ts) and nothing leaves the browser.
 */
import { useEffect, useSyncExternalStore } from "react";
import type { ChatContext, ChatErrorCode, ChatEvent, ChatMessage, HealthResponse } from "../../shared/schema.ts";

export type ChatTurn = {
  id: string;
  role: "user" | "assistant";
  content: string;
  /** User turns: what was on screen when the question was asked. */
  context?: ChatContext;
  contextLabel?: string;
  /** Assistant turns. */
  status?: "streaming" | "done" | "stopped" | "error";
  error?: { code: ChatErrorCode; message: string };
  model?: string;
  /**
   * Set when another model answered in place of the configured one. With `earlier`, the configured model
   * declined an earlier question of this chat, not this one, and the API has kept the chat on the other model since.
   */
  fallback?: { from: string; to: string; earlier?: boolean };
  /** The answer hit the length limit. */
  truncated?: boolean;
  /** Set when the answer is the handbook's own passages, found in the browser, and not Claude's words. */
  source?: "handbook";
};

export type AttachedContext = { context: ChatContext; label: string };

export type ChatState = {
  open: boolean;
  turns: ChatTurn[];
  phase: "idle" | "connecting" | "thinking" | "writing";
  draft: string;
  /** What the current page says is on screen. */
  screen: AttachedContext | null;
  /** Set by an "Ask Claude about this" button; wins over `screen` for the next question, then clears. */
  pinned: AttachedContext | null;
  /** The learner can detach the on-screen context for a general question. */
  attachScreen: boolean;
  health: { status: "unknown" | "ready" | "not-configured" | "offline"; model?: string };
  /** Bumped whenever something asks for the composer to take focus. */
  focusRequest: number;
};

const STORAGE_KEY = "architect-prep:chat:v1";
/** The most messages one request carries. */
const MAX_HISTORY = 40;
/** When the history passes MAX_HISTORY it is cut back by this many messages at once, not one exchange at a time. */
const HISTORY_STEP = 20;
/** Characters of conversation sent with a question; the server's own limit is 150,000. */
const HISTORY_CHARS = 140_000;
const PANEL_ID = "ask-claude";

/** How the app's server is started: the dev command while developing, `npm start` for the built app. */
export const START_COMMAND = import.meta.env.DEV ? "npm run dev" : "npm start";

function restore(): Pick<ChatState, "turns" | "open"> {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null") as { turns?: ChatTurn[]; open?: boolean } | null;
    const turns = (saved?.turns ?? []).map((turn) => (turn.status === "streaming" ? { ...turn, status: "stopped" as const } : turn));
    return { turns, open: saved?.open ?? false };
  } catch {
    return { turns: [], open: false };
  }
}

let state: ChatState = {
  ...restore(),
  phase: "idle",
  draft: "",
  screen: null,
  pinned: null,
  attachScreen: true,
  health: { status: "unknown" },
  focusRequest: 0,
};

const listeners = new Set<() => void>();
let abort: AbortController | null = null;

function set(patch: Partial<ChatState>, persist = false) {
  state = { ...state, ...patch };
  if (persist) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ turns: state.turns.slice(-60), open: state.open }));
    } catch {
      /* storage unavailable: the conversation lasts for this visit only */
    }
  }
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

export function useChat(): ChatState {
  return useSyncExternalStore(subscribe, () => state);
}

export const isBusy = (chat: ChatState) => chat.phase !== "idle";

/** True when Claude cannot be asked (no key, or no server), so answers are passages from the handbook. */
export const answersFromHandbook = (chat: ChatState) => chat.health.status === "not-configured" || chat.health.status === "offline";

/** Who answers right now. Buttons across the app name it, so a label never promises Claude when there is none. */
export function useTutorName(): "Claude" | "the handbook" {
  return answersFromHandbook(useChat()) ? "the handbook" : "Claude";
}

/** The context that the next question will carry. */
export function nextContext(chat: ChatState): AttachedContext | null {
  return chat.pinned ?? (chat.attachScreen ? chat.screen : null);
}

/* ---- Panel ---- */

/** The control on the page that last opened the panel or asked from it. Focus goes back there when the panel closes. */
let opener: HTMLElement | null = null;

function rememberOpener() {
  const active = document.activeElement;
  if (active instanceof HTMLElement && active !== document.body && !active.closest(`#${PANEL_ID}`)) opener = active;
}

export function openChat() {
  rememberOpener();
  set({ open: true, focusRequest: state.focusRequest + 1 }, true);
  if (state.health.status !== "ready") void checkHealth();
}
export function closeChat() {
  // Closing removes the panel. If focus is inside it, hand focus back to the page first, so it is not dropped to the document.
  const panel = document.getElementById(PANEL_ID);
  if (panel?.contains(document.activeElement)) {
    if (opener?.isConnected) opener.focus();
    // The opener may be gone or hidden (the button on a text selection, for one): fall back to the page itself.
    if (panel.contains(document.activeElement)) document.getElementById("main")?.focus({ preventScroll: true });
  }
  opener = null;
  set({ open: false }, true);
}
export function toggleChat() {
  if (state.open) closeChat();
  else openChat();
}
export function setDraft(draft: string) {
  set({ draft });
}
export function setAttachScreen(attachScreen: boolean) {
  set({ attachScreen });
}
export function clearPinned() {
  set({ pinned: null });
}

/** Pages call this to say what is on screen. Pass null when nothing specific is. */
export function setScreenContext(screen: AttachedContext | null) {
  const same = JSON.stringify(screen) === JSON.stringify(state.screen);
  // A pin was made for something on the previous screen, so it goes when the screen changes.
  if (!same) set({ screen, attachScreen: true, pinned: null });
}

/** Registers what the page shows for as long as the calling component is mounted. */
export function useScreenContext(context: ChatContext | null, label: string) {
  const key = context ? JSON.stringify(context) : "";
  useEffect(() => {
    if (!key) return;
    const attached: AttachedContext = { context: JSON.parse(key) as ChatContext, label };
    setScreenContext(attached);
    return () => {
      if (JSON.stringify(state.screen?.context) === key) setScreenContext(null);
    };
  }, [key, label]);
}

/**
 * Opens the panel from anywhere in the app.
 *   askClaude({ draft: "Why is...", context, label })            fills the composer for the learner to edit
 *   askClaude({ draft: "Explain this question", context, label, send: true })   asks straight away
 */
export function askClaude(options: { draft?: string; context?: ChatContext; label?: string; send?: boolean }) {
  // Asking without a context is a general question: an earlier pin must not ride along with it.
  const pinned = options.context ? { context: options.context, label: options.label ?? "This item" } : null;
  rememberOpener();
  set({ open: true, pinned, focusRequest: state.focusRequest + 1 }, true);
  if (state.health.status !== "ready") void checkHealth();
  if (answersFromHandbook(state)) {
    // The drafts the buttons carry are instructions for Claude. The handbook has one fixed thing to show for a
    // question or a diagram, so it is shown straight away; anything else waits for the learner's own words.
    const context = options.context;
    const prompt =
      context?.kind === "interview-question"
        ? "What does the handbook say about this question?"
        : context?.kind === "quiz-question"
          ? context.revealed
            ? "Show the handbook passage behind this question."
            : "Give me a hint from the handbook."
          : context?.kind === "diagram"
            ? "List the steps of this diagram."
            : undefined;
    if (prompt && !isBusy(state)) void sendMessage(prompt);
    else if (options.draft !== undefined) set({ draft: context ? "" : options.draft });
    return;
  }
  if (options.send && options.draft && !isBusy(state)) void sendMessage(options.draft);
  else if (options.draft !== undefined) set({ draft: options.draft });
}

/* ---- Health ---- */

export async function checkHealth() {
  try {
    const response = await fetch("/api/health");
    if (!response.ok) throw new Error(String(response.status));
    const health = (await response.json()) as HealthResponse;
    set({ health: { status: health.claude.configured ? "ready" : "not-configured", model: health.claude.model } });
  } catch {
    set({ health: { status: "offline" } });
  }
}

/* ---- Conversation ---- */

const newId = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`);

/** What the server needs: finished turns only, at most MAX_HISTORY of the most recent, starting on a user turn. */
export function toMessages(turns: ChatTurn[]): ChatMessage[] {
  const messages: ChatMessage[] = [];
  for (const turn of turns) {
    if (turn.role === "user") {
      messages.push({ role: "user", content: turn.content, ...(turn.context ? { context: turn.context } : {}) });
    } else if (turn.source === "handbook") {
      // Answered in the browser, not by Claude: the exchange is not part of the conversation Claude sees.
      while (messages.at(-1)?.role === "user") messages.pop();
    } else if (turn.status === "error") {
      // A declined question would be judged again with every later request, so rephrasing could not help.
      // It stays on screen but is not sent again. "Try again" removes this turn first, so it still re-asks.
      if (turn.error?.code === "refused") while (messages.at(-1)?.role === "user") messages.pop();
    } else if (turn.content.trim()) {
      messages.push({ role: "assistant", content: turn.content.trim() });
    }
  }
  // Cut in steps. The first message of a request then stays the same for HISTORY_STEP / 2 exchanges, so the
  // server's prompt cache (a prefix match) can still read the conversation that the previous request wrote.
  const start = messages.length > MAX_HISTORY ? HISTORY_STEP * Math.ceil((messages.length - MAX_HISTORY) / HISTORY_STEP) : 0;
  let recent = messages.slice(start);
  while (recent.length > 0 && recent[0]!.role !== "user") recent = recent.slice(1);
  // The server refuses a conversation over 150,000 characters. A few long answers can reach that well before the
  // message count does, so the oldest exchanges go first, two at a time, until the rest fits.
  const size = (list: ChatMessage[]) => list.reduce((total, message) => total + message.content.length, 0);
  while (recent.length > 1 && size(recent) > HISTORY_CHARS) {
    recent = recent.slice(Math.min(4, recent.length - 1));
    while (recent.length > 1 && recent[0]!.role !== "user") recent = recent.slice(1);
  }
  return recent;
}

function patchLast(patch: Partial<ChatTurn>, persist = false) {
  const turns = state.turns.slice();
  const last = turns[turns.length - 1];
  if (!last || last.role !== "assistant") return;
  turns[turns.length - 1] = { ...last, ...patch };
  set({ turns }, persist);
}

export async function sendMessage(text: string) {
  const content = text.trim();
  if (!content || isBusy(state)) return;
  const attached = nextContext(state);
  const userTurn: ChatTurn = {
    id: newId(),
    role: "user",
    content,
    ...(attached ? { context: attached.context, contextLabel: attached.label } : {}),
  };
  set({ turns: [...state.turns, userTurn], draft: "", pinned: null }, true);
  await run();
}

/** Asks again after an error, reusing the last question. */
export async function retryLast() {
  if (isBusy(state)) return;
  const turns = state.turns.slice();
  if (turns[turns.length - 1]?.role === "assistant") turns.pop();
  if (turns[turns.length - 1]?.role !== "user") return;
  set({ turns }, true);
  await run();
}

export function stopAnswer() {
  abort?.abort();
}

export function clearChat() {
  abort?.abort();
  set({ turns: [], phase: "idle", pinned: null }, true);
}

/** Answers the last question from the handbook, in the browser. `replace` swaps out a turn that was waiting for Claude. */
async function answerFromHandbook(replace = false) {
  const turns = replace ? state.turns.slice(0, -1) : state.turns;
  const asked = turns.findLast((turn) => turn.role === "user");
  if (!asked) return;
  const { handbookAnswer } = await import("./handbookSearch.ts");
  const answer: ChatTurn = { id: newId(), role: "assistant", content: handbookAnswer(asked.content, asked.context), status: "done", source: "handbook" };
  set({ turns: [...turns, answer], phase: "idle" }, true);
}

async function run() {
  if (answersFromHandbook(state)) {
    await answerFromHandbook();
    // Cheap, local, and it lets the next question go to Claude once a key has been added and the server restarted.
    void checkHealth();
    return;
  }
  const messages = toMessages(state.turns);
  const assistant: ChatTurn = { id: newId(), role: "assistant", content: "", status: "streaming" };
  set({ turns: [...state.turns, assistant], phase: "connecting" });

  abort = new AbortController();
  let text = "";
  let frame = 0;
  const flush = () => {
    frame = 0;
    patchLast({ content: text });
  };
  const fail = (error: { code: ChatErrorCode; message: string }, keepText: boolean) => {
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    patchLast({ content: keepText ? text : "", status: "error", error }, true);
    if (error.code === "not_configured") set({ health: { ...state.health, status: "not-configured" } });
  };

  try {
    const response = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ messages }),
      signal: abort.signal,
    });

    if (!response.ok || !response.body || !response.headers.get("content-type")?.includes("text/event-stream")) {
      let error: { code: ChatErrorCode; message: string } = {
        code: "server",
        message: `The app's server did not answer. Check that it is running (${START_COMMAND}), then try again.`,
      };
      try {
        const body = (await response.json()) as { code?: ChatErrorCode; message?: string };
        if (body.code && body.message) error = { code: body.code, message: body.message };
      } catch {
        /* not JSON: keep the generic message */
      }
      // No key, or nothing answering on the API port: the handbook answers, and the panel says that it did.
      const unreachable = !response.ok && error.code === "server" && response.status >= 500;
      if (error.code === "not_configured" || unreachable) {
        set({ health: { ...state.health, status: error.code === "not_configured" ? "not-configured" : "offline" } });
        await answerFromHandbook(true);
        return;
      }
      fail(error, false);
      return;
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    let finished = false;
    let handbookInstead = false;

    const handle = (event: ChatEvent) => {
      switch (event.type) {
        case "start":
          patchLast({ model: event.model });
          break;
        case "thinking":
          if (!text) set({ phase: "thinking" });
          break;
        case "fallback":
          patchLast({ fallback: { from: event.from, to: event.to, ...(event.earlier ? { earlier: true } : {}) } });
          break;
        case "text":
          text += event.text;
          if (state.phase !== "writing") set({ phase: "writing" });
          frame ||= requestAnimationFrame(flush);
          break;
        case "done":
          finished = true;
          if (frame) cancelAnimationFrame(frame);
          frame = 0;
          patchLast({ content: text, status: "done", model: event.model, truncated: event.stopReason === "max_tokens" }, true);
          break;
        case "error":
          finished = true;
          // The server found no credentials only once it tried: the handbook answers in place of Claude.
          if (event.code === "not_configured" && !text) {
            handbookInstead = true;
            break;
          }
          // A refusal can arrive after partial text; that text is not a complete answer, so it is dropped.
          fail({ code: event.code, message: event.message }, event.code !== "refused");
          break;
      }
    };

    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      let boundary: number;
      while ((boundary = buffer.indexOf("\n\n")) !== -1) {
        const chunk = buffer.slice(0, boundary);
        buffer = buffer.slice(boundary + 2);
        for (const line of chunk.split("\n")) {
          if (line.startsWith("data: ")) handle(JSON.parse(line.slice(6)) as ChatEvent);
        }
      }
    }
    if (handbookInstead) {
      set({ health: { ...state.health, status: "not-configured" } });
      await answerFromHandbook(true);
      return;
    }
    if (!finished) fail({ code: "network", message: "The connection closed before the answer finished. Try again." }, true);
  } catch (error) {
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    if (abort?.signal.aborted) {
      // Stopped by the learner: keep what was written; drop the turn if nothing was.
      if (text.trim()) patchLast({ content: text, status: "stopped" }, true);
      else set({ turns: state.turns.slice(0, -1) }, true);
    } else if (!text) {
      // The server could not be reached at all: the handbook answers in its place.
      void error;
      set({ health: { status: "offline" } });
      await answerFromHandbook(true);
    } else {
      fail({ code: "network", message: `The connection to the app's server was lost. Check that it is running (${START_COMMAND}), then try again.` }, true);
    }
  } finally {
    abort = null;
    set({ phase: "idle" });
  }
}
