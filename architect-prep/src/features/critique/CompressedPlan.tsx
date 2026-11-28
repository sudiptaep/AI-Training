import { Scissors } from "lucide-react";
import { cx } from "../../ui/index.ts";
import { compressedStrip, type CompressedPlan } from "./compressed.ts";
import { PLAN_WEEKS } from "./planDiff.ts";

const weeksOf = (first: number, last: number) => Array.from({ length: last - first + 1 }, (_, offset) => first + offset);
const count = (weeks: number) => `${weeks} week${weeks === 1 ? "" : "s"}`;

/*
 * A compressed plan on the twelve weeks. Its periods are numbered blocks in pale cobalt; the weeks it gives up are
 * hatched redline paper with their numbers struck through. Beneath, a line per period: what it holds as cobalt
 * chips, what it cuts as redline chips struck through. Nothing here is coloured by phase: a period of a compressed
 * plan is not a phase of the full one, so the phase colours of the two calendars are not used.
 */

// A run of weeks on the strip. The gap between blocks is paper showing through, as in the two calendars.
const BLOCK = "grid min-h-12 min-w-0 grid-rows-[minmax(1.35rem,auto)_auto] content-between gap-0.5 rounded-md border-x border-paper pt-1.5 pb-1";
// The week numbers along the foot of a block, a hairline between one and the next.
const WEEKS = "grid text-center text-[0.68rem] leading-tight tabular-nums";
const WEEK = "not-first:border-l not-first:border-current/30";
// The number that ties a block to its line.
const NUMBER = "inline-grid size-5 place-items-center rounded-full bg-brand text-xs leading-none font-bold tabular-nums text-white";
// What a period holds or cuts, as a chip: a pill on one line, and still a tidy box when a long item wraps onto two.
const CHIP = "inline-flex min-h-7 items-center gap-1.5 rounded-2xl border px-2.5 py-0.5 text-sm leading-tight";

/**
 * A compressed plan as a picture, in the manner of the two calendars: its periods on the twelve weeks of the full
 * plan, with the weeks it gives up struck through at the end. Beneath, a line per period: what it holds as chips,
 * and what it cuts struck through in redline. The number on a block ties it to its line.
 */
export function CompressedPlanStrip({ plan }: { plan: CompressedPlan }) {
  const strip = compressedStrip(plan);
  if (strip.blocks.length === 0) return null;
  return (
    <figure className="@container/compressed grid min-w-0 grid-cols-[minmax(0,1fr)] gap-3">
      <ol className="grid" aria-label={`${plan.name || "Compressed plan"}, week by week`} style={{ gridTemplateColumns: `repeat(${PLAN_WEEKS}, minmax(0, 1fr))` }}>
        {strip.blocks.map((block) => (
          <li key={block.key} className={cx(BLOCK, "bg-brand-tint text-brand-ink inset-ring inset-ring-brand-line")} style={{ gridColumn: `${block.first} / span ${block.last - block.first + 1}` }}>
            <span className={cx(NUMBER, "ml-1")} aria-hidden="true">
              {block.order}
            </span>
            <span className="visually-hidden">{block.period}</span>
            <span className={WEEKS} aria-hidden="true" style={{ gridTemplateColumns: `repeat(${block.last - block.first + 1}, minmax(0, 1fr))` }}>
              {weeksOf(block.first, block.last).map((week) => (
                <span key={week} className={WEEK}>
                  {week}
                </span>
              ))}
            </span>
          </li>
        ))}
        {strip.weeksCut > 0 ? (
          <li
            className={cx(
              BLOCK,
              "bg-[repeating-linear-gradient(135deg,var(--color-redline-tint)_0_4px,var(--color-paper)_4px_8px)] text-redline outline-[1.5px] -outline-offset-[2.5px] outline-redline outline-dashed",
            )}
            data-cut-weeks={strip.weeksCut}
            style={{ gridColumn: `${strip.weeks + 1} / span ${strip.weeksCut}` }}
          >
            <span className="min-w-0 truncate px-1.5 text-xs leading-tight font-semibold">
              {count(strip.weeksCut)} cut<span className="visually-hidden"> from the twelve</span>
            </span>
            <span className={WEEKS} aria-hidden="true" style={{ gridTemplateColumns: `repeat(${strip.weeksCut}, minmax(0, 1fr))` }}>
              {weeksOf(strip.weeks + 1, PLAN_WEEKS).map((week) => (
                <s key={week} className={WEEK}>
                  {week}
                </s>
              ))}
            </span>
          </li>
        ) : null}
      </ol>

      <ol className="grid border-t border-line" aria-label={`${plan.name || "Compressed plan"}: what each period holds and what it cuts`}>
        {strip.blocks.map((block) => (
          <li key={block.key} className="grid grid-cols-[7rem_minmax(0,1fr)] items-start gap-x-3 gap-y-2 border-b border-line-2 px-1 py-2 @max-[30rem]/compressed:grid-cols-[minmax(0,1fr)] @max-[30rem]/compressed:gap-y-1">
            <span className="inline-flex min-h-7 items-center gap-2 text-sm font-semibold whitespace-nowrap tabular-nums text-ink">
              <span className={NUMBER} aria-hidden="true">
                {block.order}
              </span>
              {block.period}
            </span>
            <span className="flex min-w-0 flex-wrap gap-x-1.5 gap-y-1">
              {block.keep.map((item) => (
                <span key={item} className={cx(CHIP, "border-brand-line bg-brand-tint text-ink")}>
                  {item}
                </span>
              ))}
              {block.cut.map((item) => (
                <span key={item} className={cx(CHIP, "border-redline-line bg-redline-tint text-redline")}>
                  <Scissors size={14} aria-hidden="true" className="flex-none" />
                  <span className="visually-hidden">Cut: </span>
                  <s className="decoration-1">{item}</s>
                </span>
              ))}
              {block.uncut ? <span className={cx(CHIP, "border-dashed border-line text-ink-2")}>{block.uncut}</span> : null}
            </span>
          </li>
        ))}
      </ol>
    </figure>
  );
}
