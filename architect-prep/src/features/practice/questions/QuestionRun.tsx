/**
 * The guided question run: one question at a time, answered out loud against the clock, then marked point by
 * point against its answer pointer. The cold baseline, the scoreboard's "Practise now" and the weekly re-ask
 * all run through it.
 *
 *   <QuestionRun label="Cold baseline" items={questionItems(ids, study.customPointers)} onFinish={(results) => ...} />
 *
 * A question is passed only when every point is ticked and the clock had not run out (critique, improvement A4).
 * Each question is recorded the moment it is saved, so nothing is lost if the run is left half way.
 * Keys: Space starts the clock, Enter shows the pointer and then saves, 1 to 9 tick a point.
 */
import { Check, CircleAlert, Eye, Layers, Mic, Pause, Play, X } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { askClaude, useScreenContext, useTutorName } from "../../../lib/chat.ts";
import type { ChatContext } from "../../../lib/content.ts";
import { useCountdown } from "../../../lib/useCountdown.ts";
import { Button, InlineText, TimeDial, clock, cx, plainText, ui } from "../../../ui/index.ts";
import { shorten } from "../../reader/text.ts";
import { isPassed } from "./pointer.ts";
import { saveAttempt } from "./record.ts";
import { questionNumber, sectionShort, type RunItem, type RunResult } from "./run.ts";

/** Places where a key press is the learner typing or working a control of their own, not driving the run. */
const TYPING = "input:not([type='checkbox']), textarea, select, [contenteditable]:not([contenteditable='false']), #ask-claude";
/** Things that already do something of their own when Space is pressed on them. */
const ACTS_ON_SPACE = "a[href], button, input, summary, [role='button'], [role='switch'], [role='radio'], [role='tab']";
/** The same for Enter. A tick box is not one: Enter there saves the answer. */
const ACTS_ON_ENTER = "a[href], button, summary, [role='button'], [role='switch'], [role='radio'], [role='tab']";
/**
 * A second Enter this soon after something new came up is a double press, not a wish to go on: after the pointer
 * appears it would save with nothing ticked, and after a question appears it would show that question's pointer.
 */
const DOUBLE_PRESS_MS = 400;
const EASE = [0.2, 0.7, 0.2, 1] as const;

/*
 * The run measures itself (it is a container named "run"), so it works as a whole page, in the scoreboard's side
 * panel and on a phone: below 34rem the clock moves above the question and the buttons take the full width.
 */
// The question on its card: the question and the buttons on the left, the clock on the right, the keys underneath.
const ASK_CARD = cx(
  ui.card,
  "grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-6 gap-y-4 p-[clamp(1rem,4cqi,2.25rem)] [grid-template-areas:'ask_clock'_'actions_clock'_'keys_keys']",
  "@max-[34rem]/run:grid-cols-1 @max-[34rem]/run:gap-y-3 @max-[34rem]/run:[grid-template-areas:'clock'_'ask'_'actions'_'keys']",
);
// A key of the keyboard, as it is named under the question and beside each point. A phone has no keys to press.
const KEY = "inline-block min-w-[1.5em] rounded border border-line bg-mist px-1.5 text-center font-sans text-[0.72rem] leading-normal font-semibold text-ink-2";
// The handbook's own words (a point of a pointer, a row of the catalog) in the reading face; a bold lead-in stays in the interface face.
const HANDBOOK_WORDS = "font-serif leading-normal wrap-anywhere text-ink [&_strong]:font-sans [&_strong]:text-sm [&_strong]:font-bold";

const SOURCE_LABEL: Record<RunItem["source"], string> = {
  handbook: "Answer pointer",
  own: "Your pointer",
  standard: "No pointer in the handbook",
  pattern: "The handbook's row",
  catalog: "Your answer",
};

const where = (item: RunItem) => item.where ?? `${sectionShort(item.sectionId)}, ${item.kind === "pattern" ? "pattern name" : `question ${questionNumber(item.questionId ?? "")}`}`;

export function QuestionRun({
  items,
  label,
  onAnswer,
  onFinish,
  onItem,
}: {
  items: RunItem[];
  /** Names the run for screen readers, e.g. "Cold baseline". */
  label: string;
  /** Called as each answer is saved. */
  onAnswer?: (result: RunResult) => void;
  /** Called once: after the last answer, or when the learner ends the run early, with the answers saved so far. */
  onFinish: (results: RunResult[]) => void;
  /** Called when a question comes up, so a page can point at it. */
  onItem?: (item: RunItem) => void;
}) {
  const [index, setIndex] = useState(0);
  const [results, setResults] = useState<RunResult[]>([]);
  const [message, setMessage] = useState("");
  const saved = useRef(new Set<string>());
  const finished = useRef(false);
  const total = items.length;
  const item = items[index];

  // Told once for each question as it comes up, whatever the page passes as onItem from one render to the next.
  const shown = useRef(onItem);
  shown.current = onItem;
  const key = item?.key;
  useEffect(() => {
    const current = items.find((entry) => entry.key === key);
    if (current) shown.current?.(current);
  }, [key, items]);

  if (!item) return null;

  const finish = (all: RunResult[]) => {
    if (finished.current) return;
    finished.current = true;
    onFinish(all);
  };

  const save = (result: RunResult) => {
    if (saved.current.has(result.item.key)) return;
    saved.current.add(result.item.key);
    if (result.item.questionId) saveAttempt(result.item.questionId, result.passed);
    const all = [...results, result];
    setResults(all);
    onAnswer?.(result);
    if (index >= total - 1) {
      finish(all);
      return;
    }
    setMessage(`Saved as ${result.passed ? "passed" : "missed"}. Now ${index + 2} of ${total}.`);
    setIndex(index + 1);
  };

  const passed = results.filter((result) => result.passed).length;
  const missed = results.length - passed;

  return (
    <div className="@container/run grid min-w-0 scroll-mt-16 gap-3" role="group" aria-label={label}>
      <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3">
        <p className="text-sm whitespace-nowrap tabular-nums text-ink-2">
          <strong className="text-xl font-bold text-ink">{index + 1}</strong> of {total}
        </p>
        {total > 1 ? (
          <div className="flex h-4 min-w-0 items-center gap-0.5" aria-hidden="true">
            {items.map((entry, i) => (
              <span
                key={entry.key}
                className="h-1.5 min-w-0.5 flex-1 rounded-full bg-line transition-[background-color,height] duration-200 data-[state=current]:h-4 data-[state=current]:bg-brand data-[state=missed]:bg-redline data-[state=passed]:bg-stamp"
                data-state={i === index ? "current" : results[i] ? (results[i]!.passed ? "passed" : "missed") : "todo"}
              />
            ))}
          </div>
        ) : (
          <span />
        )}
        <p className="inline-flex gap-3 text-sm font-bold tabular-nums">
          <span className="inline-flex items-center gap-1 text-stamp" data-tone="stamp">
            <Check size={14} strokeWidth={3} aria-hidden="true" />
            {passed}
            <span className="visually-hidden"> passed</span>
          </span>
          <span className="inline-flex items-center gap-1 text-redline" data-tone="redline">
            <X size={14} strokeWidth={3} aria-hidden="true" />
            {missed}
            <span className="visually-hidden"> missed</span>
          </span>
        </p>
      </div>

      <RunCard key={item.key} item={item} isLast={index >= total - 1} onSave={save} />

      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 print:hidden">
        <Button variant="quiet" size="sm" onClick={() => finish(results)}>
          {total === 1 ? "Close without saving" : "End the run here"}
        </Button>
        {total > 1 ? <span className="text-xs text-ink-2">Answers saved so far are kept.</span> : null}
      </div>
      <p className="visually-hidden" role="status">
        {message}
      </p>
    </div>
  );
}

/** One question on screen: the question, the clock, then the checklist. Keyed by the item, so each one starts clean. */
function RunCard({ item, isLast, onSave }: { item: RunItem; isLast: boolean; onSave: (result: RunResult) => void }) {
  const timer = useCountdown(item.seconds);
  const [revealed, setRevealed] = useState(false);
  const [ticked, setTicked] = useState<boolean[]>(() => item.points.map(() => false));
  /** When the pointer was shown, and when this question came up: the two moments a double press of Enter can straddle. */
  const revealedAt = useRef(0);
  const shownAt = useRef(0);
  const root = useRef<HTMLDivElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const firstPoint = useRef<HTMLInputElement>(null);
  const calm = useReducedMotion();
  const tutor = useTutorName();

  const pattern = item.kind === "pattern";
  const running = timer.status === "running";
  const paused = timer.status === "paused";
  const timedOut = timer.status === "done";
  const hits = ticked.filter(Boolean).length;
  const passed = isPassed(ticked, timedOut);
  const missedPoints = item.points.filter((_, i) => !ticked[i]);

  const context: ChatContext = item.questionId ? { kind: "interview-question", sectionId: item.sectionId, questionId: item.questionId } : { kind: "section", sectionId: item.sectionId };
  const contextLabel = pattern ? `Pattern: ${shorten(plainText(item.prompt), 52)}` : shorten(plainText(item.prompt));
  useScreenContext(context, contextLabel);

  const toggleClock = () => {
    if (revealed || timedOut) return;
    if (running) timer.pause();
    else timer.start();
  };
  const reveal = () => {
    if (revealed) return;
    timer.pause();
    revealedAt.current = Date.now();
    setRevealed(true);
  };
  const toggle = (point: number) => setTicked((current) => current.map((value, i) => (i === point ? !value : value)));
  const save = () => {
    if (revealed) onSave({ item, passed, missed: missedPoints, timedOut });
  };

  // A new question: its top comes into view and focus goes to the question itself.
  useEffect(() => {
    shownAt.current = Date.now();
    const here = root.current;
    if (here) {
      const top = here.getBoundingClientRect().top;
      if (top < 60 || top > window.innerHeight * 0.6) here.scrollIntoView?.({ block: "start" });
    }
    heading.current?.focus({ preventScroll: true });
  }, []);

  // The pointer shown: focus goes to its first point, ready to be ticked.
  useEffect(() => {
    if (!revealed) return;
    firstPoint.current?.focus({ preventScroll: true });
    firstPoint.current?.closest("fieldset")?.scrollIntoView?.({ block: "nearest" });
  }, [revealed]);

  // Space starts or pauses the clock, Enter shows the pointer and then saves, 1 to 9 tick a point.
  const onKey = useRef<(event: KeyboardEvent) => void>(() => {});
  useEffect(() => {
    onKey.current = (event) => {
      if (event.defaultPrevented || event.repeat || event.isComposing || event.altKey || event.ctrlKey || event.metaKey) return;
      const target = event.target instanceof Element ? event.target : null;
      const here = root.current;
      if (!target || !here) return;
      // Only when focus is inside the run or on nothing in particular: never from the contents list or the Ask panel.
      if (!here.contains(target) && !target.contains(here)) return;
      if (target.closest(TYPING)) return;

      if (event.key === " ") {
        if (revealed || target.closest(ACTS_ON_SPACE)) return;
        event.preventDefault();
        toggleClock();
        return;
      }
      if (/^[1-9]$/.test(event.key)) {
        const point = Number(event.key) - 1;
        if (!revealed || point >= item.points.length) return;
        event.preventDefault();
        toggle(point);
        return;
      }
      if (event.key === "Enter" && !target.closest(ACTS_ON_ENTER)) {
        event.preventDefault();
        // The second press of a double press lands on what the first one brought up: it is not meant for it.
        if (Date.now() - Math.max(shownAt.current, revealedAt.current) < DOUBLE_PRESS_MS) return;
        if (!revealed) reveal();
        else save();
      }
    };
  });
  useEffect(() => {
    const listener = (event: KeyboardEvent) => onKey.current(event);
    window.addEventListener("keydown", listener);
    return () => window.removeEventListener("keydown", listener);
  }, []);

  const ask = () =>
    askClaude({
      context,
      label: contextLabel,
      draft: pattern
        ? `Explain when to use the pattern "${plainText(item.prompt)}" and its main trade-off, with one example.`
        : missedPoints.length > 0 && item.source !== "standard"
          ? `I missed these points of the answer pointer: ${missedPoints.map(plainText).join("; ")}. Explain them briefly.`
          : "Ask me one follow-up question an interviewer would push on, then grade my answer.",
    });

  const clockNote = revealed
    ? timer.status === "idle"
      ? "Clock not used"
      : timedOut
        ? "Over the time"
        : `Answered in ${clock(item.seconds - timer.seconds)}`
    : running
      ? "Speaking"
      : paused
        ? "Paused"
        : timedOut
          ? ""
          : "Start it when you begin speaking";

  const verdict = timedOut
    ? "The clock ran out, so this saves as missed."
    : passed
      ? "Every point, inside the time: this saves as passed."
      : `${hits} of ${item.points.length} ${item.points.length === 1 ? "point" : "points"}: this saves as missed.`;
  const VerdictIcon = passed ? Check : timedOut ? CircleAlert : X;
  const KindIcon = pattern ? Layers : Mic;
  const revealLabel = item.source === "catalog" ? "Show the catalog's row" : pattern ? "Show the handbook's row" : "Show the answer pointer";

  return (
    <motion.div
      ref={root}
      className="grid min-w-0 scroll-mt-16 gap-3"
      data-kind={item.kind}
      initial={calm ? false : { opacity: 0, x: 18 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ duration: 0.28, ease: EASE }}
    >
      <div className={ASK_CARD}>
        <div className="grid min-w-0 gap-2 [grid-area:ask]">
          <p className="flex items-center gap-1.5 text-xs font-semibold text-ink-2">
            <KindIcon className="flex-none text-brand" size={16} aria-hidden="true" />
            <span>
              {capital(where(item))}
              {item.group ? ` · ${item.group}` : ""}
            </span>
          </p>
          <h2
            ref={heading}
            tabIndex={-1}
            className="rounded-lg text-[clamp(1.3rem,0.95rem_+_2.6cqi,2.15rem)] leading-tight wrap-anywhere [&_code]:rounded [&_code]:bg-brand-tint [&_code]:px-1 [&_code]:text-[0.82em]"
          >
            <InlineText text={item.prompt} />
          </h2>
          {pattern ? <p className="text-sm text-ink-2">Say when to use it, and one trade-off.</p> : null}
        </div>

        <div className="grid justify-items-center gap-2 [grid-area:clock] @max-[34rem]/run:grid-flow-col @max-[34rem]/run:items-center @max-[34rem]/run:justify-start @max-[34rem]/run:gap-3">
          <TimeDial seconds={timer.seconds} total={item.seconds} label="Answer time" size={120} />
          <p className="min-h-[1.2em] max-w-36 text-center text-xs text-ink-2 @max-[34rem]/run:text-left">
            {timedOut && !revealed ? (
              <strong className="text-sm font-bold text-redline" role="alert">
                Time is up
              </strong>
            ) : (
              clockNote
            )}
          </p>
        </div>

        {revealed ? null : (
          <div className="flex flex-wrap gap-2 [grid-area:actions] print:hidden">
            {/* The thing to do next is the one filled button: the clock first, then the pointer. */}
            <Button
              variant={running || paused || timedOut ? "secondary" : "primary"}
              className="@max-[34rem]/run:w-full"
              disabled={timedOut}
              onClick={() => {
                const starting = !running;
                toggleClock();
                // With the clock running, focus goes back to the question: from there Space pauses the clock and Enter
                // shows the pointer, through the run's own keys. On a button, Space would press that button.
                if (starting) heading.current?.focus({ preventScroll: true });
              }}
            >
              {running ? <Pause size={16} aria-hidden="true" /> : <Play size={16} aria-hidden="true" />}
              {running ? "Pause the clock" : paused ? "Resume the clock" : "Start the clock"}
            </Button>
            <Button variant={running || paused || timedOut ? "primary" : "secondary"} className="@max-[34rem]/run:w-full" onClick={reveal}>
              <Eye size={16} aria-hidden="true" />
              {revealLabel}
            </Button>
          </div>
        )}

        <p className="text-xs text-ink-2 [grid-area:keys] print:hidden [@media(hover:none)]:hidden">
          {revealed ? (
            <>
              <kbd className={KEY}>1</kbd>
              {item.points.length > 1 ? (
                <>
                  {" to "}
                  <kbd className={KEY}>{Math.min(9, item.points.length)}</kbd>
                </>
              ) : null}
              {" tick a point, "}
              <kbd className={KEY}>Enter</kbd> saves
            </>
          ) : (
            <>
              <kbd className={KEY}>Space</kbd> starts the clock, <kbd className={KEY}>Enter</kbd> shows the {pattern ? "row" : "pointer"}
            </>
          )}
        </p>
        <span className="visually-hidden" role="status">
          {running && timer.seconds === 30 && item.seconds > 30 ? "30 seconds left" : ""}
        </span>
      </div>

      {revealed ? (
        <motion.div className={cx(ui.card, "grid gap-3 p-4")} initial={calm ? false : { opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.24, ease: EASE }}>
          <fieldset className="grid min-w-0 gap-3">
            <legend className="mb-2 flex w-full flex-wrap items-baseline justify-between gap-x-3 gap-y-1 font-bold text-ink">
              {SOURCE_LABEL[item.source]}
              <span className="text-xs font-medium text-ink-2">Tick what you hit</span>
            </legend>
            <ol className="grid gap-2">
              {item.points.map((point, i) => (
                <motion.li key={i} initial={calm ? false : { opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.22, delay: 0.04 * i, ease: EASE }}>
                  {/* The ring of the tick box is drawn round the whole point. */}
                  <label
                    className="grid cursor-pointer grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-3 rounded-lg border border-line bg-paper p-3 transition-colors has-[input:focus-visible]:outline-2 has-[input:focus-visible]:outline-offset-2 has-[input:focus-visible]:outline-brand data-[ticked=false]:hover:bg-brand-tint data-[ticked=true]:border-stamp-line data-[ticked=true]:bg-stamp-tint"
                    data-ticked={ticked[i] ? "true" : "false"}
                  >
                    <input
                      ref={i === 0 ? firstPoint : undefined}
                      className="mt-0.5 size-5 cursor-pointer accent-stamp focus-visible:outline-hidden"
                      type="checkbox"
                      checked={ticked[i] ?? false}
                      onChange={() => toggle(i)}
                    />
                    <span className={cx(HANDBOOK_WORDS, "text-[1.07rem]")}>
                      <InlineText text={point} />
                    </span>
                    {i < 9 ? (
                      <kbd className={cx(KEY, "mt-0.5 [@media(hover:none)]:hidden")} aria-hidden="true">
                        {i + 1}
                      </kbd>
                    ) : null}
                  </label>
                </motion.li>
              ))}
            </ol>
          </fieldset>

          {item.source === "standard" ? (
            <p className="text-sm text-ink-2">
              <Link to="/practice/scoreboard">Write your own three-point pointer</Link> on the scoreboard.
            </p>
          ) : null}
          {item.note ? (
            // The catalog's own row for a name, shown with the checklist: its category and one-line rule.
            <p className={cx(ui.well, HANDBOOK_WORDS, "px-3 py-2")}>
              <InlineText text={item.note} />
            </p>
          ) : null}

          <p className="flex items-center gap-2 text-sm font-semibold text-redline data-[passed=true]:text-stamp" data-passed={passed ? "true" : "false"} aria-live="polite">
            <VerdictIcon className="flex-none" size={16} strokeWidth={2.6} aria-hidden="true" />
            {verdict}
          </p>

          <div className="flex flex-wrap items-center gap-2">
            <Button variant="primary" className="@max-[34rem]/run:basis-full" onClick={save}>
              {isLast ? "Save and finish" : "Save and go on"}
            </Button>
            {item.points.length > 1 && hits < item.points.length ? (
              <Button variant="secondary" onClick={() => setTicked(item.points.map(() => true))}>
                Tick every point
              </Button>
            ) : null}
            <Button variant="quiet" size="sm" onClick={ask}>
              {tutor === "Claude" ? "Ask Claude about this" : "Ask the handbook"}
            </Button>
          </div>
        </motion.div>
      ) : null}
    </motion.div>
  );
}

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
