import { CircleCheck } from "lucide-react";
import type { Standing as StandingReading } from "../../lib/practice.ts";
import { cx } from "../../ui/index.ts";
import { standingShare } from "./critiqueModel.ts";

/**
 * Where the learner stands on one improvement: a thin bar where there is a share to draw, and the reading in
 * words. The bar is cobalt, and stamp green once the improvement is done. The words carry the meaning; the bar is
 * decoration for them, so it is hidden from screen readers.
 */
export function Standing({ standing }: { standing: StandingReading }) {
  if (!standing.label) return null;
  const share = standingShare(standing);
  return (
    <span className="grid min-w-0 gap-1.5" data-done={standing.done || undefined}>
      {share !== null ? (
        <span className="block h-1.5 overflow-hidden rounded-full bg-line" aria-hidden="true">
          <span className={cx("block h-full min-w-0 rounded-full transition-[width] duration-300", standing.done ? "bg-stamp" : "bg-brand")} style={{ width: `${Math.round(share * 100)}%` }} />
        </span>
      ) : null}
      <span className={cx("inline-flex items-center gap-1.5 text-xs leading-snug tabular-nums", standing.done ? "font-semibold text-stamp" : "font-medium text-ink-2")}>
        {standing.done ? (
          <>
            <CircleCheck size={16} aria-hidden="true" className="flex-none" />
            <span className="visually-hidden">Done: </span>
          </>
        ) : null}
        {standing.label}
      </span>
    </span>
  );
}
