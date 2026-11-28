import { Circle, CircleCheck } from "lucide-react";
import { Link } from "react-router-dom";
import type { PhaseLine } from "../../lib/practice.ts";
import { PASS_MARK, setCheck } from "../../lib/study.ts";
import { InlineText, Tag, cx } from "../../ui/index.ts";
import type { CheckLine } from "./checkpoints.ts";

const share = (value: number, max: number) => (max > 0 ? `${Math.min(100, Math.max(0, (value / max) * 100))}%` : "0%");

/*
 * A checkpoint as a meter list: a name, a figure and a bar per line, the bars aligned. A line that is met is
 * stamped green with a tick; the notch on a bar is the mark the line has to reach. A line the record cannot
 * measure is a tick box.
 */
// A bar, its fill, and the notch at the mark to reach. The fill takes its colour from the line's state.
const TRACK = "relative block h-1.5 rounded-full";
const FILL = "block h-full max-w-full rounded-full transition-[width] duration-300";
const MARK = "absolute -inset-y-1 -ml-px w-0.5 bg-ink";
// A figure beside a name: "13 of 17".
const FIGURE = "font-semibold whitespace-nowrap tabular-nums text-ink";
// The phase's pass-or-fail line: its ground, and the fill of its bar.
const VERDICT = {
  open: { ground: "border-brand-line bg-brand-tint", fill: "bg-brand" },
  pass: { ground: "border-stamp-line bg-stamp-tint", fill: "bg-stamp" },
  fail: { ground: "border-redline-line bg-redline-tint", fill: "bg-redline" },
} as const;

/**
 * The pass-or-fail line of a study phase (improvement A4): the share of its questions passed, against 80%.
 * It passes only with each of its modules at the mark, so a bar past the mark can still read as not passed.
 */
function PhaseVerdict({ line }: { line: PhaseLine }) {
  const verdict = line.meets ? "pass" : line.state === "over" ? "fail" : "open";
  const mark = Math.round(PASS_MARK * 100);
  const words = line.meets ? "Pass" : line.percent >= mark ? `A module is below ${mark}%` : verdict === "fail" ? `Below ${mark}%` : `${mark}% of each module to pass`;
  return (
    <p className={cx("flex flex-wrap items-center gap-x-2 gap-y-1 rounded-lg border px-2.5 py-1.5 text-sm", VERDICT[verdict].ground)} data-verdict={verdict}>
      <span className="font-semibold text-ink">Phase line</span>
      <span className={cx(TRACK, "min-w-12 grow basis-12 bg-paper")} aria-hidden="true">
        <span className={cx(FILL, VERDICT[verdict].fill)} style={{ width: share(line.passed, line.total) }} />
        <span className={MARK} style={{ left: `${mark}%` }} />
      </span>
      <span className={FIGURE}>
        <span className="visually-hidden">: </span>
        {line.passed} of {line.total}
        <span className="visually-hidden">, </span>
      </span>
      <Tag tone={verdict === "pass" ? "stamp" : verdict === "fail" ? "redline" : "neutral"}>{words}</Tag>
      {verdict === "fail" ? (
        <Link className="basis-full text-xs font-medium" to="/practice/re-ask">
          Move on: its misses lead the re-ask
        </Link>
      ) : null}
    </p>
  );
}

/**
 * A row's checkpoint, line by line. A line the record can measure is a meter and a link to the tool that fills it;
 * a line only the learner can judge is a tick box, kept in the record. `phase` adds the pass-or-fail line of the
 * study phase the row is.
 */
export function Checkpoint({ lines, phase }: { lines: CheckLine[]; phase?: PhaseLine }) {
  return (
    <>
      {phase ? <PhaseVerdict line={phase} /> : null}
      <ul className="grid gap-2 text-sm">
        {lines.map((line) =>
          line.kind === "tick" ? (
            <li key={line.id} className="min-w-0" data-kind="tick" data-met={line.checked || undefined}>
              {/* A line the learner ticks. The box lines up with the state mark of the measured lines. */}
              <label className="grid cursor-pointer grid-cols-[1rem_minmax(0,1fr)] items-start gap-2 text-ink">
                <input className="mt-0.5 size-4 cursor-pointer accent-stamp" type="checkbox" checked={line.checked} onChange={(event) => setCheck(line.id, event.target.checked)} />
                <span>
                  <InlineText text={line.label} />
                </span>
              </label>
            </li>
          ) : (
            <li key={line.id} className="min-w-0" data-kind="meter" data-met={line.met || undefined}>
              {/* A measured line: the whole of it is a link to the tool where it is recorded. */}
              <Link to={line.to} className="group/meter -mx-1 -my-0.5 grid grid-cols-[1rem_minmax(0,1fr)_auto] items-start gap-x-2 gap-y-1 rounded-lg px-1 py-0.5 text-ink no-underline hover:bg-brand-tint hover:text-ink">
                <span className={cx("grid h-5 place-items-center", line.met ? "text-stamp" : "text-brand")} aria-hidden="true">
                  {line.met ? <CircleCheck size={16} /> : <Circle size={16} />}
                </span>
                <span className="min-w-0 group-hover/meter:underline">
                  {line.met ? <span className="visually-hidden">Met: </span> : null}
                  {line.label}
                </span>
                <span className={FIGURE}>
                  <span className="visually-hidden">: </span>
                  {line.figure}
                  {line.goal && !line.met ? (
                    <span className="ml-1.5 font-medium text-ink-2">
                      <span className="visually-hidden">, </span>
                      {line.goal}
                    </span>
                  ) : null}
                </span>
                {/* The bar sits under the name and the figure, from the name's left edge. */}
                {line.max > 1 ? (
                  <span className={cx(TRACK, "col-[2/-1] bg-line-2")} aria-hidden="true">
                    <span className={cx(FILL, line.met ? "bg-stamp" : "bg-brand")} style={{ width: share(line.value, line.max) }} />
                    {line.mark !== null && line.mark < line.max ? <span className={MARK} style={{ left: share(line.mark, line.max) }} /> : null}
                  </span>
                ) : null}
                {line.note ? <span className="col-[2/-1] text-xs text-ink-2">{line.note}</span> : null}
              </Link>
            </li>
          ),
        )}
      </ul>
    </>
  );
}
