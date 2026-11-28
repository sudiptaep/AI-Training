import { BookOpen, Flag, ListChecks, Package, PencilLine } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { Tabs } from "radix-ui";
import { useEffect, useRef } from "react";
import { Link } from "react-router-dom";
import type { PlanCritique } from "../../lib/content.ts";
import { phaseLines } from "../../lib/practice.ts";
import type { Study } from "../../lib/study.ts";
import { InlineText, Tag, cx, ui } from "../../ui/index.ts";
import { isUnchanged } from "../critique/critiqueModel.ts";
import { Disclosure } from "../critique/Disclosure.tsx";
import { PLAN_WEEKS } from "../critique/planDiff.ts";
import { afterFirstSentence, clip, sentences, withoutFullStop } from "../critique/text.ts";
import { Checkpoint } from "./Checkpoint.tsx";
import { checkpointLines } from "./checkpoints.ts";
import { deliverableParts, focusForWeek, groupWeeks, listOf, rowModules, stripLabel, weekInView, type PlanPosition, type StripGroup } from "./weekModel.ts";

type RevisedRow = PlanCritique["revisedPlan"][number];

const STATE_WORDS = { done: ", done", now: ", this week", ahead: "" } as const;

/*
 * The week strip: twelve light cells on the band, grouped by row of the revised plan, each group with a dimension
 * line beneath it as on a drawing. A week behind is tinted with a full bar, the current week is filled cobalt with
 * its bar run up to today, a lost week is struck through in redline, and the flex week is hatched.
 * The widths (40rem, 66rem) are widths of the page, so the names also give way when the Ask dock is open.
 */
// A group of weeks is a tab. The chosen one is lit, and its ::after is a pointer down at its detail.
const GROUP =
  "group/week relative grid min-w-0 gap-1 rounded-lg text-ink after:absolute after:-bottom-2 after:left-1/2 after:hidden after:size-2.5 after:-translate-x-1/2 after:bg-brand after:content-[''] after:[clip-path:polygon(50%_100%,0_0,100%_0)] data-[state=active]:after:block";
const CELLS =
  "grid auto-cols-[minmax(0,1fr)] grid-flow-col divide-x divide-brand-line overflow-hidden rounded-lg border border-brand-line bg-paper transition-colors group-hover/week:border-brand group-data-[state=active]/week:border-brand group-data-[state=active]/week:ring-1 group-data-[state=active]/week:ring-brand";
// One week: its ground, its number and the bar beneath, by where the week stands. A lost week has no bar to fill.
const CELL = { ahead: "", done: "bg-brand-tint", now: "bg-brand", lost: "bg-redline-tint" } as const;
const NUMBER = {
  ahead: "font-semibold text-ink-2",
  done: "font-semibold text-brand-ink",
  now: "font-extrabold text-white",
  lost: "font-semibold text-redline line-through decoration-2",
} as const;
const TRACK = { ahead: "bg-line-2", done: "bg-brand-line", now: "bg-white/30", lost: "bg-transparent" } as const;
const FILL = { ahead: "", done: "bg-brand", now: "bg-white" } as const;
// The dimension line: end ticks, and a rule either side of the row's short name.
const DIMENSION =
  "flex h-4 items-center border-x border-brand-line before:h-px before:flex-1 before:bg-brand-line before:content-[''] after:h-px after:flex-1 after:bg-brand-line after:content-[''] group-data-[state=active]/week:border-brand group-data-[state=active]/week:before:bg-brand group-data-[state=active]/week:after:bg-brand";

/** What a lost week has done to a group, for a screen reader: ", week 4 lost", ", takes the flex week". */
function lostWords(group: StripGroup): string {
  const lost = group.cells.filter((cell) => cell.lost).map((cell) => cell.week);
  return `${lost.length > 0 ? `, week ${listOf(lost)} lost` : ""}${group.cells.some((cell) => cell.flexSpent) ? ", takes the flex week" : ""}`;
}

/**
 * The twelve weeks as one strip of cells, grouped into the rows of the revised plan. Each group is a tab: choosing
 * it shows that row's detail beneath the band. Weeks behind the learner are filled, the current week is marked and
 * part-filled by the day, and the flex week is hatched. A week marked lost is struck through, and the rows after
 * it sit a week later, the last of them on the flex week, which is then drawn as spent. On load the fill runs up
 * to the current week, once.
 *
 * Render it inside a Tabs.Root whose values are the groups' block keys.
 */
export function WeekStrip({ groups, position }: { groups: StripGroup[]; position: PlanPosition }) {
  const calm = useReducedMotion();
  const scroller = useRef<HTMLDivElement>(null);

  // On a phone the strip scrolls sideways: start with the current week in view.
  useEffect(() => {
    const box = scroller.current;
    const current = box?.querySelector<HTMLElement>("[data-progress='now']");
    if (box && current) box.scrollLeft = current.offsetLeft - (box.clientWidth - current.offsetWidth) / 2;
  }, []);

  const dayShare = position.kind === "running" ? position.day / 7 : 0;

  return (
    // Twelve cells need about 26rem. A narrower column scrolls the strip sideways instead of squeezing it.
    // The margin and padding leave room for the focus ring and the chosen group's pointer, which sit outside the cells.
    <div className="-m-1 overflow-x-auto p-1 pb-2.5 [scrollbar-color:var(--color-brand-line)_transparent] [scrollbar-width:thin]" ref={scroller}>
      <Tabs.List className="grid min-w-0 gap-x-1.5" aria-label="The twelve weeks, by row of the revised plan" style={{ gridTemplateColumns: `repeat(${PLAN_WEEKS}, minmax(2rem, 1fr))` }}>
        {groups.map((group) => (
          <Tabs.Trigger
            key={group.block.key}
            value={group.block.key}
            className={GROUP}
            data-progress={group.state}
            data-flex={group.flex || undefined}
            data-span={Math.min(3, group.cells.length)}
            style={{ gridColumn: `${group.cells[0]?.week ?? group.block.first} / span ${group.cells.length}` }}
          >
            {/* The flex week is hatched, with a dashed edge, because nothing is assigned to it. */}
            <span className={cx(CELLS, group.flex && "border-dashed bg-hatch")} aria-hidden="true">
              {group.cells.map((cell) => {
                const look = cell.lost ? "lost" : cell.state;
                // The flex week once a lost week has landed on it: no longer hatched, but still marked as the slot it was.
                const spent = cell.flexSpent && cell.state !== "now" && "outline-1 -outline-offset-3 outline-brand-line outline-dashed";
                return (
                  <span key={cell.week} className={cx("grid min-w-0 gap-1.5 px-1 pt-2 pb-1.5", CELL[look], spent)} data-state={cell.state} data-lost={cell.lost || undefined} data-flex-spent={cell.flexSpent || undefined}>
                    <span className={cx("text-center text-sm leading-none tabular-nums", NUMBER[look])}>{cell.week}</span>
                    <span className={cx("block h-1.5 overflow-hidden rounded-full", TRACK[look])}>
                      {cell.state !== "ahead" && !cell.lost ? (
                        <motion.span
                          className={cx("block h-full origin-left rounded-full", FILL[cell.state])}
                          initial={calm ? false : { scaleX: 0 }}
                          animate={{ scaleX: cell.state === "now" ? dayShare : 1 }}
                          transition={{ duration: 0.2, delay: 0.15 + (cell.week - 1) * 0.05, ease: "easeOut" }}
                        />
                      ) : null}
                    </span>
                  </span>
                );
              })}
            </span>
            <span className={DIMENSION} aria-hidden="true">
              {/* The row's short name, where there is room for it: a single week gives its name up first. */}
              <span
                className={cx(
                  "mx-1.5 hidden min-w-0 truncate text-xs leading-tight font-semibold text-ink-2 group-data-[state=active]/week:text-brand-ink",
                  group.cells.length > 1 ? "@min-[40rem]/home:block" : "@min-[66rem]/home:block",
                )}
              >
                {stripLabel(group)}
              </span>
            </span>
            <span className="visually-hidden">
              {groupWeeks(group)}: {group.block.title}
              {STATE_WORDS[group.state]}
              {lostWords(group)}
            </span>
          </Tabs.Trigger>
        ))}
      </Tabs.List>
    </div>
  );
}

// The title of one of a row's lists: an icon and a few words.
const FACT_TITLE = "flex items-center gap-1.5 text-sm";

const STATE_TAG = { done: { tone: "stamp", text: "Done" }, now: { tone: "guide", text: "This week" }, ahead: { tone: "neutral", text: "Ahead" } } as const;

/**
 * One row of the revised plan, for a glance: the focus of the week being looked at cut to a line, the modules it
 * studies, what it must produce, its checkpoint as meters and tick boxes, and what changed from the original plan
 * as redline notes. The week looked at is today's when today falls in the row. `animate` is false until the
 * learner has chosen a row, so nothing moves on load here.
 */
export function RowDetail({ group, row, position, study, now, animate }: { group: StripGroup; row: RevisedRow | undefined; position: PlanPosition; study: Study; now: number; animate: boolean }) {
  const calm = useReducedMotion();
  const inView = weekInView(group, position);
  const deliverable = deliverableParts(row?.deliverable ?? "");
  const checks = row ? checkpointLines(row, study) : [];
  const phase = phaseLines(study, now).find((line) => line.weeks[0] === group.block.first && line.weeks[1] === group.block.last);
  const changes = row?.change && !isUnchanged(row.change) ? sentences(row.change).map(withoutFullStop) : [];
  const focus = row?.focus ?? "";
  const modules = rowModules(group.block, inView.planWeek);
  const tag = STATE_TAG[group.state];
  const DeliverableIcon = deliverable.kind === "Build" ? Package : Flag;
  const lost = group.cells.filter((cell) => cell.lost).map((cell) => cell.week);
  const late = group.cells.some((cell) => cell.planWeek !== cell.week);
  const met = checks.filter((line) => (line.kind === "tick" ? line.checked : line.met)).length;

  return (
    // A wide page: the row's name and focus on the left, its three lists beside it, so the panel stays short.
    <motion.div
      className="grid grid-cols-[minmax(0,1fr)] gap-4 rounded-b-2xl border border-t-0 border-line bg-paper p-[clamp(1rem,3cqi,1.5rem)] @min-[60rem]/home:grid-cols-[minmax(0,1fr)_minmax(0,2.3fr)] @min-[60rem]/home:items-start @min-[60rem]/home:gap-x-8 @min-[60rem]/home:gap-y-6"
      initial={animate && !calm ? { opacity: 0, y: 8 } : false}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22, ease: [0.2, 0.7, 0.2, 1] }}
    >
      <header className="grid justify-items-start gap-2">
        <p className="flex flex-wrap items-center gap-2 text-sm font-semibold tabular-nums text-ink">
          <span>{groupWeeks(group)}</span>
          <Tag tone={tag.tone}>{tag.text}</Tag>
          {lost.length > 0 ? (
            <>
              {" "}
              <Tag tone="redline">Week {listOf(lost)} lost</Tag>
            </>
          ) : null}
          {late ? (
            <>
              {" "}
              <Tag tone="ochre">A week late</Tag>
            </>
          ) : null}
        </p>
        <h2>{group.block.title || group.block.weeks}</h2>
        {focus ? (
          <p className="max-w-[70ch] text-ink">
            <InlineText text={clip(focusForWeek(focus, inView.planWeek), 150)} />
          </p>
        ) : null}
        {modules.length > 0 ? (
          <ul className="flex flex-wrap gap-1.5" aria-label="Modules to read">
            {modules.map((module) => (
              <li key={module.id}>
                {/* A link to the handbook. The module of the week being looked at is the current one. */}
                <Link
                  to={`/handbook/${module.id}`}
                  className="inline-flex min-h-7 items-center gap-1.5 rounded-full border border-line bg-paper px-2.5 py-0.5 text-sm leading-tight font-semibold whitespace-nowrap text-ink no-underline hover:border-brand-line hover:bg-brand-tint hover:text-brand-ink data-[now]:border-brand-line data-[now]:bg-brand-tint data-[now]:text-brand-ink data-[now]:hover:border-brand"
                  data-now={module.thisWeek || undefined}
                >
                  <BookOpen className="flex-none text-brand" size={16} aria-hidden="true" />
                  Module {module.number}
                  {module.thisWeek ? <span className="visually-hidden">, this week's</span> : null}
                </Link>
              </li>
            ))}
          </ul>
        ) : null}
        {afterFirstSentence(focus) ? (
          <Disclosure label="Read the full focus">
            <p className="max-w-[68ch] font-serif leading-relaxed text-ink">
              <InlineText text={focus} />
            </p>
          </Disclosure>
        ) : null}
      </header>

      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,15rem),1fr))] items-start gap-x-6 gap-y-4 border-t border-line pt-4 @min-[60rem]/home:grid-cols-[repeat(auto-fit,minmax(min(100%,11.5rem),1fr))] @min-[60rem]/home:border-t-0 @min-[60rem]/home:border-l @min-[60rem]/home:pt-0 @min-[60rem]/home:pl-6">
        {deliverable.text ? (
          <section className="grid min-w-0 content-start gap-2" aria-label="Deliverable">
            <h3 className={FACT_TITLE}>
              <DeliverableIcon className="flex-none text-brand" size={16} aria-hidden="true" />
              {deliverable.kind ?? "Deliverable"}
            </h3>
            <p className="text-sm text-ink">
              <InlineText text={deliverable.text} />
            </p>
          </section>
        ) : null}

        {checks.length > 0 ? (
          <section className="grid min-w-0 content-start gap-2" aria-label="Checkpoint">
            <h3 className={FACT_TITLE}>
              <ListChecks className="flex-none text-brand" size={16} aria-hidden="true" />
              Checkpoint
              {/* How many lines of the checkpoint are met. The lines themselves are drawn by Checkpoint. */}
              <span className={cx(ui.chip, "ml-auto tabular-nums")}>
                <span className="visually-hidden">, </span>
                {met} of {checks.length}
                <span className="visually-hidden"> met</span>
              </span>
            </h3>
            <Checkpoint lines={checks} phase={phase} />
          </section>
        ) : null}

        {changes.length > 0 ? (
          // What changed: redline notes in the margin.
          <section className="grid min-w-0 content-start gap-2 border-l-2 border-redline pl-3" aria-label="What changed from the original plan">
            <h3 className={cx(FACT_TITLE, "text-redline")}>
              <PencilLine className="flex-none" size={16} aria-hidden="true" />
              Changed from the original
            </h3>
            <ul className="grid gap-2 text-sm leading-snug text-ink">
              {changes.map((change, index) => (
                <li key={index}>
                  <InlineText text={change} />
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </div>
    </motion.div>
  );
}
