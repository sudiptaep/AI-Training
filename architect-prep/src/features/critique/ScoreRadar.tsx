import { ChevronRight } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useEffect, useId, useRef, useState } from "react";
import { PolarAngleAxis, PolarGrid, PolarRadiusAxis, Radar, RadarChart, Tooltip } from "recharts";
import type { PlanCritique } from "../../lib/content.ts";
import { CHART, InlineText, cx } from "../../ui/index.ts";
import { scoreSegments, shortDimension } from "./critiqueModel.ts";

const OUT_OF = 5;

type Point = { dimension: string; axis: string; score: number };

/** The width of an element, kept up to date. 0 until it has been measured, and where it cannot be (no ResizeObserver). */
function useWidth() {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const node = box.current;
    if (!node || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver((entries) => setWidth(Math.round(entries[0]?.contentRect.width ?? 0)));
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  return [box, width] as const;
}

/**
 * The scorecard as a picture and as a list. The radar shows the shape of the review at a glance: where the plan
 * is full and where it is dented. The list beside it holds the same six numbers for reading and for screen
 * readers, and each row opens the reason for its score.
 *
 * The scorecard measures itself and the layout inside it answers: the radar on the left and the list on the right
 * where there is room, the list below where there is not.
 */
export function ScoreRadar({ rows }: { rows: PlanCritique["scorecard"] }) {
  const calm = useReducedMotion();
  const [box, width] = useWidth();
  const base = useId();
  // The weakest dimension starts open: it is the one the rest of the page is about.
  const weakest = rows.reduce((lowest, row, index) => (row.score < rows[lowest]!.score ? index : lowest), 0);
  const [open, setOpen] = useState<number | null>(weakest);

  const points: Point[] = rows.map((row) => ({ dimension: row.dimension, axis: shortDimension(row.dimension), score: row.score }));
  // A radar needs at least three spokes to enclose a shape.
  const drawable = rows.length >= 3;
  const size = Math.min(width, 380);

  return (
    <div className="@container/scorecard min-w-0">
      <div className={cx("grid grid-cols-[minmax(0,1fr)] items-center gap-x-8 gap-y-4", drawable && "@min-[42rem]/scorecard:grid-cols-[minmax(16rem,0.9fr)_minmax(0,1.1fr)]")} data-chart={drawable || undefined}>
        {drawable ? (
          // The aspect ratio holds the room before the chart has been measured and drawn, so nothing jumps.
          // Recharts clips its own svg: the spoke labels are let out of it.
          <div
            ref={box}
            className="grid aspect-[1/0.82] w-full max-w-[380px] place-items-center justify-self-center [&_.recharts-surface]:overflow-visible"
            role="img"
            aria-label={`Radar chart of the scores, each out of ${OUT_OF}: ${rows.map((row) => `${row.dimension} ${row.score}`).join(", ")}.`}
          >
            {size > 0 ? (
              <RadarChart width={size} height={Math.round(size * 0.82)} data={points} outerRadius="70%" accessibilityLayer={false} margin={{ top: 8, right: 8, bottom: 8, left: 8 }}>
                <PolarGrid stroke={CHART.line} />
                <PolarRadiusAxis domain={[0, OUT_OF]} tickCount={OUT_OF + 1} tick={false} axisLine={false} />
                <PolarAngleAxis
                  dataKey="axis"
                  tickLine={false}
                  tick={({ x, y, textAnchor, payload, index }) => (
                    <text
                      x={x}
                      y={y}
                      textAnchor={textAnchor}
                      dominantBaseline="central"
                      fontFamily={CHART.font}
                      fontSize={12}
                      fontWeight={index === open ? 700 : 520}
                      fill={index === open ? CHART.ink : CHART.ink2}
                    >
                      {String(payload.value)}
                    </text>
                  )}
                />
                <Radar
                  dataKey="score"
                  stroke={CHART.brand}
                  strokeWidth={2}
                  strokeLinejoin="round"
                  fill={CHART.brand}
                  fillOpacity={0.16}
                  dot={{ r: 4, fill: CHART.brand, stroke: CHART.paper, strokeWidth: 2 }}
                  activeDot={{ r: 6, fill: CHART.brandInk, stroke: CHART.paper, strokeWidth: 2 }}
                  isAnimationActive={!calm}
                  animationDuration={700}
                />
                <Tooltip
                  cursor={false}
                  isAnimationActive={false}
                  content={({ active, payload }) => {
                    const point = active ? (payload?.[0]?.payload as Point | undefined) : undefined;
                    return point ? (
                      <p className="rounded-lg border border-line bg-paper px-2.5 py-1 text-xs whitespace-nowrap text-ink shadow-lift">
                        {point.dimension} <strong className="ml-1.5 font-bold tabular-nums">{point.score} of {OUT_OF}</strong>
                      </p>
                    ) : null;
                  }}
                />
              </RadarChart>
            ) : null}
          </div>
        ) : null}

        <ul className="grid border-t border-line" aria-label={`Scores out of ${OUT_OF}`}>
          {rows.map((row, index) => {
            const isOpen = index === open;
            const region = `${base}-${index}`;
            return (
              <li key={`${index}-${row.dimension}`} className="border-b border-line" data-open={isOpen || undefined}>
                <button
                  type="button"
                  className="group grid w-full grid-cols-[auto_minmax(0,1fr)_auto_auto] items-center gap-x-3 gap-y-2 px-1 py-2.5 text-left text-sm transition-colors hover:bg-mist @max-[24rem]/scorecard:grid-cols-[auto_minmax(0,1fr)_auto]"
                  aria-expanded={isOpen}
                  aria-controls={isOpen ? region : undefined}
                  onClick={() => setOpen(isOpen ? null : index)}
                >
                  <ChevronRight size={16} aria-hidden="true" className="text-ink-3 transition-transform duration-200 group-aria-expanded:rotate-90 group-aria-expanded:text-brand" />
                  <span className="font-semibold text-ink">{row.dimension}</span>
                  {/* Five segments, filled up to the score. */}
                  <span className="grid grid-cols-[repeat(5,0.85rem)] gap-0.5 @max-[24rem]/scorecard:hidden" aria-hidden="true">
                    {scoreSegments(row.score, OUT_OF).map((filled, segment) => (
                      <span key={segment} className={cx("h-2 rounded-xs", filled ? "bg-brand" : "bg-line")} data-filled={filled || undefined} />
                    ))}
                  </span>
                  <span className="min-w-[3.1rem] text-right text-xs font-semibold tabular-nums text-ink">
                    {row.score} of {OUT_OF}
                  </span>
                </button>
                <AnimatePresence initial={false}>
                  {isOpen && row.note ? (
                    <motion.div
                      id={region}
                      className="overflow-hidden"
                      initial={calm ? false : { height: 0, opacity: 0 }}
                      animate={{ height: "auto", opacity: 1 }}
                      exit={calm ? undefined : { height: 0, opacity: 0 }}
                      transition={{ duration: 0.22, ease: [0.2, 0.7, 0.2, 1] }}
                    >
                      <p className="max-w-[62ch] pr-1 pb-3 pl-8 text-sm leading-normal text-ink">
                        <InlineText text={row.note} />
                      </p>
                    </motion.div>
                  ) : null}
                </AnimatePresence>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
