import { useId, useRef, type CSSProperties } from "react";
import { Link } from "react-router-dom";
import { getDiagram, type Block } from "../../lib/content.ts";
import { InlineText, MermaidDiagram, cx, plainText } from "../../ui/index.ts";
import { CorrectedMark } from "./CorrectedMark.tsx";
import { leadInStop } from "./text.ts";
import { useOverflowing } from "./useOverflowing.ts";

/*
 * Handbook blocks. Reading text is the serif, through the global `read` class (size, line height and a measure of
 * 68 characters); headings, tables, figure furniture and labels are the sans. Blocks are separated by space and
 * hairlines.
 */

// The space above a block: a line of air, less straight after a heading, none at the top.
const FLOW = "mt-4 first:mt-0 [h2+&]:mt-3";
// The handbook's own words, with its bold and its inline code.
const PROSE =
  "read text-ink wrap-anywhere [&_strong]:font-bold [&_code]:rounded [&_code]:bg-brand-tint [&_code]:px-[0.35em] [&_code]:py-[0.1em] [&_code]:text-[0.84em]";
// A frame around a table or a figure.
const FRAME = "rounded-xl border border-line";
const TABLE = "w-full border-collapse text-sm leading-snug wrap-anywhere";
// Table cells: a column heading, a body cell, and the first cell of a row, which names the row.
const COLUMN_HEAD = "border-b border-line bg-mist px-3 py-2.5 text-left align-top text-xs font-semibold whitespace-nowrap text-ink";
const CELL = "px-3 py-2.5 text-left align-top font-normal text-ink";
const ROW_HEAD = "px-3 py-2.5 text-left align-top font-semibold text-ink";
// Between the rows of a table body.
const ROWS = "divide-y divide-line-2";
// In a narrow column each row of a pattern table becomes a block: the pattern's name, then its two labelled cells.
const STACKED_CELL = "@max-[34rem]:grid @max-[34rem]:grid-cols-[4.5rem_minmax(0,1fr)] @max-[34rem]:items-baseline @max-[34rem]:gap-x-2 @max-[34rem]:px-0 @max-[34rem]:py-1";
// The name of a cell's column, shown only when the rows are stacked.
const CELL_LABEL = "label hidden @max-[34rem]:block";

type BlockOf<T extends Block["type"]> = Extract<Block, { type: T }>;

/** Every handbook block except the interview questions, which have their own component. */
export type ContentBlock = Exclude<Block, { type: "questions" }>;

/** One block of a handbook section, rendered as the handbook has it. */
export function BlockView({ block }: { block: ContentBlock }) {
  switch (block.type) {
    case "heading":
      return (
        <h2 className="mt-12 border-b border-line pb-2 first:mt-0">
          <InlineText text={block.text} />
        </h2>
      );
    case "paragraph":
      return (
        <p className={cx(PROSE, FLOW)}>
          <InlineText text={block.text} />
          <CorrectedMark text={block.text} />
        </p>
      );
    case "list": {
      const List = block.ordered ? "ol" : "ul";
      return (
        <List
          className={cx(
            PROSE,
            FLOW,
            "pl-6",
            block.ordered ? "list-decimal marker:font-sans marker:text-[0.9em] marker:font-semibold marker:tabular-nums marker:text-ink-2" : "list-disc marker:text-ink-3",
          )}
        >
          {block.items.map((item, i) => (
            <li key={i} className="mt-1.5 first:mt-0">
              <InlineText text={item} />
              <CorrectedMark text={item} />
            </li>
          ))}
        </List>
      );
    }
    case "callout":
      // A paragraph the handbook opens with a bold lead-in: set apart by a guide line.
      return (
        <p className={cx(PROSE, FLOW, "border-l-[3px] border-brand-line py-1 pl-4")}>
          <strong>
            <InlineText text={block.label} />
            {leadInStop(block.label, block.text)}
          </strong>{" "}
          <InlineText text={block.text} />
          <CorrectedMark text={block.text} />
        </p>
      );
    case "table":
      return <DataTable block={block} />;
    case "patterns":
      return <PatternsTable block={block} />;
    case "figure":
      return <FigureBlock block={block} />;
  }
}

/** A handbook table. Too wide for the column, it scrolls inside its own frame and can be scrolled from the keyboard. */
function DataTable({ block }: { block: BlockOf<"table"> }) {
  const frame = useRef<HTMLDivElement>(null);
  const scrolls = useOverflowing(frame);
  const name = block.caption ? plainText(block.caption) : `Table: ${block.columns.map(plainText).join(", ")}`;

  return (
    <div
      ref={frame}
      // The focus ring is drawn inside the edge, where the frame's own scrolling cannot clip it.
      className={cx(FRAME, FLOW, "overflow-x-auto focus-visible:-outline-offset-2")}
      {...(scrolls ? { tabIndex: 0, role: "region", "aria-label": `${name}. Scroll sideways to see every column.` } : {})}
    >
      {/*
        Narrower than this a column is too thin to read, so the frame scrolls instead.
        The width lets a two-column table fit a 360px phone whole; three columns and more scroll there.
      */}
      <table className={cx(TABLE, "min-w-[calc(var(--columns,3)*8.5rem)]")} style={{ "--columns": block.columns.length } as CSSProperties}>
        {block.caption ? (
          <caption className="border-b border-line px-3 py-2 text-left text-xs text-ink-2">
            <InlineText text={block.caption} />
          </caption>
        ) : null}
        <thead>
          <tr>
            {block.columns.map((column, i) => (
              <th key={i} scope="col" className={COLUMN_HEAD}>
                <InlineText text={column} />
              </th>
            ))}
          </tr>
        </thead>
        <tbody className={ROWS}>
          {block.rows.map((row, r) => (
            <tr key={r}>
              {Array.from({ length: Math.max(block.columns.length, row.length) }, (_, c) => {
                const value = row[c] ?? "";
                // The first column names the row in every handbook table (Dimension, Item, Story, Category).
                return c === 0 && value ? (
                  <th key={c} scope="row" className={ROW_HEAD}>
                    <InlineText text={value} />
                  </th>
                ) : (
                  <td key={c} className={CELL}>
                    <InlineText text={value} />
                    <CorrectedMark text={value} />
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

/**
 * The handbook's "Pattern / Use when / Trade-off" tables. In a narrow column each row restacks into
 * a labelled block. The table roles are stated explicitly so the restacked layout is still read as a table.
 */
function PatternsTable({ block }: { block: BlockOf<"patterns"> }) {
  return (
    <div className={cx(FRAME, FLOW, "@container overflow-hidden")}>
      <table className={cx(TABLE, "@max-[34rem]:block")} role="table">
        <caption className="visually-hidden">Design patterns: when to use each one, and its trade-off</caption>
        {/* Stacked, the head is kept for screen readers, which still read the column names from it. */}
        <thead role="rowgroup" className="@max-[34rem]:sr-only">
          <tr role="row">
            <th scope="col" role="columnheader" className={cx(COLUMN_HEAD, "w-[34%]")}>
              Pattern
            </th>
            <th scope="col" role="columnheader" className={cx(COLUMN_HEAD, "w-[30%]")}>
              Use when
            </th>
            <th scope="col" role="columnheader" className={COLUMN_HEAD}>
              Trade-off
            </th>
          </tr>
        </thead>
        <tbody role="rowgroup" className={cx(ROWS, "@max-[34rem]:block")}>
          {block.rows.map((row, i) => (
            <tr key={i} role="row" className="@max-[34rem]:block @max-[34rem]:px-3 @max-[34rem]:pt-3 @max-[34rem]:pb-2">
              <th scope="row" role="rowheader" className={cx(ROW_HEAD, "@max-[34rem]:block @max-[34rem]:px-0 @max-[34rem]:pt-0 @max-[34rem]:pb-1 @max-[34rem]:text-base")}>
                <InlineText text={row.pattern} />
              </th>
              <td role="cell" className={cx(CELL, STACKED_CELL)}>
                <span className={CELL_LABEL} aria-hidden="true">
                  Use when
                </span>
                <span>
                  <InlineText text={row.useWhen} />
                </span>
              </td>
              <td role="cell" className={cx(CELL, STACKED_CELL)}>
                <span className={CELL_LABEL} aria-hidden="true">
                  Trade-off
                </span>
                <span>
                  <InlineText text={row.tradeOff} />
                  <CorrectedMark text={row.tradeOff} />
                </span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/**
 * A figure block, with the node of the app's diagram that stands for the box the handbook's own figure
 * highlights. The handbook text beside two figures refers to that highlight ("The gateway is highlighted because...").
 */
type FigureBlockData = BlockOf<"figure"> & { highlightNode?: string };

/**
 * A handbook figure. When the app has a diagram for it, the diagram is drawn and the handbook's
 * description stays available as text; otherwise the description stands in for the picture.
 *
 * The highlighted node is given to the diagram on its own, without a list of visited nodes: this is the
 * whole figure with one box marked, not a walkthrough, so nothing else is to be dimmed.
 */
function FigureBlock({ block }: { block: FigureBlockData }) {
  const diagram = getDiagram(block.diagramId);
  const titleId = useId();

  return (
    // A figure is a framed detail: its title on top, the drawing or its description, then the caption strip.
    // The diagram brings its own frame; inside a figure the figure's frame is enough.
    <figure className={cx(FRAME, FLOW, "overflow-hidden [&_.diagram]:rounded-none [&_.diagram]:border-0")} aria-labelledby={titleId}>
      <p id={titleId} className="border-b border-line px-4 py-3 text-base leading-snug font-bold text-balance text-ink">
        <InlineText text={block.title} />
      </p>
      {diagram ? (
        <>
          <MermaidDiagram source={diagram.source} title={plainText(block.title)} activeNode={block.highlightNode} />
          <details className="group border-t border-line px-4 py-2 open:pb-4">
            <summary className="w-fit text-sm font-semibold text-brand hover:text-brand-ink group-open:mb-2">Read the handbook's figure as text</summary>
            <p className={cx(PROSE, "mt-1")}>
              <InlineText text={block.description} />
            </p>
          </details>
        </>
      ) : (
        <div className="px-4 pt-3 pb-4">
          <p className="label">The figure, described in words</p>
          <p className={cx(PROSE, "mt-1")}>
            <InlineText text={block.description} />
          </p>
        </div>
      )}
      <figcaption className="flex flex-wrap justify-between gap-x-4 gap-y-1 border-t border-line bg-mist px-4 py-2 text-sm text-ink-2">
        <span>
          <InlineText text={block.caption} />
        </span>
        {diagram ? (
          <Link to={`/diagrams/${diagram.id}`} className="font-semibold">
            Open the step-by-step walkthrough
          </Link>
        ) : null}
      </figcaption>
    </figure>
  );
}
