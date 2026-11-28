/**
 * The weekly re-ask as a record (improvement A7): weeks 2 to 12 as a strip of cells, each showing whether a session
 * was run that week, with a rail beneath for what the session holds as the plan goes on. A catalog check run in a
 * week is badged on its cell. The strip is drawn from the sessions the store keeps (`study.reasks`).
 */
import { CalendarDays, Check, Layers, Minus, Target, X, Zap, type LucideIcon } from "lucide-react";
import { Link } from "react-router-dom";
import { currentWeek, type Study } from "../../../lib/study.ts";
import { Panel, Tag, cx } from "../../../ui/index.ts";
import { CATALOG_WEEKS } from "./catalog.ts";
import { KEY_LIST, KEY_MARK } from "./parts.tsx";
import { RAPID_FROM_WEEK, weekRecord, type WeekCell } from "./reask.ts";

/** `look` is the colour of a week's cell and of its mark in the key: green when run, dashed red when not, cobalt for this week, the thing to do. */
const STATE: Record<WeekCell["state"], { label: string; icon: LucideIcon | null; look: string }> = {
  kept: { label: "Run", icon: Check, look: "border-stamp-line bg-stamp-tint text-stamp" },
  missed: { label: "Not run", icon: X, look: "border-dashed border-redline-line bg-redline-tint text-redline" },
  due: { label: "This week", icon: Minus, look: "border-brand bg-brand-tint text-brand-ink" },
  ahead: { label: "To come", icon: null, look: "border-line bg-paper text-ink-2" },
};

/** What the session holds, by stretch of the plan. Columns count from week 2. */
const RAIL: { from: number; to: number; label: string; icon?: LucideIcon }[] = [
  { from: 2, to: RAPID_FROM_WEEK - 1, label: "5 misses, 5 random, 5 names" },
  { from: RAPID_FROM_WEEK, to: 9, label: "Rapid-fire opens", icon: Zap },
  { from: 10, to: 12, label: "15 questions" },
];

function wordsFor(cell: WeekCell): string {
  const what =
    cell.state === "kept"
      ? cell.last
        ? `run, ${cell.last.clean} of ${cell.last.asked} clean`
        : "the baseline repeat stood in"
      : cell.state === "missed"
        ? "no re-ask"
        : cell.state === "due"
          ? "this week, not run yet"
          : "to come";
  return `Week ${cell.week}: ${what}${cell.catalog ? ", catalog check run" : ""}`;
}

export function ReaskWeeks({ study, now }: { study: Study; now: number }) {
  const record = weekRecord(study, now);
  const week = currentWeek(study, now);

  const standing =
    week === null ? (
      <Link to="/">Set your start date</Link>
    ) : record.due === 0 ? (
      <Tag tone="guide">Starts in week 2</Tag>
    ) : (
      <Tag tone={record.kept === record.due ? "stamp" : "ochre"}>
        {record.kept} of {record.due} {record.due === 1 ? "week" : "weeks"} run
      </Tag>
    );

  return (
    <Panel title="Week by week" icon={CalendarDays} headingLevel={2} action={standing}>
      <div className="grid min-w-0 gap-1">
        <ol className="grid grid-cols-11 gap-1" aria-label="The re-ask, weeks 2 to 12">
          {record.cells.map((cell) => {
            const { icon: Icon, look } = STATE[cell.state];
            const words = wordsFor(cell);
            const planned = CATALOG_WEEKS.includes(cell.week);
            return (
              <li key={cell.week} className={cx("relative grid min-w-0 justify-items-center gap-px rounded-md border py-1", look)} data-state={cell.state} title={words}>
                <span className="text-xs leading-tight font-bold tabular-nums" aria-hidden="true">
                  {cell.week}
                </span>
                <span className="grid h-4 place-items-center" aria-hidden="true">
                  {cell.standIn && !cell.last ? <Target size={14} strokeWidth={2.6} /> : Icon ? <Icon size={14} strokeWidth={3} /> : null}
                </span>
                <span className="min-h-[0.9rem] text-[0.64rem] leading-normal font-semibold tabular-nums @max-[40rem]/sheet:hidden" aria-hidden="true">
                  {cell.last ? `${cell.last.clean}/${cell.last.asked}` : ""}
                </span>
                {cell.catalog || planned ? (
                  // The catalog check, in the cell's corner: grey while it is only planned, cobalt once run. A narrow cell has no corner to spare, so it sits under the mark.
                  <span className="absolute top-0.5 right-0.5 grid text-ink-3 data-[done=true]:text-brand @max-[40rem]/sheet:static" data-done={cell.catalog ? "true" : "false"} aria-hidden="true">
                    <Layers size={11} strokeWidth={2.6} />
                  </span>
                ) : null}
                <span className="visually-hidden">{words}</span>
              </li>
            );
          })}
        </ol>
        {/* What a session holds, by stretch of the plan, under the weeks it covers. */}
        <ul className="grid grid-cols-11 gap-1" aria-label="What a session holds">
          {RAIL.map((part) => (
            <li
              key={part.from}
              className="inline-flex min-w-0 items-center justify-center gap-1 border-t-2 border-brand-line px-1 pt-0.5 text-xs font-semibold text-ink-2"
              style={{ gridColumn: `${part.from - 1} / span ${part.to - part.from + 1}` }}
              title={`Weeks ${part.from} to ${part.to}: ${part.label}`}
            >
              {part.icon ? <part.icon className="flex-none text-brand" size={12} aria-hidden="true" /> : null}
              <span className="visually-hidden">
                Weeks {part.from} to {part.to}:{" "}
              </span>
              <span className="min-w-0 truncate">{part.label}</span>
            </li>
          ))}
        </ul>
      </div>
      <ul className={KEY_LIST} aria-label="What the marks mean">
        {(["kept", "missed", "due"] as const).map((state) => {
          const { icon: Icon, label, look } = STATE[state];
          return (
            <li key={state}>
              <span className={cx(KEY_MARK, look)} data-state={state}>
                {Icon ? <Icon size={11} strokeWidth={3} aria-hidden="true" /> : null}
              </span>
              {label}
            </li>
          );
        })}
        <li>
          <span className={cx(KEY_MARK, STATE.kept.look)} data-state="kept">
            <Target size={11} strokeWidth={2.6} aria-hidden="true" />
          </span>
          Baseline repeat
        </li>
        <li>
          <span className="grid size-5 place-items-center text-brand">
            <Layers size={11} strokeWidth={2.6} aria-hidden="true" />
          </span>
          Catalog check
        </li>
        {record.undated > 0 ? (
          <li>
            {record.undated} {record.undated === 1 ? "session" : "sessions"} run with no start date
          </li>
        ) : null}
      </ul>
    </Panel>
  );
}
