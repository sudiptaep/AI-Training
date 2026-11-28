import { CircleAlert, CircleCheck, CircleDashed } from "lucide-react";
import { useReducedMotion } from "motion/react";
import { Bar, BarChart, CartesianGrid, Cell, LabelList, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { DESIGN_MAX, DESIGN_PASS } from "../../../lib/study.ts";
import { CHART } from "../../../ui/index.ts";
import type { ScoreRow } from "./loopModel.ts";

const tick = { fill: CHART.ink2, fontSize: 12, fontFamily: CHART.font };

/** A loop's name with its week beneath it: two short lines fit under a bar on a phone, one long line does not. */
function LoopTick({ x, y, payload }: { x?: number | string; y?: number | string; payload?: { value?: unknown } }) {
  const [name = "", week = ""] = String(payload?.value ?? "").split("|");
  return (
    <g transform={`translate(${Number(x ?? 0)},${Number(y ?? 0)})`} fontFamily={CHART.font} textAnchor="middle">
      <text dy={14} fontSize={12} fontWeight={650} fill={CHART.ink}>
        {name}
      </text>
      <text dy={29} fontSize={11} fill={CHART.ink2}>
        {week}
      </text>
    </g>
  );
}

/**
 * The interviewer's design score for each loop, against the pass line. The picture is for the eye; the list
 * under it says the same thing in words, so the chart itself is hidden from screen readers.
 */
export function ScoreChart({ rows, trend }: { rows: ScoreRow[]; trend: string[] }) {
  const calm = useReducedMotion();
  // The chart sizes itself with ResizeObserver. Where there is none, the list alone carries the scores.
  const canDraw = typeof ResizeObserver !== "undefined";
  const data = rows.map((row) => ({ name: `${row.name}|week ${row.week}`, score: row.score }));

  return (
    <figure className="grid min-w-0 gap-3">
      {canDraw ? (
        <div className="min-w-0" aria-hidden="true">
          <ResponsiveContainer width="100%" height={210}>
            <BarChart data={data} margin={{ top: 22, right: 58, bottom: 0, left: 0 }} accessibilityLayer={false}>
              <CartesianGrid vertical={false} stroke={CHART.line2} />
              <XAxis dataKey="name" tickLine={false} axisLine={{ stroke: CHART.line }} tick={(props: Parameters<typeof LoopTick>[0]) => <LoopTick {...props} />} interval={0} height={40} />
              {/* allowDataOverflow fixes the scale at 0 to 16 whatever the data, so the frame and the pass line are drawn before any loop is scored. */}
              <YAxis domain={[0, DESIGN_MAX]} allowDataOverflow ticks={[0, 4, 8, 12, 16]} tickLine={false} axisLine={false} tick={tick} width={30} />
              <Tooltip
                cursor={{ fill: CHART.brandTint }}
                formatter={(value) => [`${String(value)} of ${DESIGN_MAX}`, "Design score"] as [string, string]}
                labelFormatter={(label) => String(label).replace("|", ", ")}
                contentStyle={{ border: `1px solid ${CHART.line}`, borderRadius: 8, background: CHART.paper, fontFamily: CHART.font, fontSize: 13 }}
                labelStyle={{ color: CHART.ink, fontWeight: 650 }}
                itemStyle={{ color: CHART.ink }}
              />
              <ReferenceLine
                y={DESIGN_PASS}
                stroke={CHART.ink}
                strokeWidth={1.5}
                label={{ value: `Pass ${DESIGN_PASS}`, position: "right", fill: CHART.ink, fontSize: 12, fontFamily: CHART.font, fontWeight: 650 }}
              />
              <Bar dataKey="score" maxBarSize={24} radius={[4, 4, 0, 0]} isAnimationActive={!calm} animationDuration={450}>
                {rows.map((row) => (
                  <Cell key={row.id} fill={row.passed ? CHART.stamp : CHART.redline} />
                ))}
                <LabelList dataKey="score" position="top" fill={CHART.ink} fontSize={13} fontFamily={CHART.font} fontWeight={650} />
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      ) : null}
      <figcaption className="grid gap-2">
        <ul className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,13rem),1fr))] gap-x-4 gap-y-2">
          {rows.map((row) => (
            <li key={row.id} className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-1.5 text-sm leading-snug text-ink" data-passed={row.passed === null ? "none" : row.passed ? "yes" : "no"}>
              {row.passed === null ? (
                <CircleDashed size={16} aria-hidden="true" className="mt-0.5 text-ink-3" />
              ) : row.passed ? (
                <CircleCheck size={16} aria-hidden="true" className="mt-0.5 text-stamp" />
              ) : (
                <CircleAlert size={16} aria-hidden="true" className="mt-0.5 text-redline" />
              )}
              <span>
                <strong className="block font-semibold">
                  {row.name}, week {row.week}
                </strong>
                {row.reading}
              </span>
            </li>
          ))}
        </ul>
        {trend.length > 0 ? <p className="border-t border-line-2 pt-2 text-sm font-semibold text-ink">{trend.join(" ")}</p> : null}
      </figcaption>
    </figure>
  );
}
