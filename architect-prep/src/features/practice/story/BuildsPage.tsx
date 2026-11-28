import { Activity, Bot, CircleAlert, CircleCheck, CircleDashed, CircleDot, CircleStop, Flag, Minus, Plus, Search, ShieldAlert, type LucideIcon } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { useScreenContext } from "../../../lib/chat.ts";
import { BUILDS, addHours, currentWeek, getStudy, setBuild, useStudy, weekRange, type BuildRecord } from "../../../lib/study.ts";
import { Button, Panel, Reveal, Ring, Sheet, Tag, cx, ui, type TitleBlockCell } from "../../../ui/index.ts";
import {
  HOUR_STEP,
  SCOPE,
  SHORT_NAME,
  STOP_RULE,
  atFinishLine,
  buildState,
  buildTotals,
  capReached,
  hoursBar,
  hoursLabel,
  hoursReading,
  hoursWords,
  linesDone,
  loggingWeek,
  stepHours,
  toggleLine,
  type Build,
  type BuildState,
} from "./buildModel.ts";
import { Band, NOTE, PracticeKicker, Segments, StateChip, TextBox, useAnnouncer, type Tone } from "./shared.tsx";
import { WeekHours } from "./WeekHours.tsx";

const EASE = [0.2, 0.7, 0.2, 1] as const;

const STATE_LOOK: Record<BuildState, { label: string; tone: Tone; icon: LucideIcon }> = {
  "not-started": { label: "Not started", tone: "neutral", icon: CircleDashed },
  "in-progress": { label: "In progress", tone: "guide", icon: CircleDot },
  finished: { label: "At the finish line", tone: "stamp", icon: CircleCheck },
  "over-cap": { label: "Over the cap", tone: "redline", icon: CircleAlert },
};
const PANEL_TONE: Record<BuildState, "prussian" | "guide" | "stamp" | "redline"> = { "not-started": "prussian", "in-progress": "guide", finished: "stamp", "over-cap": "redline" };
/** What each build is, at a glance: retrieval, an agent, tracing, a threat model. */
const BUILD_ICON: Record<Build["id"], LucideIcon> = { rag: Search, agent: Bot, ops: Activity, threat: ShieldAlert };

// Hours against a cap: cobalt under it, ochre at it while the finish line is still ahead, red once past it. Time past a cap is hatched as well as red, so it does not depend on colour.
const hoursTone = (build: Build, record: BuildRecord) => (record.hours > build.capHours ? "bg-redline" : capReached(build, record) ? "bg-ochre" : "bg-brand");
const OVER = "bg-redline bg-hatch";
// The mark beside a build's name under the summary bar, by the state the build is in. (A build at its cap takes the bar's ochre.)
const LEGEND_MARK: Record<BuildState, string> = { "not-started": "border-brand-line", "in-progress": "border-brand", finished: "border-stamp", "over-cap": "border-dashed border-redline" };
// The stopping rule: quiet until the cap arrives, then it is the loudest line on the card.
const RULE = {
  quiet: { box: NOTE.quiet, mark: "" },
  cap: { box: NOTE.ochre, mark: "text-ochre" },
  over: { box: NOTE.redline, mark: "text-redline" },
};

/** The 21 hours of the four caps as one bar, a stretch a build as wide as its cap, each filled by the hours logged on it. */
function Budget({ builds }: { builds: Record<Build["id"], BuildRecord> }) {
  const calm = useReducedMotion();
  return (
    <div className="grid min-w-0 gap-3">
      <div className="flex h-6 gap-1" aria-hidden="true">
        {BUILDS.map((build) => {
          const record = builds[build.id];
          const share = Math.min(1, record.hours / build.capHours);
          const over = record.hours > build.capHours;
          const done = atFinishLine(build, record);
          return (
            <span key={build.id} className="relative min-w-0 basis-0 overflow-hidden rounded-sm bg-paper inset-ring inset-ring-brand-line" style={{ flexGrow: build.capHours }} data-over={over ? "yes" : undefined} data-done={done ? "yes" : undefined}>
              <motion.span className={cx("absolute inset-y-0 left-0", over ? OVER : done ? "bg-stamp" : hoursTone(build, record))} initial={calm ? false : { width: 0 }} animate={{ width: `${share * 100}%` }} transition={{ duration: 0.45, ease: EASE }} />
            </span>
          );
        })}
      </div>
      <ul className="grid grid-cols-[repeat(auto-fit,minmax(7.25rem,1fr))] gap-x-3 gap-y-2">
        {BUILDS.map((build) => {
          const record = builds[build.id];
          const state = buildState(build, record);
          return (
            <li key={build.id} className={cx("grid border-l-[3px] pl-2.5 leading-snug", state === "in-progress" && capReached(build, record) ? "border-ochre" : LEGEND_MARK[state])} data-state={state}>
              <span className={ui.label}>{SHORT_NAME[build.id]}</span>
              <span className="text-sm font-semibold tabular-nums text-ink">
                {hoursLabel(record.hours)} of {build.capHours} h
              </span>
              <span className="visually-hidden">, {STATE_LOOK[state].label.toLowerCase()}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** Hours against the cap. The bar runs a quarter past the cap, so the cap is a dimension line across it, labelled above. */
function HoursBar({ build, record }: { build: Build; record: BuildRecord }) {
  const calm = useReducedMotion();
  const bar = hoursBar(build.capHours, record.hours);
  return (
    <div className="relative grow basis-full pt-5.5" role="img" aria-label={`${hoursReading(build, record)} logged`}>
      <span className="relative block h-3.5 overflow-hidden rounded-full bg-line-2">
        <motion.span className={cx("absolute inset-y-0 left-0", hoursTone(build, record))} initial={calm ? false : { width: 0 }} animate={{ width: `${bar.within * 100}%` }} transition={{ duration: calm ? 0 : 0.35, ease: EASE }} />
        <motion.span
          className={cx("absolute inset-y-0", OVER)}
          style={{ left: `${bar.cap * 100}%` }}
          initial={false}
          animate={{ width: `${bar.over * 100}%` }}
          transition={{ duration: calm ? 0 : 0.35, ease: EASE }}
        />
      </span>
      <span className="absolute top-0 -bottom-1 -ml-px w-0.5 bg-ink" style={{ left: `${bar.cap * 100}%` }}>
        <span className="absolute top-0 right-1.5 text-xs font-bold leading-none whitespace-nowrap text-ink">cap {build.capHours} h</span>
      </span>
    </div>
  );
}

/** `logWeek` is the plan week the calendar is in, when there is one: time logged on a build is that week's build time too. */
function BuildCard({ build, record, current, logWeek, announce }: { build: Build; record: BuildRecord; current: boolean; logWeek: number | null; announce: (text: string) => void }) {
  const state = buildState(build, record);
  const look = STATE_LOOK[state];
  const done = linesDone(build, record);
  const stop = capReached(build, record);
  const over = record.hours > build.capHours;
  const rule = RULE[stop ? (over ? "over" : "cap") : "quiet"];

  const log = (delta: number) => {
    const hours = stepHours(record.hours, delta);
    if (hours === record.hours) return;
    setBuild(build.id, { hours });
    // The same half hour goes into, or comes out of, this week's build column. That column does not go below
    // zero, so time taken off a build that was logged in an earlier week leaves this week as it is.
    let inWeek = "";
    if (logWeek !== null) {
      const weekBuild = () => getStudy().hoursLog[String(logWeek)]?.build ?? 0;
      const before = weekBuild();
      addHours(logWeek, "build", hours - record.hours);
      if (weekBuild() !== before) inWeek = ` Week ${logWeek} build time: ${hoursWords(weekBuild())}.`;
    }
    const next = { ...record, hours };
    announce(`${build.title}: ${hoursReading(build, next)}.${inWeek}${capReached(build, next) ? " Stop here, score what you have, and list the rest as stretch." : ""}`);
  };
  const tick = (lineId: string) => {
    const next = { ...record, done: toggleLine(record.done, lineId) };
    setBuild(build.id, { done: next.done });
    announce(`${build.title}: ${linesDone(build, next)} of ${build.finish.length} finish lines ticked.${atFinishLine(build, next) ? " At the finish line." : ""}`);
  };

  return (
    <Panel
      headingLevel={2}
      tone={PANEL_TONE[state]}
      icon={BUILD_ICON[build.id]}
      title={build.title}
      action={
        <StateChip tone={look.tone} icon={look.icon}>
          {look.label}
        </StateChip>
      }
    >
      <p className="flex flex-wrap items-center gap-1.5 text-sm leading-snug text-ink-2">
        <Tag>{build.weeks}</Tag>
        {current ? <Tag tone="guide">This week</Tag> : null}
        <span>{SCOPE[build.id]}</span>
      </p>

      {/* The figure and the two buttons share a row where there is room; on a narrow card the buttons drop below. Over the cap, the figure is red. */}
      <div className="group/hours flex flex-wrap items-end justify-between gap-x-3 gap-y-2" data-over={over ? "yes" : undefined}>
        <p className="flex grow basis-32 flex-wrap items-baseline gap-x-1.5 text-sm text-ink-2 group-data-[over=yes]/hours:text-redline">
          <strong className={cx(ui.figure, "text-4xl group-data-[over=yes]/hours:text-redline")}>{hoursLabel(record.hours)}</strong>
          <span>
            of {build.capHours} hours{over ? `, ${hoursLabel(record.hours - build.capHours)} over` : ""}
          </span>
        </p>
        <div className="flex gap-2">
          {/* The words around "30 min" are for screen readers; the minus and plus say the same to the eye. */}
          <Button onClick={() => log(-HOUR_STEP)} aria-disabled={record.hours <= 0}>
            <Minus size={16} aria-hidden="true" />
            <span>
              <span className="visually-hidden">Take </span>30 min<span className="visually-hidden"> off {build.title}</span>
            </span>
          </Button>
          <Button variant="primary" onClick={() => log(HOUR_STEP)}>
            <Plus size={16} aria-hidden="true" />
            <span>
              <span className="visually-hidden">Add </span>30 min<span className="visually-hidden"> to {build.title}</span>
            </span>
          </Button>
        </div>
        <HoursBar build={build} record={record} />
      </div>

      <p className={cx(rule.box, "grid grid-cols-[auto_minmax(0,1fr)] items-start gap-2 transition-colors duration-200")} data-now={stop ? (over ? "over" : "cap") : undefined}>
        <CircleStop size={16} aria-hidden="true" className={cx("mt-0.5", rule.mark)} />
        <span>
          {stop ? <strong className={rule.mark}>{over ? "You are past the cap. " : "The cap is here. "}</strong> : null}
          {STOP_RULE}
        </span>
      </p>

      <div className="grid min-w-0 gap-2" role="group" aria-labelledby={`${build.id}-finish`}>
        <p className="flex justify-between gap-3 text-sm font-semibold text-ink">
          <span className="inline-flex items-center gap-1.5" id={`${build.id}-finish`}>
            <Flag size={15} aria-hidden="true" /> Finish line
          </span>
          <span className="tabular-nums">
            {done} of {build.finish.length}
          </span>
        </p>
        <Segments tone="stamp" label={`${done} of ${build.finish.length} finish lines ticked`} segments={build.finish.map((line) => ({ filled: record.done.includes(line.id) }))} />
        <ul className="grid gap-0.5">
          {build.finish.map((line) => {
            const ticked = record.done.includes(line.id);
            return (
              <li key={line.id}>
                <label className={cx("grid cursor-pointer grid-cols-[auto_minmax(0,1fr)] items-start gap-2.5 rounded-lg px-2 py-1.5 text-sm leading-snug transition-colors", ticked ? "bg-stamp-tint" : "hover:bg-brand-tint")}>
                  <input type="checkbox" className="mt-0.5 size-4.5 cursor-pointer accent-stamp" checked={ticked} onChange={() => tick(line.id)} />
                  <span className={ticked ? "font-semibold text-stamp" : "text-ink"}>{line.text}</span>
                </label>
              </li>
            );
          })}
        </ul>
      </div>

      <TextBox label="Build note" rows={2} value={record.note} onChange={(note) => setBuild(build.id, { note })} hint="What you chose, what you rejected, what you measured. Stretch items go here too." />
    </Panel>
  );
}

/**
 * Improvement A9 of the plan critique: every build has an hour cap and a finish line, and a rule for the
 * day the cap arrives first; and the hours of each week are logged in two columns, build and out loud.
 */
export function BuildsPage() {
  const study = useStudy();
  const { announce, region } = useAnnouncer();
  useScreenContext({ kind: "plan-critique" }, "Builds, from the plan critique");

  const totals = buildTotals(study.builds);
  const week = currentWeek(study);
  const inWeek = (build: Build) => {
    const range = weekRange(build.weeks);
    return week !== null && range !== null && week >= range[0] && week <= range[1];
  };

  const now = BUILDS.find(inWeek);
  const titleBlock: TitleBlockCell[] = [
    { label: "Hours logged", value: `${hoursLabel(totals.hours)} of ${totals.cap}` },
    { label: "At the finish line", value: `${totals.finished} of ${totals.count}` },
    { label: "Over the cap", value: totals.over },
    { label: "Build this week", value: now ? SHORT_NAME[now.id] : week === null ? "No start date" : "None" },
  ];

  return (
    <Sheet title="Builds" kicker={<PracticeKicker improvement="A9" />} titleBlock={titleBlock}>
      {/* The page measures itself, so its blocks restack by the room they have. */}
      <div className="@container/page min-w-0">
        {region}
        <Reveal className="grid gap-6 *:min-w-0">
          <Band label="Hours and finish lines across the four builds" className="grid items-center gap-6 @min-[44rem]/page:grid-cols-[auto_minmax(0,1fr)] @min-[44rem]/page:gap-8">
            <div className="flex flex-wrap justify-center gap-x-6 gap-y-4">
              <Ring value={totals.hours} max={totals.cap} label="Hours logged" size={112} suffix={`/${totals.cap} h`} />
              <Ring value={totals.finished} max={totals.count} label="Builds at the finish line" size={112} tone="stamp" />
            </div>
            <Budget builds={study.builds} />
          </Band>

          <WeekHours hoursLog={study.hoursLog} week={week} announce={announce} />

          {/* Four cards: one column, or two by two. Never three and one. */}
          <ul className="grid grid-cols-[minmax(0,1fr)] gap-4 @min-[48rem]/page:grid-cols-2">
            {BUILDS.map((build) => (
              <li key={build.id} className="grid min-w-0">
                <BuildCard build={build} record={study.builds[build.id]} current={inWeek(build)} logWeek={loggingWeek(week)} announce={announce} />
              </li>
            ))}
          </ul>
        </Reveal>
      </div>
    </Sheet>
  );
}
