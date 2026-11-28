import { Trash2, User, Users } from "lucide-react";
import { useReducedMotion } from "motion/react";
import { useRef, useState } from "react";
import { CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { DESIGN_MAX, DESIGN_PASS, DESIGN_STEPS, designTotal, removeDesignRound, type DesignRound } from "../../../lib/study.ts";
import { Button, CHART, EmptyState, Tag, cx, ui } from "../../../ui/index.ts";
import { ConfirmDialog, dayLabel, shared } from "./parts.tsx";
import { ROUNDS_TARGET, recordedRun } from "./round.ts";
import { Scale } from "./RoundTimeline.tsx";

/** How a score of 0, 1 or 2 is drawn wherever it is a mark: the strip of a past round, the key and the numbers of the score sheet. */
export const SCORE_LOOK: Record<number, string> = {
  0: "border-redline-line bg-redline-tint text-redline",
  1: "border-ochre-line bg-ochre-tint text-ochre",
  2: "border-stamp bg-stamp text-white",
};
/** One small cell that holds a score's digit. */
export const SCORE_CELL = "inline-grid h-5.5 w-5 place-items-center rounded border text-xs font-bold tabular-nums";
// One entry of the chart's key: a mark, then what it stands for.
const KEY = "inline-flex items-center gap-1.5";

type Point = { n: number; total: number; prompt: string; when: string; passed: boolean; placeholder?: boolean };

/**
 * Recharts draws no axes and no pass line until a chart has a number to plot. An empty record is therefore given
 * one row that is plotted but never drawn: no dot, no tooltip.
 */
const NO_ROUNDS: Point[] = [{ n: 1, total: 0, prompt: "", when: "", passed: false, placeholder: true }];

function Tip({ active, payload }: { active?: boolean; payload?: readonly { payload?: Point }[] }) {
  const point = active ? payload?.[0]?.payload : undefined;
  if (!point || point.placeholder) return null;
  return (
    <div className="grid max-w-64 gap-0.5 rounded-lg border border-line bg-paper px-3 py-2 text-xs leading-snug text-ink-2 shadow-lift">
      <strong className="font-bold tabular-nums text-ink">
        Round {point.n}: {point.total} of {DESIGN_MAX}
      </strong>
      <span>{point.prompt}</span>
      <span>{point.when}</span>
    </div>
  );
}

/**
 * Every round's total against the pass line. The bottom axis always runs to the 13 rounds the critique asks
 * for, so the empty part of the chart is the practice still to do.
 */
export function TotalsChart({ rounds }: { rounds: DesignRound[] }) {
  const calm = useReducedMotion();
  const data: Point[] = rounds.map((round, i) => {
    const total = designTotal(round);
    return { n: i + 1, total, prompt: round.prompt, when: dayLabel(round.at), passed: total >= DESIGN_PASS };
  });
  const slots = Math.max(ROUNDS_TARGET, data.length);
  const tick = { fontSize: 12, fill: CHART.ink2, fontFamily: CHART.font };
  const summary =
    data.length === 0
      ? `No rounds yet. The pass mark is ${DESIGN_PASS} of ${DESIGN_MAX}.`
      : `Totals out of ${DESIGN_MAX}, round by round: ${data.map((point) => point.total).join(", ")}. The pass mark is ${DESIGN_PASS}.`;

  return (
    <figure className="grid min-w-0 gap-2 @max-[34rem]/sheet:w-full">
      <div className="relative h-52 min-w-0" role="img" aria-label={summary}>
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data.length > 0 ? data : NO_ROUNDS} margin={{ top: 10, right: 14, bottom: 14, left: 0 }} accessibilityLayer={false}>
            <CartesianGrid stroke={CHART.line2} vertical={false} />
            <XAxis
              dataKey="n"
              type="number"
              domain={[1, slots]}
              ticks={Array.from({ length: slots }, (_, i) => i + 1)}
              allowDecimals={false}
              tick={tick}
              tickLine={false}
              axisLine={{ stroke: CHART.line }}
              minTickGap={2}
              label={{ value: "Round", position: "insideBottom", offset: -8, fontSize: 12, fill: CHART.ink2, fontFamily: CHART.font }}
            />
            <YAxis domain={[0, DESIGN_MAX]} ticks={[0, 4, 8, DESIGN_PASS, DESIGN_MAX]} width={30} tick={tick} tickLine={false} axisLine={false} />
            {/* The pass mark: a dashed line in ink. */}
            <ReferenceLine y={DESIGN_PASS} stroke={CHART.ink} strokeWidth={1.5} strokeDasharray="6 4" />
            {data.length > 0 ? <Tooltip content={<Tip />} cursor={{ stroke: CHART.line }} isAnimationActive={false} /> : null}
            <Line
              type="linear"
              dataKey="total"
              stroke={CHART.brand}
              strokeWidth={2}
              isAnimationActive={!calm}
              animationDuration={450}
              // Never colour alone: a round at the pass mark is a solid dot, one below it a hollow one.
              dot={({ cx, cy, index, payload }) =>
                cx == null || cy == null || (payload as Point).placeholder ? null : (
                  <circle
                    key={index}
                    cx={cx}
                    cy={cy}
                    r={5}
                    fill={(payload as Point).passed ? CHART.stamp : CHART.paper}
                    stroke={(payload as Point).passed ? CHART.paper : CHART.redline}
                    strokeWidth={2}
                  />
                )
              }
              activeDot={data.length > 0 ? { r: 7, fill: CHART.ink, stroke: CHART.paper, strokeWidth: 2 } : false}
            />
          </LineChart>
        </ResponsiveContainer>
        {/* Over the plot itself, clear of the two axes. */}
        {data.length === 0 ? <p className="pointer-events-none absolute inset-0 bottom-10 left-8 grid place-items-center text-sm text-ink-2">Your first round lands here.</p> : null}
      </div>
      <figcaption className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-2">
        <span className={KEY}>
          <i className="size-2.5 flex-none rounded-full bg-stamp" data-mark="pass" aria-hidden="true" /> {DESIGN_PASS} or more
        </span>
        <span className={KEY}>
          <i className="size-2.5 flex-none rounded-full border-2 border-redline bg-paper" data-mark="below" aria-hidden="true" /> Below {DESIGN_PASS}
        </span>
        <span className={KEY}>
          <i className="w-5 flex-none border-t-2 border-dashed border-ink" data-mark="line" aria-hidden="true" /> Pass mark, {DESIGN_PASS} of {DESIGN_MAX}
        </span>
      </figcaption>
    </figure>
  );
}

/** The eight step scores of one round as a strip of cells, each showing its digit. */
export function ScoreStrip({ scores, className }: { scores: number[]; className?: string }) {
  const spoken = DESIGN_STEPS.map((step, i) => `${step.name} ${scores[i] ?? 0}`).join(", ");
  return (
    <span className={cx("inline-flex gap-0.5", className)} role="img" aria-label={`Scores by step: ${spoken}`}>
      {DESIGN_STEPS.map((step, i) => (
        <span key={step.name} className={cx(SCORE_CELL, SCORE_LOOK[scores[i] ?? 0] ?? SCORE_LOOK[0])} data-score={scores[i] ?? 0} title={`${i + 1}. ${step.name}`} aria-hidden="true">
          {scores[i] ?? 0}
        </span>
      ))}
    </span>
  );
}

/** Past rounds, newest first: what, when, score, who ran it and where its steps fell, with a way to remove one. */
export function PastRounds({ rounds, onRemoved }: { rounds: DesignRound[]; onRemoved: (message: string) => void }) {
  const [removing, setRemoving] = useState<DesignRound | null>(null);
  // Removing a round removes the button that asked for it, so focus comes back to the list as a whole.
  const list = useRef<HTMLDivElement>(null);

  return (
    <div ref={list} tabIndex={-1} role="group" aria-label="Past rounds" className={shared.pastWrap}>
      {rounds.length === 0 ? <EmptyState title="No rounds yet">Each round you save is listed here with its score.</EmptyState> : null}
      {/* With no rounds the list is empty, and draws no rule under the empty state. */}
      <ol className="grid border-t border-line empty:hidden" aria-label="Past rounds, newest first">
        {rounds
          .map((round, i) => ({ round, n: i + 1 }))
          .reverse()
          .map(({ round, n }) => {
            const total = designTotal(round);
            const passed = total >= DESIGN_PASS;
            const Who = round.ranBy === "other" ? Users : User;
            // A round that was run on the clock here keeps its step times: the same timeline it had on the day.
            const timeline = recordedRun(round);
            return (
              // In a narrow sheet the date and the remove button share the first line; the rest follows underneath.
              <li
                key={round.id}
                className="grid grid-cols-[5.25rem_minmax(0,1fr)_auto_auto] items-start gap-x-4 gap-y-2 border-b border-line py-3 @max-[40rem]/sheet:grid-cols-[minmax(0,1fr)_auto]"
                data-passed={passed ? "yes" : "no"}
              >
                <p className="grid text-xs tabular-nums text-ink-2 @max-[40rem]/sheet:flex @max-[40rem]/sheet:gap-2 @max-[40rem]/sheet:self-center">
                  <span className="font-bold text-ink">Round {n}</span>
                  <time dateTime={new Date(round.at).toISOString()}>{dayLabel(round.at)}</time>
                </p>
                <div className="grid min-w-0 gap-1.5 @max-[40rem]/sheet:col-span-full">
                  <p className="leading-snug font-semibold text-ink wrap-anywhere">{round.prompt}</p>
                  <p className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-ink-2">
                    <span>
                      {round.usedMinutes} of {round.plannedMinutes} min
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Who size={16} aria-hidden="true" /> {round.ranBy === "other" ? "Run by another person" : "Run by you"}
                    </span>
                  </p>
                  {timeline ? (
                    // Where the steps of the round fell: the scale it had on the day, drawn small.
                    <div className="max-w-[34rem] pt-1">
                      <Scale minutes={round.plannedMinutes} elapsed={timeline.finishedAt ?? 0} run={timeline} small />
                    </div>
                  ) : null}
                  {round.notes ? (
                    <details className="text-sm">
                      <summary className="w-fit rounded font-semibold text-brand hover:text-brand-ink">Notes</summary>
                      <p className="mt-1 max-w-[68ch] leading-normal whitespace-pre-wrap text-ink">{round.notes}</p>
                    </details>
                  ) : null}
                </div>
                <div className="grid grid-cols-[auto_auto] items-center justify-items-end gap-2 @max-[40rem]/sheet:col-span-full @max-[40rem]/sheet:flex @max-[40rem]/sheet:flex-wrap">
                  <span className={cx(ui.figure, "text-2xl")}>
                    {total}
                    <span className="text-[0.55em] font-semibold text-ink-3">/{DESIGN_MAX}</span>
                  </span>
                  <Tag tone={passed ? "stamp" : "redline"}>{passed ? "Pass" : `Below ${DESIGN_PASS}`}</Tag>
                  <ScoreStrip scores={round.scores} className="col-span-full" />
                </div>
                <Button variant="quiet" size="sm" className="@max-[40rem]/sheet:col-start-2 @max-[40rem]/sheet:row-start-1" onClick={() => setRemoving(round)} aria-label={`Remove round ${n}: ${round.prompt}`}>
                  <Trash2 size={16} aria-hidden="true" />
                </Button>
              </li>
            );
          })}
      </ol>
      <ConfirmDialog
        open={removing !== null}
        onOpenChange={(open) => {
          if (!open) setRemoving(null);
        }}
        title="Remove this round?"
        confirm="Remove the round"
        cancel="Keep it"
        focusAfterConfirm={list}
        onConfirm={() => {
          if (!removing) return;
          removeDesignRound(removing.id);
          onRemoved(`Round removed: ${removing.prompt}.`);
        }}
      >
        {removing ? `${removing.prompt}, ${designTotal(removing)} of ${DESIGN_MAX}, ${dayLabel(removing.at)}. It leaves your record and the chart.` : ""}
      </ConfirmDialog>
    </div>
  );
}
