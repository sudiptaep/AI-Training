/**
 * Pieces the three trackers share: the summary band, a state chip, a strip of segments that fill,
 * labelled text fields that save as the learner types, a section that opens, and one live region a page.
 */
import { ChevronDown, type LucideIcon } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useCallback, useEffect, useId, useRef, useState, type ComponentProps, type ReactNode, type Ref } from "react";
import { Link } from "react-router-dom";
import { cx, ui } from "../../../ui/index.ts";

export type Tone = "neutral" | "guide" | "stamp" | "redline" | "ochre";

const EASE = [0.2, 0.7, 0.2, 1] as const;

/* ---------------- Looks used by more than one tracker ---------------- */

/** A line of advice in a tinted box: quiet until it applies, then ochre (caution) or redline (over a cap). */
export const NOTE = {
  quiet: "rounded-lg border border-line-2 bg-mist px-3 py-2 text-sm leading-snug text-ink-2",
  ochre: "rounded-lg border border-ochre-line bg-ochre-tint px-3 py-2 text-sm leading-snug text-ink",
  redline: "rounded-lg border border-redline-line bg-redline-tint px-3 py-2 text-sm leading-snug text-ink",
} as const;

/** The ring drawn round a label when the hidden tick box or radio button inside it has keyboard focus. */
export const FOCUS_WITHIN = "has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-brand";

/** A letter in a small square: S, T, A, R and # beside a story's lines. */
export const LETTER = "grid size-6 flex-none place-items-center rounded-md text-xs font-bold leading-none";

/* ---------------- Announcements ---------------- */

/**
 * One polite live region for a page. Render `region` once, where it stays mounted, and call `announce` when
 * something changes that a screen reader user could not otherwise know.
 */
export function useAnnouncer() {
  const [message, setMessage] = useState("");
  const flip = useRef(false);
  const announce = useCallback((text: string) => {
    // The same sentence twice in a row is still news the second time: a trailing space makes it a new string.
    flip.current = !flip.current;
    setMessage(text ? text + (flip.current ? "" : " ") : "");
  }, []);
  const region = (
    <p className="visually-hidden" role="status" aria-live="polite">
      {message}
    </p>
  );
  return { announce, region };
}

/* ---------------- Kicker ---------------- */

/** The line above a tracker's title: the way back to the practice hub, and the improvement it carries out. */
export function PracticeKicker({ improvement }: { improvement: string }) {
  return (
    <>
      <Link to="/practice">Practice</Link>
      <span aria-hidden="true"> · </span>
      <Link to={`/critique#${improvement}`}>Plan critique, improvement {improvement}</Link>
    </>
  );
}

/* ---------------- Band ---------------- */

/** The pale cobalt area a page opens with: the picture of where things stand. Lay it out with `className`. */
export function Band({ label, className, children }: { label: string; className?: string; children: ReactNode }) {
  return (
    <section className={cx(ui.band, "min-w-0 p-[clamp(1rem,4cqi,1.75rem)] text-ink", className)} aria-label={label}>
      {children}
    </section>
  );
}

/* ---------------- State chip ---------------- */

const CHIP: Record<Tone, string> = {
  neutral: "border-line bg-paper text-ink-2",
  guide: "border-brand-line bg-brand-tint text-brand-ink",
  stamp: "border-stamp-line bg-stamp-tint text-stamp",
  redline: "border-redline-line bg-redline-tint text-redline",
  ochre: "border-ochre-line bg-ochre-tint text-ochre",
};

/**
 * A state said twice: by its colour and by its icon and words. It pops once when the state changes.
 * (`onDark` is from the dark theme and no longer changes anything.)
 */
export function StateChip({ tone = "neutral", icon: Icon, children }: { tone?: Tone; icon?: LucideIcon; onDark?: boolean; children: string }) {
  const calm = useReducedMotion();
  // Nothing moves when the page first draws. After that, a chip whose words change is a new chip (the key) and pops in.
  const drawn = useRef(false);
  useEffect(() => {
    drawn.current = true;
  }, []);
  return (
    <motion.span
      key={children}
      className={cx("inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-semibold whitespace-nowrap", CHIP[tone])}
      data-tone={tone}
      initial={calm || !drawn.current ? false : { scale: 0.82, opacity: 0.3 }}
      animate={{ scale: 1, opacity: 1 }}
      transition={{ duration: 0.3, ease: EASE }}
    >
      {Icon ? <Icon size={14} aria-hidden="true" className="flex-none" /> : null}
      {children}
    </motion.span>
  );
}

/* ---------------- Segments ---------------- */

export type Segment = { filled: boolean; letter?: string; alert?: boolean };

const SEGMENT_FILL: Record<Tone, string> = { neutral: "bg-brand", guide: "bg-brand", stamp: "bg-stamp", redline: "bg-redline", ochre: "bg-ochre" };

/**
 * A strip of equal segments, each filling when its part is done. `label` is the whole strip in words, for a
 * screen reader. A segment with `alert` is drawn as a redline blank while it is empty.
 * (`onDark` is from the dark theme and no longer changes anything.)
 */
export function Segments({ segments, label, tone = "guide", className }: { segments: Segment[]; label: string; tone?: Tone; onDark?: boolean; className?: string }) {
  const calm = useReducedMotion();
  return (
    <div className={cx("flex min-w-0 gap-1", className)} data-tone={tone} role="img" aria-label={label}>
      {segments.map((segment, i) => {
        const blank = Boolean(segment.alert) && !segment.filled;
        return (
          <span key={i} className="grid min-w-0 flex-1 justify-items-center gap-1" data-filled={segment.filled ? "yes" : "no"} data-alert={blank ? "yes" : undefined} aria-hidden="true">
            <span className={cx("relative block h-2 w-full overflow-hidden rounded-full", blank ? "bg-redline-tint inset-ring inset-ring-redline" : "bg-line-2")}>
              <motion.span className={cx("absolute inset-0 origin-left rounded-full", SEGMENT_FILL[tone])} initial={false} animate={{ scaleX: segment.filled ? 1 : 0 }} transition={{ duration: calm ? 0 : 0.32, ease: EASE }} />
            </span>
            {segment.letter ? <span className={cx("text-xs font-bold leading-none", blank ? "text-redline" : segment.filled ? "text-ink" : "text-ink-2")}>{segment.letter}</span> : null}
          </span>
        );
      })}
    </div>
  );
}

/* ---------------- Fields ---------------- */

type FieldFrame = {
  label: string;
  /** A letter in a square before the label: S, T, A, R. */
  badge?: string;
  /** One line under the field. */
  hint?: ReactNode;
  /** Sits at the end of the label row: a chip that says the field is missing, for one. */
  flag?: ReactNode;
  /** Draws an empty field as a redline blank. */
  blank?: boolean;
  className?: string;
};

// The theme's field, and a blank that has to be filled, drawn like a review mark: `data-blank` says when.
const CONTROL = cx(
  ui.field,
  "block min-h-10 min-w-0 data-[blank=yes]:border-dashed data-[blank=yes]:border-redline data-[blank=yes]:bg-redline-tint data-[blank=yes]:hover:border-redline",
);

function Frame({ id, label, badge, hint, hintId, flag, className, children }: FieldFrame & { id: string; hintId: string; children: ReactNode }) {
  return (
    <div className={cx("grid min-w-0 gap-1.5", className)}>
      <div className="flex min-h-6 flex-wrap items-center justify-between gap-2">
        <label className="inline-flex items-center gap-2 text-sm font-semibold text-ink" htmlFor={id}>
          {badge ? (
            <span className={cx(LETTER, "bg-brand-tint text-brand-ink")} aria-hidden="true">
              {badge}
            </span>
          ) : null}
          {label}
        </label>
        {flag}
      </div>
      {children}
      {hint ? (
        <p className="text-xs leading-snug text-ink-2" id={hintId}>
          {hint}
        </p>
      ) : null}
    </div>
  );
}

/** A labelled one-line input. Every change goes straight to `onChange`, so nothing waits for a save button. */
export function TextInput({
  label,
  badge,
  hint,
  flag,
  blank,
  className,
  value,
  onChange,
  id,
  ref,
  ...rest
}: FieldFrame & { value: string; onChange: (value: string) => void; ref?: Ref<HTMLInputElement> } & Omit<ComponentProps<"input">, "value" | "onChange" | "className" | "ref">) {
  const own = useId();
  const fieldId = id ?? own;
  const hintId = `${fieldId}-hint`;
  return (
    <Frame id={fieldId} hintId={hintId} label={label} badge={badge} hint={hint} flag={flag} className={className}>
      <input
        type="text"
        {...rest}
        ref={ref}
        id={fieldId}
        // Figures line up: a date, a score, the number of a story.
        className={cx(CONTROL, "tabular-nums")}
        data-blank={blank && !value.trim() ? "yes" : undefined}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        aria-describedby={hint ? hintId : undefined}
      />
    </Frame>
  );
}

/** A labelled text box that grows with what is written in it. */
export function TextBox({
  label,
  badge,
  hint,
  flag,
  blank,
  className,
  value,
  onChange,
  id,
  rows = 3,
  ref,
  ...rest
}: FieldFrame & { value: string; onChange: (value: string) => void; ref?: Ref<HTMLTextAreaElement> } & Omit<ComponentProps<"textarea">, "value" | "onChange" | "className" | "ref">) {
  const own = useId();
  const fieldId = id ?? own;
  const hintId = `${fieldId}-hint`;
  return (
    <Frame id={fieldId} hintId={hintId} label={label} badge={badge} hint={hint} flag={flag} className={className}>
      <textarea
        {...rest}
        ref={ref}
        id={fieldId}
        rows={rows}
        // Grows with the text where the browser can do it; elsewhere it keeps its rows and can be dragged.
        className={cx(CONTROL, "field-sizing-content resize-y")}
        data-blank={blank && !value.trim() ? "yes" : undefined}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        aria-describedby={hint ? hintId : undefined}
      />
    </Frame>
  );
}

/* ---------------- A section that opens ---------------- */

/** A button that opens the block beneath it. The block is not in the page while it is closed. */
export function Disclosure({ summary, icon: Icon, open, onOpenChange, children }: { summary: ReactNode; icon?: LucideIcon; open: boolean; onOpenChange: (open: boolean) => void; children: ReactNode }) {
  const calm = useReducedMotion();
  const id = useId();
  return (
    <div className="grid min-w-0">
      <button
        type="button"
        className="inline-flex min-h-9 items-center gap-1.5 justify-self-start rounded-lg py-1 pr-2.5 pl-1.5 text-left text-sm font-semibold text-brand transition-colors hover:bg-brand-tint hover:text-brand-ink"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        onClick={() => onOpenChange(!open)}
      >
        <ChevronDown size={16} aria-hidden="true" className="flex-none transition-transform duration-200 data-[open=no]:-rotate-90" data-open={open ? "yes" : "no"} />
        {Icon ? <Icon size={16} aria-hidden="true" className="flex-none" /> : null}
        <span>{summary}</span>
      </button>
      <AnimatePresence initial={false}>
        {open ? (
          <motion.div
            id={id}
            // The body is clipped while it opens. The padding and the matching negative margin keep focus rings inside the clip.
            className="-mx-1.5 overflow-hidden p-1.5"
            initial={calm ? false : { height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={calm ? undefined : { height: 0, opacity: 0 }}
            transition={{ duration: 0.26, ease: EASE }}
          >
            {children}
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
