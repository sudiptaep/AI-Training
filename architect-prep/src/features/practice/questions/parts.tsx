/**
 * Small pieces the question tools share: the status of a question as a chip, its attempts as dots,
 * the band a page opens with, a number that counts up, and the legend for a grid of status cells.
 * Below them, the class recipes the question pages have in common.
 */
import { Check, Minus, X, type LucideIcon } from "lucide-react";
import { animate, motion, useReducedMotion } from "motion/react";
import { useEffect, useRef, useState, type ComponentProps, type ReactNode } from "react";
import type { Attempt, QuestionStatus } from "../../../lib/study.ts";
import { Button, cx, ui } from "../../../ui/index.ts";

export const STATUS: Record<QuestionStatus, { label: string; icon: LucideIcon }> = {
  passed: { label: "Passed", icon: Check },
  missed: { label: "Missed", icon: X },
  untried: { label: "Not tried", icon: Minus },
};

/* ---------------- Recipes the question pages share ---------------- */

/** A mark by what it says: passed is green, missed is red, not tried is neutral. Each always comes with an icon or a word. */
export const MARK: Record<QuestionStatus, string> = {
  passed: "border-stamp-line bg-stamp-tint text-stamp",
  missed: "border-redline-line bg-redline-tint text-redline",
  untried: "border-line-2 bg-line-2 text-ink-2",
};
/** A page's blocks, one under another. */
export const STACK = "grid min-w-0 gap-6 *:min-w-0";
/** A line of small print under a picture or a list. */
export const CAPTION = "text-xs text-ink-2";
/** One fact about a run, as a chip on a band. */
export const FACT = "inline-flex items-center gap-1.5 rounded-full border border-brand-line bg-paper/70 px-3 py-1 text-xs font-semibold text-ink [&_svg]:text-brand";
/** A small square that shows a mark in a legend. */
export const KEY_MARK = "grid size-5 place-items-center rounded border";
/** A legend: what the marks of a grid mean. */
export const KEY_LIST = "flex flex-wrap gap-x-4 gap-y-2 text-xs text-ink-2 *:inline-flex *:items-center *:gap-1.5";

const EASE = [0.2, 0.7, 0.2, 1] as const;
const day = new Intl.DateTimeFormat(undefined, { day: "numeric", month: "short" });

/** "27 Nov" */
export const formatDay = (at: number) => day.format(at);

/**
 * True once a value has changed since the component first showed it. What the learner has just changed moves;
 * what was already on the page when it opened does not.
 */
function useChanged<T>(value: T): boolean {
  const first = useRef(value);
  const changed = useRef(false);
  if (first.current !== value) changed.current = true;
  return changed.current;
}

/** Passed, Missed or Not tried: an icon and a word, so the colour is never the only sign. */
export function StatusChip({ status }: { status: QuestionStatus }) {
  const calm = useReducedMotion();
  const changed = useChanged(status);
  const { label, icon: Icon } = STATUS[status];
  return (
    <motion.span
      key={status}
      className={cx("inline-flex items-center gap-1 rounded-full border py-0.5 pr-2 pl-1.5 text-xs font-semibold whitespace-nowrap", MARK[status])}
      data-status={status}
      initial={changed && !calm ? { scale: 0.7, opacity: 0 } : false}
      animate={{ scale: 1, opacity: 1 }}
      transition={{ duration: 0.28, ease: EASE }}
    >
      <Icon size={14} strokeWidth={2.6} aria-hidden="true" />
      {label}
    </motion.span>
  );
}

/** A question's attempts as a row of dots, oldest first: a tick for a pass, a cross for a miss. Draws nothing when there are none. */
export function AttemptDots({ attempts, max = 10 }: { attempts: Attempt[]; max?: number }) {
  const calm = useReducedMotion();
  const atMount = useRef(attempts.length);
  if (attempts.length === 0) return null;
  const shown = attempts.slice(-max);
  const earlier = attempts.length - shown.length;
  return (
    <ol className="inline-flex flex-wrap items-center gap-1" aria-label={`${attempts.length} ${attempts.length === 1 ? "attempt" : "attempts"}, oldest first`}>
      {earlier > 0 ? <li className="mr-0.5 text-xs text-ink-2">{earlier} earlier</li> : null}
      {shown.map((attempt, i) => {
        const n = earlier + i;
        const Icon = attempt.passed ? Check : X;
        const words = `${attempt.passed ? "Passed" : "Missed"} on ${formatDay(attempt.at)}`;
        return (
          <motion.li
            key={n}
            className="grid size-[1.15rem] place-items-center rounded-full bg-redline text-white data-[passed=true]:bg-stamp"
            data-passed={attempt.passed}
            title={words}
            initial={!calm && n >= atMount.current ? { scale: 0 } : false}
            animate={{ scale: 1 }}
            transition={{ duration: 0.3, ease: EASE }}
          >
            <Icon size={11} strokeWidth={3.2} aria-hidden="true" />
            <span className="visually-hidden">{words}</span>
          </motion.li>
        );
      })}
    </ol>
  );
}

/** The band a page leads with: the picture of where things stand, and the one thing to do next. */
export function Band({ children, className, label }: { children: ReactNode; className?: string; label: string }) {
  return (
    <section className={cx(ui.band, "relative grid min-w-0 gap-4 p-[clamp(1.1rem,3.2vw,2rem)] text-ink", className)} aria-label={label}>
      {children}
    </section>
  );
}

/** The one filled button on a band: the thing to do next. Takes every attribute of a `<button>`. */
export function BandButton({ className, ...rest }: ComponentProps<"button">) {
  return <Button variant="primary" className={className} {...rest} />;
}

/** A number that counts up to its value once. Screen readers get the final value only. */
export function CountUp({ value, suffix = "" }: { value: number; suffix?: string }) {
  const calm = useReducedMotion();
  const [shown, setShown] = useState(calm ? value : 0);
  useEffect(() => {
    if (calm) {
      setShown(value);
      return;
    }
    const controls = animate(0, value, { duration: 0.45, ease: "easeOut", onUpdate: (latest) => setShown(Math.round(latest)) });
    return () => controls.stop();
  }, [value, calm]);
  return (
    <>
      <span aria-hidden="true">
        {shown}
        {suffix}
      </span>
      <span className="visually-hidden">
        {value}
        {suffix}
      </span>
    </>
  );
}

/** What the marks in a grid of status cells mean. Pass extra entries for marks a page adds. */
export function StatusLegend({ extra = [] }: { extra?: { icon: LucideIcon; label: string }[] }) {
  return (
    <ul className={KEY_LIST} aria-label="What the marks mean">
      {(["passed", "missed", "untried"] as const).map((status) => {
        const { icon: Icon, label } = STATUS[status];
        return (
          <li key={status}>
            <span className={cx(KEY_MARK, MARK[status])} data-status={status}>
              <Icon size={12} strokeWidth={3} aria-hidden="true" />
            </span>
            {label}
          </li>
        );
      })}
      {extra.map(({ icon: Icon, label }) => (
        <li key={label}>
          <span className={cx(KEY_MARK, "border-transparent text-brand")} data-status="extra">
            <Icon size={12} aria-hidden="true" />
          </span>
          {label}
        </li>
      ))}
    </ul>
  );
}
