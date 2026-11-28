import { useEffect, useLayoutEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import {
  START_COMMAND,
  answersFromHandbook,
  checkHealth,
  clearChat,
  clearPinned,
  closeChat,
  isBusy,
  nextContext,
  retryLast,
  sendMessage,
  setAttachScreen,
  setDraft,
  stopAnswer,
  useChat,
  type AttachedContext,
  type ChatState,
  type ChatTurn,
} from "../../lib/chat.ts";
import { handbookStarters } from "../../lib/handbookSearch.ts";
import { Button, CopyButton, Markdown, cx } from "../../ui/index.ts";
import { spokenText } from "./spokenText.ts";

/*
 * The Ask panel, in Tailwind classes. The names "chat" and "chat__..." carry no styles: they are plain names that
 * the app frame, this file and the tests look for.
 */

// One turn of the conversation. minmax(0, ...) keeps it as wide as the panel: a long code line, a table or a diagram
// scrolls in its own box.
const TURN = "chat__turn grid min-w-0 grid-cols-[minmax(0,1fr)] gap-2";
// A small line above or under a turn: what it was about, where it came from, why it stopped.
const ABOUT = "chat__about text-xs font-semibold text-brand-ink";
const NOTE = "chat__note label pt-1";
// The question field: a field like any other, but at the size of body text, so that a phone does not zoom in when it takes focus.
const INPUT =
  "chat__input min-h-13 w-full resize-none rounded-lg border border-line bg-paper p-3 text-base leading-normal text-ink placeholder:text-ink-3 hover:border-brand-line focus-visible:border-brand";
// The line above the question field that says what the question is about, and the link in it that adds or removes that.
const ATTACHED = "chat__attached flex flex-wrap items-baseline gap-2 text-xs";
const DETACH = "chat__detach text-xs text-brand underline underline-offset-[0.18em] hover:text-brand-ink";

type Starter = { label: string; prompt: string };

/** First questions offered in an empty conversation, chosen by what is on screen. */
function starters(attached: AttachedContext | null): Starter[] {
  switch (attached?.context.kind) {
    case "section":
      return [
        { label: "Explain this section in plain words", prompt: "Explain this section in plain words, with one concrete example for each main idea." },
        { label: "What will an interviewer push on here?", prompt: "What will an interviewer push on in this section, and how should I answer each push?" },
        { label: "Quiz me, one question at a time", prompt: "Quiz me on this section, one question at a time. Wait for my answer, then tell me what I got right and what I missed." },
        { label: "Run a mock interview question", prompt: "Pick one interview question from this section, ask it, wait for my answer, then grade it against the handbook's answer pointer." },
      ];
    case "interview-question":
      return [
        { label: "Show a strong two-minute answer", prompt: "Show me a strong answer to this question that I could say in under two minutes." },
        { label: "Ask me, then grade my answer", prompt: "Ask me this question. I will answer, then grade me against the handbook's answer pointer and give me a tighter version." },
        { label: "What follow-ups should I expect?", prompt: "What follow-up questions would an interviewer ask after this one, and what should my answers cover?" },
      ];
    case "quiz-question":
      return attached.context.revealed
        ? [
            { label: "Explain why that answer is right", prompt: "Explain why the correct answer is right, and why each of the other options is wrong." },
            { label: "Teach me the idea behind this", prompt: "Teach me the idea this question tests, with an example, so I would get a different question on it right." },
            { label: "Give me a similar question", prompt: "Give me one new question on the same idea, wait for my answer, then tell me how I did." },
          ]
        : [
            { label: "Give me a hint", prompt: "Give me a hint for this question without telling me the answer." },
            { label: "Explain the idea being tested", prompt: "Explain the idea this question tests, without telling me which option is correct." },
          ];
    case "diagram":
      return [
        { label: "Walk me through this diagram", prompt: "Walk me through this diagram step by step, the way I should explain it at a whiteboard." },
        { label: "What can go wrong at each step?", prompt: "For each step in this diagram, what can go wrong in production and how would I guard against it?" },
        { label: "What would I draw first?", prompt: "If I had five minutes at a whiteboard, which parts of this diagram should I draw first and what should I say while drawing?" },
      ];
    case "plan-critique":
      return [
        { label: "Which improvement comes first?", prompt: "Of the improvements in the plan critique, which one should I do first this week, and what exactly should I do?" },
        { label: "Rebuild the plan for four weeks", prompt: "My interview is in four weeks. Rebuild the plan for me week by week at 8 to 10 hours a week." },
        { label: "Turn this week into a schedule", prompt: "Turn week 1 of the revised plan into a day-by-day schedule at 8 to 10 hours for the week." },
      ];
    case "topic":
      return [
        { label: "Explain this design in plain words", prompt: "Explain this design in plain words: what each box does and why it is there." },
        { label: "What breaks first in this design?", prompt: "What breaks first in this design in production, and how would I guard against it?" },
        { label: "Give me another scenario", prompt: "Give me a different real-world scenario for this topic, step by step through the same design." },
        { label: "Ask me to draw it", prompt: "Ask me to describe this design from memory, box by box. Then tell me what I left out." },
      ];
    case "module-example":
      return [
        { label: "Quiz me on the ten steps", prompt: "Quiz me on the ten steps of the RAG module, one question at a time, and correct me after each answer." },
        { label: "Write another module this way", prompt: "Write the complete edition of Module 5 (agentic and multi-agent systems) using the same structure as this RAG module. Start with the at-a-glance table and the first three steps." },
        { label: "Grill me on the worked example", prompt: "Play the interviewer for the worked example. Ask me to design it, challenge my choices, and grade me at the end." },
      ];
    default:
      return [
        { label: "Where do I start this week?", prompt: "I have 8 hours this week. Based on the 12-week plan, what should I study and practise, in order?" },
        { label: "Run a mock design round", prompt: "Run a mock system design round. Give me one of the handbook's case studies, let me work through the 8-step framework one step at a time, and give feedback after each step." },
        { label: "RAG or fine-tuning, in two minutes", prompt: "Give me a two-minute interview answer on when to use RAG and when to fine-tune." },
        { label: "Quiz me on anything", prompt: "Quiz me across the handbook, one question at a time, mixing modules. Correct me after each answer." },
      ];
  }
}

/**
 * Shown while answers come from the handbook. Claude is optional, so this is a note, not a step to complete:
 * how to connect it stays folded away until asked for.
 */
function HandbookNote({ status }: { status: ChatState["health"]["status"] }) {
  return (
    <div className="chat__mode grid justify-items-start gap-2 border-t border-line px-4 py-2 text-xs leading-snug text-ink-2 [&_code]:rounded-sm [&_code]:bg-brand-tint [&_code]:px-1 [&_code]:py-px">
      <p>
        {status === "offline" ? "The app's server is not running" : "No Claude key is set"}, so you get the handbook's own passages here, not written
        explanations.
      </p>
      <details className="open:space-y-2">
        <summary className="font-semibold text-brand hover:text-brand-ink">Connect Claude (optional)</summary>
        {status === "offline" ? (
          <p>
            Start the server from the <code>architect-prep</code> folder with <code>{START_COMMAND}</code>.
          </p>
        ) : (
          <ol className="grid list-decimal gap-1 pl-5">
            <li>
              Open <code>.env</code> in the <code>architect-prep</code> folder (copy <code>.env.example</code> if it is not there).
            </li>
            <li>
              Paste an Anthropic API key after <code>ANTHROPIC_API_KEY=</code>.
            </li>
            <li>
              Restart the server: <code>{START_COMMAND}</code>.
            </li>
          </ol>
        )}
        <Button size="sm" onClick={() => void checkHealth()}>
          Check again
        </Button>
      </details>
    </div>
  );
}

function Turn({ turn, last, busy, onRetry }: { turn: ChatTurn; last: boolean; busy: boolean; onRetry: () => void }) {
  if (turn.role === "user") {
    return (
      // The learner's own message: a tinted bubble, set to the right.
      <div className={cx(TURN, "chat__turn--user ml-6 self-end rounded-2xl rounded-br-md border border-brand-line bg-brand-tint px-3.5 py-2.5")}>
        {turn.contextLabel ? <p className={ABOUT}>About: {turn.contextLabel}</p> : null}
        <p className="chat__question text-sm leading-normal font-medium whitespace-pre-wrap text-ink wrap-anywhere">{turn.content}</p>
      </div>
    );
  }
  const streaming = turn.status === "streaming";
  return (
    // An answer: plain paper. A diagram in it is drawn by Mermaid, so it is reached from here: less padding, and a wide
    // one keeps a readable size and scrolls sideways inside its box.
    <div className={cx(TURN, "chat__turn--claude [&_.diagram]:p-2 [&_.diagram_svg]:mx-0 [&_.diagram_svg]:min-w-[min(var(--diagram-natural,100%),34rem)]")}>
      {turn.source === "handbook" ? <p className={ABOUT}>From the handbook</p> : null}
      {turn.content ? (
        <Markdown compact streaming={streaming}>
          {turn.content}
        </Markdown>
      ) : null}
      {turn.status === "error" && turn.error ? (
        <div className="chat__error grid justify-items-start gap-2 rounded-lg border border-redline-line bg-redline-tint p-3 text-sm text-ink" role="alert">
          <p>{turn.error.message}</p>
          {last && !busy ? (
            <Button size="sm" onClick={onRetry}>
              Try again
            </Button>
          ) : null}
        </div>
      ) : null}
      {turn.status === "stopped" ? <p className={NOTE}>Stopped before the answer finished.</p> : null}
      {turn.truncated ? <p className={NOTE}>This answer reached the length limit. Ask Claude to continue.</p> : null}
      {/* A turn that ended in an error was not answered by anyone, even if a second model was tried. */}
      {turn.fallback && turn.status !== "error" ? (
        <p className={NOTE}>
          {turn.fallback.earlier
            ? `Answered by ${turn.fallback.to} because ${turn.fallback.from} declined an earlier question in this chat.`
            : `Answered by ${turn.fallback.to} because ${turn.fallback.from} declined the request.`}
        </p>
      ) : null}
      {turn.status === "done" && turn.content ? (
        <div className="chat__turn-actions -ml-2 flex justify-start">
          <CopyButton text={turn.content} variant="quiet">
            {turn.source === "handbook" ? "Copy passages" : "Copy answer"}
          </CopyButton>
        </div>
      ) : null}
    </div>
  );
}

/** `inert` takes the panel out of reach while something else is open over it (the contents drawer). */
export function ChatPanel({ inert = false }: { inert?: boolean }) {
  const chat = useChat();
  const busy = isBusy(chat);
  const attached = nextContext(chat);
  const handbookOnly = answersFromHandbook(chat);
  // The model that answered last can differ from the configured one after a refusal fallback.
  const answeredBy = chat.turns.findLast((turn) => turn.role === "assistant" && turn.status === "done" && turn.model)?.model ?? chat.health.model;
  const log = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const stickToEnd = useRef(true);

  // The transcript is not a live region: it changes on every frame while an answer streams, which a screen reader
  // would speak in fragments. A finished answer is announced once, from the status region below the transcript.
  const [announcement, setAnnouncement] = useState("");
  const lastTurn = chat.turns[chat.turns.length - 1];
  const lastId = lastTurn?.id;
  const lastStatus = lastTurn?.role === "assistant" ? lastTurn.status : undefined;
  const lastSource = lastTurn?.role === "assistant" ? lastTurn.source : undefined;
  const seen = useRef({ id: lastId, status: lastStatus });
  useEffect(() => {
    const before = seen.current;
    seen.current = { id: lastId, status: lastStatus };
    const finished = chat.open && before.id === lastId && before.status === "streaming";
    // A handbook answer arrives whole, without a streaming phase, so it is announced on arrival.
    const fromHandbook = chat.open && before.id !== lastId && lastStatus === "done" && lastSource === "handbook";
    if (fromHandbook) {
      const answer = Array.from(log.current?.querySelectorAll(".chat__turn--claude") ?? []).at(-1);
      setAnnouncement(["From the handbook.", ...(answer ? spokenText(answer) : [])].join("\n"));
    } else if (finished && lastStatus === "done") {
      const answer = Array.from(log.current?.querySelectorAll(".chat__turn--claude") ?? []).at(-1);
      setAnnouncement(["Claude answered.", ...(answer ? spokenText(answer) : [])].join("\n"));
    } else if (finished && lastStatus === "stopped") {
      setAnnouncement("Stopped before the answer finished.");
    } else {
      // A new question, a new chat or a closed panel clears it. An error speaks for itself: its message is an alert.
      setAnnouncement("");
    }
  }, [chat.open, lastId, lastStatus, lastSource]);

  useEffect(() => {
    if (chat.open && chat.health.status === "unknown") void checkHealth();
  }, [chat.open, chat.health.status]);

  // Focus the composer whenever something opens the panel or asks for it.
  useEffect(() => {
    if (chat.open && chat.focusRequest > 0) input.current?.focus();
  }, [chat.open, chat.focusRequest]);

  // Follow the answer as it streams, unless the learner has scrolled up to read.
  useLayoutEffect(() => {
    const el = log.current;
    if (el && stickToEnd.current) el.scrollTop = el.scrollHeight;
  }, [chat.turns, chat.phase]);

  // Grow the composer with its text, up to a limit.
  useLayoutEffect(() => {
    const el = input.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 220)}px`;
  }, [chat.draft, chat.open, chat.turns.length]);

  useEffect(() => {
    if (!chat.open) return;
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape" && !event.defaultPrevented) closeChat();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [chat.open]);

  if (!chat.open) return null;

  // "New chat", "Try again" and the starter questions remove themselves when pressed, so focus moves to the composer.
  const focusComposer = () => input.current?.focus();
  const submit = (event?: FormEvent) => {
    event?.preventDefault();
    stickToEnd.current = true;
    void sendMessage(chat.draft);
  };
  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      if (!busy) submit();
    }
  };
  const status = chat.phase === "connecting" ? "Sending your question" : chat.phase === "thinking" ? "Claude is thinking" : chat.phase === "writing" ? "Claude is writing" : "";

  return (
    // Beside the sheet it is the frame's third column and stays in view while the page scrolls. Below 60rem the frame has
    // no column for it, so it floats over the page: fixed to the right edge, full height, under the contents drawer.
    <aside
      className="chat sticky top-0 flex h-dvh min-w-0 flex-col border-l border-line bg-paper max-[60rem]:fixed max-[60rem]:inset-y-0 max-[60rem]:right-0 max-[60rem]:z-35 max-[60rem]:w-[min(26rem,100vw)] max-[60rem]:shadow-overlay print:hidden"
      id="ask-claude"
      aria-label={handbookOnly ? "Ask the handbook" : "Ask Claude"}
      inert={inert}
    >
      <header className="chat__head flex items-start justify-between gap-3 border-b border-line px-4 pt-4 pb-3">
        <div>
          <h2 className="text-lg">{handbookOnly ? "Ask the handbook" : "Ask Claude"}</h2>
          <p className="label">
            {handbookOnly ? "Passages found in this browser" : answeredBy ? `Grounded in the handbook, answered by ${answeredBy}` : "Grounded in the handbook"}
          </p>
        </div>
        <div className="chat__head-actions flex flex-none gap-1">
          {chat.turns.length > 0 ? (
            <Button
              size="sm"
              variant="quiet"
              onClick={() => {
                clearChat();
                focusComposer();
              }}
            >
              New chat
            </Button>
          ) : null}
          <Button size="sm" variant="quiet" onClick={closeChat}>
            Close
          </Button>
        </div>
      </header>

      {/* The focus ring is drawn inside the edge, where the panel does not cut it off. */}
      <div
        className="chat__log flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto overscroll-contain p-4 focus-visible:-outline-offset-2"
        ref={log}
        role="group"
        aria-label="Conversation"
        tabIndex={0}
        onScroll={(event) => {
          const el = event.currentTarget;
          stickToEnd.current = el.scrollHeight - el.scrollTop - el.clientHeight < 48;
        }}
      >
        {chat.turns.length === 0 ? (
          <div className="chat__empty grid gap-4">
            <p className="chat__empty-lead leading-relaxed text-ink-2">
              {handbookOnly
                ? "Type a topic or a question. You get the closest passages from the handbook, the diagrams, the plan critique and the complete module example."
                : "Ask about anything in the handbook, a quiz question you got wrong, or a diagram. Claude sees what you have open."}
            </p>
            <ul className="chat__starters grid gap-2">
              {(handbookOnly ? handbookStarters(attached?.context).map((question) => ({ label: question, prompt: question })) : starters(attached)).map(
                (starter) => (
                  <li key={starter.label}>
                    <button
                      type="button"
                      className="chat__starter w-full rounded-lg border border-line bg-paper p-3 text-left text-sm font-semibold text-ink transition-colors hover:border-brand-line hover:bg-brand-tint hover:text-brand-ink"
                      onClick={() => {
                        void sendMessage(starter.prompt);
                        focusComposer();
                      }}
                    >
                      {starter.label}
                    </button>
                  </li>
                ),
              )}
            </ul>
          </div>
        ) : (
          chat.turns.map((turn, i) => (
            <Turn
              key={turn.id}
              turn={turn}
              last={i === chat.turns.length - 1}
              busy={busy}
              onRetry={() => {
                void retryLast();
                focusComposer();
              }}
            />
          ))
        )}
        {busy ? (
          <p className="chat__status flex items-center gap-2 text-sm text-ink-2">
            <span className="chat__pulse size-2 animate-pulse rounded-full bg-brand" aria-hidden="true" />
            {status}
          </p>
        ) : null}
      </div>

      {/* Always present while the panel is open, so a change of its text is announced: the phase, then the answer. */}
      <div className="visually-hidden" role="status">
        {(busy ? status : announcement)
          .split("\n")
          .filter(Boolean)
          .map((line, i) => (
            <p key={i}>{line}</p>
          ))}
      </div>

      {handbookOnly ? <HandbookNote status={chat.health.status} /> : null}

      {/* minmax(0, ...) keeps a long "Asking about" label inside the panel, where it is cut with an ellipsis. */}
      <form className="chat__composer grid grid-cols-[minmax(0,1fr)] gap-2 border-t border-line bg-mist px-4 pt-3 pb-4" onSubmit={submit}>
        {attached ? (
          <p className={ATTACHED}>
            <span className="label">Asking about</span>
            <span className="chat__attached-label max-w-full min-w-0 truncate font-semibold text-ink">{attached.label}</span>
            <button
              type="button"
              className={DETACH}
              onClick={() => (chat.pinned ? clearPinned() : setAttachScreen(false))}
              aria-label={`Ask without the context "${attached.label}"`}
            >
              Remove
            </button>
          </p>
        ) : chat.screen ? (
          <p className={ATTACHED}>
            <span className="label">General question</span>
            <button type="button" className={DETACH} onClick={() => setAttachScreen(true)}>
              Ask about {chat.screen.label}
            </button>
          </p>
        ) : null}
        <label className="visually-hidden" htmlFor="ask-claude-input">
          Your question
        </label>
        <textarea
          id="ask-claude-input"
          ref={input}
          className={INPUT}
          rows={2}
          placeholder={handbookOnly ? "Type a topic or a question" : "Ask a question"}
          value={chat.draft}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={onKeyDown}
          maxLength={12000}
          aria-describedby="ask-claude-hint"
        />
        <div className="chat__composer-actions flex items-center justify-between gap-3">
          <span className="label" id="ask-claude-hint">
            Enter sends. Shift+Enter adds a line.
          </span>
          {busy ? (
            <Button size="sm" onClick={stopAnswer}>
              Stop
            </Button>
          ) : (
            <Button size="sm" variant="primary" type="submit" disabled={!chat.draft.trim()}>
              Ask
            </Button>
          )}
        </div>
      </form>
    </aside>
  );
}
