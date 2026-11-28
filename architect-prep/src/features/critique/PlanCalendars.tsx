import { cx } from "../../ui/index.ts";
import { PLAN_WEEKS, blockLength, moveLabel, planMoves, ribbons, type PlanBlock } from "./planDiff.ts";

const phaseKey = (phase: number | null) => (phase === null ? "new" : String(phase));
const weeksLabel = (block: PlanBlock) => block.weeks.charAt(0).toLowerCase() + block.weeks.slice(1);

/*
 * Two twelve-week strips, the original above the revised, joined by bands.
 * Phases run from the palest cobalt to the deepest in plan order, so a phase keeps one colour in both strips.
 * The six colours are one ramp mixed from the theme: brand-tint, brand-line, two steps between brand-line and
 * brand, brand, brand-ink. Each sets --phase and the ink that is read on it (--on-phase): the dark ink on the
 * three pale steps (6:1 or more), white on the three deep ones (4.8:1 or more).
 */
const PHASE: Record<string, string> = {
  "1": "[--phase:var(--color-brand-tint)] [--on-phase:var(--color-ink)]",
  "2": "[--phase:var(--color-brand-line)] [--on-phase:var(--color-ink)]",
  "3": "[--phase:color-mix(in_srgb,var(--color-brand)_35%,var(--color-brand-line))] [--on-phase:var(--color-ink)]",
  "4": "[--phase:color-mix(in_srgb,var(--color-brand)_80%,var(--color-brand-line))] [--on-phase:var(--color-white)]",
  "5": "[--phase:var(--color-brand)] [--on-phase:var(--color-white)]",
  "6": "[--phase:var(--color-brand-ink)] [--on-phase:var(--color-white)]",
};
// A phase the ramp has no step for.
const PHASE_PLAIN = "[--phase:var(--color-line-2)] [--on-phase:var(--color-ink)]";
const phaseLook = (phase: number | null) => PHASE[phaseKey(phase)] ?? PHASE_PLAIN;

// A block in its phase's colour. The hairline inside its edge keeps the palest step standing off the paper.
const BLOCK_PHASE = "bg-(--phase) text-(--on-phase) inset-ring inset-ring-brand/25";
// A block with no counterpart in the original plan (the flex week): hatched paper with a dashed edge.
const BLOCK_NEW =
  "bg-[repeating-linear-gradient(135deg,var(--color-brand-tint)_0_4px,var(--color-paper)_4px_8px)] text-brand-ink outline-[1.5px] -outline-offset-[2.5px] outline-brand outline-dashed";

/** The small square of a phase's colour, as used in the two calendars. */
export function PhaseSwatch({ phase }: { phase: number | null }) {
  return (
    <span
      className={cx(
        "inline-block size-3 flex-none rounded-xs inset-ring",
        phase === null
          ? "bg-[repeating-linear-gradient(135deg,var(--color-brand-tint)_0_2px,var(--color-paper)_2px_4px)] inset-ring-brand"
          : cx("bg-(--phase) inset-ring-ink/25", phaseLook(phase)),
      )}
      data-phase={phaseKey(phase)}
      aria-hidden="true"
    />
  );
}

/** One calendar. The corners are rounded on its outer edge only, so the bands meet the other edge squarely. */
function Strip({ blocks, label, edge }: { blocks: PlanBlock[]; label: string; edge: "top" | "bottom" }) {
  return (
    <ol className="grid grid-cols-12" aria-label={label}>
      {blocks.map((block) => {
        const length = blockLength(block);
        return (
          // The gap between blocks is paper showing through; the columns stay exact twelfths, so the bands meet the edges.
          <li
            key={block.key}
            className={cx(
              "grid min-h-12 min-w-0 grid-rows-[minmax(1.35rem,auto)_auto] content-between gap-0.5 border-x border-paper pt-1.5 pb-1",
              edge === "top" ? "rounded-t-md" : "rounded-b-md",
              block.phase === null ? BLOCK_NEW : cx(BLOCK_PHASE, phaseLook(block.phase)),
            )}
            data-phase={phaseKey(block.phase)}
            data-span={Math.min(3, length)}
            style={{ gridColumn: `${block.first} / span ${length}` }}
            title={`${block.title} (${weeksLabel(block)})`}
          >
            <span className="min-w-0 px-1.5 text-xs leading-tight font-semibold">
              <span className="font-bold tabular-nums" aria-hidden={block.phase === null || undefined}>
                {block.phase ?? "+"}
              </span>{" "}
              {/* The name needs room: it shows in blocks of two weeks or more on a medium strip, and in every block on a wide one. */}
              <span className={length > 1 ? "hidden @min-[34rem]/calendars:inline" : "hidden @min-[62rem]/calendars:inline"}>{block.name}</span>
            </span>
            <span className="visually-hidden">
              : {weeksLabel(block)}
              {block.phase === null ? ", new" : ""}
            </span>
            <span className="grid text-center text-[0.68rem] leading-tight tabular-nums" aria-hidden="true" style={{ gridTemplateColumns: `repeat(${length}, minmax(0, 1fr))` }}>
              {Array.from({ length }, (_, offset) => (
                <span key={offset} className="not-first:border-l not-first:border-current/30">
                  {block.first + offset}
                </span>
              ))}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

/**
 * Before and after: the original plan and the revised plan as two twelve-week strips, one above the other,
 * coloured by phase. Bands join each phase to where it sits now, so a phase that shrank, grew or moved earlier
 * shows as a band that narrows, widens or leans. `legend` adds the same changes in words beneath the picture;
 * leave it off where a table of the moves follows.
 */
export function PlanCalendars({ original, revised, legend }: { original: PlanBlock[]; revised: PlanBlock[]; legend?: boolean }) {
  const moves = planMoves(original, revised);
  const changed = moves.filter((move) => move.kind !== "unchanged");
  return (
    <figure className="@container/calendars grid min-w-0 grid-cols-[minmax(0,1fr)] gap-3">
      <div className="grid grid-cols-[minmax(0,1fr)]">
        <p className="px-px py-1 text-xs font-semibold text-ink-2">Original plan</p>
        <Strip blocks={original} label="Original plan, week by week" edge="top" />
        {/* The bands between the strips. */}
        <svg className="block h-11 w-full overflow-visible" viewBox={`0 0 ${PLAN_WEEKS} 10`} preserveAspectRatio="none" aria-hidden="true" focusable="false">
          {ribbons(moves).map((ribbon) => (
            <polygon
              key={ribbon.key}
              className={cx("fill-(--phase)/50 stroke-brand/45 stroke-1 [vector-effect:non-scaling-stroke]", phaseLook(ribbon.phase))}
              data-phase={phaseKey(ribbon.phase)}
              points={`${ribbon.top[0]},0 ${ribbon.top[1]},0 ${ribbon.bottom[1]},10 ${ribbon.bottom[0]},10`}
            />
          ))}
        </svg>
        <Strip blocks={revised} label="Revised plan, week by week" edge="bottom" />
        <p className="px-px py-1 text-xs font-semibold text-ink-2">Revised plan</p>
      </div>
      {legend && changed.length > 0 ? (
        <figcaption>
          <span className="visually-hidden">What moved: </span>
          <ul className="flex flex-wrap gap-x-4 gap-y-2">
            {changed.map((move) => (
              <li key={move.key} className="inline-flex items-center gap-1.5 text-xs leading-snug text-ink" data-kind={move.kind}>
                <PhaseSwatch phase={move.phase} />
                <span>
                  <strong className="font-semibold">{move.name}</strong> {moveLabel(move).toLowerCase()}
                </span>
              </li>
            ))}
          </ul>
        </figcaption>
      ) : null}
    </figure>
  );
}
