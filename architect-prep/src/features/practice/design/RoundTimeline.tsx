import { Check, CircleAlert, Clock } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import type { CSSProperties } from "react";
import { DESIGN_STEPS } from "../../../lib/study.ts";
import { formatClock } from "../../../lib/timer.ts";
import { cx } from "../../../ui/index.ts";
import { LAYERS_DEADLINE, LAYERS_STEP, REQUIREMENTS_STEP, REQUIREMENTS_WINDOW, layersTarget, requirementsTarget, type Run, type TargetState } from "./round.ts";

// The rule: a tick a minute and a longer one every five, as two gradients that repeat with the round's minutes (--minutes).
const TRACK =
  "relative border-b-2 border-ink bg-bottom-left bg-no-repeat bg-size-[100%_52%,100%_26%] bg-[repeating-linear-gradient(90deg,var(--color-ink-2)_0_1px,transparent_1px_calc(500%/var(--minutes))),repeating-linear-gradient(90deg,var(--color-brand-line)_0_1px,transparent_1px_calc(100%/var(--minutes)))]";
// The requirements window, 5:00 to 8:00. Its colour says where the target stands; the tracker says it in words.
const ZONE =
  "absolute inset-y-0 border-x-2 border-ink-2 bg-ink-2/15 data-[state=due]:border-brand data-[state=due]:bg-brand/20 data-[state=met]:border-stamp data-[state=met]:bg-stamp/20 data-[state=late]:border-redline data-[state=late]:bg-redline/20 data-[state=early]:border-ochre data-[state=early]:bg-ochre/20";
// The layers deadline at 10:00: a dashed line with a small flag at its top, both in the text colour.
const DEADLINE =
  "absolute -top-2 bottom-0 border-l-2 border-dashed border-current text-ink-2 data-[state=met]:text-stamp data-[state=late]:text-redline before:absolute before:top-0 before:left-0 before:border-[0.3rem] before:border-transparent before:border-l-current before:content-['']";

/**
 * The round as a drafting scale: minutes along a rule, the two time targets drawn on it (a band from 5:00 to
 * 8:00 for requirements, a line at 10:00 for the layers), and a numbered mark where each step ended.
 * `small` draws a shorter rule, for a round in a list. The scale is a container: below 30rem of its own width it
 * numbers only every fifteen minutes.
 */
export function Scale({ minutes, elapsed, run, small }: { minutes: number; elapsed: number; run: Run; small?: boolean }) {
  const total = minutes * 60;
  const at = (seconds: number) => `${Math.min(100, Math.max(0, (seconds / total) * 100))}%`;
  const marks = Array.from({ length: Math.floor(minutes / 5) + 1 }, (_, i) => i * 5);
  const ended = run.ends.flatMap((end, i) => (end === null ? [] : [`step ${i + 1} at ${formatClock(end)}`]));
  const label = [
    `Timeline of the ${minutes}-minute round.`,
    `Requirements target ${formatClock(REQUIREMENTS_WINDOW.from)} to ${formatClock(REQUIREMENTS_WINDOW.to)}; layers target ${formatClock(LAYERS_DEADLINE)}.`,
    ended.length > 0 ? `Ended: ${ended.join(", ")}.` : "No step has ended yet.",
  ].join(" ");

  return (
    <div className="@container w-full min-w-0 pt-6" role="img" aria-label={label}>
      <div className={cx(TRACK, small ? "h-7" : "h-9")} style={{ "--minutes": minutes } as CSSProperties}>
        {/* See-through, so the ticks under the time already used still show. */}
        <span className="absolute inset-y-0 left-0 bg-brand/15 transition-[width] duration-300 ease-linear" style={{ width: at(elapsed) }} />
        <span className={ZONE} data-state={requirementsTarget(run, elapsed)} style={{ left: at(REQUIREMENTS_WINDOW.from), width: at(REQUIREMENTS_WINDOW.to - REQUIREMENTS_WINDOW.from) }} />
        <span className={DEADLINE} data-state={layersTarget(run, elapsed)} style={{ left: at(LAYERS_DEADLINE) }} />
        {run.ends.map((end, i) =>
          end === null ? null : (
            // Marks alternate above and below the rule, so two steps ended close together stay readable.
            <span
              key={i}
              className="absolute -top-6 grid size-5 -translate-x-1/2 place-items-center rounded-full bg-ink text-xs font-bold tabular-nums text-white data-[side=below]:top-0.5"
              data-side={i % 2 === 0 ? "above" : "below"}
              style={{ left: at(end) }}
            >
              {i + 1}
            </span>
          ),
        )}
        {run.finishedAt === null ? <span className="absolute -inset-y-1.5 -ml-px w-0.5 bg-brand transition-[left] duration-300 ease-linear" style={{ left: at(elapsed) }} /> : null}
      </div>
      <div className="relative mt-1 h-5 text-xs tabular-nums text-ink-2">
        {marks.map((mark) => (
          <span key={mark} className="absolute -translate-x-1/2 first:translate-x-0 last:-translate-x-full @max-[30rem]:data-[major=no]:hidden" data-major={mark % 15 === 0 ? "yes" : "no"} style={{ left: at(mark * 60) }}>
            {mark}
          </span>
        ))}
      </div>
    </div>
  );
}

/** What a step's line in the tracker says about time: when it was first closed, or the target it is working to. */
function timeLine(i: number, run: Run, elapsed: number): { text: string; state: TargetState | "plain" } | null {
  const end = run.ends[i] ?? null;
  const target = i === REQUIREMENTS_STEP ? requirementsTarget(run, elapsed) : i === LAYERS_STEP ? layersTarget(run, elapsed) : null;
  if (end !== null) {
    const verdict = target === "met" ? ", on time" : target === "early" ? ", early" : target === "late" ? ", late" : "";
    return { text: `Ended ${formatClock(end)}${verdict}`, state: target ?? "plain" };
  }
  if (i === REQUIREMENTS_STEP) {
    if (target === "late") return { text: `Past ${formatClock(REQUIREMENTS_WINDOW.to)}`, state: "late" };
    return { text: target === "due" ? "Wrap up: 5-8 min" : "Target 5-8 min", state: target ?? "waiting" };
  }
  if (i === LAYERS_STEP) {
    if (target === "late") return { text: `Past ${formatClock(LAYERS_DEADLINE)}`, state: "late" };
    return { text: `Draw by ${formatClock(LAYERS_DEADLINE)}`, state: "waiting" };
  }
  return null;
}

type StepState = "todo" | "done" | "current";

// A cell of the tracker: paper while it waits, tinted once done, cobalt for the one being answered.
const STEP: Record<StepState, string> = {
  todo: "bg-paper text-ink-2",
  done: "bg-brand-tint text-ink",
  current: "bg-brand text-white",
};
const STEP_NUMBER: Record<StepState, string> = {
  todo: "border-ink-3",
  done: "border-brand bg-brand text-white",
  current: "border-white bg-white text-brand-ink",
};
// The time under a step's name. A target that was missed is a redline chip, which reads on every cell.
const STEP_TIME: Record<TargetState | "plain", string> = {
  plain: "text-ink-2",
  waiting: "text-ink-2",
  due: "font-bold text-brand-ink",
  met: "text-stamp",
  early: "text-ochre",
  late: "-ml-1.5 rounded-md bg-redline-tint px-1.5 font-bold text-redline",
};

/** The eight steps in a row, with the current one marked and the two time targets on the steps they belong to. */
export function StepTracker({ run, elapsed }: { run: Run; elapsed: number }) {
  const calm = useReducedMotion();
  return (
    // Two rows of four; in a narrower band four rows of two; on a phone a list, with each step's time under its name.
    <ol className="grid grid-cols-4 gap-2 @max-[44rem]/band:grid-cols-2 @max-[27rem]/band:grid-cols-1 @max-[27rem]/band:gap-1" aria-label="The eight steps of the answer framework">
      {DESIGN_STEPS.map((step, i) => {
        // A step keeps the time it was first closed at, so one that was gone back from still reads as done.
        const state: StepState = i === run.step ? "current" : run.ends[i] !== null ? "done" : "todo";
        const line = timeLine(i, run, elapsed);
        const late = line?.state === "late";
        const Mark = late ? CircleAlert : line?.state === "met" ? Check : Clock;
        return (
          <li
            key={step.name}
            className={cx(
              "relative grid min-h-15 grid-cols-[auto_minmax(0,1fr)] content-start gap-x-2 gap-y-0.5 rounded-lg border px-3 py-2 @max-[27rem]/band:min-h-0 @max-[27rem]/band:py-1.5",
              STEP[state],
              // A step that ran late keeps a redline edge.
              state === "current" ? "border-brand" : late ? "border-redline" : state === "done" ? "border-brand-line" : "border-line",
            )}
            data-state={state}
            aria-current={state === "current" ? "step" : undefined}
          >
            {/* The cobalt of the current step slides from the step before. */}
            {state === "current" ? (
              <motion.span layoutId="round-step-cursor" className="pointer-events-none absolute -inset-px rounded-lg bg-brand" transition={{ duration: calm ? 0 : 0.3, ease: [0.2, 0.7, 0.2, 1] }} aria-hidden="true" />
            ) : null}
            <span className={cx("relative grid size-6 place-items-center rounded-full border-[1.5px] text-xs font-bold tabular-nums", STEP_NUMBER[state])}>
              <span className="visually-hidden">{state === "done" ? "Done: step " : state === "current" ? "Now: step " : "Step "}</span>
              {i + 1}
            </span>
            <span className="relative self-center text-sm leading-tight font-semibold">{step.name}</span>
            {line ? (
              <span
                className={cx(
                  "relative col-start-2 inline-flex items-center gap-1 justify-self-start text-xs tabular-nums",
                  late ? STEP_TIME.late : state === "current" ? (line.state === "due" ? "font-bold text-white" : "text-white") : STEP_TIME[line.state],
                )}
                data-state={line.state}
              >
                <Mark size={16} aria-hidden="true" />
                {line.text}
              </span>
            ) : null}
          </li>
        );
      })}
    </ol>
  );
}
