import { useEffect, useRef, useState, type ComponentProps, type ReactNode } from "react";
import { Link, type LinkProps } from "react-router-dom";
import { TONE, cx, type Tone } from "./cx.ts";

/* ---------------- Button ---------------- */

type Variant = "primary" | "secondary" | "quiet" | "inverse";
type Size = "md" | "sm";

const VARIANT: Record<Variant, string> = {
  primary: "border-transparent bg-brand text-white hover:bg-brand-ink hover:text-white",
  secondary: "border-line bg-paper text-ink hover:border-brand-line hover:bg-brand-tint hover:text-brand-ink",
  quiet: "border-transparent bg-transparent text-brand hover:bg-brand-tint hover:text-brand-ink",
  /* For use on a tinted band, where a white button would shout. */
  inverse: "border-brand-line bg-paper/70 text-brand-ink hover:bg-paper hover:text-brand-ink",
};

/**
 * How a button looks, without saying how it is laid out: use it for an element that is a button in everything but
 * its display (one that is hidden at some widths, say). `btn` and `btn--primary` are plain names kept for tests.
 */
export function buttonLook(variant: Variant = "secondary", size: Size = "md"): string {
  return cx(
    "btn",
    `btn--${variant}`,
    "items-center justify-center gap-2 rounded-lg border font-semibold leading-none whitespace-nowrap no-underline transition-colors",
    "disabled:cursor-not-allowed disabled:opacity-45 aria-disabled:cursor-not-allowed aria-disabled:opacity-45",
    size === "sm" ? "btn--sm min-h-8 px-3 text-xs" : cx("min-h-10 text-sm", variant === "quiet" ? "px-2" : "px-4"),
    VARIANT[variant],
  );
}

/** Takes every attribute of a `<button>`, including `ref`. */
export function Button({
  variant = "secondary",
  size = "md",
  className,
  type = "button",
  ...rest
}: ComponentProps<"button"> & { variant?: Variant; size?: Size }) {
  return <button type={type} className={cx("inline-flex", buttonLook(variant, size), className)} {...rest} />;
}

/** A router link that looks like a button. */
export function ButtonLink({
  variant = "secondary",
  size = "md",
  className,
  ...rest
}: LinkProps & { variant?: Variant; size?: Size }) {
  return <Link className={cx("inline-flex", buttonLook(variant, size), className)} {...rest} />;
}

/* ---------------- Sheet and title block ---------------- */

export type TitleBlockCell = { label: string; value: ReactNode; wide?: boolean };

/** The small grid of facts in a sheet's corner: sheet number, handbook pages, study weeks, quiz score. */
export function TitleBlock({ cells }: { cells: TitleBlockCell[] }) {
  return (
    // The cells sit a hair apart on a line-coloured ground, which draws the rules between them.
    <dl className="title-block grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-line bg-line">
      {cells.map((cell) => (
        <div key={cell.label} className={cx("title-block__cell min-w-0 bg-paper px-3 py-2 last:odd:col-span-2", cell.wide && "col-span-2")}>
          <dt className="label">{cell.label}</dt>
          <dd className="mt-0.5 text-sm font-bold tabular-nums text-ink">{cell.value}</dd>
        </div>
      ))}
    </dl>
  );
}

/**
 * One page of the set. Every top-level page renders exactly one Sheet (or a few stacked ones).
 * `kicker` is a short line above the title (for example "Module 4"); `lede` is the opening paragraph.
 * The sheet is a container named "sheet": lay a page out by the sheet's own width with `@max-[46rem]/sheet:...`,
 * because the sheet narrows when the Ask panel opens beside it.
 */
export function Sheet({
  title,
  kicker,
  lede,
  titleBlock,
  actions,
  children,
  className,
}: {
  title: ReactNode;
  kicker?: ReactNode;
  lede?: ReactNode;
  titleBlock?: TitleBlockCell[];
  actions?: ReactNode;
  children?: ReactNode;
  className?: string;
}) {
  return (
    <article className={cx("sheet @container/sheet relative min-w-0 rounded-2xl border border-line bg-paper p-[clamp(1.25rem,3.5vw,2.75rem)] shadow-card", className)}>
      <header className="sheet__head mb-6 grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-8 gap-y-6 border-b border-line pb-6 @max-[46rem]/sheet:grid-cols-1">
        <div className="sheet__title grid min-w-0 gap-3">
          {kicker ? <p className="sheet__kicker text-sm font-semibold text-brand">{kicker}</p> : null}
          <h1>{title}</h1>
          {lede ? <p className="sheet__lede max-w-[60ch] text-lg leading-relaxed text-ink-2">{lede}</p> : null}
          {actions ? <div className="sheet__actions mt-2 flex flex-wrap gap-2">{actions}</div> : null}
        </div>
        {titleBlock && titleBlock.length > 0 ? <TitleBlock cells={titleBlock} /> : null}
      </header>
      {children}
    </article>
  );
}

/* ---------------- Small bits ---------------- */

type TagTone = "neutral" | "guide" | "redline" | "stamp" | "ochre";
const TAG: Record<TagTone, string> = {
  neutral: "border-line bg-paper text-ink-2",
  guide: "border-brand-line bg-brand-tint text-brand-ink",
  redline: "border-redline-line bg-redline-tint text-redline",
  stamp: "border-stamp-line bg-stamp-tint text-stamp",
  ochre: "border-ochre-line bg-ochre-tint text-ochre",
};

export function Tag({ tone = "neutral", children }: { tone?: TagTone; children: ReactNode }) {
  return (
    <span className={cx("tag inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-semibold whitespace-nowrap", tone !== "neutral" && `tag--${tone}`, TAG[tone])}>
      {children}
    </span>
  );
}

/**
 * A thin progress bar. `label` is read by screen readers, e.g. "9 of 15 questions correct".
 * (`onPrussian` is from the dark theme and no longer changes anything.)
 */
export function Meter({ value, max, label, tone = "brand" }: { value: number; max: number; label: string; tone?: Tone; onPrussian?: boolean }) {
  const percent = max > 0 ? Math.min(100, Math.round((value / max) * 100)) : 0;
  return (
    <span className="meter block h-1.5 w-full overflow-hidden rounded-full bg-line" role="progressbar" aria-valuemin={0} aria-valuemax={max} aria-valuenow={value} aria-label={label}>
      <span className={cx("meter__fill block h-full rounded-full transition-[width] duration-300", TONE[tone].bg)} style={{ width: `${percent}%` }} />
    </span>
  );
}

/**
 * Says that something is missing and what to do about it.
 * Inside a Sheet the title is an h2. Pass `level={1}` when the empty state is the whole page, so the page still has an h1.
 */
export function EmptyState({ title, children, action, level = 2 }: { title: string; children?: ReactNode; action?: ReactNode; level?: 1 | 2 }) {
  const Heading = level === 1 ? "h1" : "h2";
  return (
    <div className="empty grid max-w-[68ch] justify-items-start gap-3 rounded-xl border border-dashed border-line bg-paper p-8 text-ink-2">
      <Heading className="text-xl font-bold tracking-tight">{title}</Heading>
      {children ? <div>{children}</div> : null}
      {action}
    </div>
  );
}

/** Copies text and confirms in the button itself: "Copy as Markdown" becomes "Copied". */
export function CopyButton({
  text,
  children = "Copy",
  variant = "secondary",
  size = "sm",
}: {
  text: string | (() => string);
  children?: ReactNode;
  variant?: Variant;
  size?: Size;
}) {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(typeof text === "function" ? text() : text);
      setState("copied");
    } catch {
      setState("failed");
    }
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setState("idle"), 2000);
  };

  return (
    <Button variant={variant} size={size} onClick={copy} aria-live="polite">
      {state === "copied" ? "Copied" : state === "failed" ? "Copy failed" : children}
    </Button>
  );
}

/** Saves text as a file from the browser. */
export function downloadText(filename: string, text: string, type = "text/plain;charset=utf-8") {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
