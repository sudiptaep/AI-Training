import type { ReactNode } from "react";
import { cx } from "../../ui/index.ts";

export type StackCell = { content: ReactNode; tone?: "redline" | "quiet" };
/** `id` makes the row a place a link can land on: it can then be focused. */
export type StackRow = { key: string; header: ReactNode; cells: StackCell[]; id?: string };

// What every cell of the table shares: its padding and the soft rule beneath it, which the last row drops.
const CELL = "border-b border-line-2 px-3 py-2.5 text-left align-top wrap-break-word group-last/row:border-b-0";
// Stacked (the table itself narrower than 44rem), a cell is a block inside its row's own block.
const CELL_STACKED = "@max-[44rem]:border-b-0 @max-[44rem]:p-0";

/**
 * A ruled table that restacks each row into a labelled block when its own width gets too narrow to read across
 * (a phone, or the main column beside the open Ask Claude dock).
 *
 * `columns[0]` names the row-header column; `row.cells` line up with the remaining columns.
 * The ARIA roles are explicit because the stacked layout changes `display`, which would otherwise
 * drop the table semantics in some browsers. Screen readers keep the real column headers either way;
 * the per-cell labels are for sighted readers of the stacked layout only.
 */
export function StackTable({ caption, columns, rows }: { caption: string; columns: string[]; rows: StackRow[] }) {
  const cellColumns = columns.slice(1);
  return (
    <div className="@container relative overflow-x-auto rounded-xl border border-line">
      <table className="w-full border-collapse text-sm leading-normal text-ink @max-[44rem]:block" role="table">
        <caption className="visually-hidden">{caption}</caption>
        {/* Stacked, the head is out of sight and still read as the column headers. */}
        <thead role="rowgroup" className="@max-[44rem]:absolute @max-[44rem]:size-px @max-[44rem]:overflow-hidden @max-[44rem]:whitespace-nowrap @max-[44rem]:[clip-path:inset(50%)]">
          <tr role="row">
            {columns.map((column) => (
              <th key={column} role="columnheader" scope="col" className="border-b border-line bg-mist px-3 py-2.5 text-left align-top text-xs font-semibold whitespace-nowrap text-ink-2">
                {column}
              </th>
            ))}
          </tr>
        </thead>
        <tbody role="rowgroup" className="@max-[44rem]:block">
          {rows.map((row) => (
            // A row reached from a link (a phase on the 12-week plan, or a card's "On phase 4") is shown as selected.
            // Its focus ring is drawn inside the row, where the table's scrolling frame cannot clip it.
            <tr
              key={row.key}
              role="row"
              id={row.id}
              tabIndex={row.id ? -1 : undefined}
              className="group/row focus:bg-brand-tint focus-visible:-outline-offset-2 @max-[44rem]:grid @max-[44rem]:gap-3 @max-[44rem]:border-b @max-[44rem]:border-line @max-[44rem]:p-4 @max-[44rem]:last:border-b-0"
            >
              <th role="rowheader" scope="row" className={cx(CELL, CELL_STACKED, "font-semibold whitespace-nowrap text-ink @max-[44rem]:block @max-[44rem]:text-base @max-[44rem]:whitespace-normal")}>
                {row.header}
              </th>
              {cellColumns.map((column, index) => {
                const cell = row.cells[index];
                return (
                  // A change to the plan is a review mark; a row left alone is not.
                  <td
                    key={column}
                    role="cell"
                    data-tone={cell?.tone}
                    className={cx(
                      CELL,
                      CELL_STACKED,
                      "data-[tone=quiet]:text-ink-2 data-[tone=redline]:font-medium data-[tone=redline]:text-redline",
                      "@max-[44rem]:grid @max-[44rem]:grid-cols-[7rem_minmax(0,1fr)] @max-[44rem]:items-baseline @max-[44rem]:gap-x-3 @max-[44rem]:gap-y-1 @max-[26rem]:grid-cols-[minmax(0,1fr)]",
                    )}
                  >
                    <span className="hidden text-xs font-medium text-ink-2 @max-[44rem]:block" aria-hidden="true">
                      {column}
                    </span>
                    <div className="min-w-0">{cell?.content}</div>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
