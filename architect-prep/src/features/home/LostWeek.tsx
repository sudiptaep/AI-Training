import { ArrowDown, ChevronRight, LifeBuoy, Lock, Scissors } from "lucide-react";
import { useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { finishedModules } from "../../lib/practice.ts";
import { setWeekLost, type Study } from "../../lib/study.ts";
import { Button, InlineText, Tag, cx, ui } from "../../ui/index.ts";
import { Disclosure } from "../critique/Disclosure.tsx";
import { PLAN_WEEKS } from "../critique/planDiff.ts";
import { LOST_WEEK, agentsCheck, buildCut, listOf, lostWeeks, skimPick, type AgentsCheck, type Hits, type LostWeeks, type PlanPosition } from "./weekModel.ts";

const WEEKS = Array.from({ length: PLAN_WEEKS }, (_, index) => index + 1);

/*
 * "If you lose a week": a strip of twelve weeks to mark the lost one on, then three stages read left to right.
 * The flex week is drawn as it is on the strip above (hatched, dashed) until a lost week lands on it; the cuts are
 * numbered redline steps; what is never cut is stamped green and locked.
 * The card is a container named "lostweek": its parts are laid out by its own width.
 */
// One of the three stages: a quiet inset in the card, with a small title.
const STAGE = "grid min-w-0 content-start gap-3 p-3";
const STAGE_TITLE = "flex items-center gap-2 text-sm";
// The arrow from one stage to the next. It points down while the stages are stacked.
const NEXT = "rotate-90 place-self-center text-ink-3 @min-[54rem]/lostweek:rotate-0";
// A week to mark, by what it is. A lost week is pressed: redline, struck through.
const WEEK = {
  lost: "border-redline bg-redline-tint text-redline line-through decoration-2",
  free: "border-dashed border-brand-line bg-paper bg-hatch text-ink hover:border-brand",
  spent: "border-dashed border-brand-line bg-brand-tint text-brand-ink hover:border-brand",
  now: "border-brand bg-paper text-brand-ink hover:bg-brand-tint",
  plain: "border-line bg-paper text-ink hover:border-brand-line hover:bg-brand-tint hover:text-brand-ink",
} as const;
// A cut, and what is left of it: an icon and a line of words.
const ICON_LINE = "grid grid-cols-[auto_minmax(0,1fr)] items-start gap-1.5";
// A share as a short bar: a baseline score, out of the whole.
const BAR = "block h-1.5 flex-none overflow-hidden rounded-full bg-line";
const BAR_FILL = "block h-full rounded-full bg-brand";

/** One numbered step of a cut: what goes, in redline, and what is left of it beneath the arrow. */
function CutStep({ number, cut, children }: { number: number; cut: ReactNode; children?: ReactNode }) {
  return (
    <li className="grid grid-cols-[1.5rem_minmax(0,1fr)] content-start gap-x-2 gap-y-1 text-sm leading-snug">
      <span className="row-[1/span_2] grid size-6 place-items-center rounded-full border border-redline-line bg-redline-tint text-xs leading-none font-bold tabular-nums text-redline" aria-hidden="true">
        {number}
      </span>
      <span className={cx(ICON_LINE, "pt-0.5 font-semibold text-redline")}>
        <Scissors className="mt-px" size={16} aria-hidden="true" />
        <span>{cut}</span>
      </span>
      {children}
    </li>
  );
}

function Kept({ children }: { children: ReactNode }) {
  return (
    <span className={cx(ICON_LINE, "text-ink")}>
      <ArrowDown className="mt-px text-ink-2" size={16} aria-hidden="true" />
      <span>{children}</span>
    </span>
  );
}

/** Why a step names what it names, in small print under the step. */
function Why({ children }: { children: ReactNode }) {
  return <span className="col-start-2 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs leading-snug text-ink-2">{children}</span>;
}

/**
 * What to do with a lost week the flex week cannot take, worked out from the record where it can be: stretch items
 * go first, then the module with the highest baseline score is cut to a skim, then that phase's build is dropped.
 */
function SpentSteps({ study, now, uncovered }: { study: Study; now: number; uncovered: number[] }) {
  const pick = skimPick(study, finishedModules(study, now));
  const cut = pick.kind === "module" ? buildCut(study, pick.module.id) : null;
  const dropped = cut?.builds.filter((build) => build.state === "drop") ?? [];
  const neverCut = cut?.builds.filter((build) => build.state === "never-cut") ?? [];
  const finished = cut?.builds.filter((build) => build.state === "finished") ?? [];
  const dropText = !cut ? "That phase's build" : dropped.length > 0 ? dropped.map((build) => build.title).join("; ") : `No build of ${cut.phase} to drop`;

  return (
    <section className={cx(STAGE, ui.well)} aria-labelledby="lost-week-spent">
      <h3 id="lost-week-spent" className={STAGE_TITLE}>
        {uncovered.length > 0 ? `Week ${listOf(uncovered)} cannot land there: cut in these steps` : "Lose another week? Cut in these steps"}
      </h3>
      {/* The same numbered cuts as the cut order, one under the other. */}
      <ol className="grid gap-3">
        <CutStep number={1} cut="Stretch items" />

        {pick.kind === "module" ? (
          <CutStep
            number={2}
            cut={
              <Link className="text-inherit" to={`/handbook/${pick.module.id}`}>
                Module {pick.module.number}
              </Link>
            }
          >
            <Kept>
              <span className="visually-hidden">becomes </span>a {LOST_WEEK.skimMinutes}-minute skim
            </Kept>
            <Why>
              <span className={cx(BAR, "w-11")} aria-hidden="true">
                <span className={BAR_FILL} style={{ width: `${pick.module.percent}%` }} />
              </span>
              Your highest baseline: {pick.module.hit} of {pick.module.asked} cold
              {pick.tied.length > 0 ? `, level with Module${pick.tied.length > 1 ? "s" : ""} ${listOf(pick.tied)}` : ""}
            </Why>
          </CutStep>
        ) : (
          <CutStep number={2} cut="The module with your highest baseline score">
            <Kept>
              <span className="visually-hidden">becomes </span>a {LOST_WEEK.skimMinutes}-minute skim
            </Kept>
            <Why>{pick.kind === "no-baseline" ? <Link to="/practice/baseline">Take the baseline to find which</Link> : "Every module is already behind you: nothing is left to skim"}</Why>
          </CutStep>
        )}

        <CutStep number={3} cut={dropText}>
          <Kept>
            <span className="visually-hidden">but </span>still answer {cut ? `the questions of ${cut.phase}` : "its questions"}
          </Kept>
          {neverCut.map((build) => (
            <Why key={build.id}>
              <Lock className="flex-none" size={16} aria-hidden="true" />
              {build.title} is never cut
            </Why>
          ))}
          {finished.map((build) => (
            <Why key={build.id}>{build.title} is already at its finish line</Why>
          ))}
        </CutStep>
      </ol>
    </section>
  );
}

function Share({ label, hits }: { label: string; hits: Hits }) {
  return (
    <span className="inline-flex items-center gap-2">
      <span className="text-ink">{label}</span>
      <span className={cx(BAR, "w-18")} aria-hidden="true">
        <span className={BAR_FILL} style={{ width: `${hits.percent}%` }} />
      </span>
      <span className="font-semibold tabular-nums text-ink">
        <span className="visually-hidden">: </span>
        {hits.percent}%
      </span>
    </span>
  );
}

/** A8's check on its own cut: Agents gets its third week back only if the baseline scored it lower than production. */
function AgentsLine({ check }: { check: AgentsCheck }) {
  return (
    <p id="lost-week-agents" className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-line-2 pt-3 text-sm leading-snug" data-give-back={check.giveBack || undefined}>
      <span className="font-semibold text-ink">Agents in two weeks, by your baseline</span>
      <Share label="Modules 5-6" hits={check.agents} />
      <Share label="Modules 7-10" hits={check.production} />
      <Tag tone={check.giveBack ? "ochre" : "stamp"}>{check.giveBack ? "Agents scored lower: give its week back" : "Agents is not lower: keep it at two weeks"}</Tag>
    </p>
  );
}

const flexCaption = (state: LostWeeks): string => {
  const flex = LOST_WEEK.flexWeek;
  if (state.absorbed !== null) return state.absorbed === flex - 1 ? `Week ${state.absorbed} landed here. Week ${flex} does its work.` : `Week ${state.absorbed} landed here. Weeks ${state.absorbed + 1} to ${flex} each do the week before's work.`;
  if (state.lost.includes(flex)) return `Week ${flex} is marked lost itself, so no week can land there.`;
  return `Week ${flex} is held free. A week that slips lands there.`;
};

/**
 * Improvement A8, working: the learner marks a week as lost (or takes the mark off), and the page moves the weeks
 * after it onto the flex week. Read left to right: where a lost week lands; once the flex week is spent, the steps
 * to cut by, with the module and the build named from the record; the order to cut in for a shorter runway; and
 * the three things never cut. `rule` is the improvement's own text, kept behind a disclosure. The section has the
 * id "lost-week", which is where the critique's link to A8 lands.
 */
export function LostWeek({ rule, study, position, now }: { rule?: string; study: Study; position: PlanPosition; now: number }) {
  const state = lostWeeks(study);
  const flex = LOST_WEEK.flexWeek;
  const thisWeek = position.kind === "running" ? position.week : null;
  const check = agentsCheck(study);
  // The flex week has taken a week, or a week was lost that it cannot take: from here on the cuts apply.
  const spent = state.absorbed !== null || state.uncovered.length > 0;
  // What the last mark did, for a screen reader: the strip above and the stages below show the same thing.
  const [said, setSaid] = useState("");

  const toggle = (week: number) => {
    const lost = !study.lostWeeks.includes(week);
    setWeekLost(week, lost);
    const after = lostWeeks({ lostWeeks: lost ? [...study.lostWeeks, week].sort((a, b) => a - b) : study.lostWeeks.filter((entry) => entry !== week) });
    setSaid(!lost ? `Week ${week} is no longer marked lost.` : after.absorbed === week ? `Week ${week} is marked lost. The flex week takes it.` : `Week ${week} is marked lost. The flex week cannot take it.`);
  };

  return (
    <section id="lost-week" tabIndex={-1} className={cx(ui.card, "@container/lostweek grid min-w-0 grid-cols-[minmax(0,1fr)] gap-4 p-4 @min-[30rem]/home:p-5")} aria-labelledby="lost-week-title">
      <header className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <h2 id="lost-week-title" className="inline-flex items-center gap-2 text-lg font-bold tracking-tight">
          <span className="grid size-8 flex-none place-items-center rounded-lg bg-ochre-tint text-ochre" aria-hidden="true">
            <LifeBuoy size={18} />
          </span>
          If you lose a week
        </h2>
        {rule ? (
          <Link className="text-sm font-medium" to={`/critique#${LOST_WEEK.improvement}`}>
            Improvement {LOST_WEEK.improvement} in the critique
          </Link>
        ) : null}
      </header>

      {position.kind === "unset" ? (
        <p className="text-sm text-ink-2">Set a start date to mark a week as lost.</p>
      ) : (
        // The marker: twelve small buttons, one a week; six to a row in a narrow card.
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <p id="lost-week-marker" className="text-sm font-semibold text-ink">
            Mark a week you lost
          </p>
          <div className="grid min-w-0 grid-cols-[repeat(12,minmax(1.75rem,2.1rem))] gap-1 @max-[30rem]/lostweek:basis-full @max-[30rem]/lostweek:grid-cols-[repeat(6,minmax(1.75rem,1fr))]" role="group" aria-labelledby="lost-week-marker">
            {WEEKS.map((week) => {
              const lost = study.lostWeeks.includes(week);
              const flexState = week === flex ? (state.absorbed === null ? "free" : "spent") : undefined;
              const look = lost ? "lost" : (flexState ?? (week === thisWeek ? "now" : "plain"));
              // This week has a heavier edge, as the current week is marked on the strip above.
              const weight = week === thisWeek ? "border-2 font-extrabold" : "border font-semibold";
              return (
                <button
                  key={week}
                  type="button"
                  className={cx("grid h-8 min-w-0 place-items-center rounded-lg text-sm leading-none tabular-nums", weight, WEEK[look])}
                  aria-pressed={lost}
                  data-now={week === thisWeek || undefined}
                  data-flex={flexState}
                  onClick={() => toggle(week)}
                >
                  <span aria-hidden="true">{week}</span>
                  <span className="visually-hidden">
                    Week {week}
                    {week === thisWeek ? ", this week" : ""}
                    {week === flex ? (state.absorbed === null ? ", the flex week" : ", the flex week, spent") : ""}
                  </span>
                </button>
              );
            })}
          </div>
          {thisWeek !== null ? (
            <Button size="sm" onClick={() => toggle(thisWeek)}>
              {study.lostWeeks.includes(thisWeek) ? `Take the mark off week ${thisWeek}` : "I lost this week"}
            </Button>
          ) : null}
          <p className="visually-hidden" role="status">
            {said}
          </p>
        </div>
      )}

      {/* The three stages, side by side where there is room. With the steps under the flex week, the first column needs the room of a list. */}
      <div
        className={cx(
          "grid grid-cols-[minmax(0,1fr)] items-stretch gap-2",
          spent
            ? "@min-[54rem]/lostweek:grid-cols-[minmax(15rem,1.5fr)_auto_minmax(0,2.2fr)_auto_minmax(10rem,0.8fr)]"
            : "@min-[54rem]/lostweek:grid-cols-[minmax(11rem,0.8fr)_auto_minmax(0,3fr)_auto_minmax(11rem,0.9fr)]",
        )}
        data-spent={spent || undefined}
      >
        {/* The flex week, and beneath it the steps to cut by once it is spent. */}
        <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] content-start gap-2">
          <section className={cx(STAGE, ui.well)} aria-labelledby="lost-week-flex">
            <h3 id="lost-week-flex" className={STAGE_TITLE}>
              {state.absorbed !== null ? "The flex week is spent" : "First, spend the flex week"}
            </h3>
            <div className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-3">
              {/* Spent: the hatching is gone and the cell is filled, because a week now sits in it. */}
              <span
                className={cx(ui.figure, "grid size-13 place-items-center rounded-lg border-2 text-3xl", state.absorbed !== null ? "border-brand-line bg-brand-tint" : "border-dashed border-brand-line bg-paper bg-hatch")}
                data-spent={state.absorbed !== null || undefined}
                aria-hidden="true"
              >
                {flex}
              </span>
              <p className="text-sm leading-snug text-ink">{flexCaption(state)}</p>
            </div>
          </section>
          {spent ? <SpentSteps study={study} now={now} uncovered={state.uncovered} /> : null}
        </div>

        <ChevronRight className={NEXT} size={20} aria-hidden="true" />

        <section className={cx(STAGE, ui.well)} aria-labelledby="lost-week-cuts">
          <h3 id="lost-week-cuts" className={STAGE_TITLE}>
            Short of weeks? Cut in this order
          </h3>
          {/* Two by two: steps 1 and 2, then 3 and 4. What is cut is redline; what is left of it is beneath the arrow. */}
          <ol className="grid grid-cols-2 gap-x-4 gap-y-3 @max-[26rem]/lostweek:grid-cols-1">
            {LOST_WEEK.cutOrder.map((item, index) => (
              <CutStep key={item.cut} number={index + 1} cut={item.cut}>
                <Kept>
                  <span className="visually-hidden">becomes </span>
                  {item.keep}
                </Kept>
              </CutStep>
            ))}
          </ol>
        </section>

        <ChevronRight className={NEXT} size={20} aria-hidden="true" />

        <section className={cx(STAGE, "rounded-lg border border-stamp-line bg-stamp-tint")} aria-labelledby="lost-week-never">
          <h3 id="lost-week-never" className={cx(STAGE_TITLE, "text-stamp")}>
            <Lock size={18} aria-hidden="true" />
            Never cut
          </h3>
          <ul className="grid gap-1.5 text-sm leading-snug font-semibold text-ink">
            {LOST_WEEK.neverCut.map((item) => (
              <li key={item} className="border-l-2 border-stamp pl-3">
                {item}
              </li>
            ))}
          </ul>
        </section>
      </div>

      {check ? <AgentsLine check={check} /> : null}

      {rule ? (
        <Disclosure label="Read the rule as the critique wrote it">
          <p className="max-w-[68ch] font-serif leading-relaxed text-ink">
            <InlineText text={rule} />
          </p>
        </Disclosure>
      ) : null}
    </section>
  );
}
