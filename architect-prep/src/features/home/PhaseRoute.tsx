import { motion, useReducedMotion } from "motion/react";
import { Link } from "react-router-dom";
import { getSection, questions, questionsFor, sheetNumber, type PlanCritique, type StudyPhase, type StudyPlan } from "../../lib/content.ts";
import { sectionMastery, type Progress } from "../../lib/progress.ts";
import { ButtonLink, InlineText, Tag, cx } from "../../ui/index.ts";
import { countMarks, phaseAnchor, reviewMarksLabel } from "../critique/critiqueModel.ts";
import { WEIGHT_NOTE, quizLink, scoreLabel } from "./homeModel.ts";

/*
 * The 12-week path drawn as a route: one line in blueprint ink, six numbered stations.
 * Narrow: the weeks sit beside each station marker and the phase reads below.
 * Wider (34rem): the weeks become a scale to the left of the line. Wider still (54rem): a station has two columns.
 * The widths are widths of the route's own box, not of the window, so the route also adapts when the Ask Claude
 * dock takes part of the screen.
 *
 * A station is a grid of a 2rem marker and the phase, with a 6rem column of weeks before them when wide. The list
 * is padded at the sides (0.75rem, 1rem when wide) so that the band of the highlighted phase stays inside the
 * route: a disclosure clips what pokes out of it. The line runs through the centre of the markers: 0.75rem + 1rem
 * from the left edge, or 1rem + 6rem + 0.75rem + 1rem = 8.75rem when wide.
 */
// The highlighted phase: a band of brand tint behind the station, as wide as the route and under its line. As the
// last station, its ground covers the line below its marker, as the paper of any last station does.
const HIGHLIGHT =
  "last:bg-brand-tint before:absolute before:-inset-x-3 before:-inset-y-4 before:-z-10 before:rounded-xl before:border before:border-brand-line before:bg-brand-tint before:content-[''] @min-[34rem]:before:-inset-x-4";
// The station marker: a grid bubble, as on a drawing, carrying the phase number.
const BUBBLE = "col-start-1 row-start-1 grid size-8 place-items-center rounded-full border-2 border-brand text-sm leading-none font-bold tabular-nums @min-[34rem]:col-start-2";

function Station({ phase, progress, review, bankHasQuestions }: { phase: StudyPhase; progress: Progress; review: PlanCritique | null; bankHasQuestions: boolean }) {
  const phaseSections = phase.sectionIds.flatMap((id) => {
    const section = getSection(id);
    return section ? [section] : [];
  });
  const hasQuiz = phase.sectionIds.some((id) => questionsFor(id).length > 0);
  const marks = review ? reviewMarksLabel(countMarks(review, phase.phase)) : "";

  return (
    <li className={cx("relative grid grid-cols-[2rem_minmax(0,1fr)] gap-x-3 gap-y-2 @min-[34rem]:grid-cols-[6rem_2rem_minmax(0,1fr)]", phase.highlighted ? HIGHLIGHT : "last:bg-paper")} data-highlighted={phase.highlighted || undefined}>
      <p className="col-start-2 row-start-1 self-center text-sm font-semibold whitespace-nowrap tabular-nums text-ink @min-[34rem]:col-start-1 @min-[34rem]:flex @min-[34rem]:min-h-8 @min-[34rem]:items-center @min-[34rem]:self-start">
        <span className="visually-hidden">Phase {phase.phase}, </span>
        {phase.weeks}
      </p>
      <span className={cx(BUBBLE, phase.highlighted ? "bg-brand text-white outline-2 outline-offset-2 outline-brand" : "bg-paper text-brand-ink")} aria-hidden="true">
        {phase.phase}
      </span>

      {/* Wide: beside the marker, with the first line of the title level with the marker's centre. Wider: two columns. */}
      <div className="col-start-2 row-start-2 grid min-w-0 grid-cols-[minmax(0,1fr)] gap-3 @min-[34rem]:col-start-3 @min-[34rem]:row-start-1 @min-[34rem]:pt-1 @min-[54rem]:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] @min-[54rem]:gap-x-8">
        <div className="grid min-w-0 content-start justify-items-start gap-2">
          <h3>{phase.title}</h3>
          {phase.highlighted ? <p className="text-sm font-semibold text-brand-ink">{WEIGHT_NOTE}</p> : null}
          <p className="max-w-[68ch] font-serif leading-relaxed text-ink">
            <InlineText text={phase.topics} />
          </p>
          <p className="grid grid-cols-[auto_minmax(0,1fr)] items-baseline gap-2 text-sm text-ink">
            <Tag tone={phase.output.kind === "Build" ? "guide" : "neutral"}>{phase.output.kind}</Tag>
            <span>
              <InlineText text={phase.output.text} />
            </span>
          </p>
        </div>

        <div className="grid min-w-0 content-start gap-3">
          {phaseSections.length > 0 ? (
            <ul className="border-t border-line-2" aria-label={`Handbook sections for phase ${phase.phase}`}>
              {phaseSections.map((section) => {
                const mastery = sectionMastery(progress, section.id);
                return (
                  <li key={section.id} className="grid grid-cols-[1.5rem_minmax(0,1fr)_auto] items-baseline gap-x-2 border-b border-line-2 text-sm leading-snug">
                    <span className="font-mono text-xs tabular-nums text-ink-3" aria-hidden="true">
                      {sheetNumber(section.id)}
                    </span>
                    <Link className="py-2" to={`/handbook/${section.id}`}>
                      {section.title}
                    </Link>
                    {mastery.answered > 0 ? <span className="text-xs font-semibold whitespace-nowrap tabular-nums text-ink-2">{scoreLabel(mastery.correct, mastery.total)}</span> : null}
                  </li>
                );
              })}
            </ul>
          ) : null}

          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 empty:hidden">
            {hasQuiz ? (
              <ButtonLink to={quizLink(phase.sectionIds)} size="sm">
                Quiz this phase
                <span className="visually-hidden">, {phase.weeks}</span>
              </ButtonLink>
            ) : bankHasQuestions ? (
              <span className="text-sm text-ink-2">No quiz questions for this phase yet.</span>
            ) : null}
            {/* Review marks from the plan critique that are pinned to this phase. */}
            {marks ? (
              <Link className="text-sm font-semibold text-redline" to={`/critique#${phaseAnchor(phase.phase)}`}>
                {marks} in the plan critique
              </Link>
            ) : null}
          </div>
        </div>
      </div>
    </li>
  );
}

/**
 * The 12-week path as a route: one line, six stations in order. Each station is a phase of the plan with
 * what to study, what to produce, where to read it and how to quiz it. The line draws itself once on load.
 */
export function PhaseRoute({ plan, progress, review }: { plan: StudyPlan; progress: Progress; review: PlanCritique | null }) {
  const calm = useReducedMotion();
  const bankHasQuestions = questions.length > 0;
  return (
    // The box the route measures itself against, and the one its line is drawn in.
    <div className="@container relative isolate">
      {/* The line. It draws itself from the first station down, once, when the route is first shown. */}
      <motion.span
        className="absolute top-4 bottom-0 left-[calc(1.75rem-1px)] w-0.5 origin-top bg-brand-line @min-[34rem]:left-[calc(8.75rem-1px)]"
        aria-hidden="true"
        initial={calm ? false : { scaleY: 0 }}
        animate={{ scaleY: 1 }}
        transition={{ duration: 0.9, ease: [0.45, 0, 0.25, 1] }}
      />
      <ol className="grid grid-cols-[minmax(0,1fr)] gap-8 px-3 @min-[34rem]:px-4" role="list">
        {plan.phases.map((phase) => (
          <Station key={phase.phase} phase={phase} progress={progress} review={review} bankHasQuestions={bankHasQuestions} />
        ))}
      </ol>
    </div>
  );
}
