import { Check, ChevronLeft, ChevronRight, Pause, Play, RotateCcw, X } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { Dialog } from "radix-ui";
import { useRef, useState } from "react";
import type { Story } from "../../../lib/study.ts";
import { useCountdown } from "../../../lib/useCountdown.ts";
import { Button, TimeDial, cx, ui } from "../../../ui/index.ts";
import { LETTER, NOTE } from "./shared.tsx";
import { REHEARSAL_SECONDS, STORY_PARTS } from "./storyModel.ts";

// A square button that holds only an icon: close, previous question, next question.
const ICON_BUTTON = "grid size-10 flex-none place-items-center rounded-lg border border-line bg-paper text-ink-2 transition-colors hover:border-brand-line hover:bg-brand-tint hover:text-brand-ink";

/**
 * Two minutes on the clock for one story, said aloud. The story's own lines are there to glance at, with a
 * behavioral question from the handbook to answer it to. Recording the rehearsal is the learner's call:
 * the clock running out means the story is too long, not that it is done.
 *
 * The page opens the dialog by rendering it, with no Radix Trigger, so Radix has nowhere to send focus when it
 * closes. The element that had focus when it opened (the story's Rehearse button) is remembered here instead.
 */
export function RehearseDialog({
  story,
  questions,
  startAt,
  onClose,
  onRecord,
}: {
  story: Story;
  questions: { id: string; question: string }[];
  /** Which question shows first, so a story is not always rehearsed to the same one. */
  startAt: number;
  onClose: () => void;
  /** Called with the seconds used when the learner records the rehearsal. */
  onRecord: (usedSeconds: number) => void;
}) {
  const timer = useCountdown(REHEARSAL_SECONDS);
  const calm = useReducedMotion();
  const [asked, setAsked] = useState(questions.length ? startAt % questions.length : 0);
  const question = questions[asked];
  const running = timer.status === "running";
  const idle = timer.status === "idle";
  const over = timer.status === "done";
  const step = (by: number) => setAsked((at) => (at + by + questions.length) % questions.length);
  const opener = useRef<HTMLElement | null>(null);

  return (
    <Dialog.Root open onOpenChange={(open) => (open ? undefined : onClose())}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-60 bg-ink/45" />
        <Dialog.Content
          asChild
          onOpenAutoFocus={() => {
            // Runs before focus moves into the dialog: what has focus now is what opened it.
            const active = document.activeElement;
            opener.current = active instanceof HTMLElement && active !== document.body ? active : null;
          }}
          onCloseAutoFocus={(event) => {
            // In development React runs this clean-up once while the dialog is still open. Nothing has closed then.
            if (event.target instanceof Node && event.target.isConnected) return;
            const target = opener.current?.isConnected ? opener.current : null;
            opener.current = null;
            // Focus that something else has already placed stays where it is.
            if (!target || (document.activeElement && document.activeElement !== document.body)) return;
            event.preventDefault();
            target.focus();
          }}
        >
          {/* A paper card over the page. It measures itself, so the clock sits beside the lines only when there is room. */}
          <motion.div
            className="@container/dialog fixed inset-0 z-61 m-auto grid h-fit max-h-[calc(100dvh-1.5rem)] w-[min(45rem,calc(100vw-1.5rem))] gap-4 overflow-y-auto rounded-2xl border border-line bg-paper p-[clamp(1rem,4vw,1.75rem)] text-ink shadow-overlay"
            initial={calm ? false : { opacity: 0, y: 18, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.26, ease: [0.2, 0.7, 0.2, 1] }}
          >
            <header className="flex items-start justify-between gap-3">
              <div>
                <p className={ui.label}>Rehearse aloud</p>
                <Dialog.Title>{story.title}</Dialog.Title>
              </div>
              <Dialog.Close asChild>
                <button type="button" className={ICON_BUTTON} aria-label="Close without recording">
                  <X size={18} aria-hidden="true" />
                </button>
              </Dialog.Close>
            </header>
            <Dialog.Description className="text-sm text-ink-2">Two minutes. Situation, task, action, then the result with its number.</Dialog.Description>

            {question ? (
              <div className={cx(ui.well, "grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 p-3")}>
                <p className={cx(ui.label, "flex flex-wrap justify-between gap-x-3")}>
                  Tell it as the answer to
                  <span>
                    Question {asked + 1} of {questions.length}
                  </span>
                </p>
                <p className="col-start-1 text-lg font-semibold leading-snug text-ink" aria-live="polite">
                  {question.question}
                </p>
                {questions.length > 1 ? (
                  <div className="col-start-2 row-span-2 row-start-1 flex gap-2">
                    <button type="button" className={ICON_BUTTON} onClick={() => step(-1)} aria-label="Previous question">
                      <ChevronLeft size={18} aria-hidden="true" />
                    </button>
                    <button type="button" className={ICON_BUTTON} onClick={() => step(1)} aria-label="Next question">
                      <ChevronRight size={18} aria-hidden="true" />
                    </button>
                  </div>
                ) : null}
              </div>
            ) : null}

            <div className="grid justify-items-center gap-4 @min-[34rem]/dialog:grid-cols-[auto_minmax(0,1fr)] @min-[34rem]/dialog:items-center @min-[34rem]/dialog:justify-items-stretch @min-[34rem]/dialog:gap-6">
              <div className="grid justify-items-center gap-3">
                <TimeDial seconds={timer.seconds} total={REHEARSAL_SECONDS} label="Rehearsal clock" size={168} />
                <div className="flex flex-wrap justify-center gap-2">
                  {/* One button that changes its job, so keyboard focus stays on it. It is the main action until the clock has started; after that, recording is. */}
                  <Button variant={idle ? "primary" : "secondary"} onClick={running ? timer.pause : timer.start}>
                    {running ? <Pause size={16} aria-hidden="true" /> : <Play size={16} aria-hidden="true" />}
                    {running ? "Pause" : timer.status === "paused" ? "Resume" : over ? "Start again" : "Start the two minutes"}
                  </Button>
                  <Button aria-disabled={idle} onClick={idle ? undefined : timer.reset}>
                    <RotateCcw size={16} aria-hidden="true" /> Reset
                  </Button>
                </div>
              </div>

              <ol className="grid w-full gap-2" aria-label="Your lines">
                {STORY_PARTS.map((part) => {
                  const line = story[part.key].trim();
                  return (
                    <li key={part.key} className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-2" data-empty={line ? undefined : "yes"}>
                      {/* A line not written yet is a redline blank, as on the story's card. */}
                      <span className={cx(LETTER, line ? "bg-brand-tint text-brand-ink" : "border border-dashed border-redline bg-redline-tint text-redline")} aria-hidden="true">
                        {part.letter}
                      </span>
                      <span>
                        <span className={cx(ui.label, "block")}>{part.label}</span>
                        <span className={cx("block wrap-anywhere", line ? "text-base leading-snug text-ink" : "text-sm text-redline")}>{line || (part.key === "number" ? "Number missing" : "Not written yet")}</span>
                      </span>
                    </li>
                  );
                })}
              </ol>
            </div>

            {over ? (
              <p className={cx(NOTE.redline, "font-semibold")} role="alert">
                Time is up. A story runs under two minutes: cut a line.
              </p>
            ) : null}

            <footer className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-line-2 pt-4">
              <p className="text-sm text-ink-2">{idle ? "Start the clock, tell the story, then record it." : "Finished telling it?"}</p>
              <Button variant="primary" disabled={idle} onClick={() => onRecord(REHEARSAL_SECONDS - timer.seconds)}>
                <Check size={16} aria-hidden="true" /> Record this rehearsal
              </Button>
            </footer>
          </motion.div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
