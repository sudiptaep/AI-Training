import { BookOpen, CircleAlert, CircleCheck, Mic, Play, Square } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { recordNarrativeTake, setNarrative, type Study } from "../../../lib/study.ts";
import { Button, Panel, cx, ui } from "../../../ui/index.ts";
import { NOTE, Segments, TextBox } from "./shared.tsx";
import { useStopwatch } from "./stopwatch.ts";
import {
  NARRATIVE_SECONDS,
  NARRATIVE_TAKES,
  SHORTEST_TAKE_SECONDS,
  WHY_ROLE_SENTENCES,
  formatSeconds,
  narrativePace,
  paceLabel,
  sentenceCount,
  speakingSeconds,
  wordCount,
  type Pace,
} from "./storyModel.ts";

/** One lap of the dial is a minute, so the 30-second mark sits at the bottom, as on a stopwatch. */
const LAP_SECONDS = 60;
/** The take bars are drawn against 45 seconds, which puts the 30-second line two thirds of the way up. */
const TAKE_SCALE_SECONDS = 45;

// How a time reads against the 30 seconds: on the mark is green, over is red. The hand of the dial, and a take's bar.
const ARC: Record<Pace | "none", string> = { none: "stroke-brand", short: "stroke-brand", "on-mark": "stroke-stamp", over: "stroke-redline" };
const TAKE: Record<Pace, string> = { short: "bg-ochre", "on-mark": "bg-stamp", over: "bg-redline" };

/* ---------------- The dial ---------------- */

function StopwatchDial({ seconds, pace, label }: { seconds: number; pace: Pace | "none"; label: string }) {
  const size = 184;
  const stroke = 12;
  const centre = size / 2;
  const radius = centre - stroke / 2 - 12;
  const around = 2 * Math.PI * radius;
  const share = Math.min(1, Math.max(0, seconds / LAP_SECONDS));
  // The zone that counts as on the mark, drawn as a thin rim outside the track: 25 to 32 seconds.
  const rim = radius + stroke / 2 + 6;
  const rimAround = 2 * Math.PI * rim;
  const point = (at: number, distance: number) => {
    const angle = (at / LAP_SECONDS) * 2 * Math.PI - Math.PI / 2;
    return { x: centre + Math.cos(angle) * distance, y: centre + Math.sin(angle) * distance };
  };
  return (
    <div className="relative grid flex-none place-items-center" data-pace={pace} style={{ width: size, height: size }} role="timer" aria-label={label}>
      <svg className="absolute inset-0" width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
        <circle className="stroke-line" cx={centre} cy={centre} r={radius} strokeWidth={stroke} fill="none" />
        <circle
          className="stroke-stamp"
          cx={centre}
          cy={centre}
          r={rim}
          strokeWidth={3}
          fill="none"
          strokeDasharray={`${(7 / LAP_SECONDS) * rimAround} ${rimAround}`}
          strokeDashoffset={-(25 / LAP_SECONDS) * rimAround}
          transform={`rotate(-90 ${centre} ${centre})`}
        />
        {Array.from({ length: 12 }, (_, i) => {
          const at = i * 5;
          const inner = point(at, radius - stroke / 2 - (at === NARRATIVE_SECONDS ? 12 : 7));
          const outer = point(at, radius - stroke / 2 - 3);
          return <line key={at} className="stroke-ink-3 stroke-[1.5]" data-mark={at === NARRATIVE_SECONDS ? "yes" : undefined} x1={inner.x} y1={inner.y} x2={outer.x} y2={outer.y} />;
        })}
        <circle
          className={cx("transition-[stroke-dashoffset,stroke] duration-150 ease-linear", ARC[pace])}
          cx={centre}
          cy={centre}
          r={radius}
          strokeWidth={stroke}
          fill="none"
          strokeLinecap="round"
          strokeDasharray={around}
          strokeDashoffset={around * (1 - share)}
          transform={`rotate(-90 ${centre} ${centre})`}
        />
        {/* The 30-second mark, across the track at the bottom of the dial. */}
        <line className="stroke-ink stroke-[2.5]" x1={centre} y1={centre + radius - stroke / 2 - 3} x2={centre} y2={centre + radius + stroke / 2 + 9} />
      </svg>
      <span className="relative grid justify-items-center gap-0.5">
        <span className="font-mono text-4xl font-bold leading-none tabular-nums text-ink">{seconds.toFixed(1)}</span>
        <span className="text-xs text-ink-2">seconds</span>
        {/* The mark's own label, just above the line that crosses the track at the bottom of the dial. */}
        <span className="absolute top-full left-1/2 mt-1 -translate-x-1/2 rounded-full border border-line bg-paper px-1.5 text-xs font-bold whitespace-nowrap text-ink">{NARRATIVE_SECONDS} s</span>
      </span>
    </div>
  );
}

/* ---------------- Takes ---------------- */

function Takes({ takes }: { takes: number[] }) {
  const calm = useReducedMotion();
  return (
    <div className="grid gap-2">
      <p className="flex justify-between gap-2 text-xs font-semibold text-ink-2">
        <span>Five takes</span>
        <span>
          {takes.length} of {NARRATIVE_TAKES}
        </span>
      </p>
      {/* The dashed line across the five bars is 30 seconds. The bars are drawn against 45 seconds, so it sits a third of the way down. */}
      <ol className="relative grid grid-cols-5 gap-2 before:pointer-events-none before:absolute before:inset-x-0 before:top-[calc(3.25rem/3)] before:z-1 before:border-t-[1.5px] before:border-dashed before:border-ink before:content-['']">
        {Array.from({ length: NARRATIVE_TAKES }, (_, i) => {
          const take = takes[i];
          return (
            <li key={i} className="grid min-w-0 justify-items-center gap-1" data-pace={take === undefined ? "none" : narrativePace(take)}>
              <span className="relative block h-13 w-full overflow-hidden rounded-sm bg-paper inset-ring inset-ring-line" aria-hidden="true">
                {take === undefined ? null : (
                  <motion.span
                    className={cx("absolute inset-x-0 bottom-0", TAKE[narrativePace(take)])}
                    initial={calm ? false : { height: 0 }}
                    animate={{ height: `${Math.min(1, take / TAKE_SCALE_SECONDS) * 100}%` }}
                    transition={{ duration: 0.4, ease: [0.2, 0.7, 0.2, 1] }}
                  />
                )}
              </span>
              <span className={cx("text-xs font-semibold tabular-nums", take === undefined ? "text-ink-3" : "text-ink")} aria-hidden="true">
                {take === undefined ? "–" : formatSeconds(take)}
              </span>
              <span className="visually-hidden">{take === undefined ? `Take ${i + 1}: not timed yet` : `Take ${i + 1}: ${paceLabel(take)}`}</span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

/* ---------------- The stopwatch ---------------- */

function Watch({ narrative, announce }: { narrative: Study["narrative"]; announce: (text: string) => void }) {
  const watch = useStopwatch();
  const [slip, setSlip] = useState(false);
  const mainButton = useRef<HTMLButtonElement>(null);
  const running = watch.status === "running";
  const last = narrative.bestSeconds;
  // Idle, the dial holds the last time kept; running or just stopped, it shows the watch.
  const live = running || watch.ranOut || slip;
  const shown = live ? watch.seconds : (last ?? 0);
  const pace: Pace | "none" = shown > 0 ? narrativePace(shown) : "none";

  // The watch stops itself when it is left running; say so, since nothing was pressed.
  useEffect(() => {
    if (watch.ranOut) announce("The stopwatch stopped itself at 1 minute 30. That time was not kept.");
  }, [watch.ranOut, announce]);

  const start = () => {
    setSlip(false);
    watch.start();
    announce("Stopwatch running.");
  };
  const stopAndKeep = () => {
    const seconds = watch.stop();
    if (seconds === null) return;
    if (seconds < SHORTEST_TAKE_SECONDS) {
      setSlip(true);
      announce(`Stopped at ${formatSeconds(seconds)} seconds. Too short to be a take, so it was not kept.`);
      return;
    }
    recordNarrativeTake(seconds);
    announce(`Kept ${paceLabel(seconds)}.`);
  };
  const discard = () => {
    watch.reset();
    // The Discard button leaves the page with the running watch, so focus goes to the button that stays.
    mainButton.current?.focus();
    announce("Take discarded.");
  };

  const label = running ? `Stopwatch running: ${formatSeconds(shown)} seconds` : live || last === null ? `Stopwatch: ${formatSeconds(shown)} seconds` : `Last time kept: ${paceLabel(last)}`;

  return (
    // The stopwatch: an inset of its own, measured by itself so the dial sits beside the buttons only when there is room.
    <section className={cx(ui.well, "@container/watch min-w-0 p-4")} aria-label="Stopwatch for the narrative">
      <div className="grid justify-items-center gap-4 @min-[27rem]/watch:grid-cols-[auto_minmax(0,1fr)] @min-[27rem]/watch:items-center @min-[27rem]/watch:justify-items-stretch @min-[27rem]/watch:gap-6">
        <StopwatchDial seconds={shown} pace={pace} label={label} />
        <div className="grid w-full min-w-0 gap-3">
          {/* The icon says how the last time went: green on the mark, red over it, ochre for anything else that needs a look. */}
          <p
            className="flex min-h-[2.6em] items-center gap-1.5 text-sm leading-snug text-ink [&_svg]:flex-none [&_svg]:text-ochre data-[pace=on-mark]:[&_svg]:text-stamp data-[pace=over]:[&_svg]:text-redline"
            data-pace={running ? "none" : pace}
          >
            {running ? (
              "Running. Stop on your last word."
            ) : watch.ranOut ? (
              <>
                <CircleAlert size={16} aria-hidden="true" /> Stopped itself at 1:30. Not kept.
              </>
            ) : slip ? (
              <>
                <CircleAlert size={16} aria-hidden="true" /> Too short to be a take. Not kept.
              </>
            ) : last === null ? (
              "Say it aloud. Stop on your last word."
            ) : (
              <>
                {pace === "on-mark" ? <CircleCheck size={16} aria-hidden="true" /> : <CircleAlert size={16} aria-hidden="true" />} Last time: {paceLabel(last)}
              </>
            )}
          </p>
          <div className="flex flex-wrap gap-2">
            {/* One button that changes its job, so keyboard focus stays on it from start to stop. */}
            <Button ref={mainButton} variant="primary" onClick={running ? stopAndKeep : start}>
              {running ? (
                <>
                  <Square size={16} aria-hidden="true" /> Stop and keep the time
                </>
              ) : (
                <>
                  <Play size={16} aria-hidden="true" /> {last === null ? "Start the stopwatch" : "Time it again"}
                </>
              )}
            </Button>
            {running ? <Button onClick={discard}>Discard</Button> : null}
          </div>
          <Takes takes={narrative.takes ?? []} />
        </div>
      </div>
    </section>
  );
}

/* ---------------- The panel ---------------- */

/** The 30-second narrative: the words, a stopwatch for saying them aloud, and three sentences on why this role. */
export function NarrativePanel({ narrative, wording, announce }: { narrative: Study["narrative"]; wording: string; announce: (text: string) => void }) {
  const [confirming, setConfirming] = useState(false);
  const box = useRef<HTMLTextAreaElement>(null);
  const fillButton = useRef<HTMLButtonElement>(null);
  const keepButton = useRef<HTMLButtonElement>(null);
  // Where focus goes once the question about replacing the text has gone from the page.
  const afterConfirm = useRef<"box" | "button" | null>(null);

  useEffect(() => {
    if (confirming) keepButton.current?.focus();
    else if (afterConfirm.current === "box") box.current?.focus();
    else if (afterConfirm.current === "button") fillButton.current?.focus();
    afterConfirm.current = null;
  }, [confirming]);

  const fill = () => {
    setNarrative({ text: wording });
    announce("The handbook's wording is in the box. Change it until it is yours.");
  };
  const askToFill = () => {
    const own = narrative.text.trim();
    if (own && own !== wording) setConfirming(true);
    else {
      fill();
      box.current?.focus();
    }
  };

  const words = wordCount(narrative.text);
  const spoken = speakingSeconds(narrative.text);
  const sentences = sentenceCount(narrative.whyRole);

  return (
    <Panel title="Your 30-second narrative" icon={Mic} headingLevel={2}>
      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-4 @min-[54rem]/page:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] @min-[54rem]/page:gap-6">
        <div className="grid min-w-0 gap-3">
          <TextBox
            ref={box}
            label="Narrative"
            rows={6}
            value={narrative.text}
            onChange={(text) => setNarrative({ text })}
            hint={words === 0 ? "Who you are, what you have built, what you bring." : `${words} words. About ${spoken} seconds at a speaking pace${narrativePace(spoken) === "over" ? ", over the mark" : ""}.`}
          />
          {wording ? (
            confirming ? (
              <div className={cx(NOTE.ochre, "flex flex-wrap items-center gap-2")} role="group" aria-label="Replace your text with the handbook's wording?">
                <p className="grow basis-56">Replace your text with the handbook's wording?</p>
                <Button
                  size="sm"
                  variant="primary"
                  onClick={() => {
                    fill();
                    afterConfirm.current = "box";
                    setConfirming(false);
                  }}
                >
                  Replace my text
                </Button>
                <Button
                  size="sm"
                  ref={keepButton}
                  onClick={() => {
                    afterConfirm.current = "button";
                    setConfirming(false);
                  }}
                >
                  Keep my text
                </Button>
              </div>
            ) : (
              <Button size="sm" ref={fillButton} onClick={askToFill} className="justify-self-start">
                <BookOpen size={16} aria-hidden="true" /> Start from the handbook's wording
              </Button>
            )
          ) : null}
          <TextBox
            label="Why this role"
            rows={3}
            value={narrative.whyRole}
            onChange={(whyRole) => setNarrative({ whyRole })}
            flag={
              <Segments
                className="w-18"
                tone={sentences > WHY_ROLE_SENTENCES ? "ochre" : sentences === WHY_ROLE_SENTENCES ? "stamp" : "guide"}
                segments={Array.from({ length: WHY_ROLE_SENTENCES }, (_, i) => ({ filled: i < sentences }))}
                label={`${sentences} of ${WHY_ROLE_SENTENCES} sentences`}
              />
            }
            hint={
              sentences > WHY_ROLE_SENTENCES
                ? `${sentences} sentences. Cut it to three.`
                : sentences === 0
                  ? "Three sentences, for the kind of company you are targeting."
                  : `${sentences} of ${WHY_ROLE_SENTENCES} sentences.`
            }
          />
        </div>
        <Watch narrative={narrative} announce={announce} />
      </div>
    </Panel>
  );
}
