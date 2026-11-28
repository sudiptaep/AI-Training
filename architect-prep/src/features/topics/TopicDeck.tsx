import { ChevronLeft, ChevronRight, CircleAlert, Lightbulb, MessageSquareQuote, Pause, Play, RotateCcw, Wrench } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useEffect, useReducer, useRef, type KeyboardEvent } from "react";
import { useSearchParams } from "react-router-dom";
import type { SectionId, Topic } from "../../lib/content.ts";
import { Blueprint } from "../../ui/blueprint/Blueprint.tsx";
import { Button, cx, ui } from "../../ui/index.ts";
import { START, STEP_MS, scenarioReducer, stepView } from "./scenario.ts";

/*
 * The topic deck: a list of topics beside one stage. The stage is mostly picture; words come a line at a time.
 * The deck measures itself (a container named "deck"), so the list becomes a sideways strip above the stage
 * whenever the column is narrow: a phone, or a laptop with the Ask panel open.
 */

/** A step of a scenario is plain, what goes wrong (redline) or the design's answer (stamp). */
const MOOD = {
  normal: { label: "Step", icon: ChevronRight, rule: "border-brand", tag: "text-brand" },
  problem: { label: "What goes wrong", icon: CircleAlert, rule: "border-redline", tag: "text-redline" },
  fix: { label: "The design answers", icon: Wrench, rule: "border-stamp", tag: "text-stamp" },
} as const;

type DotState = "todo" | "done" | "current";
const dotState = (i: number, step: number): DotState => (i === step ? "current" : i < step ? "done" : "todo");

/** A step's dot by its mood, then by where the scenario is: still to come, done, or the step on screen. */
const DOT: Record<keyof typeof MOOD, Record<DotState, string>> = {
  normal: { todo: "border-line bg-paper text-ink-2", done: "border-brand-line bg-brand-tint text-brand-ink", current: "scale-110 border-brand bg-brand text-white" },
  problem: { todo: "border-redline-line bg-paper text-redline", done: "border-redline-line bg-redline-tint text-redline", current: "scale-110 border-redline bg-redline text-white" },
  fix: { todo: "border-stamp-line bg-paper text-stamp", done: "border-stamp-line bg-stamp-tint text-stamp", current: "scale-110 border-stamp bg-stamp text-white" },
};

// Play and Pause. On a phone the controls wrap, and the button takes what is left of its row so the row ends square.
const PLAY = "@max-[30rem]/deck:grow";

// A square button of the scenario's controls that holds one icon: the secondary Button's look, at a size it does not come in.
const ICON_BUTTON =
  "inline-flex size-10 flex-none items-center justify-center rounded-lg border border-line bg-paper text-ink transition-colors hover:border-brand-line hover:bg-brand-tint hover:text-brand-ink aria-disabled:cursor-not-allowed aria-disabled:opacity-45";

// A topic in the list: a row beside the stage, a pill in the strip above it. Its focus ring is drawn inside its edge, where the list's own scrolling cannot clip it.
// No transition on its colours: one could run from the pill's look to the row's when the deck is first measured.
const PICK = cx(
  "grid w-full grid-cols-[1.7rem_minmax(0,1fr)] items-baseline gap-2 rounded-lg border border-transparent px-2.5 py-2 text-left text-sm leading-snug text-ink-2",
  "hover:bg-mist hover:text-ink focus-visible:-outline-offset-2",
  "aria-[current=true]:border-brand-line aria-[current=true]:bg-brand-tint aria-[current=true]:font-semibold aria-[current=true]:text-brand-ink",
  "@max-[52rem]/deck:w-auto @max-[52rem]/deck:max-w-60 @max-[52rem]/deck:rounded-full @max-[52rem]/deck:border-line @max-[52rem]/deck:bg-paper @max-[52rem]/deck:px-3 @max-[52rem]/deck:py-1.5 @max-[52rem]/deck:whitespace-nowrap",
);

/** One topic: its two-sentence explanation, its blueprint, and the scenario that plays on it. */
function Stage({ topic, number, total, onOpened }: { topic: Topic; number: number; total: number; onOpened?: (topicId: string) => void }) {
  const steps = topic.scenario.steps;
  const [state, dispatch] = useReducer(scenarioReducer(steps.length), START);
  const calm = useReducedMotion();
  const view = stepView(topic.scenario, state.step);
  const current = state.step >= 0 ? steps[state.step] : undefined;
  const finished = state.step === steps.length - 1;

  useEffect(() => onOpened?.(topic.id), [topic.id, onOpened]);

  useEffect(() => {
    if (!state.playing) return;
    const timer = window.setTimeout(() => dispatch({ type: "tick" }), STEP_MS);
    return () => window.clearTimeout(timer);
  }, [state.playing, state.step]);

  // Left and right move through the scenario while focus is inside the stage.
  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    const target = event.target as HTMLElement;
    if (target.closest("input, textarea, select") || event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key === "ArrowRight") {
      event.preventDefault();
      dispatch({ type: "next" });
    } else if (event.key === "ArrowLeft") {
      event.preventDefault();
      dispatch({ type: "previous" });
    }
  };

  const mood = MOOD[current?.mood ?? "normal"];
  const MoodIcon = mood.icon;

  return (
    <article className="grid min-w-0 grid-cols-1 gap-4" onKeyDown={onKeyDown} aria-labelledby={`${topic.id}-title`}>
      <header className="grid gap-2">
        <p className={ui.label}>
          Topic {number} of {total}
        </p>
        <h3 id={`${topic.id}-title`} className="text-2xl leading-tight">
          {topic.title}
        </h3>
        <p className="max-w-[62ch] leading-relaxed text-ink">{topic.explanation}</p>
      </header>

      <Blueprint
        key={topic.id}
        diagram={topic.diagram}
        label={`Design diagram: ${topic.title}`}
        activeNodes={view.activeNodes}
        previousNodes={view.previousNodes}
        visitedNodes={view.visitedNodes}
        mood={view.mood}
      />

      <section className={cx(ui.card, "grid grid-cols-1 gap-3 p-4")} aria-label="Scenario">
        <div className="grid gap-1">
          <p className="text-xs font-semibold text-brand">Scenario</p>
          <h4 className="text-lg leading-snug">{topic.scenario.title}</h4>
          <p className="max-w-[68ch] text-sm leading-normal text-ink-2">{topic.scenario.setting}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {state.playing ? (
            <Button variant="primary" className={PLAY} onClick={() => dispatch({ type: "pause" })}>
              <Pause size={16} aria-hidden="true" /> Pause
            </Button>
          ) : (
            <Button variant="primary" className={PLAY} onClick={() => dispatch({ type: "play" })}>
              <Play size={16} aria-hidden="true" /> {state.step < 0 ? "Play scenario" : finished ? "Play again" : "Resume"}
            </Button>
          )}
          <button type="button" className={ICON_BUTTON} onClick={() => dispatch({ type: "previous" })} aria-disabled={state.step < 0} aria-label="Previous step">
            <ChevronLeft size={16} aria-hidden="true" />
          </button>
          <ol className="flex flex-wrap gap-1.5" aria-label="Steps of the scenario">
            {steps.map((step, i) => (
              <li key={i}>
                <button
                  type="button"
                  className={cx("size-8 rounded-full border-[1.5px] text-xs font-bold tabular-nums transition duration-150", DOT[step.mood ?? "normal"][dotState(i, state.step)])}
                  data-mood={step.mood ?? "normal"}
                  data-state={dotState(i, state.step)}
                  aria-current={i === state.step ? "step" : undefined}
                  aria-label={`Step ${i + 1}${step.mood === "problem" ? ", what goes wrong" : step.mood === "fix" ? ", the fix" : ""}`}
                  onClick={() => dispatch({ type: "jump", step: i })}
                >
                  {i + 1}
                </button>
              </li>
            ))}
          </ol>
          <button type="button" className={ICON_BUTTON} onClick={() => dispatch({ type: "next" })} aria-disabled={finished} aria-label="Next step">
            <ChevronRight size={16} aria-hidden="true" />
          </button>
          {/* Always in place: a button that removed itself when pressed would leave keyboard focus on nothing. */}
          <button type="button" className={ICON_BUTTON} onClick={() => dispatch({ type: "reset" })} aria-disabled={state.step < 0} aria-label="Show the plain design">
            <RotateCcw size={15} aria-hidden="true" />
          </button>
        </div>

        {/* A floor under the caption, so the panel does not jump between a short step and a long one. */}
        <div className="min-h-18" aria-live="polite">
          <AnimatePresence mode="wait" initial={false}>
            {current ? (
              <motion.p
                key={state.step}
                className={cx("grid max-w-[68ch] gap-1 border-l-3 pl-3 leading-normal text-ink", mood.rule)}
                data-mood={current.mood ?? "normal"}
                initial={calm ? false : { opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={calm ? undefined : { opacity: 0, y: -6 }}
                transition={{ duration: 0.22 }}
              >
                <span className={cx("inline-flex items-center gap-1 text-xs font-semibold", mood.tag)}>
                  <MoodIcon size={14} aria-hidden="true" />
                  {mood.label} {state.step + 1} of {steps.length}
                </span>
                {current.text}
              </motion.p>
            ) : (
              <motion.p key="idle" className="max-w-[68ch] leading-normal text-ink-2" initial={false} animate={{ opacity: 1 }}>
                Press play to watch this scenario move through the design, one step at a time.
              </motion.p>
            )}
          </AnimatePresence>
        </div>

        <AnimatePresence initial={false}>
          {finished ? (
            <motion.p
              className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-2 overflow-hidden rounded-lg border border-stamp-line bg-stamp-tint p-3 text-sm leading-normal text-ink"
              initial={calm ? false : { opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={calm ? undefined : { opacity: 0, height: 0 }}
            >
              <Lightbulb size={16} aria-hidden="true" className="mt-0.5 text-stamp" />
              <span>
                <strong>Result.</strong> {topic.scenario.outcome}
              </span>
            </motion.p>
          ) : null}
        </AnimatePresence>
      </section>

      <p className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-3 rounded-xl border border-brand-line bg-brand-tint px-4 py-3 text-ink">
        <MessageSquareQuote size={18} aria-hidden="true" className="mt-0.5 text-brand" />
        <span className="leading-snug font-semibold">
          <span className="mb-0.5 block text-xs font-semibold text-brand-ink">Say it in the interview</span>
          {topic.takeaway}
        </span>
      </p>
    </article>
  );
}

/**
 * Every topic of a section as a deck: pick one from the list, read two sentences, watch the scenario on its
 * blueprint. The open topic is kept in the address (?topic=...), so a topic can be linked to.
 */
export function TopicDeck({ sectionId, topics, opened, onOpened }: { sectionId: SectionId; topics: Topic[]; opened?: Set<string>; onOpened?: (topicId: string) => void }) {
  const [params, setParams] = useSearchParams();
  const wanted = params.get("topic");
  const index = Math.max(
    0,
    topics.findIndex((topic) => topic.id === wanted),
  );
  const topic = topics[index];
  const list = useRef<HTMLOListElement>(null);
  const picker = useRef<HTMLElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  // Set when the next topic was asked for from the foot of the stage, which is a screen below where it begins.
  const fromFoot = useRef(false);

  const open = (i: number, foot = false) => {
    const next = topics[i];
    if (!next) return;
    fromFoot.current = foot;
    const search = new URLSearchParams(params);
    search.set("topic", next.id);
    setParams(search, { replace: true, preventScrollReset: true });
  };

  // The page keeps its place when the topic changes. From the foot of the stage that place is the end of the
  // topic just left, so the new one is brought to the top.
  useEffect(() => {
    if (!fromFoot.current) return;
    fromFoot.current = false;
    stage.current?.scrollIntoView?.({ block: "start" });
  }, [index]);

  // Keep the chosen topic in sight in the list, which scrolls sideways on a phone. Only the list is moved:
  // scrollIntoView would also pull the page up to the list when the topic was changed from further down.
  useEffect(() => {
    const box = picker.current;
    const current = list.current?.querySelector<HTMLElement>("[aria-current='true']");
    if (!box || !current) return;
    const frame = box.getBoundingClientRect();
    const item = current.getBoundingClientRect();
    const room = 8;
    if (item.left < frame.left) box.scrollLeft -= frame.left - item.left + room;
    else if (item.right > frame.right) box.scrollLeft += item.right - frame.right + room;
    if (item.top < frame.top) box.scrollTop -= frame.top - item.top + room;
    else if (item.bottom > frame.bottom) box.scrollTop += item.bottom - frame.bottom + room;
  }, [index]);

  if (!topic) return null;
  return (
    <div className="deck @container/deck min-w-0" data-section={sectionId}>
      <div className="grid grid-cols-[minmax(11rem,15rem)_minmax(0,1fr)] items-start gap-6 @max-[52rem]/deck:grid-cols-1 @max-[52rem]/deck:gap-4">
        {/* Beside the stage the list stays in view under the top bar and scrolls by itself; as a strip it scrolls sideways. */}
        <nav
          aria-label="Topics in this section"
          className="sticky top-16 max-h-[calc(100vh-5.25rem)] overflow-y-auto [scrollbar-width:thin] @max-[52rem]/deck:static @max-[52rem]/deck:max-h-none @max-[52rem]/deck:overflow-x-auto @max-[52rem]/deck:overflow-y-hidden @max-[52rem]/deck:pb-2"
          ref={picker}
        >
          <ol className="grid gap-0.5 @max-[52rem]/deck:flex @max-[52rem]/deck:gap-2" ref={list}>
            {topics.map((item, i) => (
              <li key={item.id} className="@max-[52rem]/deck:flex-none">
                <button type="button" className={PICK} aria-current={i === index ? "true" : undefined} data-opened={opened?.has(item.id) ? "yes" : "no"} onClick={() => open(i)}>
                  {/* A topic already opened carries a small mark, its number in green, so the learner sees what is left. */}
                  <span className={cx("font-mono text-xs tabular-nums", i === index ? "text-brand" : opened?.has(item.id) ? "font-bold text-stamp" : "text-ink-3")} aria-hidden="true">
                    {String(i + 1).padStart(2, "0")}
                  </span>
                  <span className="@max-[52rem]/deck:truncate">{item.title}</span>
                </button>
              </li>
            ))}
          </ol>
        </nav>

        {/* Brought to the top when the next topic is opened from the foot of the stage: the margin keeps it clear of the top bar. */}
        <div className="grid min-w-0 scroll-mt-18 grid-cols-1 gap-4" ref={stage}>
          <Stage key={topic.id} topic={topic} number={index + 1} total={topics.length} onOpened={onOpened} />
          {/* A long title is cut short with an ellipsis, so the two buttons always fit side by side. */}
          <div className="flex justify-between gap-3">
            <Button className="min-w-0" onClick={() => open(index - 1, true)} disabled={index === 0}>
              <ChevronLeft size={16} aria-hidden="true" className="shrink-0" />
              <span className="truncate leading-normal">{index > 0 ? topics[index - 1]!.title : "First topic"}</span>
            </Button>
            <Button className="min-w-0" onClick={() => open(index + 1, true)} disabled={index === topics.length - 1}>
              <span className="truncate leading-normal">{index < topics.length - 1 ? topics[index + 1]!.title : "Last topic"}</span>
              <ChevronRight size={16} aria-hidden="true" className="shrink-0" />
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
