import { cx, ui } from "../../ui/index.ts";
import { figureReading, type GapFigure as Figure } from "./findings.ts";

const share = (value: number, max: number) => `${max > 0 ? Math.min(100, Math.max(0, (value / max) * 100)) : 0}%`;
const times = (count: number) => Array.from({ length: Math.max(0, count) }, (_, index) => index);

/*
 * The numbers of a gap as a small figure on its card. Marks are thin. The one amount a gap is about is drawn in
 * redline, the ink of a gap; what it is compared with is drawn in grey. Names and figures are in text inks, never
 * in the colour of a mark.
 */

// Bars and units: a row is a name, a figure, and a mark beneath them across the whole width.
const ROW = "grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-2 gap-y-1 text-sm leading-tight";
const ROW_LABEL = "min-w-0 text-ink";
const ROW_VALUE = "font-bold tabular-nums text-ink";
// The range the amounts are held against: a tinted stretch with a cobalt line at each end.
const RANGE = "border-x border-brand bg-brand/20";
// One whole in parts: a part is as wide as its share, with its number in the middle.
const PART = "min-w-0 basis-0 rounded-xs py-0.5 text-center text-xs leading-snug font-semibold tabular-nums text-ink";

/** A count for each of the twelve weeks: a dot a time, stacked over the week's number. */
function Weeks({ perWeek }: { perWeek: number[] }) {
  return (
    <span className="grid items-end gap-x-0.5" style={{ gridTemplateColumns: `repeat(${perWeek.length}, minmax(0, 1fr))` }}>
      {perWeek.map((count, index) => (
        <span key={index} className="grid min-w-0 justify-items-center gap-1" data-empty={count === 0 || undefined}>
          {/* Room for three dots, so every week's number sits on one line. */}
          <span className="flex h-8 w-full flex-col-reverse items-center gap-0.5 border-b border-line pb-0.5">
            {times(count).map((dot) => (
              <span key={dot} className="size-2 rounded-full bg-redline" />
            ))}
          </span>
          <span className={cx("text-[0.68rem] leading-none tabular-nums", count === 0 ? "text-ink-2" : "font-semibold text-ink")}>{index + 1}</span>
        </span>
      ))}
    </span>
  );
}

/** A few amounts on one scale, each a name, a figure and a bar. A band, where there is one, is the range they are held against. */
function Bars({ figure }: { figure: Extract<Figure, { kind: "bars" }> }) {
  const max = Math.max(...figure.rows.map((row) => row.value), figure.band?.to ?? 0);
  return (
    <span className="grid gap-2">
      {figure.rows.map((row) => (
        <span key={row.label} className={ROW} data-emphasis={row.emphasis || undefined}>
          <span className={ROW_LABEL}>{row.label}</span>
          <span className={ROW_VALUE}>{row.shown ?? row.value}</span>
          <span className="relative col-span-full block h-2 rounded-full bg-line-2">
            {figure.band ? <span className={cx("absolute -inset-y-1", RANGE)} style={{ left: share(figure.band.from, max), width: share(figure.band.to - figure.band.from, max) }} /> : null}
            <span className={cx("relative block h-full rounded-full", row.emphasis ? "bg-redline" : "bg-ink-3")} style={{ width: share(row.value, max) }} />
          </span>
        </span>
      ))}
      {figure.band ? (
        <span className="inline-flex items-center gap-1.5 text-xs text-ink-2">
          <span className={cx("h-2.5 w-3.5", RANGE)} />
          {figure.band.label}
        </span>
      ) : null}
    </span>
  );
}

/** Counts of things, one square each. A row of what is missing is drawn in redline, and an absent thing as an empty dashed square. */
function Units({ figure }: { figure: Extract<Figure, { kind: "units" }> }) {
  return (
    <span className="grid gap-2">
      {figure.rows.map((row) => (
        <span key={row.label} className={ROW} data-missing={row.missing || undefined}>
          <span className={ROW_LABEL}>{row.label}</span>
          <span className={ROW_VALUE}>{row.shown}</span>
          <span className="col-span-full flex flex-wrap gap-0.5">
            {times(row.of).map((square) => {
              const on = square < row.count;
              return (
                <span
                  key={square}
                  className={cx("size-3 rounded-xs border", row.missing ? (on ? "border-redline bg-redline" : "border-dashed border-redline bg-paper") : on ? "border-brand bg-brand" : "border-line bg-paper")}
                  data-on={on || undefined}
                />
              );
            })}
          </span>
        </span>
      ))}
    </span>
  );
}

/** One whole in parts, each as wide as its share and carrying its number, with what is left over said beside it. */
function Split({ figure }: { figure: Extract<Figure, { kind: "split" }> }) {
  const used = figure.parts.reduce((sum, part) => sum + part, 0);
  const spare = Math.max(0, figure.whole - used);
  return (
    <span className="grid gap-1.5">
      <span className="flex gap-0.5">
        {figure.parts.map((part, index) => (
          <span key={index} className={cx(PART, "bg-line")} style={{ flexGrow: part }}>
            {part}
          </span>
        ))}
        {spare > 0 ? (
          <span
            className={cx(PART, "bg-[repeating-linear-gradient(135deg,var(--color-brand-tint)_0_4px,var(--color-paper)_4px_8px)] outline-1 -outline-offset-1 outline-brand outline-dashed")}
            style={{ flexGrow: spare }}
          >
            {spare}
          </span>
        ) : null}
      </span>
      <span className="text-sm leading-tight text-ink">
        {used} of {figure.whole} {figure.unit} assigned, <strong className="font-bold">{spare} spare</strong>
      </span>
    </span>
  );
}

/**
 * The numbers of a gap as a small figure on its card. The caption names it; the figure is one image to a screen
 * reader, read out in words, and every value in it is also printed beside its mark.
 */
export function GapFigure({ figure }: { figure: Figure }) {
  return (
    <figure className={cx(ui.well, "grid grid-cols-[minmax(0,1fr)] gap-1.5 px-3 py-2")} data-kind={figure.kind}>
      <figcaption className="text-xs font-semibold text-ink-2">{figure.caption}</figcaption>
      <span className="block min-w-0" role="img" aria-label={figureReading(figure)}>
        {figure.kind === "weeks" ? <Weeks perWeek={figure.perWeek} /> : figure.kind === "bars" ? <Bars figure={figure} /> : figure.kind === "units" ? <Units figure={figure} /> : <Split figure={figure} />}
      </span>
    </figure>
  );
}
