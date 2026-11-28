import { ChevronLeft, ChevronRight, Flag, History, MessageSquare, TriangleAlert } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { useEffect, useReducer, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { askClaude, useTutorName } from "../../../lib/chat.ts";
import { DESIGN_STEPS } from "../../../lib/study.ts";
import { formatClock, spokenTime } from "../../../lib/timer.ts";
import { useCountdown } from "../../../lib/useCountdown.ts";
import { Button, TimeDial, cx, ui } from "../../../ui/index.ts";
import { cases, framework } from "./handbook.ts";
import { Band, BandKicker, ConfirmDialog, PauseButton, Points } from "./parts.tsx";
import { nudges, startRun, stepRun, type RoundPlan, type Run } from "./round.ts";
import { Scale, StepTracker } from "./RoundTimeline.tsx";

// A line that speaks up while the round runs: a missed target, or where a round that was left had got to.
const NOTICE = "grid grid-cols-[auto_minmax(0,1fr)] items-center gap-2 rounded-lg border px-3 py-2 leading-snug font-semibold text-ink";
// A key of the keyboard, as the hint names it.
const KEY = "inline-block min-w-6 rounded border border-brand-line bg-paper px-1 text-center font-sans text-ink";

/** Keys pressed while typing, choosing in a group that uses arrows itself, or inside a dialog or the Ask panel are not ours. */
const NOT_OURS = "input, textarea, select, [contenteditable='true'], [role='alertdialog'], [role='dialog'], [role='radiogroup'], [role='toolbar'], [role='tablist'], #ask-claude";

/** A key held down repeats. On a button that moves the round on, only the first press counts. */
const firstPressOnly = (event: ReactKeyboardEvent) => {
  if (event.repeat && event.key === "Enter") event.preventDefault();
};

/**
 * The round while the clock runs. It is looked at in glances by someone who is speaking, so it shows four
 * things and nothing else: the time left, the step being answered, the two time targets, and where the steps fell.
 *
 * `resume` is a round that was left part-way: it opens on the step and the second it had reached, with the clock
 * paused. `onProgress` is told the state of the round every second, so the page can write it down.
 */
export function RoundRun({
  plan,
  resume = null,
  onProgress,
  onFinish,
  onAnnounce,
}: {
  plan: RoundPlan;
  resume?: { run: Run; elapsed: number } | null;
  onProgress?: (run: Run, elapsed: number) => void;
  onFinish: (run: Run, timeUp: boolean) => void;
  onAnnounce: (message: string) => void;
}) {
  const total = plan.minutes * 60;
  // The clock counts down what was left of the round, so the seconds elapsed are still the total less what it shows.
  const [leftAt] = useState(() => (resume ? Math.min(total - 1, Math.max(0, Math.floor(resume.elapsed))) : null));
  const countdown = useCountdown(total - (leftAt ?? 0));
  const [run, dispatch] = useReducer(stepRun, undefined, () => resume?.run ?? startRun());
  const [direction, setDirection] = useState(1);
  const [confirming, setConfirming] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const nextButton = useRef<HTMLButtonElement>(null);
  const endButton = useRef<HTMLButtonElement>(null);
  const focusWasOnNext = useRef(false);
  const finished = useRef(false);
  const calm = useReducedMotion();
  const tutor = useTutorName();

  const elapsed = total - countdown.seconds;
  const last = run.ends.length - 1;
  const step = DESIGN_STEPS[run.step]!;
  const cues = framework[run.step]?.cues ?? [];
  const chosenCase = cases.find((item) => item.id === plan.caseId);
  const missed = nudges(run, elapsed);
  const clockRunning = countdown.status === "running";
  // A round that was left waits, paused, until the learner takes it up again.
  const waitingToResume = leftAt !== null && countdown.status === "idle";

  // The clock starts with the screen: pressing "Start the round" was the signal. A round picked up again stays paused.
  const startClock = countdown.start;
  useEffect(() => {
    if (leftAt === null) startClock();
    else onAnnounce(`This round was left at ${spokenTime(leftAt)}. The clock is paused. Resume when you are ready.`);
    heading.current?.focus();
    // Once, when the round opens.
  }, []);

  // Closing or reloading the tab while the clock runs asks first. The round itself is kept either way.
  useEffect(() => {
    if (!clockRunning) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      // Older browsers ask only when this is set.
      event.returnValue = true;
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [clockRunning]);

  const finish = (timeUp: boolean) => {
    if (finished.current) return;
    finished.current = true;
    onFinish(stepRun(run, { type: "finish", elapsed: timeUp ? total : elapsed }), timeUp);
  };
  const next = () => {
    if (run.step >= last) return;
    focusWasOnNext.current = document.activeElement === nextButton.current;
    setDirection(1);
    dispatch({ type: "next", elapsed });
  };
  const back = () => {
    if (run.step === 0) return;
    setDirection(-1);
    dispatch({ type: "back" });
  };

  // On the last step "Next step" goes away. If focus was on it, it moves to the button that takes its place.
  // That button always asks before it ends the round, so a second press of Enter ends nothing.
  useEffect(() => {
    if (run.step === last && focusWasOnNext.current) endButton.current?.focus();
    focusWasOnNext.current = false;
  }, [run.step, last]);

  // Time up ends the round.
  useEffect(() => {
    if (countdown.status === "done") finish(true);
  });

  // The round is written down as it goes: each step, each second. Leaving the page loses nothing.
  useEffect(() => {
    if (!finished.current) onProgress?.(run, elapsed);
    // The page's own handler changes with every render; the round and the clock are what matter.
  }, [run, elapsed]);

  // Left and right arrows move between steps from anywhere on the page.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      // A held key repeats: one press moves one step.
      if (event.repeat) return;
      if (confirming || event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
      if (event.target instanceof Element && event.target.closest(NOT_OURS)) return;
      event.preventDefault();
      if (event.key === "ArrowRight") next();
      else back();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  });

  // Say the step when it changes, and each time target the moment it is missed.
  const saidStep = useRef(run.step);
  useEffect(() => {
    if (saidStep.current === run.step) return;
    saidStep.current = run.step;
    onAnnounce(`Step ${run.step + 1} of ${DESIGN_STEPS.length}: ${DESIGN_STEPS[run.step]!.name}.`);
  }, [run.step, onAnnounce]);

  const said = useRef(new Set<string>());
  const missedKey = missed.map((nudge) => nudge.target).join(",");
  useEffect(() => {
    // A round that has just ended has one thing to say, and it has been said: a missed target is no longer news.
    if (finished.current) return;
    for (const nudge of missed) {
      if (!said.current.has(nudge.target)) onAnnounce(nudge.text);
    }
    said.current = new Set(missed.map((nudge) => nudge.target));
    // Only when the set of missed targets changes, not every second.
  }, [missedKey]);

  const askFollowUp = () =>
    askClaude({
      draft: `I am ${Math.max(1, Math.round(elapsed / 60))} minutes into a timed system design round on this prompt: "${plan.label}". I am on step ${run.step + 1} of ${DESIGN_STEPS.length}, "${step.name}". Play the interviewer: ask me one follow-up question that pushes on this step. Do not answer it for me.`,
      context: { kind: "section", sectionId: "case-studies" },
      label: "System design case studies",
      send: true,
    });

  return (
    <>
      <Band label="Round in progress" className="grid-cols-1">
        <header className="grid justify-items-start gap-2">
          <BandKicker>
            {plan.minutes}-minute round{plan.ranBy === "other" ? ", run by another person" : ""}
          </BandKicker>
          {/* The heading takes focus when the round opens and shows no ring: nothing can be done with it. */}
          <h2 ref={heading} tabIndex={-1} className="text-2xl leading-tight outline-none">
            {plan.label}
          </h2>
          {chosenCase ? <Points text={chosenCase.requirements} label="Requirements" /> : null}
        </header>

        {/* The dial beside the step; in a narrow band, above it. */}
        <div className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-8 gap-y-4 @max-[36rem]/band:grid-cols-1">
          <div className="grid justify-items-center gap-2">
            <TimeDial seconds={countdown.seconds} total={total} label="Time left in the round" size={208} />
            <p className="text-sm tabular-nums text-ink-2">{countdown.status === "paused" || waitingToResume ? "Paused" : `${formatClock(elapsed)} used`}</p>
          </div>

          <div className="grid min-w-0 gap-3">
            <BandKicker>
              Step {run.step + 1} of {DESIGN_STEPS.length}
            </BandKicker>
            <motion.div key={run.step} className="grid gap-3" initial={calm ? false : { opacity: 0, x: 18 * direction }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.26, ease: [0.2, 0.7, 0.2, 1] }}>
              {/* The step's name is the biggest thing on the band, sized by the band's own width. */}
              <h3 className="text-[clamp(1.7rem,6cqi,2.6rem)] leading-[1.08] font-extrabold tracking-tight">{step.name}</h3>
              {cues.length > 0 ? (
                <ul className="flex flex-wrap gap-1.5" aria-label="What to cover in this step">
                  {cues.map((cue) => (
                    <li key={cue} className="rounded-full border border-brand-line bg-paper px-2.5 py-0.5 text-sm leading-snug text-ink wrap-anywhere">
                      {cue}
                    </li>
                  ))}
                </ul>
              ) : null}
            </motion.div>

            {/* A round picked up again: where its clock stood when it was left. */}
            {waitingToResume ? (
              <p className={cx(NOTICE, "border-ochre-line bg-ochre-tint")}>
                <History size={18} className="text-ochre" aria-hidden="true" />
                You left this round at {formatClock(leftAt)}. The clock is paused.
              </p>
            ) : null}

            {/* A missed time target: one redline, said once. */}
            {missed.map((nudge) => (
              <motion.p key={nudge.target} className={cx(NOTICE, "border-redline-line bg-redline-tint")} initial={calm ? false : { opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3 }}>
                <TriangleAlert size={18} className="text-redline" aria-hidden="true" />
                {nudge.text}
              </motion.p>
            ))}

            <div className={ui.row}>
              {/* Not "disabled": a button that disables itself while focused strands a keyboard user. */}
              <Button variant="inverse" onClick={back} aria-disabled={run.step === 0} aria-label="Back to the step before">
                <ChevronLeft size={18} aria-hidden="true" />
              </Button>
              {/* The one filled button on the band is the way forward: the next step, then the end of the round. */}
              {run.step < last ? (
                <Button ref={nextButton} variant="primary" onClick={next} onKeyDown={firstPressOnly}>
                  Next step <ChevronRight size={18} aria-hidden="true" />
                </Button>
              ) : null}
              <PauseButton countdown={countdown} idleLabel={leftAt === null ? undefined : "Resume"} onChange={(paused) => onAnnounce(paused ? `Clock paused with ${spokenTime(countdown.seconds)} left.` : "Clock running.")} />
              <Button ref={endButton} variant={run.step === last ? "primary" : "inverse"} onClick={() => setConfirming(true)} onKeyDown={firstPressOnly}>
                <Flag size={16} aria-hidden="true" /> End the round
              </Button>
            </div>
            <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-ink-2">
              <span aria-hidden="true">
                <kbd className={KEY}>←</kbd> <kbd className={KEY}>→</kbd>
              </span>
              <span className="visually-hidden">Left and right arrow keys</span> move between steps.
              {tutor === "Claude" ? (
                <button
                  type="button"
                  className="ml-3 inline-flex items-center gap-1.5 rounded py-1 text-xs font-semibold text-brand underline underline-offset-[0.18em] hover:text-brand-ink @max-[36rem]/band:ml-0"
                  onClick={askFollowUp}
                >
                  <MessageSquare size={16} aria-hidden="true" /> Ask Claude for a follow-up question
                </button>
              ) : null}
            </p>
          </div>
        </div>

        <Scale minutes={plan.minutes} elapsed={elapsed} run={run} />
        <StepTracker run={run} elapsed={elapsed} />
      </Band>

      <ConfirmDialog open={confirming} onOpenChange={setConfirming} title="End the round now?" confirm="End the round" cancel="Keep going" onConfirm={() => finish(false)}>
        {`${formatClock(countdown.seconds)} is left on the clock. You go straight to scoring, at step ${run.step + 1} of ${DESIGN_STEPS.length}.`}
      </ConfirmDialog>
    </>
  );
}
