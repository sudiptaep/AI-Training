/**
 * The cold baseline (critique, improvement A2): 33 questions answered before reading anything, marked point by
 * point, scored per module. The result decides where the hours go, and the same 33 are repeated in week 11.
 *
 * The run is saved as it goes, so it can be stopped and finished in a later sitting. One sitting is not: a repeat
 * taken again is kept aside and saved once all 33 are answered, so it cannot wipe the finished repeat it replaces.
 * Each answer is saved with the points of its pointer that were hit, and a module's percentage is counted in those.
 */
import { ArrowRight, BookOpenCheck, ChartNoAxesColumn, Check, CircleAlert, CircleCheck, Clock, GitCompareArrows, LayoutGrid, Play, Repeat, Split, Target, Timer, Underline, X, type LucideIcon } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { Link } from "react-router-dom";
import { BASELINE_IDS, PASS_MARK, addBaselineResults, currentWeek, recordBaseline, useStudy } from "../../../lib/study.ts";
import { Bars, InlineText, Panel, Reveal, Sheet, cx, ui, type TitleBlockCell } from "../../../ui/index.ts";
import { BeforeAfterChart } from "./BeforeAfterChart.tsx";
import { Band, BandButton, CAPTION, CountUp, FACT, MARK, STACK, StatusLegend, formatDay } from "./parts.tsx";
import { QuestionRun } from "./QuestionRun.tsx";
import { getQuestion, moduleList, pointsHit, questionItems, questionNumber, sectionShort, tallyBars, type RunItem, type RunResult } from "./run.ts";
import {
  baselineComparison,
  baselineComplete,
  baselineGroups,
  baselineRules,
  baselineScore,
  baselineStep,
  baselineTallies,
  type BaselineRun,
  type BaselineScore,
  type BaselineStep,
} from "./scores.ts";

const PASS_PERCENT = Math.round(PASS_MARK * 100);
const TOTAL = BASELINE_IDS.length;

// The band's two columns: what the picture says, and the one thing to do. One column on a narrow sheet.
const HERO = "grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-8 gap-y-4 @max-[44rem]/sheet:grid-cols-1";
const HERO_ACTION = "grid max-w-[19rem] justify-items-start gap-2 @max-[44rem]/sheet:max-w-none";
// The one big figure of the band: the count of questions, then the score.
const BIG_NUMBER = cx(ui.figure, "text-[clamp(3.4rem,2rem_+_8cqi,5.6rem)]");
// The small print under a score: questions passed, pointer points hit.
const SCORE_NOTE = "text-xs font-medium tabular-nums text-ink-2";

const STEP_LABEL: Record<BaselineStep["kind"], (left: number) => string> = {
  start: () => "Start the baseline",
  finish: (left) => `Finish the baseline: ${left} left`,
  repeat: () => "Repeat the baseline",
  "finish-repeat": (left) => `Finish the repeat: ${left} left`,
  "repeat-again": () => "Repeat the baseline again",
};

export function BaselinePage() {
  const study = useStudy();
  const [run, setRun] = useState<{ step: BaselineStep; items: RunItem[] } | null>(null);
  /** Whether the run on screen has written its first answer yet: that one opens the saved run, the rest add to it. */
  const begun = useRef(false);
  /** How far a sitting that saves only when whole had got when it was stopped. Null when there is nothing to say. */
  const [stopped, setStopped] = useState<number | null>(null);
  const wasRunning = useRef(false);
  const resultTitle = useRef<HTMLHeadingElement>(null);

  const first = study.baseline;
  const repeat = study.baselineRepeat;
  const step = baselineStep(first, repeat);
  const week = currentWeek(study);

  const start = () => {
    begun.current = false;
    setStopped(null);
    setRun({ step, items: questionItems(step.ids, study.customPointers) });
  };

  const saveAnswer = (result: RunResult) => {
    const id = result.item.questionId;
    // A held sitting saves nothing as it goes: see finish.
    if (!run || !id || run.step.held) return;
    const points = { [id]: pointsHit(result) };
    if (run.step.fresh && !begun.current) {
      begun.current = true;
      recordBaseline({ [id]: result.passed }, Date.now(), points);
    } else addBaselineResults(run.step.slot, { [id]: result.passed }, points);
  };

  const finish = (results: RunResult[]) => {
    if (run?.step.held) {
      // The run kept the answers. They are saved here, together, and only when none is missing.
      const answers = results.flatMap((result) => (result.item.questionId ? [{ id: result.item.questionId, result }] : []));
      if (answers.length >= run.items.length) {
        recordBaseline(Object.fromEntries(answers.map(({ id, result }) => [id, result.passed])), Date.now(), Object.fromEntries(answers.map(({ id, result }) => [id, pointsHit(result)])));
      } else setStopped(answers.length);
    }
    setRun(null);
  };

  // The run has ended: the result takes its place, from the top, with focus on its title.
  useEffect(() => {
    if (wasRunning.current && !run) {
      resultTitle.current?.closest("article")?.scrollIntoView?.({ block: "start" });
      resultTitle.current?.focus({ preventScroll: true });
    }
    wasRunning.current = Boolean(run);
  }, [run]);

  const cold = first ? baselineScore(first) : null;
  const again = repeat ? baselineScore(repeat) : null;
  const cells: TitleBlockCell[] =
    first && cold
      ? [
          { label: "Cold", value: cold.answered < TOTAL ? `${cold.answered} of ${TOTAL} answered` : `${cold.percent}%` },
          { label: "Repeat", value: again ? (again.answered < TOTAL ? `${again.answered} of ${TOTAL} answered` : `${again.percent}%`) : "Week 11" },
          { label: "Taken", value: formatDay(first.at) },
          { label: "Pass mark", value: `${PASS_PERCENT}%` },
        ]
      : [
          { label: "Questions", value: TOTAL },
          { label: "Each", value: "2 minutes" },
          { label: "In all", value: "About 1.5 hours" },
          { label: "Pass mark", value: `${PASS_PERCENT}%` },
        ];

  const startButton = (
    <BandButton onClick={start}>
      {step.kind === "start" || step.kind === "finish" || step.kind === "finish-repeat" ? <Play size={18} aria-hidden="true" /> : <Repeat size={18} aria-hidden="true" />}
      {STEP_LABEL[step.kind](step.ids.length)}
    </BandButton>
  );

  return (
    <Sheet kicker="Practice" title="Cold baseline" titleBlock={cells}>
      {run ? (
        <QuestionRun label={run.step.slot === "baseline" ? "Cold baseline" : "Baseline repeat"} items={run.items} onAnswer={saveAnswer} onFinish={finish} />
      ) : first && cold ? (
        <Result first={first} repeat={repeat} step={step} week={week} stopped={stopped} startButton={startButton} titleRef={resultTitle} />
      ) : (
        <Reveal className={STACK}>
          <Band label="The cold baseline">
            <div className={HERO}>
              <div className="grid min-w-0 gap-3">
                <h2 ref={resultTitle} tabIndex={-1} className="flex flex-wrap items-baseline gap-x-3 gap-y-2 rounded-lg">
                  <span className={BIG_NUMBER}>{TOTAL}</span> questions, cold
                </h2>
                <p className="max-w-[46ch] text-lg leading-normal text-ink-2 @max-[44rem]/sheet:text-base">Answer them out loud before you read anything. Your misses decide where your hours go.</p>
                <ul className="flex flex-wrap gap-2">
                  <li className={FACT}>
                    <Timer size={16} aria-hidden="true" /> 2 minutes each
                  </li>
                  <li className={FACT}>
                    <Clock size={16} aria-hidden="true" /> About 1.5 hours with marking
                  </li>
                  <li className={FACT}>
                    <Target size={16} aria-hidden="true" /> Pass mark {PASS_PERCENT}%
                  </li>
                </ul>
              </div>
              <div className={HERO_ACTION}>{startButton}</div>
            </div>
          </Band>

          <Panel title={`The ${TOTAL}`} icon={LayoutGrid} headingLevel={2}>
            <BaselineGrid run={null} />
            <p className={CAPTION}>All of Modules 1 and 2, then the first and last question of each later module.</p>
          </Panel>
        </Reveal>
      )}
    </Sheet>
  );
}

/* ---------------- The result ---------------- */

function Result({
  first,
  repeat,
  step,
  week,
  stopped,
  startButton,
  titleRef,
}: {
  first: BaselineRun;
  repeat: BaselineRun | null;
  step: BaselineStep;
  week: number | null;
  /** Answers given in a repeat taken again that was stopped before its end, and so not saved. */
  stopped: number | null;
  startButton: ReactNode;
  titleRef: RefObject<HTMLHeadingElement | null>;
}) {
  const cold = baselineScore(first);
  const again = repeat ? baselineScore(repeat) : null;
  const answered = (again ?? cold).answered;
  // A repeat that is still part way is not shown against the cold run: its unanswered questions would read as misses.
  const done = repeat && again && baselineComplete(repeat) ? { run: repeat, score: again } : null;
  const latest = done?.run ?? first;
  const complete = baselineComplete(first);
  const rules = complete ? baselineRules(first) : null;
  const missed = BASELINE_IDS.filter((id) => latest.results[id] === false);
  const tallies = baselineTallies(latest);
  const inPoints = tallies.some((tally) => tally.points);
  const change = done ? baselineComparison(first, done.run) : null;

  const note =
    step.kind === "finish" || step.kind === "finish-repeat"
      ? `${answered} of ${TOTAL} answered. It picks up where you stopped.`
      : step.kind === "repeat"
        ? week === 11
          ? "It is week 11: repeat it now. It saves beside your cold result."
          : "Meant for week 11. It saves beside your cold result."
        : `It takes the place of your saved repeat once all ${TOTAL} are answered.`;

  return (
    <Reveal className={STACK}>
      <Band label="Your baseline">
        <div className={HERO}>
          <div className="grid min-w-0 gap-3">
            <h2 ref={titleRef} tabIndex={-1} className="rounded-lg text-sm font-semibold tracking-normal text-ink-2">
              {done ? "Cold, then repeated" : "Your cold result"}
            </h2>
            <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
              {complete ? (
                <figure className="grid gap-2">
                  <p className={BIG_NUMBER}>
                    <CountUp value={cold.percent} suffix="%" />
                  </p>
                  <figcaption className="grid text-sm font-semibold text-ink">
                    Cold, {formatDay(first.at)}
                    <span className={SCORE_NOTE}>
                      {cold.passed} of {TOTAL} passed
                    </span>
                    <PointsLine score={cold} />
                  </figcaption>
                </figure>
              ) : (
                // Part way through, a percentage of all 33 would read as a score. Say how far the run has got.
                <figure className="grid gap-2">
                  <p className={BIG_NUMBER}>
                    <CountUp value={cold.answered} />
                  </p>
                  <figcaption className="grid text-sm font-semibold text-ink">
                    of {TOTAL} answered so far
                    <span className={SCORE_NOTE}>{cold.passed} passed</span>
                  </figcaption>
                </figure>
              )}
              {done ? (
                <>
                  <ArrowRight className="flex-none text-ink-3" size={28} aria-hidden="true" />
                  <figure className="grid gap-2">
                    <p className={BIG_NUMBER}>
                      <CountUp value={done.score.percent} suffix="%" />
                    </p>
                    <figcaption className="grid text-sm font-semibold text-ink">
                      Repeat, {formatDay(done.run.at)}
                      <span className={SCORE_NOTE}>
                        {done.score.passed} of {TOTAL} passed
                      </span>
                      <PointsLine score={done.score} />
                    </figcaption>
                  </figure>
                </>
              ) : null}
            </div>
            {done ? (
              <p className="inline-flex items-center gap-1.5 text-sm font-semibold text-ochre data-[met=true]:text-stamp" data-met={done.score.meetsPassMark ? "true" : "false"}>
                {done.score.meetsPassMark ? <CircleCheck size={16} aria-hidden="true" /> : <CircleAlert size={16} aria-hidden="true" />}
                Week-11 checkpoint, {PASS_PERCENT}% or more: {done.score.meetsPassMark ? "met" : "not yet"}
              </p>
            ) : null}
          </div>
          <div className={HERO_ACTION}>
            {startButton}
            <p className="text-xs leading-snug text-ink-2">{note}</p>
            <p className="text-xs leading-snug font-semibold text-ochre empty:hidden" role="status">
              {stopped ? `Stopped at ${stopped} of ${TOTAL}, so your saved repeat stands.` : ""}
            </p>
          </div>
        </div>
      </Band>

      <Panel title={done ? "By module, repeated" : "By module, cold"} icon={ChartNoAxesColumn} headingLevel={2}>
        <Bars rows={tallyBars(tallies)} unit="%" />
        <p className={CAPTION}>
          {inPoints ? "Each bar is the pointer points you hit. " : ""}The line on each bar is the {PASS_PERCENT}% pass mark.
        </p>
      </Panel>

      {change ? (
        <Panel title="Before and after" icon={GitCompareArrows} headingLevel={2}>
          <BeforeAfterChart rows={change.rows.map((row) => ({ name: sectionShort(row.sectionId), cold: row.cold, repeat: row.repeat }))} />
          <p className={CAPTION}>{change.by === "points" ? "Both runs are counted in pointer points hit." : "Both runs are counted in questions passed."}</p>
        </Panel>
      ) : null}

      <Panel title="What your cold result changes" icon={Split} headingLevel={2}>
        {rules ? (
          <ul className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,17rem),1fr))] gap-3">
            <Rule
              icon={BookOpenCheck}
              tone={rules.foundations.met ? "stamp" : "ochre"}
              rule={`Modules 1-2 at ${PASS_PERCENT}% or more`}
              outcome={rules.foundations.met ? "Restudy only your misses" : "Study both in week 1, then carry the misses in the re-ask"}
              detail={`You have ${rules.foundations.passed} of ${rules.foundations.total}${rules.foundations.unit === "points" ? " points" : ""}, ${rules.foundations.percent}%.`}
            />
            <Rule
              icon={Split}
              tone={rules.skim.length > 0 ? "stamp" : "guide"}
              rule={`A later module at ${PASS_PERCENT}% or more`}
              outcome={
                rules.skim.length > 0
                  ? `Skim ${moduleList(rules.skim)}${rules.lowest.length > 0 ? `, and give the hours to ${moduleList(rules.lowest)}` : ""}`
                  : "None yet: read each later module in full"
              }
              detail={rules.skim.length === 0 && rules.lowest.length > 0 ? `Your two lowest: ${moduleList(rules.lowest)}.` : undefined}
            />
          </ul>
        ) : (
          <p className={CAPTION}>Finish the baseline to see where your hours go.</p>
        )}
        <p className={CAPTION}>Two questions a module is a first sort. Each module's full pass will confirm or overturn it.</p>
      </Panel>

      <Panel title="Question by question" icon={LayoutGrid} headingLevel={2}>
        <BaselineGrid run={latest} />
        <StatusLegend extra={latest.points ? [{ icon: Underline, label: "Line under a cell: points hit" }] : []} />
        {missed.length > 0 ? (
          <details className="border-t border-line-2 pt-2">
            <summary className="text-sm font-semibold text-redline">
              {missed.length} missed: what to restudy
            </summary>
            <ul className="mt-3 grid gap-2">
              {missed.map((id) => {
                const question = getQuestion(id);
                return question ? (
                  <li key={id} className="grid gap-px leading-snug text-ink">
                    <span className="text-xs font-semibold text-ink-2">
                      {sectionShort(question.sectionId)}, question {questionNumber(id)}
                    </span>
                    <InlineText text={question.question} />
                  </li>
                ) : null;
              })}
            </ul>
          </details>
        ) : null}
        <p className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
          <Link to="/practice/scoreboard">Your misses are on the scoreboard</Link>
          <Link to="/practice/re-ask">They come back in the weekly re-ask</Link>
          <Link to="/practice/design-round">A cold Case 1 design is your baseline for design</Link>
        </p>
      </Panel>
    </Reveal>
  );
}

/** A run's pointer points as a line under its score. Draws nothing for a run saved without them. */
function PointsLine({ score }: { score: BaselineScore }) {
  return score.points ? (
    <span className={SCORE_NOTE}>
      {score.points.hit} of {score.points.of} points, {score.points.percent}%
    </span>
  ) : null;
}

/** A rule's tint and the colour of its icon: green when it lets the learner off, ochre when it asks for more, cobalt when it is plain news. */
const RULE_TONE: Record<"stamp" | "ochre" | "guide", { box: string; icon: string }> = {
  stamp: { box: "border-stamp-line bg-stamp-tint", icon: "text-stamp" },
  ochre: { box: "border-ochre-line bg-ochre-tint", icon: "text-ochre" },
  guide: { box: "border-brand-line bg-brand-tint", icon: "text-brand" },
};

function Rule({ icon: Icon, tone, rule, outcome, detail }: { icon: LucideIcon; tone: "stamp" | "ochre" | "guide"; rule: string; outcome: string; detail?: string }) {
  return (
    <li className={cx("grid grid-cols-[auto_minmax(0,1fr)] items-start gap-3 rounded-lg border p-3", RULE_TONE[tone].box)} data-tone={tone}>
      <span className={cx("grid size-9 place-items-center rounded-full bg-paper", RULE_TONE[tone].icon)} aria-hidden="true">
        <Icon size={18} />
      </span>
      <span className="grid min-w-0 gap-0.5">
        <span className="text-xs font-semibold text-ink-2">{rule}</span>
        <strong className="leading-snug font-bold text-ink">{outcome}</strong>
        {detail ? <span className="text-xs tabular-nums text-ink">{detail}</span> : null}
      </span>
    </li>
  );
}

/* ---------------- The 33 as cells ---------------- */

/** The baseline questions as cells, grouped by module. With a run, each cell carries its result. */
function BaselineGrid({ run }: { run: BaselineRun | null }) {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-3">
      {baselineGroups.map(({ section, ids }) => (
        <li key={section.id} className="grid content-start gap-1">
          <span className="text-xs font-semibold text-ink-2" id={`baseline-${section.id}`}>
            {sectionShort(section.id)}
          </span>
          <ol className="flex flex-wrap gap-1" aria-labelledby={`baseline-${section.id}`}>
            {ids.map((id) => {
              const result = run?.results[id];
              const status = result === true ? "passed" : result === false ? "missed" : "todo";
              const points = status === "todo" ? undefined : run?.points?.[id];
              const words = `Question ${questionNumber(id)}${status === "passed" ? ": passed" : status === "missed" ? ": missed" : run ? ": not answered" : ""}${points ? `, ${points.hit} of ${points.of} points` : ""}`;
              return (
                <li key={id} className={cx("relative grid size-8 place-items-center rounded border text-xs font-bold tabular-nums", MARK[status === "todo" ? "untried" : status])} data-status={status} title={words}>
                  {status === "passed" ? <Check size={15} strokeWidth={3} aria-hidden="true" /> : status === "missed" ? <X size={15} strokeWidth={3} aria-hidden="true" /> : <span aria-hidden="true">{questionNumber(id)}</span>}
                  <span className="visually-hidden">{words}</span>
                  {/* How much of the pointer was hit, under the mark: a miss with two points of three is not a miss with none. */}
                  {points && points.of > 0 ? (
                    <span className="absolute inset-x-[3px] bottom-0.5 h-[3px] overflow-hidden rounded-sm bg-ink/10" aria-hidden="true">
                      <span className="block h-full bg-current" style={{ width: `${Math.round((Math.min(points.hit, points.of) / points.of) * 100)}%` }} />
                    </span>
                  ) : null}
                </li>
              );
            })}
          </ol>
        </li>
      ))}
    </ul>
  );
}
