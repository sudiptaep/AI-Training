/**
 * The checkpoint of each row of the revised plan, line by line, as something the page can show the state of.
 * A line the practice record can measure is read from it and drawn as a meter; a line only the learner can judge
 * is a box they tick, saved with setCheck. (Plan critique, improvement A4: "one pass or fail line per phase".)
 *
 * The table is fixed, one entry per sentence of the critique's checkpoint column. A test compares every `source`
 * with content/plan-critique.json, so a reworded checkpoint fails a test; on the page, a sentence the table does
 * not know falls back to a tick box, so nothing is ever measured against the wrong rule.
 */
import type { SectionId } from "../../lib/content.ts";
import { PHASES } from "../../lib/practice.ts";
import { BASELINE_IDS, DESIGN_MAX, DESIGN_PASS, PASS_MARK, designTotal, missList, questionStatus, scoredQuestions, sectionScore, storyReady, type BuildId, type DesignRound, type Study } from "../../lib/study.ts";
import { formatSeconds, narrativePace } from "../practice/story/storyModel.ts";
import { checklist } from "./weekModel.ts";

/* ------------------------------------------------------------------ */
/* What the page draws                                                  */
/* ------------------------------------------------------------------ */

export type CheckLine =
  /**
   * Read from the record. `value` of `max` is the bar; `mark` is where on it the line is met, when that is short
   * of the whole, and `goal` says the same in words. A line with `max` 1 is a yes or no and has no bar. `to` is
   * where the learner records it.
   */
  | { kind: "meter"; id: string; label: string; figure: string; value: number; max: number; mark: number | null; met: boolean; to: string; goal?: string; note?: string }
  /** Only the learner can judge it: a box to tick. */
  | { kind: "tick"; id: string; label: string; checked: boolean };

type Reading = { figure: string; value: number; max: number; mark: number | null; met: boolean; goal?: string; note?: string };

export type Spec = { id: string; source: string } & ({ label: string; to: string; read: (study: Study) => Reading } | { tick: true });

const SCOREBOARD = "/practice/scoreboard";
const BUILDS_TOOL = "/practice/builds";
const DESIGN_ROUND = "/practice/design-round";
const MOCKS = "/practice/mocks";
const STORIES = "/practice/stories";

/* ------------------------------------------------------------------ */
/* Readings                                                             */
/* ------------------------------------------------------------------ */

const count = (done: number, of: number): Reading => ({ figure: `${done} of ${of}`, value: done, max: of, mark: null, met: done >= of });
const yesNo = (done: boolean, yes: string): Reading => ({ figure: done ? yes : "Not yet", value: done ? 1 : 0, max: 1, mark: null, met: done });

/** "At least 14 of the 17 Module 1-2 questions are marked passed": the questions of these modules passed, against `need`. */
const passedIn = (modules: readonly SectionId[], need: number) => (study: Study): Reading => {
  let passed = 0;
  let total = 0;
  for (const id of modules) {
    const score = sectionScore(study, id);
    passed += score.passed;
    total += score.total;
  }
  return { figure: `${passed} of ${total}`, value: passed, max: total, mark: need, met: passed >= need, goal: `need ${need}` };
};

/** Numbered questions of one module (1 is its first) that are marked passed: every pointer point hit inside two minutes. */
const questionsPassed = (sectionId: SectionId, numbers: readonly number[]) => (study: Study): Reading => {
  const ids = scoredQuestions.filter((question) => question.sectionId === sectionId).map((question) => question.id);
  const passed = numbers.filter((number) => ids[number - 1] !== undefined && questionStatus(study, ids[number - 1]!) === "passed").length;
  return numbers.length === 1 ? yesNo(passed === 1, "Passed") : count(passed, numbers.length);
};

/** The narrative is said in 30 seconds. The bar runs to 45, so a time over the mark still shows as over it. */
export const NARRATIVE = { seconds: 30, scale: 45 } as const;
const narrative = (study: Study): Reading => {
  const seconds = study.narrative.bestSeconds;
  const goal = `aim for ${NARRATIVE.seconds} s`;
  if (seconds === null) return { figure: "Not timed", value: 0, max: NARRATIVE.scale, mark: NARRATIVE.seconds, met: false, goal };
  return { figure: `${formatSeconds(seconds)} s`, value: Math.min(seconds, NARRATIVE.scale), max: NARRATIVE.scale, mark: NARRATIVE.seconds, met: narrativePace(seconds) === "on-mark", goal };
};

/** Lines of a build's finish line that are ticked in the builds tool. */
const buildLines = (id: BuildId, lines: readonly string[]) => (study: Study): Reading => {
  const done = lines.filter((line) => study.builds[id].done.includes(line)).length;
  return lines.length === 1 ? yesNo(done === 1, "Done") : count(done, lines.length);
};

/** A later score that has to beat an earlier one, both out of 16. The mark on the bar is the score to beat. */
const beats = (first: number | null, second: number | null, names: [string, string]): Reading => ({
  figure: first === null ? `No ${names[0]} score yet` : second === null ? `${names[0]} ${first}, no ${names[1]} yet` : `${first}, then ${second}`,
  value: second ?? 0,
  max: DESIGN_MAX,
  mark: first === null ? null : Math.min(DESIGN_MAX, first + 1),
  met: first !== null && second !== null && second > first,
  ...(first !== null && second !== null ? { goal: `to beat ${first}` } : {}),
});

/** The cold Case 1 design and the latest one after it. */
const caseOneAgain = (study: Study): Reading => {
  const rounds = study.designRounds.filter((round) => /^Case 1\b/.test(round.prompt));
  return beats(rounds[0] ? designTotal(rounds[0]) : null, rounds.length > 1 ? designTotal(rounds.at(-1)!) : null, ["cold", "second"]);
};

const loop = (study: Study, id: "loop-1" | "loop-2") => study.mocks.find((mock) => mock.id === id);

/** What mock loop 1 leaves in writing: the interviewer's design score and the two weakest answers. */
const loopOneWritten = (study: Study): Reading => {
  const first = loop(study, "loop-1");
  return count((first?.designScore != null ? 1 : 0) + (first?.weakest ?? []).filter((answer) => answer.trim()).length, 3);
};

const loopTwoBeatsOne = (study: Study): Reading => beats(loop(study, "loop-1")?.designScore ?? null, loop(study, "loop-2")?.designScore ?? null, ["loop 1", "loop 2"]);

const MODULES: readonly SectionId[] = PHASES.flatMap((phase) => [...phase.modules]);

/**
 * "Every module is at 80%, or you hold a dated list of the misses that remain." The re-ask list is that dated list,
 * and it holds every miss once no question is left untried: so the line is met with every module at the mark, or
 * with every question tried.
 */
const everyModule = (study: Study): Reading => {
  const scores = MODULES.map((id) => sectionScore(study, id));
  const at = scores.filter((score) => score.meetsPassMark).length;
  const untried = scores.reduce((sum, score) => sum + (score.total - score.tried), 0);
  const misses = missList(study).length;
  const note = at === MODULES.length ? undefined : untried > 0 ? `${untried} question${untried === 1 ? "" : "s"} not tried yet` : `${misses} miss${misses === 1 ? "" : "es"} on the dated re-ask list`;
  return { figure: `${at} of ${MODULES.length}`, value: at, max: MODULES.length, mark: null, met: at === MODULES.length || untried === 0, ...(note ? { note } : {}) };
};

/** The catalog check: 20 names, 18 of them with a use and a trade-off. The best whole check counts; a part of one is shown until there is a whole one. */
export const CATALOG = { names: 20, clean: 18 } as const;
const catalogCheck = (study: Study): Reading => {
  const checks = study.reasks.filter((session) => session.kind === "catalog");
  const whole = checks.filter((session) => session.asked >= CATALOG.names);
  const best = (whole.length > 0 ? whole : checks.slice(-1)).reduce<(typeof checks)[number] | null>((top, session) => (!top || session.clean > top.clean ? session : top), null);
  const goal = `need ${CATALOG.clean}`;
  if (!best) return { figure: "No check yet", value: 0, max: CATALOG.names, mark: CATALOG.clean, met: false, goal };
  return { figure: `${best.clean} of ${best.asked}`, value: best.clean, max: Math.max(CATALOG.names, best.asked), mark: CATALOG.clean, met: best.asked >= CATALOG.names && best.clean >= CATALOG.clean, goal };
};

/** Clarify is finished by minute 8. */
export const CLARIFY_BY_SECONDS = 8 * 60;

/**
 * A design that meets the weeks 10-11 line: 12 of 16 or more, Clarify finished by minute 8 and a number given in
 * step 7. A round scored without the clock has no time for Clarify: its step 1 scores 2 only when requirements
 * took 5-8 minutes, so that score stands in. Step 7 scores 2 only when a number was given.
 */
export function designMeetsMark(round: Pick<DesignRound, "scores" | "stepSeconds">): boolean {
  const clarify = round.stepSeconds?.[0];
  const clarifyInTime = clarify != null ? clarify <= CLARIFY_BY_SECONDS : round.scores[0] === 2;
  return designTotal(round) >= DESIGN_PASS && clarifyInTime && round.scores[6] === 2;
}

const lastThreeDesigns = (study: Study): Reading => count(study.designRounds.slice(-3).filter(designMeetsMark).length, 3);

/** The week-11 repeat of the baseline, against 80% of its questions. */
const baselineRepeat = (study: Study): Reading => {
  const all = BASELINE_IDS.length;
  const need = Math.ceil(all * PASS_MARK);
  const results = study.baselineRepeat?.results;
  const goal = `need ${Math.round(PASS_MARK * 100)}%`;
  if (!results) return { figure: "Not repeated yet", value: 0, max: all, mark: need, met: false, goal };
  const answered = BASELINE_IDS.filter((id) => id in results).length;
  const hit = BASELINE_IDS.filter((id) => results[id] === true).length;
  const figure = answered < all ? `${answered} of ${all} answered` : `${Math.round((hit / all) * 100)}%`;
  return { figure, value: hit, max: all, mark: need, met: answered === all && hit >= need, goal };
};

const storiesWithNumber = (study: Study): Reading => count(study.stories.filter(storyReady).length, study.stories.length);

/* ------------------------------------------------------------------ */
/* The table                                                            */
/* ------------------------------------------------------------------ */

const NARRATIVE_LINE = { label: "Narrative on the stopwatch", to: STORIES, read: narrative };

/** Keyed by the weeks of a row of the revised plan, as the critique writes them. */
export const CHECKPOINTS: Record<string, Spec[]> = {
  "Week 1": [
    { id: "questions", source: "At least 14 of the 17 Module 1-2 questions are marked passed", label: "Module 1-2 questions passed", to: SCOREBOARD, read: passedIn(["module-01", "module-02"], 14) },
    { id: "transformer", source: "A recorded 2-minute transformer explanation hits every point of the Module 2 question 1 pointer", label: "Module 2 question 1: the transformer in 2 minutes", to: SCOREBOARD, read: questionsPassed("module-02", [1]) },
    { id: "cost-estimate", source: "The Module 7 question 1 cost estimate is worked on paper with three levers named", tick: true },
    { id: "narrative", source: "The narrative runs 30 seconds on a stopwatch", ...NARRATIVE_LINE },
  ],
  "Weeks 2-3": [
    {
      id: "rag-build",
      source: "Hybrid plus reranker beats your naive top-k run on recall@k and on faithfulness over the 50 questions, and you can state all four numbers",
      label: "RAG build: both runs scored, numbers stated",
      to: BUILDS_TOOL,
      read: buildLines("rag", ["naive", "hybrid", "numbers"]),
    },
    { id: "questions", source: "At least 14 of the 17 Module 3-4 questions are passed", label: "Module 3-4 questions passed", to: SCOREBOARD, read: passedIn(["module-03", "module-04"], 14) },
    { id: "case-1", source: "Your second Case 1 design scores higher than the cold one", label: "Second Case 1 design beats the cold one", to: DESIGN_ROUND, read: caseOneAgain },
  ],
  "Weeks 4-5": [
    {
      id: "agent-runs",
      source: "Three scripted runs pass: the agent stops at its budget, a write action waits for approval and a looping task is cut off",
      label: "Scripted agent runs passed",
      to: BUILDS_TOOL,
      read: buildLines("agent", ["budget", "approval", "loop"]),
    },
    { id: "questions", source: "At least 14 of the 17 Module 5-6 questions are passed", label: "Module 5-6 questions passed", to: SCOREBOARD, read: passedIn(["module-05", "module-06"], 14) },
    {
      id: "loop-1",
      source: "You hold the interviewer's score for your design out of 16 and your two weakest answers in writing",
      label: "Loop 1 in writing: design score, two weakest answers",
      to: MOCKS,
      read: loopOneWritten,
    },
  ],
  "Weeks 6-8": [
    { id: "arithmetic", source: "Module 7 questions 1-3 each take under 2 minutes with the arithmetic shown", label: "Module 7 questions 1-3 passed inside 2 minutes", to: SCOREBOARD, read: questionsPassed("module-07", [1, 2, 3]) },
    { id: "eval-gate", source: "The eval gate fails when you deliberately break the prompt", label: "Eval gate fails on a broken prompt", to: BUILDS_TOOL, read: buildLines("ops", ["gate"]) },
    {
      id: "threat-model",
      source: "The threat model has one row per item of the OWASP list, each with a mitigation or an accepted risk",
      label: "Threat model: a row per OWASP item, each with a mitigation",
      to: BUILDS_TOOL,
      read: buildLines("threat", ["rows", "mitigations"]),
    },
    { id: "questions", source: "At least 22 of the 27 Module 7-10 questions are passed", label: "Module 7-10 questions passed", to: SCOREBOARD, read: passedIn(["module-07", "module-08", "module-09", "module-10"], 22) },
  ],
  "Week 9": [
    { id: "modules", source: "Every module is at 80%, or you hold a dated list of the misses that remain", label: "Every module at 80%, or its misses on the dated list", to: SCOREBOARD, read: everyModule },
    { id: "loop-2", source: "Your design score in mock loop 2 is higher than in mock loop 1", label: "Loop 2 design score beats loop 1", to: MOCKS, read: loopTwoBeatsOne },
  ],
  "Weeks 10-11": [
    {
      id: "catalog",
      source: "You answer 18 of 20 random catalog names with a use and one trade-off in 20 seconds each",
      label: "Catalog names with a use and a trade-off",
      to: "/practice/re-ask?mode=catalog",
      read: catalogCheck,
    },
    {
      id: "designs",
      source: "Your last three designs each score 12 of 16 or more, with Clarify finished by minute 8 and a number given in step 7",
      label: "Last three designs at 12 of 16, Clarify by minute 8, a number in step 7",
      to: DESIGN_ROUND,
      read: lastThreeDesigns,
    },
    { id: "baseline-repeat", source: "The repeat of the baseline questions scores 80% or more", label: "Baseline repeat at 80%", to: "/practice/baseline", read: baselineRepeat },
  ],
  "Week 12": [
    { id: "narrative", source: "The narrative runs 30 seconds on a stopwatch", ...NARRATIVE_LINE },
    { id: "stories", source: "Each of the six stories runs under 2 minutes and states a number in its Result", label: "Stories with a number in the Result", to: STORIES, read: storiesWithNumber },
    { id: "deep-dive", source: "The deep-dive covers every item of the Module 5 question 2 pointer", tick: true },
    { id: "cheat-sheet", source: "You can explain all ten cheat-sheet sentences and all eight numbers without the page", tick: true },
  ],
};

const slug = (weeks: string) => weeks.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

/** The id a tick is saved under in the record's `checks`. */
export const checkId = (weeks: string, line: string) => `checkpoint/${slug(weeks)}/${line}`;

/**
 * The checkpoint of one row of the revised plan as lines to draw, in the critique's order. A sentence the table
 * knows is measured or ticked as the table says; any other sentence is a tick box of its own.
 */
export function checkpointLines(row: { weeks: string; checkpoint: string }, study: Study): CheckLine[] {
  const specs = CHECKPOINTS[row.weeks] ?? [];
  return checklist(row.checkpoint).map((sentence, index) => {
    const spec = specs.find((candidate) => candidate.source === sentence);
    if (spec && "read" in spec) return { kind: "meter", id: checkId(row.weeks, spec.id), label: spec.label, to: spec.to, ...spec.read(study) };
    const id = checkId(row.weeks, spec?.id ?? String(index + 1));
    return { kind: "tick", id, label: sentence, checked: study.checks[id] === true };
  });
}
