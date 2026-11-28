/**
 * Pieces the timed design round and the critique drill share: the class recipes of what both lay out the same
 * way, the band a running clock sits on, a segmented choice, a confirmation, a one-line design drawn as a flow,
 * a line of the handbook as separate points, and the clock's pause button.
 */
import { ChevronRight, Pause, Play, type LucideIcon } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { AlertDialog, RadioGroup } from "radix-ui";
import { useCallback, useId, useRef, useState, type ReactNode, type RefObject } from "react";
import type { CountdownControls } from "../../../lib/useCountdown.ts";
import { Button, cx, ui } from "../../../ui/index.ts";
import { designStages, splitPoints } from "./handbook.ts";

/* ---------------- Looks the two tools share ---------------- */

// A radio card, whatever its layout: a paper control that takes the brand tint when it is the one chosen.
const PICK =
  "group/pick min-w-0 rounded-lg border border-line bg-paper px-4 py-3 text-left text-ink transition-colors hover:border-brand-line data-[state=checked]:border-brand-line data-[state=checked]:bg-brand-tint";

/** Class recipes for what both pages lay out the same way: the record, the pickers, fields and the row of actions. */
export const shared = {
  /** The blocks of a page, one under another, none of them wider than the page. */
  stack: "grid min-w-0 grid-cols-1 gap-6",
  caption: "text-sm text-ink-2",
  /** The record at the top of a page: a ring, then a picture beside it. */
  record: "grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-6 gap-y-4 @max-[34rem]/sheet:grid-cols-1 @max-[34rem]/sheet:justify-items-center",
  /** Picking one of a few things: a grid of radio cards. */
  picks: "grid grid-cols-[repeat(auto-fit,minmax(min(100%,15rem),1fr))] gap-3",
  pick: cx(PICK, "grid content-start gap-2"),
  /** The same card as one line: for choices that are a sentence each. */
  pickRow: cx(PICK, "flex flex-wrap items-center gap-x-3 gap-y-2"),
  pickHead: "flex items-center gap-2",
  /** The radio's own mark: an empty ring, filled when chosen. */
  pickDot:
    "size-4 flex-none rounded-full border-[1.5px] border-ink-3 bg-paper group-data-[state=checked]/pick:border-brand group-data-[state=checked]/pick:bg-brand group-data-[state=checked]/pick:inset-ring-3 group-data-[state=checked]/pick:inset-ring-paper",
  pickNumber: "text-xs font-semibold text-ink-2",
  pickTitle: "text-base font-bold leading-tight text-ink group-data-[state=checked]/pick:text-brand-ink",
  pickTags: "mt-auto flex flex-wrap gap-1.5 pt-1",
  fieldLabel: ui.label,
  field: ui.field,
  /** The row of actions that closes a block, with a note beside the buttons. */
  go: "flex flex-wrap items-center gap-3 border-t border-line-2 pt-4",
  goNote: "grow basis-56 text-sm text-ink-2",
  /** Takes focus after a row is removed; it is not a control, so it shows no ring. */
  pastWrap: "outline-none",
  /** A few numbered lines to write: the failure modes of a drill, the comments of the code review. */
  lines: "grid min-w-0 gap-2",
  linesLegend: cx(ui.label, "mb-2"),
  line: "grid grid-cols-[auto_minmax(0,1fr)] gap-2",
  lineNumber: "grid size-7 place-items-center rounded-md border-[1.5px] border-ink-3 text-sm font-bold tabular-nums text-ink",
} as const;

/* ---------------- Dates ---------------- */

const dayFormat = new Intl.DateTimeFormat(undefined, { day: "numeric", month: "short" });
const dayYearFormat = new Intl.DateTimeFormat(undefined, { day: "numeric", month: "short", year: "numeric" });

/** "27 Nov", with the year once it is not this year. */
export function dayLabel(at: number, now = Date.now()): string {
  const date = new Date(at);
  return date.getFullYear() === new Date(now).getFullYear() ? dayFormat.format(date) : dayYearFormat.format(date);
}

/* ---------------- Announcements ---------------- */

/**
 * One polite live region for a page. Render `region` once, where it stays mounted, and call `announce` when
 * something changes that a screen reader user could not otherwise know: a step moved, a target missed, time up.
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

/* ---------------- The band ---------------- */

/**
 * The band a running clock sits on: the page's lead block while a round or a drill is under way.
 * It is a container named "band", so what is inside it can be laid out by the band's own width
 * (`@max-[36rem]/band:grid-cols-1`). Lay out its inside with the page's own classes.
 */
export function Band({ label, className, children }: { label: string; className?: string; children: ReactNode }) {
  return (
    <section className={cx(ui.band, "@container/band grid min-w-0 gap-y-6 p-[clamp(1.15rem,3.2vw,2rem)] text-ink", className)} aria-label={label}>
      {children}
    </section>
  );
}

/** The small line above a heading in the band. */
export function BandKicker({ children }: { children: ReactNode }) {
  return <p className="text-sm font-semibold text-brand-ink">{children}</p>;
}

/* ---------------- Segmented choice ---------------- */

export type SegmentOption<T extends string> = { value: T; label: string; icon?: LucideIcon };

const SEGMENT_SIZE = { md: "min-h-9 px-4 text-sm", sm: "min-h-8 px-3 text-xs" } as const;
// One option of the control. A contrast theme removes fills, so there the chosen option is outlined as well.
const SEGMENT =
  "relative inline-flex items-center justify-center rounded-lg font-semibold text-ink-2 transition-colors data-[state=unchecked]:hover:bg-paper data-[state=unchecked]:hover:text-ink data-[state=checked]:text-brand-ink forced-colors:data-[state=checked]:outline-2 forced-colors:data-[state=checked]:-outline-offset-2 forced-colors:data-[state=checked]:outline-[color:Highlight]";

/** One of a few options, drawn as a single control. `value` may be "" while nothing is chosen. */
export function Segmented<T extends string>({
  label,
  value,
  onChange,
  options,
  size = "md",
}: {
  label: string;
  value: T | "";
  onChange: (value: T) => void;
  options: SegmentOption<T>[];
  size?: "md" | "sm";
}) {
  const id = useId();
  const calm = useReducedMotion();
  return (
    <RadioGroup.Root
      className="inline-flex max-w-full flex-wrap gap-0.5 rounded-xl border border-line bg-mist p-1"
      data-size={size}
      value={value}
      onValueChange={(next) => onChange(next as T)}
      aria-label={label}
      orientation="horizontal"
    >
      {options.map(({ value: option, label: name, icon: Icon }) => (
        <RadioGroup.Item key={option} value={option} className={cx(SEGMENT, SEGMENT_SIZE[size])}>
          {option === value ? (
            <motion.span
              layoutId={`${id}-thumb`}
              className="absolute inset-0 rounded-lg border border-brand-line bg-brand-tint"
              transition={{ duration: calm ? 0 : 0.2, ease: [0.2, 0.7, 0.2, 1] }}
              aria-hidden="true"
            />
          ) : null}
          <span className="relative inline-flex items-center gap-1.5 whitespace-nowrap">
            {Icon ? <Icon size={16} aria-hidden="true" /> : null}
            {name}
          </span>
        </RadioGroup.Item>
      ))}
    </RadioGroup.Root>
  );
}

/* ---------------- Confirmation ---------------- */

/** True while keyboard focus is nowhere: on the page itself, as it is after the focused element has gone. */
const focusIsLost = () => !document.activeElement || document.activeElement === document.body;

/**
 * Asks before something that cannot be taken back. Focus starts on the way out that changes nothing, and goes
 * back to the button that opened it. When confirming removes that button from the page, name the place focus
 * should land in `focusAfterConfirm`.
 *
 * The dialog is opened by its `open` prop, with no Radix Trigger, so Radix has nowhere to send focus when it
 * closes. The element that had focus when it opened is remembered here instead.
 */
export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  children,
  confirm,
  cancel,
  onConfirm,
  focusAfterConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  children?: ReactNode;
  confirm: string;
  cancel: string;
  onConfirm: () => void;
  focusAfterConfirm?: RefObject<HTMLElement | null>;
}) {
  const confirmed = useRef(false);
  const opener = useRef<HTMLElement | null>(null);
  return (
    <AlertDialog.Root open={open} onOpenChange={onOpenChange}>
      <AlertDialog.Portal>
        <AlertDialog.Overlay className="fixed inset-0 z-60 bg-ink/45" />
        <AlertDialog.Content
          className="fixed top-1/2 left-1/2 z-61 grid w-[min(26rem,calc(100vw-2rem))] -translate-x-1/2 -translate-y-1/2 gap-3 rounded-xl border border-line bg-paper p-6 shadow-overlay"
          onOpenAutoFocus={() => {
            // Runs before focus moves into the dialog: what has focus now is what opened it.
            opener.current = document.activeElement instanceof HTMLElement && !focusIsLost() ? document.activeElement : null;
          }}
          onCloseAutoFocus={(event) => {
            // In development React runs this clean-up once while the dialog is still open. Nothing has closed then.
            if (event.target instanceof Node && event.target.isConnected) return;
            const after = confirmed.current ? focusAfterConfirm?.current : null;
            const target = after ?? (opener.current?.isConnected ? opener.current : null);
            confirmed.current = false;
            opener.current = null;
            // Focus that something else has already placed, such as the heading of the next screen, stays where it is.
            if (!target || !focusIsLost()) return;
            event.preventDefault();
            target.focus();
          }}
        >
          <AlertDialog.Title className="text-xl">{title}</AlertDialog.Title>
          <AlertDialog.Description className="text-sm leading-normal text-ink-2">{children}</AlertDialog.Description>
          <div className="mt-2 flex flex-wrap justify-end gap-2">
            <AlertDialog.Cancel asChild>
              <Button variant="secondary">{cancel}</Button>
            </AlertDialog.Cancel>
            <AlertDialog.Action asChild>
              <Button
                variant="primary"
                onClick={() => {
                  confirmed.current = true;
                  onConfirm();
                }}
              >
                {confirm}
              </Button>
            </AlertDialog.Action>
          </div>
        </AlertDialog.Content>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}

/* ---------------- Handbook lines as pictures ---------------- */

// One stage of a design and the arrow that leads to it.
const STAGE = "inline-flex min-w-0 items-center";
const ARROW = "mx-px flex-none text-ink-3";
const BOX = "min-w-0 rounded-lg border border-brand-line bg-paper leading-tight font-medium text-ink wrap-anywhere";

/**
 * A one-line design ("a → b → c") drawn as boxes joined by arrows.
 * (`onDark` is from the dark theme and no longer changes anything.)
 */
export function Flow({ design, label }: { design: string; label: string; onDark?: boolean }) {
  const { stages, aside } = designStages(design);
  if (stages.length === 0) return null;
  return (
    <div className="grid min-w-0 gap-2">
      <ol className="flex flex-wrap gap-y-1.5" aria-label={label}>
        {stages.map((stage, i) => (
          <li key={i} className={STAGE}>
            {i > 0 ? <ChevronRight size={16} className={ARROW} aria-hidden="true" /> : null}
            <span className={cx(BOX, "px-2.5 py-1 text-sm")}>{stage}</span>
          </li>
        ))}
      </ol>
      {aside ? <p className="text-xs text-ink-2">{aside}</p> : null}
    </div>
  );
}

/**
 * The same flow for inside a button, which may hold no list: the boxes are drawn for the eye, and the design is
 * given once in words for a screen reader.
 */
export function FlowInline({ design }: { design: string }) {
  const { stages, aside } = designStages(design);
  if (stages.length === 0) return null;
  return (
    <span className="flex flex-wrap gap-y-1">
      <span className="visually-hidden">
        Design: {stages.join(", then ")}
        {aside ? `; ${aside}` : ""}.
      </span>
      {stages.map((stage, i) => (
        <span key={i} className={STAGE} aria-hidden="true">
          {i > 0 ? <ChevronRight size={16} className={ARROW} /> : null}
          <span className={cx(BOX, "px-1.5 py-0.5 text-xs")}>{stage}</span>
        </span>
      ))}
    </span>
  );
}

const POINT_TONE = {
  neutral: "border-line bg-paper",
  redline: "border-redline-line bg-redline-tint",
  guide: "border-brand-line bg-brand-tint",
} as const;

/**
 * One line of the handbook as its separate points.
 * (`onDark` is from the dark theme and no longer changes anything.)
 */
export function Points({ text, label, tone = "neutral" }: { text: string; label: string; tone?: "neutral" | "redline" | "guide"; onDark?: boolean }) {
  const points = splitPoints(text);
  if (points.length === 0) return null;
  return (
    <ul className="flex flex-wrap gap-1.5" data-tone={tone} aria-label={label}>
      {points.map((point, i) => (
        <li key={i} className={cx("rounded-full border px-2.5 py-0.5 text-xs leading-normal text-ink wrap-anywhere", POINT_TONE[tone])}>
          {point}
        </li>
      ))}
    </ul>
  );
}

/* ---------------- The clock's button ---------------- */

/**
 * Pause while the clock runs, resume while it is paused, nothing once time is up. For the band.
 * `idleLabel` names the button before the clock has been started, for a clock that is being picked up again.
 */
export function PauseButton({ countdown, onChange, idleLabel = "Start the clock" }: { countdown: CountdownControls; onChange?: (paused: boolean) => void; idleLabel?: string }) {
  if (countdown.status === "running") {
    return (
      <Button
        variant="inverse"
        onClick={() => {
          countdown.pause();
          onChange?.(true);
        }}
      >
        <Pause size={16} aria-hidden="true" /> Pause
      </Button>
    );
  }
  if (countdown.status === "paused" || countdown.status === "idle") {
    return (
      <Button
        variant="inverse"
        onClick={() => {
          countdown.start();
          onChange?.(false);
        }}
      >
        <Play size={16} aria-hidden="true" /> {countdown.status === "idle" ? idleLabel : "Resume"}
      </Button>
    );
  }
  return null;
}
