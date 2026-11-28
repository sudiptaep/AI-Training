/**
 * Cold baseline against its week-11 repeat, module by module: a dumbbell for each module on one percentage axis,
 * with the 80% pass mark drawn through all of them. The same numbers are given as a table for screen readers,
 * and in place of the picture where a chart cannot be drawn.
 *
 * The cold run is the second series, a hollow sky-blue ring; the repeat is the filled cobalt dot. The two differ
 * in shape as well as colour. Colours written into the chart come from CHART, the theme as plain values.
 */
import { useReducedMotion } from "motion/react";
import { Bar, CartesianGrid, ComposedChart, Line, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { PASS_MARK } from "../../../lib/study.ts";
import { CHART } from "../../../ui/index.ts";

export type BeforeAfterRow = { name: string; cold: number; repeat: number };

const PASS_PERCENT = Math.round(PASS_MARK * 100);
const ROW_HEIGHT = 34;
const tick = { fill: CHART.ink2, fontSize: 12, fontFamily: CHART.font };

// The marks of the key, drawn as they are in the chart: a hollow ring, a filled dot, a dashed ink line.
const KEY_COLD = "inline-block size-3 rounded-full border-2 border-sky bg-paper";
const KEY_REPEAT = "inline-block size-3 rounded-full bg-brand";
const KEY_PASS = "inline-block h-3.5 w-0 border-l-2 border-dashed border-ink";
const KEY_ROW = "inline-flex items-center gap-1.5";
// A line of the tip: a mark of the key, then its number.
const TIP_ROW = "inline-flex items-center gap-1.5 tabular-nums";
// The cells of the table that stands in for the chart.
const CELL = "border-b border-line-2 px-2.5 py-1.5 text-left";
const HEAD_CELL = "border-b border-line-2 px-2.5 py-1.5 text-left text-xs font-semibold text-ink-2";

const signed = (change: number) => (change > 0 ? `+${change}` : `${change}`);

function Tip({ active, payload }: { active?: boolean; payload?: readonly { payload?: BeforeAfterRow }[] }) {
  const row = payload?.[0]?.payload;
  if (!active || !row) return null;
  return (
    <div className="grid gap-0.5 rounded-lg border border-line bg-paper px-3 py-2 text-xs text-ink shadow-lift">
      <strong>{row.name}</strong>
      <span className={TIP_ROW}>
        <i className={KEY_COLD} aria-hidden="true" /> Cold {row.cold}%
      </span>
      <span className={TIP_ROW}>
        <i className={KEY_REPEAT} aria-hidden="true" /> Repeat {row.repeat}%
      </span>
      <span className="font-bold tabular-nums">{signed(row.repeat - row.cold)} points</span>
    </div>
  );
}
function NumbersTable({ rows, hidden }: { rows: BeforeAfterRow[]; hidden: boolean }) {
  return (
    <table className={hidden ? "visually-hidden" : "w-full border-collapse text-sm tabular-nums"}>
      <caption className={hidden ? undefined : "visually-hidden"}>Baseline score per module, cold and repeated, in percent</caption>
      <thead>
        <tr>
          <th scope="col" className={HEAD_CELL}>
            Module
          </th>
          <th scope="col" className={HEAD_CELL}>
            Cold
          </th>
          <th scope="col" className={HEAD_CELL}>
            Repeat
          </th>
          <th scope="col" className={HEAD_CELL}>
            Change
          </th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.name}>
            <th scope="row" className={CELL}>
              {row.name}
            </th>
            <td className={CELL}>{row.cold}%</td>
            <td className={CELL}>{row.repeat}%</td>
            <td className={CELL}>{signed(row.repeat - row.cold)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function BeforeAfterChart({ rows }: { rows: BeforeAfterRow[] }) {
  const calm = useReducedMotion();
  // Recharts measures its box with ResizeObserver. Where there is none, the numbers are given as the table alone.
  const canDraw = typeof ResizeObserver !== "undefined";
  const data = rows.map((row) => ({ ...row, span: [Math.min(row.cold, row.repeat), Math.max(row.cold, row.repeat)] as [number, number] }));

  return (
    <figure className="grid min-w-0 gap-2">
      <ul className="flex flex-wrap gap-x-4 gap-y-2 text-xs text-ink-2" aria-hidden={canDraw ? "true" : undefined} hidden={!canDraw}>
        <li className={KEY_ROW}>
          <i className={KEY_COLD} /> Cold, week 1
        </li>
        <li className={KEY_ROW}>
          <i className={KEY_REPEAT} /> Repeat, week 11
        </li>
        <li className={KEY_ROW}>
          <i className={KEY_PASS} /> Pass mark {PASS_PERCENT}%
        </li>
      </ul>
      {canDraw ? (
        // Recharts draws a focus outline on its own wrapper and surface when clicked; the chart is not a control.
        <div className="min-w-0 outline-none [&_.recharts-surface]:outline-none [&_.recharts-wrapper]:outline-none" aria-hidden="true">
          <ResponsiveContainer width="100%" height={rows.length * ROW_HEIGHT + 44}>
            <ComposedChart layout="vertical" data={data} margin={{ top: 8, right: 18, bottom: 0, left: 0 }} accessibilityLayer={false}>
              <CartesianGrid horizontal={false} stroke={CHART.line2} />
              <XAxis type="number" domain={[0, 100]} ticks={[0, 20, 40, 60, 80, 100]} tickFormatter={(value: number) => `${value}%`} tick={tick} axisLine={{ stroke: CHART.line }} tickLine={false} padding={{ left: 8, right: 8 }} />
              <YAxis type="category" dataKey="name" width={78} tick={{ ...tick, fill: CHART.ink }} axisLine={false} tickLine={false} interval={0} />
              <ReferenceLine x={PASS_PERCENT} stroke={CHART.ink} strokeDasharray="4 3" strokeWidth={1.5} />
              <Tooltip content={<Tip />} cursor={{ fill: CHART.brandTint }} />
              <Bar dataKey="span" barSize={3} fill={CHART.brandLine} isAnimationActive={!calm} animationDuration={400} />
              <Line dataKey="cold" stroke="none" strokeWidth={0} isAnimationActive={false} activeDot={false} dot={{ r: 5, fill: CHART.paper, stroke: CHART.sky, strokeWidth: 2 }} />
              <Line dataKey="repeat" stroke="none" strokeWidth={0} isAnimationActive={false} activeDot={false} dot={{ r: 6, fill: CHART.brand, stroke: CHART.paper, strokeWidth: 2 }} />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      ) : null}
      <NumbersTable rows={rows} hidden={canDraw} />
    </figure>
  );
}
