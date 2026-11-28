import { CalendarClock, CircleCheck, Minus, Plus, TriangleAlert } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import { ALOUD_HOURS_MIN, logHours, type Study } from "../../../lib/study.ts";
import { Button, Panel, Tag, cx, ui } from "../../../ui/index.ts";
import { COLUMNS, HOUR_STEP, aloudReading, aloudShort, hoursLabel, hoursScale, hoursWords, loggingWeek, stepHours, weekReading, weekRows, type Column } from "./buildModel.ts";
import { FOCUS_WITHIN, NOTE, StateChip } from "./shared.tsx";

// The two columns keep their colours wherever they are drawn: bar, key and stepper. Build is cobalt, out loud is sky.
const SERIES: Record<Column, string> = { build: "bg-brand", aloud: "bg-sky" };
// A small square of a column's colour, beside its name.
const SWATCH = "size-3 flex-none rounded-t-xs";
// An entry of the key under the chart.
const KEY = "inline-flex items-center gap-1.5";

/**
 * Improvement A9's weekly log: the hours of each plan week in two columns, build and out loud, with out loud
 * held to three hours or more.
 *
 * The twelve weeks are a column chart whose columns are also the way to pick a week: each is a radio button.
 * Under it are half-hour steppers for the week picked, which is the week the calendar is in until the learner
 * picks another. The build column is also fed by the plus and minus buttons on each build.
 */
export function WeekHours({ hoursLog, week, announce }: { hoursLog: Study["hoursLog"]; week: number | null; announce: (text: string) => void }) {
  const current = loggingWeek(week);
  const rows = weekRows(hoursLog, current);
  const [picked, setPicked] = useState<number | null>(null);
  const shown = picked ?? current ?? 1;
  const row = rows[shown - 1]!;
  const top = hoursScale(rows);
  const lines = Array.from({ length: top / ALOUD_HOURS_MIN + 1 }, (_, i) => i * ALOUD_HOURS_MIN);
  const share = (hours: number) => `${Math.min(1, hours / top) * 100}%`;
  const now = current === null ? null : rows[current - 1]!;
  const nowShort = now ? aloudShort(now.aloud) : 0;

  const step = (column: Column, delta: number) => {
    const hours = stepHours(row[column], delta);
    if (hours === row[column]) return;
    logHours(shown, column, hours);
    announce(column === "aloud" ? `Week ${shown}: ${aloudReading(hours)}.` : `Week ${shown} build time: ${hoursWords(hours)}.`);
  };

  return (
    <Panel
      title="Hours by week"
      icon={CalendarClock}
      headingLevel={2}
      action={
        now ? (
          <StateChip tone={nowShort > 0 ? "ochre" : "stamp"} icon={nowShort > 0 ? TriangleAlert : CircleCheck}>
            {nowShort > 0 ? `Week ${now.week}: ${hoursLabel(now.aloud)} of ${ALOUD_HOURS_MIN} h out loud` : `Week ${now.week}: ${hoursLabel(now.aloud)} h out loud`}
          </StateChip>
        ) : undefined
      }
    >
      {now && nowShort > 0 ? (
        <p className={cx(NOTE.ochre, "grid grid-cols-[auto_minmax(0,1fr)] items-start gap-2")} data-now="cap">
          <TriangleAlert size={16} aria-hidden="true" className="mt-0.5 text-ochre" />
          <span>
            <strong className="text-ochre">Out loud is under {ALOUD_HOURS_MIN} hours this week. </strong>
            {hoursLabel(now.aloud)} logged so far.
          </span>
        </p>
      ) : null}

      {/* The plot is 8.5rem high (h-34) and leaves 2rem at its left (pl-8, left-8) for the numbers of the scale. */}
      <figure className="grid min-w-0 gap-3">
        <div className="relative pt-2.5 pl-8">
          {/* The scale behind the columns: a hairline every three hours, numbered at the left. The three-hour line is drawn in ink, over the bars, since out loud is held to it. */}
          <div className="pointer-events-none absolute top-2.5 right-0 left-8 h-34" aria-hidden="true">
            {lines.map((hours) => {
              const least = hours === ALOUD_HOURS_MIN;
              return (
                <span key={hours} className={cx("absolute inset-x-0", least ? "z-1 border-t-[1.5px] border-ink" : "border-t border-line-2")} data-least={least ? "yes" : undefined} style={{ bottom: share(hours) }}>
                  <span className={cx("absolute top-0 right-full mr-1.5 -translate-y-1/2 text-xs leading-none whitespace-nowrap tabular-nums", least ? "font-bold text-ink" : "text-ink-2")}>{least ? `${hours} h` : hours}</span>
                </span>
              );
            })}
          </div>
          <fieldset className="relative min-w-0">
            <legend className="visually-hidden">Week to log hours for</legend>
            <div className="grid grid-cols-12">
              {rows.map((entry) => (
                // A week: its two bars standing on the baseline, and its number. The whole column is the radio button's label.
                // A contrast theme removes fills, so there the bars and the picked week keep an outline.
                <label
                  key={entry.week}
                  className={cx(
                    "grid min-w-0 cursor-pointer rounded-lg transition-colors hover:bg-brand-tint has-checked:bg-brand-tint forced-colors:has-checked:outline-2 forced-colors:has-checked:-outline-offset-2 forced-colors:has-checked:outline-[Highlight]",
                    FOCUS_WITHIN,
                  )}
                  data-current={entry.current ? "yes" : undefined}
                  title={weekReading(entry)}
                >
                  <input type="radio" className="visually-hidden" name="hours-week" value={entry.week} checked={entry.week === shown} onChange={() => setPicked(entry.week)} />
                  <span className="visually-hidden">{weekReading(entry)}</span>
                  <span className="flex h-34 min-w-0 items-end justify-center gap-0.5" aria-hidden="true">
                    {COLUMNS.map((column) => (
                      <span
                        key={column.id}
                        className={cx("w-[min(0.75rem,32%)] rounded-t-sm transition-[height] duration-300 ease-out forced-colors:border forced-colors:border-b-0 forced-colors:border-[CanvasText]", SERIES[column.id])}
                        data-column={column.id}
                        style={{ height: share(entry[column.id]) }}
                      />
                    ))}
                  </span>
                  <span className="grid justify-items-center border-t-[1.5px] border-ink-3 py-1 text-xs font-semibold leading-normal tabular-nums text-ink-2" aria-hidden="true">
                    {/* The week picked: its number filled in. The week the calendar is in: its number in a ring. */}
                    <span className={cx("min-w-6 rounded-full border-[1.5px] text-center", entry.week === shown ? "border-brand bg-brand font-bold text-white" : entry.current ? "border-brand font-bold text-brand-ink" : "border-transparent")}>
                      {entry.week}
                    </span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
        </div>
        <figcaption className="flex flex-wrap gap-x-4 gap-y-1 pl-8 text-xs text-ink-2">
          {COLUMNS.map((column) => (
            <span key={column.id} className={KEY}>
              <i className={cx(SWATCH, SERIES[column.id])} data-column={column.id} aria-hidden="true" /> {column.name}
            </span>
          ))}
          <span className={KEY}>
            <i className="w-5 flex-none border-t-[1.5px] border-ink" data-mark="least" aria-hidden="true" /> {ALOUD_HOURS_MIN} hours out loud, the least a week
          </span>
          {current !== null ? (
            <span className={KEY}>
              <i className="size-3.5 flex-none rounded-full border-[1.5px] border-brand" data-mark="now" aria-hidden="true" /> This week
            </span>
          ) : null}
        </figcaption>
      </figure>

      {/* The steppers for the week picked: a figure and its two buttons for each column. */}
      <div className="grid gap-3 border-t border-line-2 pt-4" role="group" aria-labelledby="hours-log-week">
        <p className="flex flex-wrap items-center gap-x-3 gap-y-2 text-sm text-ink-2">
          <strong className="text-base font-bold text-ink" id="hours-log-week">
            Week {shown}
          </strong>
          {row.current ? <Tag tone="guide">This week</Tag> : null}
          {week === null ? (
            <span>
              No start date yet. Set it on <Link to="/">the plan</Link> and this follows the calendar.
            </span>
          ) : null}
        </p>
        <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,17rem),1fr))] items-start gap-x-8 gap-y-3">
          {COLUMNS.map((column) => {
            const hours = row[column.id];
            const short = column.id === "aloud" ? aloudShort(hours) : 0;
            const name = column.name.toLowerCase();
            return (
              <div key={column.id} className="flex min-w-0 flex-wrap items-end gap-x-3 gap-y-2">
                <p className="flex grow basis-36 flex-wrap items-baseline gap-x-1.5 gap-y-0.5 text-sm text-ink-2">
                  <span className={cx(ui.label, "inline-flex shrink-0 grow basis-full items-center gap-1.5")}>
                    <i className={cx(SWATCH, SERIES[column.id])} data-column={column.id} aria-hidden="true" /> {column.name}
                  </span>
                  <strong className={cx(ui.figure, "text-3xl")}>{hoursLabel(hours)}</strong>
                  <span>{hours === 1 ? "hour" : "hours"}</span>
                  {/* Where out loud stands against the three hours, beside its figure. */}
                  {column.id === "aloud" ? (
                    <span className="ml-1 inline-flex self-center">
                      <StateChip tone={short > 0 ? "ochre" : "stamp"} icon={short > 0 ? TriangleAlert : CircleCheck}>
                        {short > 0 ? `Under ${ALOUD_HOURS_MIN} hours` : `At ${ALOUD_HOURS_MIN} or more`}
                      </StateChip>
                    </span>
                  ) : null}
                </p>
                <div className="flex gap-2">
                  {/* The words around "30 min" are for screen readers; the minus and plus say the same to the eye. */}
                  <Button onClick={() => step(column.id, -HOUR_STEP)} aria-disabled={hours <= 0}>
                    <Minus size={16} aria-hidden="true" />
                    <span>
                      <span className="visually-hidden">Take </span>30 min
                      <span className="visually-hidden">
                        {" "}
                        off {name} in week {shown}
                      </span>
                    </span>
                  </Button>
                  <Button variant="primary" onClick={() => step(column.id, HOUR_STEP)}>
                    <Plus size={16} aria-hidden="true" />
                    <span>
                      <span className="visually-hidden">Add </span>30 min
                      <span className="visually-hidden">
                        {" "}
                        to {name} in week {shown}
                      </span>
                    </span>
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </Panel>
  );
}
