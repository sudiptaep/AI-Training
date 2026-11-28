import { CalendarCheck, CircleCheck, FileCode } from "lucide-react";
import { Link } from "react-router-dom";
import { TOOLS, standing } from "../../lib/practice.ts";
import type { Study } from "../../lib/study.ts";
import { ButtonLink, Panel, Tag, cx } from "../../ui/index.ts";
import { standingShare } from "../critique/critiqueModel.ts";
import { codeReviewStanding, toolsForWeek } from "./weekModel.ts";

// A tile: an icon, what to do, and where you stand. The whole of it is one link.
const TILE =
  "group/tile relative grid min-w-0 grid-cols-[auto_minmax(0,1fr)] items-start gap-3 overflow-hidden rounded-lg border border-line bg-paper p-3 pb-4 text-ink no-underline transition-colors hover:border-brand-line hover:bg-brand-tint hover:text-ink";
// The icon of a tile. What this week adds is filled, so it stands out beside the weekly core; the label says so too.
const ICON = {
  "this-week": "bg-brand text-white",
  weekly: "bg-brand-tint text-brand-ink group-hover/tile:bg-paper",
} as const;

/**
 * The practice tools that belong to a week of the revised plan, as tiles: what each is for this week and where the
 * learner stands on it. What the week adds comes first; the weekly core (timed design, re-ask, stories, scoreboard)
 * follows. The line along the foot of a tile is the standing as a share, where there is one to draw.
 *
 * `week` is the calendar week. `planWeek` is the week of the plan whose work it holds, which is a week behind once
 * a week has been lost; `lost` says this week is itself marked lost.
 */
export function ThisWeek({ week, planWeek = week, running, lost = false, study }: { week: number; planWeek?: number; running: boolean; lost?: boolean; study: Study }) {
  const tiles = toolsForWeek(planWeek, week).flatMap((entry) => {
    const tool = TOOLS.find((candidate) => candidate.id === entry.toolId);
    return tool ? [{ ...entry, tool }] : [];
  });
  if (tiles.length === 0) return null;

  return (
    <Panel
      title={
        <>
          {running ? "This week" : `Week ${week}`}{" "}
          <span className="ml-1 inline-flex flex-wrap gap-1">
            <Tag tone="guide">{running ? `Week ${week}` : week === 1 ? "Where you start" : "The last week"}</Tag>
            {planWeek !== week ? (
              <>
                {" "}
                <Tag tone="ochre">Week {planWeek}'s work</Tag>
              </>
            ) : null}
            {lost ? (
              <>
                {" "}
                <Tag tone="redline">Marked lost</Tag>
              </>
            ) : null}
          </span>
        </>
      }
      icon={CalendarCheck}
      headingLevel={2}
      action={
        <ButtonLink to="/practice" size="sm">
          All practice tools
        </ButtonLink>
      }
    >
      <ul className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,14.5rem),1fr))] gap-3">
        {tiles.map(({ tool, note, cadence, part }) => {
          const Icon = part ? FileCode : tool.icon;
          const improvementId = tool.improvements[0];
          // A part of a tool (the code review) has a state of its own; a tool stands where its improvement stands.
          const reading = part ? codeReviewStanding(study.codeReview) : improvementId ? standing(study, improvementId) : null;
          const share = reading ? standingShare(reading) : null;
          return (
            <li key={part ? `${tool.id}-${part.id}` : tool.id} className="grid min-w-0">
              <Link to={part?.path ?? tool.path} className={TILE} data-cadence={cadence} data-done={reading?.done || undefined}>
                <span className={cx("grid size-9 place-items-center rounded-lg", ICON[cadence])} aria-hidden="true">
                  <Icon size={20} />
                </span>
                <span className="grid min-w-0 gap-0.5">
                  <span className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 leading-tight font-semibold text-ink">
                    {part?.title ?? tool.title}
                    {cadence === "weekly" ? <span className="text-xs font-medium text-ink-2">Every week</span> : null}
                  </span>
                  <span className="text-sm leading-snug text-ink-2">{note}</span>
                  {/* Where you stand, in words; stamped green with a tick once it is done. */}
                  {reading?.label ? (
                    <span className={cx("mt-0.5 inline-flex items-center gap-1 text-xs leading-snug font-semibold tabular-nums", reading.done ? "text-stamp" : "text-ink")}>
                      {reading.done ? (
                        <>
                          <CircleCheck className="flex-none" size={16} aria-hidden="true" />
                          <span className="visually-hidden">Done: </span>
                        </>
                      ) : null}
                      {reading.label}
                    </span>
                  ) : null}
                </span>
                {/* The same standing as a share, drawn along the foot of the tile. */}
                {share !== null ? (
                  <span className="absolute inset-x-0 bottom-0 h-1 bg-line-2" aria-hidden="true">
                    <span className={cx("block h-full transition-[width] duration-300", reading?.done ? "bg-stamp" : "bg-brand")} style={{ width: `${Math.round(share * 100)}%` }} />
                  </span>
                ) : null}
              </Link>
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}
