import type { ReactNode } from "react";
import { cx } from "../../ui/index.ts";

// The rows are written by whoever uses the table, so the cells are styled from the table: ruled, top-aligned, a quiet head.
const TABLE = cx(
  "w-full border-collapse text-sm leading-snug",
  "[&_:is(th,td)]:border-b [&_:is(th,td)]:border-line-2 [&_:is(th,td)]:px-3 [&_:is(th,td)]:py-2 [&_:is(th,td)]:text-left [&_:is(th,td)]:align-top",
  "[&_tbody_tr:last-child>*]:border-b-0",
  "[&_thead_th]:bg-mist [&_thead_th]:text-xs [&_thead_th]:font-semibold [&_thead_th]:whitespace-nowrap [&_thead_th]:text-ink-2",
  "[&_tbody_th]:font-semibold [&_tbody_th]:text-ink",
  "[&_[data-num]]:text-right [&_[data-num]]:whitespace-nowrap [&_[data-num]]:tabular-nums",
);

/**
 * A ruled table that scrolls sideways inside its own frame when the column is too narrow for it.
 * The frame is a named, focusable region so the keyboard can scroll it.
 * Give numeric cells (th or td) a `data-num` attribute to right-align them.
 */
export function ScrollTable({ labelledBy, children }: { labelledBy: string; children: ReactNode }) {
  return (
    <div className="w-full max-w-[46rem] overflow-x-auto rounded-xl border border-line" role="region" aria-labelledby={labelledBy} tabIndex={0}>
      <table className={TABLE}>{children}</table>
    </div>
  );
}
