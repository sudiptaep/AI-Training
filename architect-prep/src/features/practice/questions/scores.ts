/**
 * Readings of the practice record for the scoreboard (improvement A4) and the cold baseline (improvement A2).
 * Pure functions of the record, tested without a browser.
 */
import { interviewQuestions, sections, type Section, type SectionId } from "../../../lib/content.ts";
import { finishedModules } from "../../../lib/practice.ts";
import {
  BASELINE_IDS,
  PASS_MARK,
  missList,
  questionStatus,
  scoredQuestions,
  sectionScore,
  type Attempt,
  type PointsHit,
  type QuestionStatus,
  type SectionScore,
  type Study,
} from "../../../lib/study.ts";
import { meetsPassMark, percentOf, type SectionTally } from "./run.ts";

/** Sections that have interview questions: the ten modules and the behavioral round. */
export const scoredSections: Section[] = sections.filter((section) => interviewQuestions(section).length > 0);
export const moduleSections: Section[] = scoredSections.filter((section) => section.kind === "module");

/* ---------------- Scoreboard ---------------- */

export type BoardCell = {
  id: string;
  /** Position in its section's list, from 1. */
  number: number;
  question: string;
  status: QuestionStatus;
  attempts: Attempt[];
  onReaskList: boolean;
  /** The handbook gives no pointer and the learner has not written one yet. */
  needsPointer: boolean;
};

export type BoardRow = { section: Section; score: SectionScore; cells: BoardCell[] };

/** The whole record as a grid: a row for each section with questions, a cell for each question. */
export function boardRows(study: Study): BoardRow[] {
  const waiting = new Set(missList(study));
  return scoredSections.map((section) => ({
    section,
    score: sectionScore(study, section.id),
    cells: interviewQuestions(section).map((item, i) => ({
      id: item.id,
      number: i + 1,
      question: item.question,
      status: questionStatus(study, item.id),
      attempts: study.attempts[item.id] ?? [],
      onReaskList: waiting.has(item.id),
      needsPointer: !item.pointer && !study.customPointers?.[item.id]?.trim(),
    })),
  }));
}

/** How many of the ten modules are at the pass mark. */
export function modulesAtPassMark(study: Study): { met: number; total: number } {
  return { met: moduleSections.filter((section) => sectionScore(study, section.id).meetsPassMark).length, total: moduleSections.length };
}

/**
 * The sections whose score says something yet: the modules already studied (the cold baseline answers two questions
 * of every module, which does not make a module studied) and any other section with an answer, such as the behavioral round.
 */
export function studiedSections(study: Study, now = Date.now()): Section[] {
  const finished = new Set<string>(finishedModules(study, now));
  return scoredSections.filter((section) => (section.kind === "module" ? finished.has(section.id) : sectionScore(study, section.id).tried > 0));
}

/**
 * The section to give next week's out-loud time to: the lowest score among the sections already studied and still
 * under the pass mark. Null when nothing has been studied, or when everything studied is at the mark.
 */
export function lowestSection(study: Study, now = Date.now()): { section: Section; score: SectionScore } | null {
  let lowest: { section: Section; score: SectionScore } | null = null;
  for (const section of studiedSections(study, now)) {
    const score = sectionScore(study, section.id);
    if (score.meetsPassMark) continue;
    if (!lowest || score.percent < lowest.score.percent) lowest = { section, score };
  }
  return lowest;
}

/** What to ask when a section is practised: its missed questions, then the ones not tried. All of them once all are passed. */
export function practiceIds(study: Study, sectionId: SectionId): string[] {
  const ids = scoredQuestions.filter((q) => q.sectionId === sectionId).map((q) => q.id);
  const missed = ids.filter((id) => questionStatus(study, id) === "missed");
  const untried = ids.filter((id) => questionStatus(study, id) === "untried");
  return missed.length + untried.length > 0 ? [...missed, ...untried] : ids;
}

/** Every scored section as a tally, for the bars: passed out of all its questions. */
export function sectionTallies(study: Study): (SectionTally & { untried: boolean })[] {
  return scoredSections.map((section) => {
    const score = sectionScore(study, section.id);
    return { sectionId: section.id, passed: score.passed, total: score.total, percent: score.percent, meetsPassMark: score.meetsPassMark, untried: score.tried === 0 };
  });
}

/** The number of questions a section needs passed to reach the pass mark. */
export const passCount = (total: number) => Math.ceil(total * PASS_MARK - 1e-9);

/* ---------------- Cold baseline ---------------- */

/** One sitting of the baseline. `points` is there for runs saved since points were kept: the points hit for each answer. */
export type BaselineRun = { at: number; results: Record<string, boolean>; points?: Record<string, PointsHit> };

const sectionOf = new Map(scoredQuestions.map((q) => [q.id, q.sectionId]));

/** The baseline questions grouped by module, in handbook order. */
export const baselineGroups: { section: Section; ids: string[] }[] = moduleSections
  .map((section) => ({ section, ids: BASELINE_IDS.filter((id) => sectionOf.get(id) === section.id) }))
  .filter((group) => group.ids.length > 0);

/** Baseline questions a run has not answered yet. */
export const baselineLeft = (run: BaselineRun | null): string[] => (run ? BASELINE_IDS.filter((id) => !(id in run.results)) : [...BASELINE_IDS]);

export const baselineComplete = (run: BaselineRun | null): boolean => run !== null && baselineLeft(run).length === 0;

/** The points hit over a set of answered questions, or null when any of them was saved without its points. */
function pointsOver(run: BaselineRun, ids: string[]): PointsHit | null {
  if (ids.length === 0) return null;
  let hit = 0;
  let of = 0;
  for (const id of ids) {
    const entry = run.points?.[id];
    if (!entry || !(entry.of > 0)) return null;
    hit += Math.min(Math.max(0, entry.hit), entry.of);
    of += entry.of;
  }
  return { hit, of };
}

/** True when every answer of a run was saved with its points, so the run can be scored point by point. */
export const hasPoints = (run: BaselineRun): boolean =>
  pointsOver(
    run,
    BASELINE_IDS.filter((id) => id in run.results),
  ) !== null;

export type BaselineTally = SectionTally & {
  /** How many of the module's baseline questions the run has an answer for. */
  answered: number;
  /** No answer yet: the module has not been tried, which is not the same as scoring nothing. */
  untried: boolean;
  /** The pointer points hit out of those asked, when the percentage is counted in points. Null when it is counted in questions. */
  points: PointsHit | null;
};

/**
 * A run's score per module (improvement A2: "mark every pointer point as hit or missed and write a percentage per
 * module"). A run saved with its points is scored in points, so a module with two questions can read 67% or 83%
 * and not only 0, 50 or 100. An older run has no points and is scored in questions passed; ask for that with `by`.
 * A module the run has not reached is untried, and one part answered is scored on what was answered so far.
 */
export function baselineTallies(run: BaselineRun, by: "points" | "questions" = "points"): BaselineTally[] {
  return baselineGroups.map(({ section, ids }) => {
    const answered = ids.filter((id) => id in run.results);
    const passed = answered.filter((id) => run.results[id] === true).length;
    const points = by === "points" ? pointsOver(run, answered) : null;
    const [value, whole] = points ? [points.hit, points.of] : [passed, answered.length];
    return {
      sectionId: section.id,
      passed,
      total: ids.length,
      percent: percentOf(value, whole),
      // A module is at the mark only once all of its baseline questions have an answer.
      meetsPassMark: answered.length === ids.length && meetsPassMark(value, whole),
      answered: answered.length,
      untried: answered.length === 0,
      points,
    };
  });
}

export type BaselineScore = {
  passed: number;
  answered: number;
  total: number;
  /** Questions passed out of all the baseline's questions. */
  percent: number;
  meetsPassMark: boolean;
  /** The pointer points hit over every answer so far, when the run was saved with them. */
  points: (PointsHit & { percent: number }) | null;
};

export function baselineScore(run: BaselineRun): BaselineScore {
  const answered = BASELINE_IDS.filter((id) => id in run.results);
  const passed = answered.filter((id) => run.results[id] === true).length;
  const points = pointsOver(run, answered);
  return {
    passed,
    answered: answered.length,
    total: BASELINE_IDS.length,
    percent: percentOf(passed, BASELINE_IDS.length),
    meetsPassMark: meetsPassMark(passed, BASELINE_IDS.length),
    points: points ? { ...points, percent: percentOf(points.hit, points.of) } : null,
  };
}

export type BaselineRules = {
  /** Rule 1: Modules 1 and 2 together. At 80% or more, restudy only the misses. `unit` says what was counted. */
  foundations: { passed: number; total: number; percent: number; met: boolean; unit: "points" | "questions" };
  /** Rule 2: later modules at 80% or more, whose reading can be skimmed... */
  skim: SectionId[];
  /** ...and the two lowest modules, which get the hours saved. Empty when every module is at the mark. */
  lowest: SectionId[];
};

/** The critique's two rules applied to a cold baseline, on each module's percentage: in points when the run has them. */
export function baselineRules(run: BaselineRun): BaselineRules {
  const tallies = baselineTallies(run);
  const first = tallies.slice(0, 2);
  const later = tallies.slice(2);
  const inPoints = first.every((tally) => tally.points);
  const passed = first.reduce((sum, tally) => sum + (tally.points && inPoints ? tally.points.hit : tally.passed), 0);
  const total = first.reduce((sum, tally) => sum + (tally.points && inPoints ? tally.points.of : tally.total), 0);
  const order = tallies.map((tally) => tally.sectionId);
  const lowest = [...tallies]
    .filter((tally) => !tally.meetsPassMark)
    // The sort is stable, so equal scores stay in handbook order.
    .sort((a, b) => a.percent - b.percent)
    .slice(0, 2)
    .map((tally) => tally.sectionId)
    // The two are then named in handbook order: "Modules 9 and 10", whichever of them is lower.
    .sort((a, b) => order.indexOf(a) - order.indexOf(b));
  return {
    foundations: { passed, total, percent: percentOf(passed, total), met: meetsPassMark(passed, total), unit: inPoints ? "points" : "questions" },
    skim: later.filter((tally) => tally.meetsPassMark).map((tally) => tally.sectionId),
    lowest,
  };
}

export type BaselineChange = { sectionId: SectionId; cold: number; repeat: number; change: number };

/**
 * Cold and repeat side by side, per module, for the before-and-after chart. The two are counted the same way:
 * in points only when both runs were saved with them, otherwise in questions passed.
 */
export function baselineComparison(first: BaselineRun, repeat: BaselineRun): { by: "points" | "questions"; rows: BaselineChange[] } {
  const by = hasPoints(first) && hasPoints(repeat) ? "points" : "questions";
  const after = baselineTallies(repeat, by);
  return { by, rows: baselineTallies(first, by).map((before, i) => ({ sectionId: before.sectionId, cold: before.percent, repeat: after[i]!.percent, change: after[i]!.percent - before.percent })) };
}

export type BaselineStep = {
  /** Which saved run the next sitting writes to. */
  slot: "baseline" | "baselineRepeat";
  /** True when the sitting begins a new run; false when it finishes one that was left part way. */
  fresh: boolean;
  /**
   * True when the sitting's answers are kept aside and saved together once all of them are in. A repeat taken again
   * must not wipe the finished repeat it would replace until it is finished itself.
   */
  held: boolean;
  /** The questions to ask. */
  ids: string[];
  kind: "start" | "finish" | "repeat" | "finish-repeat" | "repeat-again";
};

/** What to do next with the baseline: start it, finish it, repeat it (week 11), or finish the repeat. */
export function baselineStep(first: BaselineRun | null, repeat: BaselineRun | null): BaselineStep {
  if (!first) return { slot: "baseline", fresh: true, held: false, ids: [...BASELINE_IDS], kind: "start" };
  const leftFirst = baselineLeft(first);
  if (leftFirst.length > 0) return { slot: "baseline", fresh: false, held: false, ids: leftFirst, kind: "finish" };
  if (!repeat) return { slot: "baselineRepeat", fresh: true, held: false, ids: [...BASELINE_IDS], kind: "repeat" };
  const leftRepeat = baselineLeft(repeat);
  if (leftRepeat.length > 0) return { slot: "baselineRepeat", fresh: false, held: false, ids: leftRepeat, kind: "finish-repeat" };
  return { slot: "baselineRepeat", fresh: true, held: true, ids: [...BASELINE_IDS], kind: "repeat-again" };
}
