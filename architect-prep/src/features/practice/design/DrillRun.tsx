import { AlarmClock, ChevronDown, Circle, CircleAlert, Eye, EyeOff, Layers, MessageSquare, Save, TriangleAlert, Wrench } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { ToggleGroup } from "radix-ui";
import { Fragment, useEffect, useId, useRef, useState } from "react";
import { askClaude, useTutorName } from "../../../lib/chat.ts";
import { recordDrill } from "../../../lib/study.ts";
import { spokenTime } from "../../../lib/timer.ts";
import { useCountdown } from "../../../lib/useCountdown.ts";
import { Button, Panel, Tag, TimeDial, cx, ui } from "../../../ui/index.ts";
import { DRILL_MINUTES, FAILURE_MODES, hasAnswers, toDrillRecord, type DrillAnswers } from "./drill.ts";
import { antiPatterns, architecture, type ArchitecturePart, type DesignCase } from "./handbook.ts";
import { Band, BandKicker, ConfirmDialog, Flow, PauseButton, Points, shared } from "./parts.tsx";

// A box of the reference architecture, as a button. Pressed, it is redlined: dashed, washed and marked "Missing".
const LAYER =
  "group/layer grid min-h-12 w-full content-center gap-0.5 rounded-lg border-[1.5px] border-brand-line bg-paper px-3 py-2 text-left transition-colors data-[state=off]:hover:bg-brand-tint data-[state=on]:border-dashed data-[state=on]:border-redline data-[state=on]:bg-redline-tint";
// An anti-pattern, as a chip. Pressed, it turns ochre and swaps its ring for a warning sign.
const RISK =
  "inline-flex max-w-full items-start gap-2 rounded-lg border border-line bg-paper px-3 py-1.5 text-left text-sm leading-snug text-ink transition-colors data-[state=off]:hover:border-brand-line data-[state=off]:hover:bg-brand-tint data-[state=on]:border-ochre data-[state=on]:bg-ochre-tint data-[state=on]:font-semibold";
// The line under the dial: what the clock is doing.
const CLOCK_NOTE = "inline-flex min-h-10 items-center gap-1.5 text-sm";

export type DrillSubject = {
  id: string;
  /** How the drill reads in the record. */
  label: string;
  /** The handbook case whose design is reviewed and whose watch-outs are the comparison. */
  item: DesignCase;
  /** The drill on the learner's own platform: the same case, with the question "what failed and what you changed". */
  flagship: boolean;
};

/** One box of the reference architecture, as a button: pressed means the design under review is missing it. */
function LayerButton({ part, pressed }: { part: ArchitecturePart; pressed: boolean }) {
  const calm = useReducedMotion();
  return (
    <ToggleGroup.Item value={part.name} className={LAYER}>
      <span className="text-sm leading-tight font-bold text-ink wrap-anywhere">{part.name}</span>
      {part.hint ? <span className="text-xs leading-snug text-ink-2 group-data-[state=on]/layer:text-ink">{part.hint}</span> : null}
      {pressed ? (
        <motion.span className="inline-flex w-fit origin-left items-center gap-1 text-xs font-bold text-redline" initial={calm ? false : { opacity: 0, scale: 1.3 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.18 }}>
          <CircleAlert size={16} aria-hidden="true" /> Missing
        </motion.span>
      ) : null}
    </ToggleGroup.Item>
  );
}

/**
 * Twenty minutes with a design treated as someone else's proposal: press the layers it is missing, press the
 * anti-patterns it risks, name three failure modes and a first change, then compare with the handbook's watch-outs.
 */
export function DrillRun({ subject, onSaved, onLeave, onAnnounce }: { subject: DrillSubject; onSaved: () => void; onLeave: () => void; onAnnounce: (message: string) => void }) {
  const total = DRILL_MINUTES * 60;
  const countdown = useCountdown(total);
  const [missing, setMissing] = useState<string[]>([]);
  const [risks, setRisks] = useState<string[]>([]);
  const [modes, setModes] = useState<string[]>(() => Array.from({ length: FAILURE_MODES }, () => ""));
  const [firstChange, setFirstChange] = useState("");
  const [revealed, setRevealed] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const watchOuts = useRef<HTMLSpanElement>(null);
  const timeUpNote = useRef<HTMLParagraphElement>(null);
  // Whether keyboard focus is on the clock's button, which leaves the page when time runs out.
  const focusOnClock = useRef(false);
  const calm = useReducedMotion();
  const tutor = useTutorName();
  const ids = useId();
  const { item } = subject;
  const timeUp = countdown.status === "done";
  const answers: DrillAnswers = { subject: subject.label, missing, antiPatterns: risks, failureModes: modes, firstChange };

  // The clock starts with the screen: pressing "Start the drill" was the signal.
  const startClock = countdown.start;
  useEffect(() => {
    startClock();
    heading.current?.focus();
    // Once, when the drill opens.
  }, []);

  useEffect(() => {
    if (!timeUp) return;
    onAnnounce("Time is up. Reveal the watch-outs and compare.");
    // The Pause button has just gone. If focus was on it, it stays in the same place, on the line that replaced it.
    if (focusOnClock.current) timeUpNote.current?.focus();
    focusOnClock.current = false;
  }, [timeUp, onAnnounce]);

  // The watch-outs open below everything else: take the reader there.
  useEffect(() => {
    if (revealed) watchOuts.current?.focus();
  }, [revealed]);

  const reveal = () => {
    // Revealing ends the thinking, so the clock stops with it.
    countdown.pause();
    setRevealed(true);
    onAnnounce("The handbook's watch-outs are revealed.");
  };
  const save = () => {
    recordDrill(toDrillRecord(answers));
    onSaved();
  };
  const askForCheck = () =>
    askClaude({
      draft: [
        `I reviewed this design as if it were someone else's proposal (${subject.label}): "${item.design}".`,
        `Layers I said it is missing: ${missing.join(", ") || "none"}.`,
        `Anti-patterns I said it risks: ${risks.join("; ") || "none"}.`,
        `Most likely failure modes: ${
          modes
            .map((mode) => mode.trim())
            .filter(Boolean)
            .join("; ") || "none"
        }.`,
        `First thing I would change: ${firstChange.trim() || "nothing yet"}.`,
        "What did I miss, and is my first change the right one?",
      ].join("\n"),
      context: { kind: "section", sectionId: "case-studies" },
      label: "System design case studies",
    });

  return (
    <div className={shared.stack}>
      {/* The dial beside the proposal. The band is its own container, so it restacks by the sheet it sits in. */}
      <Band label="Drill in progress" className="grid-cols-[auto_minmax(0,1fr)] items-start gap-x-8 @max-[40rem]/sheet:grid-cols-1">
        <div className="grid justify-items-center gap-3">
          <TimeDial seconds={countdown.seconds} total={total} label="Time left in the drill" size={148} />
          {timeUp ? (
            // Takes focus from the Pause button it replaces, and shows no ring: it is not a control.
            <p ref={timeUpNote} tabIndex={-1} className={cx(CLOCK_NOTE, "font-bold text-redline outline-none")} data-state="up">
              <AlarmClock size={16} aria-hidden="true" /> Time is up
            </p>
          ) : revealed ? (
            <p className={cx(CLOCK_NOTE, "text-ink-2")}>Clock stopped</p>
          ) : (
            // A button that is removed while it has focus sends no blur, so this still reads true once it has gone.
            <span className="inline-flex" onFocus={() => (focusOnClock.current = true)} onBlur={() => (focusOnClock.current = false)}>
              <PauseButton countdown={countdown} onChange={(paused) => onAnnounce(paused ? `Clock paused with ${spokenTime(countdown.seconds)} left.` : "Clock running.")} />
            </span>
          )}
        </div>
        <div className="grid min-w-0 justify-items-start gap-3">
          <BandKicker>{subject.flagship ? `Your own platform, as the handbook draws it in Case ${item.number}` : "Someone else's proposal"}</BandKicker>
          {/* The heading takes focus when the drill opens and shows no ring: nothing can be done with it. */}
          <h2 ref={heading} tabIndex={-1} className="text-2xl leading-tight outline-none">
            {subject.label}
          </h2>
          {subject.flagship ? <p className="text-xl leading-snug text-ink">What failed, and what did you change?</p> : null}
          <Points text={item.requirements} label="Requirements" />
          <Flow design={item.design} label="The proposed design, stage by stage" />
          <p className="flex w-full items-center gap-2 border-t border-dashed border-brand-line pt-3 text-xs text-ink-2">
            {revealed ? <Eye size={16} className="flex-none" aria-hidden="true" /> : <EyeOff size={16} className="flex-none" aria-hidden="true" />}
            {revealed ? "The handbook's watch-outs are shown below." : "The handbook's watch-outs stay covered until you reveal them."}
          </p>
        </div>
      </Band>

      {/* The diagram is tall, so it takes one column to itself and the two shorter inputs stack beside it. */}
      <div className="grid grid-cols-2 items-start gap-4 @max-[46rem]/sheet:grid-cols-1">
        <Panel
          className="row-span-2 @max-[46rem]/sheet:row-span-1"
          title="What is missing?"
          icon={Layers}
          headingLevel={2}
          tone={missing.length > 0 ? "redline" : undefined}
          action={<Tag tone={missing.length > 0 ? "redline" : "neutral"}>{missing.length} marked missing</Tag>}
        >
          <ToggleGroup.Root type="multiple" value={missing} onValueChange={setMissing} className="grid gap-3" aria-label="Press each layer or cross-cutting concern this design is missing">
            <div className="grid gap-px">
              {architecture.layers.map((part, i) => (
                <Fragment key={part.name}>
                  {i > 0 ? <ChevronDown size={16} className="justify-self-center text-ink-3" aria-hidden="true" /> : null}
                  <LayerButton part={part} pressed={missing.includes(part.name)} />
                </Fragment>
              ))}
            </div>
            <div className="grid gap-2 rounded-lg border border-dashed border-ink-3 bg-mist p-3">
              <p className={ui.label}>Cross-cutting, wired into every layer</p>
              <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,7.25rem),1fr))] items-start gap-2">
                {architecture.concerns.map((part) => (
                  <LayerButton key={part.name} part={part} pressed={missing.includes(part.name)} />
                ))}
              </div>
            </div>
          </ToggleGroup.Root>
        </Panel>

        <Panel title="Which anti-patterns does it risk?" icon={TriangleAlert} headingLevel={2} tone={risks.length > 0 ? "ochre" : undefined} action={<Tag tone={risks.length > 0 ? "ochre" : "neutral"}>{risks.length} named</Tag>}>
          <ToggleGroup.Root type="multiple" value={risks} onValueChange={setRisks} className="flex flex-wrap gap-2" aria-label="Press each anti-pattern this design risks">
            {antiPatterns.map((text) => (
              <ToggleGroup.Item key={text} value={text} className={RISK}>
                {risks.includes(text) ? <TriangleAlert size={16} className="mt-0.5 flex-none text-ochre" aria-hidden="true" /> : <Circle size={16} className="mt-0.5 flex-none text-ink-3" aria-hidden="true" />}
                <span>{text}</span>
              </ToggleGroup.Item>
            ))}
          </ToggleGroup.Root>
        </Panel>

        <Panel title="What fails first, and what would you change?" icon={Wrench} headingLevel={2}>
          <fieldset className={shared.lines}>
            <legend className={shared.linesLegend}>The three most likely failure modes</legend>
            {modes.map((mode, i) => (
              <div key={i} className={cx(shared.line, "items-center")}>
                <span className={shared.lineNumber} aria-hidden="true">
                  {i + 1}
                </span>
                <input
                  type="text"
                  className={shared.field}
                  value={mode}
                  maxLength={200}
                  aria-label={`Failure mode ${i + 1}`}
                  onChange={(event) => setModes((current) => current.map((old, j) => (j === i ? event.target.value : old)))}
                />
              </div>
            ))}
          </fieldset>
          <div className="mt-2 grid gap-2">
            <label htmlFor={`${ids}-change`} className={shared.fieldLabel}>
              The first thing you would change
            </label>
            <input id={`${ids}-change`} type="text" className={shared.field} value={firstChange} maxLength={200} onChange={(event) => setFirstChange(event.target.value)} />
          </div>
        </Panel>
      </div>

      <AnimatePresence initial={false}>
        {revealed ? (
          <motion.div className="overflow-hidden" initial={calm ? false : { height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} transition={{ duration: 0.35, ease: [0.2, 0.7, 0.2, 1] }}>
            <Panel
              title={
                <span ref={watchOuts} tabIndex={-1} className="rounded-lg">
                  The handbook's watch-outs
                </span>
              }
              icon={Eye}
              tone="redline"
              headingLevel={2}
            >
              <Points text={item.watchOuts} label="The handbook's watch-outs" tone="redline" />
              <p className={shared.caption}>Compare them with your three failure modes, then save.</p>
            </Panel>
          </motion.div>
        ) : null}
      </AnimatePresence>

      <div className={shared.go}>
        {revealed ? (
          <>
            {/* A drill with nothing marked and nothing typed says nothing about the design: it is not one to count. */}
            <Button variant="primary" onClick={save} disabled={!hasAnswers(answers)}>
              <Save size={16} aria-hidden="true" /> Save the drill
            </Button>
            {/* Only Claude can judge a critique; the handbook on its own cannot. */}
            {tutor === "Claude" ? (
              <Button variant="secondary" onClick={askForCheck}>
                <MessageSquare size={16} aria-hidden="true" /> Ask Claude to check my critique
              </Button>
            ) : null}
          </>
        ) : (
          <Button variant="primary" onClick={reveal}>
            <Eye size={16} aria-hidden="true" /> Reveal the handbook's watch-outs
          </Button>
        )}
        <Button variant="quiet" onClick={() => (hasAnswers(answers) ? setLeaving(true) : onLeave())}>
          Leave without saving
        </Button>
        {revealed && !hasAnswers(answers) ? <p className={shared.goNote}>Mark a layer or an anti-pattern, or write a line, to save.</p> : null}
      </div>

      <ConfirmDialog open={leaving} onOpenChange={setLeaving} title="Leave this drill?" confirm="Leave the drill" cancel="Keep going" onConfirm={onLeave}>
        What you have marked and typed is not saved.
      </ConfirmDialog>
    </div>
  );
}
