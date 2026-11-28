/**
 * The visual kit: the pieces pages use to show things as pictures instead of paragraphs.
 *
 *   <Tabs value onChange tabs={[{ value, label, count }]}> <TabPanel value="..."> ... </TabPanel> </Tabs>
 *   <Ring value={12} max={17} label="Questions passed" />
 *   <Stat label="Design rounds" value="3" hint="pass mark 12 of 16" icon={Timer} />
 *   <Panel title="This week" icon={CalendarDays}> ... </Panel>
 *   <Reveal> ... </Reveal>                       children rise in once, one after another
 *   <Bars rows={[{ label, value, max, tone }]} />  horizontal bars for comparing a few numbers
 *
 * Built on Radix (tabs) and Motion (movement), styled with Tailwind classes. Icons come from lucide-react; pass the
 * component, not an element. The `kit-...` class names carry no styles: they are plain names that tests look for.
 */
import type { LucideIcon } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { Tabs as RadixTabs } from "radix-ui";
import { Children, type ReactNode } from "react";
import { TONE, cx, type Tone as ThemeTone } from "./cx.ts";

/* ---------------- Tones ---------------- */

/** "prussian" and "guide" are the names from the first design; they are the brand and sky tones. */
type Tone = ThemeTone | "prussian" | "guide";
const toneOf = (tone: Tone | undefined): ThemeTone => (tone === undefined || tone === "prussian" ? "brand" : tone === "guide" ? "sky" : tone);

/* ---------------- Tabs ---------------- */

export type TabItem = { value: string; label: string; count?: number | string; icon?: LucideIcon };

export function Tabs({ value, onChange, tabs, label, children }: { value: string; onChange: (value: string) => void; tabs: TabItem[]; label: string; children: ReactNode }) {
  return (
    <RadixTabs.Root value={value} onValueChange={onChange} className="kit-tabs grid min-w-0 gap-6">
      <RadixTabs.List className="kit-tabs__list no-scrollbar flex gap-1 overflow-x-auto border-b border-line" aria-label={label}>
        {tabs.map(({ value: tab, label: name, count, icon: Icon }) => (
          <RadixTabs.Trigger
            key={tab}
            value={tab}
            className="kit-tabs__tab group/tab -mb-px inline-flex flex-none items-center gap-2 rounded-t-lg border-b-2 border-transparent px-3.5 py-2.5 text-sm font-semibold text-ink-2 transition-colors hover:bg-mist hover:text-ink data-[state=active]:border-brand data-[state=active]:text-brand-ink"
          >
            {Icon ? <Icon size={16} aria-hidden="true" /> : null}
            <span>{name}</span>
            {count !== undefined ? (
              <span className="kit-tabs__count rounded-full bg-line-2 px-1.5 text-xs leading-normal tabular-nums text-ink-2 group-data-[state=active]/tab:bg-brand-tint group-data-[state=active]/tab:text-brand-ink">
                {count}
              </span>
            ) : null}
          </RadixTabs.Trigger>
        ))}
      </RadixTabs.List>
      {children}
    </RadixTabs.Root>
  );
}

/** `keep` leaves the panel in the page while another tab is shown, so its state (a timer, ticked boxes) survives. */
export function TabPanel({ value, keep, children }: { value: string; keep?: boolean; children: ReactNode }) {
  return (
    <RadixTabs.Content value={value} className="kit-tabs__panel min-w-0 rounded-lg data-[state=inactive]:hidden" {...(keep ? { forceMount: true as const } : {})}>
      {children}
    </RadixTabs.Content>
  );
}

/* ---------------- Ring ---------------- */

/**
 * A progress ring with its number in the middle. `label` names it for screen readers and sits beneath it.
 * (`onDark` is from the dark theme and no longer changes anything.)
 */
export function Ring({
  value,
  max,
  label,
  size = 96,
  tone,
  suffix,
}: {
  value: number;
  max: number;
  label: string;
  size?: number;
  tone?: Tone;
  /** Shown after the number, e.g. "%" or "/16". Defaults to "/max". */
  suffix?: string;
  onDark?: boolean;
}) {
  const calm = useReducedMotion();
  const stroke = Math.max(6, Math.round(size / 11));
  const radius = (size - stroke) / 2;
  const around = 2 * Math.PI * radius;
  const share = max > 0 ? Math.min(1, Math.max(0, value / max)) : 0;
  // The figure is as large as the ring allows: a long one ("17.5/21 h") is set smaller so that it stays inside.
  const after = suffix ?? `/${max}`;
  const figureSize = Math.min(size * 0.27, (size - stroke * 2 - 10) / (0.62 * (String(value).length + after.length * 0.5)));
  return (
    <figure className="kit-ring grid justify-items-center gap-2" style={{ width: size }}>
      <div className="kit-ring__dial relative grid place-items-center" style={{ width: size, height: size }} role="img" aria-label={`${label}: ${value} of ${max}`}>
        <svg className="absolute inset-0" width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
          <circle className="kit-ring__track stroke-line" cx={size / 2} cy={size / 2} r={radius} strokeWidth={stroke} fill="none" />
          <motion.circle
            className={cx("kit-ring__arc", TONE[toneOf(tone)].stroke)}
            cx={size / 2}
            cy={size / 2}
            r={radius}
            strokeWidth={stroke}
            fill="none"
            strokeLinecap="round"
            strokeDasharray={around}
            initial={calm ? false : { strokeDashoffset: around }}
            animate={{ strokeDashoffset: around * (1 - share) }}
            transition={{ duration: 0.9, ease: [0.2, 0.7, 0.2, 1] }}
            transform={`rotate(-90 ${size / 2} ${size / 2})`}
          />
        </svg>
        <span className="kit-ring__value relative font-extrabold leading-none tracking-tight whitespace-nowrap tabular-nums text-ink" style={{ fontSize: figureSize }}>
          {value}
          <span className="kit-ring__suffix text-[0.5em] font-semibold text-ink-3">{after}</span>
        </span>
      </div>
      <figcaption className="kit-ring__label text-center text-xs font-semibold leading-tight text-ink-2">{label}</figcaption>
    </figure>
  );
}

/* ---------------- Time dial ---------------- */

export const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;

/**
 * A countdown shown as a ring that empties. It only draws: pair it with useCountdown from src/lib/useCountdown.ts,
 * which owns the time. The ring turns red in the last tenth.
 * (`onDark` is from the dark theme and no longer changes anything.)
 */
export function TimeDial({ seconds, total, label, size = 132 }: { seconds: number; total: number; label: string; size?: number; onDark?: boolean }) {
  const stroke = Math.max(6, Math.round(size / 13));
  const radius = (size - stroke) / 2;
  const around = 2 * Math.PI * radius;
  const share = total > 0 ? Math.min(1, Math.max(0, seconds / total)) : 0;
  const low = share <= 0.1;
  return (
    <div className={cx("kit-dial relative grid flex-none place-items-center", low && "kit-dial--low")} style={{ width: size, height: size }} role="timer" aria-label={`${label}: ${clock(seconds)} left`}>
      <svg className="absolute inset-0" width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
        <circle className="kit-dial__track stroke-line" cx={size / 2} cy={size / 2} r={radius} strokeWidth={stroke} fill="none" />
        <circle
          className={cx("kit-dial__arc transition-[stroke-dashoffset] duration-300 ease-linear", low ? "stroke-redline" : "stroke-brand")}
          cx={size / 2}
          cy={size / 2}
          r={radius}
          strokeWidth={stroke}
          fill="none"
          strokeLinecap="round"
          strokeDasharray={around}
          strokeDashoffset={around * (1 - share)}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </svg>
      <span className={cx("kit-dial__time relative font-mono font-bold tabular-nums", low ? "text-redline" : "text-ink")} style={{ fontSize: size * 0.22 }}>
        {clock(seconds)}
      </span>
    </div>
  );
}

/* ---------------- Stat and panel ---------------- */

export function Stat({ label, value, hint, icon: Icon, tone }: { label: string; value: ReactNode; hint?: ReactNode; icon?: LucideIcon; tone?: Tone }) {
  const look = TONE[toneOf(tone)];
  return (
    <div className="kit-stat grid grid-cols-[auto_minmax(0,1fr)] items-center gap-3 rounded-xl border border-line bg-paper px-4 py-3">
      {Icon ? (
        <span className={cx("kit-stat__icon grid size-9 place-items-center rounded-full", look.tint, look.text)} aria-hidden="true">
          <Icon size={18} />
        </span>
      ) : null}
      <span className={cx("kit-stat__body grid min-w-0", !Icon && "col-span-2")}>
        <span className="kit-stat__label text-xs font-semibold text-ink-2">{label}</span>
        <span className="kit-stat__value text-2xl font-extrabold leading-tight tracking-tight tabular-nums text-ink">{value}</span>
        {hint ? <span className="kit-stat__hint text-xs text-ink-2">{hint}</span> : null}
      </span>
    </div>
  );
}

/** A framed block smaller than a Sheet: one idea, a short title, optionally an action in its corner. */
export function Panel({
  title,
  icon: Icon,
  action,
  tone,
  children,
  className,
  headingLevel = 3,
}: {
  title: ReactNode;
  icon?: LucideIcon;
  action?: ReactNode;
  tone?: Tone;
  children?: ReactNode;
  className?: string;
  headingLevel?: 2 | 3 | 4;
}) {
  const Heading = `h${headingLevel}` as "h2" | "h3" | "h4";
  const look = TONE[toneOf(tone)];
  return (
    <section className={cx("kit-panel grid min-w-0 content-start gap-4 rounded-xl border border-line bg-paper p-5", className)}>
      <header className="kit-panel__head flex flex-wrap items-center justify-between gap-3">
        <Heading className="kit-panel__title inline-flex items-center gap-2 text-lg font-bold tracking-tight">
          {Icon ? (
            <span className={cx("grid size-8 flex-none place-items-center rounded-lg", look.tint, look.text)} aria-hidden="true">
              <Icon size={18} />
            </span>
          ) : null}
          {title}
        </Heading>
        {action ? <div className="kit-panel__action">{action}</div> : null}
      </header>
      {children}
    </section>
  );
}

/* ---------------- Bars ---------------- */

export type BarRow = { label: string; value: number; max: number; tone?: Tone; note?: string; mark?: number };

/** A few horizontal bars to compare. `mark` draws a line at a target (a pass mark, a cap). */
export function Bars({ rows, unit = "" }: { rows: BarRow[]; unit?: string }) {
  const calm = useReducedMotion();
  return (
    <ul className="kit-bars grid gap-2">
      {rows.map((row) => {
        const share = row.max > 0 ? Math.min(1, row.value / row.max) : 0;
        return (
          <li key={row.label} className={`kit-bars__row kit-bars__row--${row.tone ?? "prussian"} grid grid-cols-[minmax(6rem,16rem)_minmax(4rem,1fr)_auto] items-center gap-3 text-sm max-sm:grid-cols-[minmax(0,1fr)_auto]`}>
            <span className="kit-bars__label min-w-0 truncate text-ink">{row.label}</span>
            <span className="kit-bars__track relative h-2.5 rounded-full bg-line max-sm:col-span-2 max-sm:row-start-2" role="img" aria-label={`${row.label}: ${row.value}${unit} of ${row.max}${unit}`}>
              <motion.span
                className={cx("kit-bars__fill block h-full rounded-full", TONE[toneOf(row.tone)].bg)}
                initial={calm ? false : { width: 0 }}
                animate={{ width: `${share * 100}%` }}
                transition={{ duration: 0.7, ease: [0.2, 0.7, 0.2, 1] }}
              />
              {row.mark !== undefined && row.max > 0 ? <span className="kit-bars__mark absolute -inset-y-1 w-0.5 bg-ink" style={{ left: `${Math.min(100, (row.mark / row.max) * 100)}%` }} /> : null}
            </span>
            <span className="kit-bars__value font-bold whitespace-nowrap tabular-nums text-ink">
              {row.value}
              {unit}
              {row.note ? <span className="kit-bars__note font-medium text-ink-2"> {row.note}</span> : null}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

/* ---------------- Movement ---------------- */

/** Children rise into place once, one after another. Use it for a page's first screen, not for every block. */
export function Reveal({ children, className, delay = 0 }: { children: ReactNode; className?: string; delay?: number }) {
  const calm = useReducedMotion();
  if (calm) return <div className={className}>{children}</div>;
  return (
    <div className={className}>
      {Children.map(children, (child, i) =>
        child === null || child === undefined || child === false ? null : (
          <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.42, delay: delay + i * 0.07, ease: [0.2, 0.7, 0.2, 1] }}>
            {child}
          </motion.div>
        ),
      )}
    </div>
  );
}
