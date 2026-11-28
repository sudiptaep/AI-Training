/**
 * A timed design round, as pure logic: the steps the learner moves through and when each ended, the two time
 * targets the handbook sets, the scores suggested from those times, and which prompt the critique's improvement
 * A1 puts next.
 *
 * The clock itself belongs to useCountdown; everything here takes the seconds elapsed as an argument.
 */
import { ROUNDS_TARGET as TARGET } from "../../../lib/practice.ts";
import { DESIGN_STEPS, designTotal, type DesignRound } from "../../../lib/study.ts";
import { formatClock } from "../../../lib/timer.ts";
import { caseLabel, type DesignCase } from "./handbook.ts";

/* ------------------------------------------------------------------ */
/* The run                                                              */
/* ------------------------------------------------------------------ */

/** What a round is set up with before the clock starts. */
export type RoundPlan = {
  /** What is being designed, as it will read in the record. */
  label: string;
  /** The handbook case behind it, when it is one: its lines are the answer key. */
  caseId: string | null;
  minutes: 45 | 60;
  ranBy: DesignRound["ranBy"];
};

export type Run = {
  /** The step being answered now, counted from 0. */
  step: number;
  /**
   * Seconds on the round's clock when each step was first closed; null for a step not closed yet.
   * The first close stands: going back to a step and forward again never changes its time.
   */
  ends: (number | null)[];
  /** Seconds elapsed when the round ended; null while it runs. */
  finishedAt: number | null;
};

export type RunAction = { type: "next"; elapsed: number } | { type: "back" } | { type: "finish"; elapsed: number };

export const startRun = (steps: number = DESIGN_STEPS.length): Run => ({ step: 0, ends: Array.from({ length: steps }, () => null), finishedAt: null });

/**
 * The furthest step that has been opened, counted from 0. A step opens when the one before it is closed, so
 * while the round runs it is the step after the last closed one; once the round is over, that step has been
 * closed too, by the finish.
 */
export function reached(run: Run): number {
  const closed = run.ends.findLastIndex((end) => end !== null);
  return run.finishedAt !== null ? Math.max(0, closed) : Math.min(run.ends.length - 1, closed + 1);
}

/**
 * "next" closes the current step at this moment, unless it has a time already, and opens the following one; the
 * last step is closed only by finishing. "back" shows the step before again and leaves its time alone, so a time
 * target that was met stays met. "finish" closes every opened step that is still without a time.
 */
export function stepRun(run: Run, action: RunAction): Run {
  if (run.finishedAt !== null) return run;
  const last = run.ends.length - 1;
  switch (action.type) {
    case "next":
      if (run.step >= last) return run;
      return { ...run, step: run.step + 1, ends: run.ends.map((end, i) => (i === run.step ? (end ?? action.elapsed) : end)) };
    case "back":
      if (run.step === 0) return run;
      return { ...run, step: run.step - 1 };
    case "finish": {
      const furthest = reached(run);
      return { ...run, finishedAt: action.elapsed, ends: run.ends.map((end, i) => (i <= furthest ? (end ?? action.elapsed) : end)) };
    }
  }
}

/** True once the learner has moved past the first step: only then do the recorded times say anything. */
export const tracked = (run: Run) => reached(run) > 0;

/**
 * A saved round's step times as a finished run, for drawing its timeline again. Null for a round saved without
 * them: one scored away from the clock, or one whose steps were never moved through.
 */
export function recordedRun(round: Pick<DesignRound, "stepSeconds">): Run | null {
  const times = round.stepSeconds;
  if (!Array.isArray(times)) return null;
  const ends = DESIGN_STEPS.map((_, i) => {
    const time = times[i];
    return typeof time === "number" && Number.isFinite(time) && time >= 0 ? time : null;
  });
  const closed = ends.findLastIndex((end) => end !== null);
  return closed < 1 ? null : { step: closed, ends, finishedAt: ends[closed]! };
}

/** Minutes to write in the record: at least 1, so a round ended at once does not read as no round. */
export const usedMinutes = (elapsedSeconds: number) => Math.max(1, Math.round(elapsedSeconds / 60));

/* ------------------------------------------------------------------ */
/* The two time targets                                                 */
/* ------------------------------------------------------------------ */

/** Handbook page 27: "spend the first 5-8 minutes on requirements". Step 1 should end inside this window. */
export const REQUIREMENTS_WINDOW = { from: 5 * 60, to: 8 * 60 } as const;
/** Handbook page 25: "draw it in the first 10 minutes of any design round". Step 3 should end by then. */
export const LAYERS_DEADLINE = 10 * 60;
export const REQUIREMENTS_STEP = 0;
export const LAYERS_STEP = 2;
/** Step 7 scores 2 only if a number was given. */
export const NUMBER_STEP = 6;

/**
 * Where a target stands.
 *   waiting  nothing to do yet
 *   due      inside the window: the moment to move on (requirements only)
 *   met      the step ended on time
 *   early    the step ended before the window opened (requirements only)
 *   late     the time has passed, with the step still open or closed after it
 */
export type TargetState = "waiting" | "due" | "met" | "early" | "late";

export function requirementsTarget(run: Run, elapsed: number): TargetState {
  const end = run.ends[REQUIREMENTS_STEP] ?? null;
  if (end !== null) return end < REQUIREMENTS_WINDOW.from ? "early" : end <= REQUIREMENTS_WINDOW.to ? "met" : "late";
  return elapsed < REQUIREMENTS_WINDOW.from ? "waiting" : elapsed <= REQUIREMENTS_WINDOW.to ? "due" : "late";
}

export function layersTarget(run: Run, elapsed: number): TargetState {
  const end = run.ends[LAYERS_STEP] ?? null;
  if (end !== null) return end <= LAYERS_DEADLINE ? "met" : "late";
  return elapsed <= LAYERS_DEADLINE ? "waiting" : "late";
}

export type Nudge = { target: "requirements" | "layers"; text: string };

/**
 * What to tell the learner while a target is being missed: the step it belongs to has never been closed and its
 * time has passed. Once the step has a time there is nothing left to do about it in this round, so the nudge goes,
 * and it does not come back when the step is looked at again.
 */
export function nudges(run: Run, elapsed: number): Nudge[] {
  if (run.finishedAt !== null) return [];
  const list: Nudge[] = [];
  if (run.ends[REQUIREMENTS_STEP] === null && requirementsTarget(run, elapsed) === "late") {
    list.push({ target: "requirements", text: `Requirements have passed ${formatClock(REQUIREMENTS_WINDOW.to)}. Move on.` });
  }
  if (run.ends[LAYERS_STEP] === null && layersTarget(run, elapsed) === "late") {
    list.push({ target: "layers", text: `${formatClock(LAYERS_DEADLINE)} gone and the layers are not drawn. Draw them now.` });
  }
  return list;
}

/* ------------------------------------------------------------------ */
/* Scoring                                                              */
/* ------------------------------------------------------------------ */

export type Score = 0 | 1 | 2;
export type Scores = (Score | null)[];

export const SCORE_LABEL: Record<Score, string> = { 0: "Missed", 1: "Partly", 2: "To the standard" };

/**
 * Scores the recorded times can suggest, before the learner marks anything.
 *   step 1    2 only if requirements took 5-8 minutes, otherwise 1 (critique, improvement A4)
 *   a step the round never reached    0
 *   every other step    left for the learner
 * A round run without the step tracker has no times to go by, so nothing is suggested.
 */
export function suggestScores(run: Run): Scores {
  if (!tracked(run)) return run.ends.map(() => null);
  const furthest = reached(run);
  return run.ends.map((_, i) => {
    if (i === REQUIREMENTS_STEP) return requirementsTarget(run, run.finishedAt ?? 0) === "met" ? 2 : 1;
    return i > furthest ? 0 : null;
  });
}

/** The answer to "Did you give a number?" applied to step 7: yes suggests 2, no holds it at 1 or below. */
export function scoreForNumber(current: Score | null, gaveNumber: boolean): Score {
  if (gaveNumber) return 2;
  return current === 0 ? 0 : 1;
}

/** The answer to "Did you give a number?"; "" while it has not been answered. */
export type NumberAnswer = "yes" | "no" | "";

/**
 * A score the learner picks for a step, with step 7's rule applied: 2 only with a number. With "no" on record a
 * 2 is held at 1; with no answer yet, picking 2 is the answer "yes".
 */
export function pickScore(index: number, score: Score, gaveNumber: NumberAnswer): { score: Score; gaveNumber: NumberAnswer } {
  if (index !== NUMBER_STEP || score !== 2) return { score, gaveNumber };
  return gaveNumber === "no" ? { score: 1, gaveNumber } : { score, gaveNumber: "yes" };
}

/** A score sheet part-way through: what has been marked, the answer about the number, and the notes. */
export type ScoreDraft = { scores: Scores; gaveNumber: NumberAnswer; notes: string };

/** Why step 1 got the score it did, in one line. */
export function requirementsVerdict(run: Run): string {
  if (!tracked(run)) return "No step times were recorded, so judge this one yourself: 2 only if requirements took 5-8 minutes.";
  const end = run.ends[REQUIREMENTS_STEP] ?? 0;
  const took = `Requirements took ${formatClock(end)}`;
  const state = requirementsTarget(run, end);
  if (state === "met") return `${took}, inside 5-8 minutes: 2 suggested.`;
  return `${took}, ${state === "early" ? "under 5 minutes" : "over 8 minutes"}: 1 suggested, because 2 needs 5-8 minutes.`;
}

export const scoredTotal = (scores: Scores) => scores.reduce<number>((sum, score) => sum + (score ?? 0), 0);
export const unscored = (scores: Scores) => scores.filter((score) => score === null).length;

/* ------------------------------------------------------------------ */
/* What to design next (critique, improvement A1)                       */
/* ------------------------------------------------------------------ */

type PastRound = Pick<DesignRound, "prompt" | "scores">;

/** The case the critique gives each week of the revised calendar. Weeks 5 and 9 hold mock loops; 10-11 use the prompts. */
const WEEK_CASE: Record<number, number | "lowest"> = { 1: 1, 2: 4, 3: 1, 4: 2, 6: 5, 7: 3, 8: "lowest" };
/** The same order for a learner with no start date: the cases of weeks 1-4 and 6-7, then the lowest-scoring case. */
const CASE_ORDER = [1, 4, 1, 2, 5, 3];
/** The critique's count: 13 timed designs before week 12. */
export const ROUNDS_TARGET = TARGET;

export type Suggestion = {
  subject: { kind: "case"; id: string } | { kind: "prompt"; index: number };
  minutes: 45 | 60;
  /** Why this one, in a few words that follow "Suggested:". */
  reason: string;
};

/** The case whose latest round scored lowest; the first case when none has been tried. */
export function lowestCase(rounds: PastRound[], cases: DesignCase[]): DesignCase | undefined {
  let lowest: { item: DesignCase; total: number } | undefined;
  for (const item of cases) {
    const latest = rounds.findLast((round) => round.prompt === caseLabel(item));
    if (latest && (!lowest || designTotal(latest) < lowest.total)) lowest = { item, total: designTotal(latest) };
  }
  return lowest?.item ?? cases[0];
}

/**
 * The prompt improvement A1 puts next. With a start date the week decides, because the case is matched to what
 * is being studied; without one, the number of rounds already done decides.
 */
export function suggestRound(rounds: PastRound[], cases: DesignCase[], prompts: string[], week: number | null): Suggestion | null {
  const byNumber = (number: number) => cases.find((item) => item.number === number) ?? cases[0];
  const asCase = (item: DesignCase | undefined, reason: string): Suggestion | null => (item ? { subject: { kind: "case", id: item.id }, minutes: 45, reason } : null);
  const lowest = (reason: string) => asCase(lowestCase(rounds, cases), reason);
  const nextPrompt = (reason: string): Suggestion | null => {
    const index = prompts.findIndex((prompt) => !rounds.some((round) => round.prompt === prompt));
    if (index === -1) return null;
    // Two of the six are stretched to 60 minutes: the third of each week's three.
    const done = rounds.filter((round) => prompts.includes(round.prompt)).length;
    return { subject: { kind: "prompt", index }, minutes: done % 3 === 2 ? 60 : 45, reason };
  };

  if (week !== null && week in WEEK_CASE) {
    const planned = WEEK_CASE[week]!;
    return planned === "lowest" ? lowest(`week ${week}, your lowest-scoring case`) : asCase(byNumber(planned), `week ${week} of the plan`);
  }
  if (week === 10 || week === 11) return nextPrompt(`week ${week}, a prompt you have not seen`) ?? lowest("your lowest-scoring case, now every prompt is done");

  const done = rounds.length;
  if (done < CASE_ORDER.length) return asCase(byNumber(CASE_ORDER[done]!), done === 0 ? "start here, cold" : `round ${done + 1} in the plan's order`);
  if (done === CASE_ORDER.length) return lowest("your lowest-scoring case");
  return nextPrompt("a prompt you have not seen") ?? lowest("your lowest-scoring case, now every prompt is done");
}

/**
 * What the revised calendar says about timed designs in a week that does not simply have one: weeks 5 and 9
 * hold a mock loop, weeks 10-11 hold three rounds a week on the prompts. Null for every other week.
 */
export function weekNote(week: number | null): string | null {
  if (week === 5) return "Week 5: mock loop 1 takes the place of this week's timed design.";
  if (week === 9) return "Week 9: mock loop 2 comes first. Two extra rounds if nothing is behind.";
  if (week === 10 || week === 11) return `Week ${week}: three rounds on the prompts, one at 60 minutes and one run by another person.`;
  return null;
}

/** How many rounds a subject has had and its best total, for the picker. */
export function subjectRecord(rounds: PastRound[], label: string): { count: number; best: number | null } {
  const mine = rounds.filter((round) => round.prompt === label);
  return { count: mine.length, best: mine.length ? Math.max(...mine.map(designTotal)) : null };
}
