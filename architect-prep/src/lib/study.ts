/**
 * The practice record: everything the plan critique asked the learner to track, kept in this browser.
 *
 * The critique's improvements map onto this store like so:
 *   A1  timed design rounds          designRounds, recordDesignRound
 *   A2  the cold baseline            baseline, BASELINE_IDS, recordBaseline
 *   A3  the revised calendar         startDate, currentWeek, planRowForWeek
 *   A4  the scoreboard and pass marks attempts, recordAttempt, questionStatus, sectionScore, PASS_MARK
 *   A5  narrative and STAR stories   narrative, stories
 *   A6  mock loops in weeks 5, 9, 12 mocks
 *   A6  (after the loops)            mockExtras
 *   A7  the weekly re-ask            needsReask, missList, reasks, recordReask
 *   A8  the flex week and cut order  lostWeeks, planWeekFor (the rules are shown by the plan page)
 *   A9  build caps and finish lines  builds, BUILDS, hoursLog
 *   A10 the critique drill           drills, codeReview
 *
 * Usage:
 *   const study = useStudy();            // re-renders when anything changes
 *   recordAttempt(questionId, true);
 *   sectionScore(study, "module-04");    // { total, tried, passed, percent, meetsPassMark }
 */
import { useSyncExternalStore } from "react";
import { critique, interviewQuestions, sections, type SectionId } from "./content.ts";

/* ------------------------------------------------------------------ */
/* Shape                                                                */
/* ------------------------------------------------------------------ */

/** One spoken answer to an interview question, marked against its answer pointer. */
export type Attempt = { at: number; passed: boolean };

/** One timed design round, scored 0, 1 or 2 on each of the eight steps of the answer framework. */
export type DesignRound = {
  id: string;
  at: number;
  /** What was designed: a case title or one of the practice prompts. */
  prompt: string;
  /** Minutes on the clock when it was started (45 or 60) and minutes actually used. */
  plannedMinutes: number;
  usedMinutes: number;
  /** Eight scores, one per step, each 0 (missed), 1 (partly) or 2 (done to the standard). */
  scores: number[];
  notes: string;
  /** Whether another person ran the round and marked it. */
  ranBy: "self" | "other";
  /** Seconds on the clock when each step was first closed, in order; null for a step never closed. Absent for a round scored without the clock. */
  stepSeconds?: (number | null)[];
};

export type Story = {
  id: string;
  /** What the story is about, from the handbook's story table. */
  title: string;
  situation: string;
  task: string;
  action: string;
  result: string;
  /** The number in the Result. A story is not finished without one. */
  number: string;
  /** When it was rehearsed out loud, newest last. */
  rehearsals: number[];
};

export type BuildId = "rag" | "agent" | "ops" | "threat";
export type BuildRecord = { hours: number; done: string[]; note: string };

export type MockLoop = {
  id: "loop-1" | "loop-2" | "loop-3";
  /** ISO date (yyyy-mm-dd) it is booked for, or "". */
  date: string;
  interviewer: string;
  done: boolean;
  /** The interviewer's score for the design round, out of 16. */
  designScore: number | null;
  weakest: [string, string];
  notes: string;
  /** Which of the loop's four 45-minute rounds are finished, in order: screen, fundamentals, design, behavioral. */
  rounds?: boolean[];
};

/** One 20-minute critique of a design as if it were someone else's proposal. */
export type Drill = { id: string; at: number; subject: string; missing: string; antiPatterns: string[]; failureModes: string; firstChange: string };

/** The subject of the one drill the critique asks for on the learner's own work. It does not count as a weekly drill. */
export const FLAGSHIP_DRILL = "Your own flagship platform";

/** One weekly re-ask that was run: the plan week it fell in (null with no start date), how many were asked and how many came out clean. */
export type ReaskSession = { at: number; week: number | null; asked: number; clean: number; kind: "re-ask" | "catalog" };

/** How many points of an answer pointer one baseline answer hit, out of how many the pointer has. */
export type PointsHit = { hit: number; of: number };

/** Hours logged in one plan week, in the two columns the critique asks for. */
export type WeekHours = { build: number; aloud: number };

export type Study = {
  version: 1;
  /** ISO date (yyyy-mm-dd) of the first day of week 1, or null until the learner sets it. */
  startDate: string | null;
  /** Spoken answers per interview question id, oldest first. */
  attempts: Record<string, Attempt[]>;
  /**
   * The cold baseline and its repeat in week 11: question id to hit or miss. `points` keeps, for each answer, how many
   * points of its pointer were hit out of how many (improvement A2); runs saved before points were kept have none.
   */
  baseline: { at: number; results: Record<string, boolean>; points?: Record<string, PointsHit> } | null;
  baselineRepeat: { at: number; results: Record<string, boolean>; points?: Record<string, PointsHit> } | null;
  designRounds: DesignRound[];
  /** `bestSeconds` is the last stopwatch time of the narrative; `takes` is the last five, oldest first. */
  narrative: { text: string; whyRole: string; bestSeconds: number | null; takes?: number[] };
  stories: Story[];
  builds: Record<BuildId, BuildRecord>;
  mocks: MockLoop[];
  drills: Drill[];
  /** Topic ids opened in the visual topic deck, with when. */
  topicsOpened: Record<string, number>;
  /** The learner's own answer pointer for a question the handbook gives none for: question id to its points, one a line. */
  customPointers: Record<string, string>;
  /** The one 30-minute code review of the learner's own RAG build (improvement A10): five review comments. */
  codeReview: { comments: string[]; doneAt: number | null };
  /** Hours per plan week, keyed "1" to "12" (improvement A9). */
  hoursLog: Record<string, WeekHours>;
  /** Every weekly re-ask and catalog check that was run, oldest first (improvement A7). */
  reasks: ReaskSession[];
  /** What follows the mock loops (improvement A6): the two weakest rounds run again in week 12, and a timed design run by someone else in weeks 10 and 11. */
  mockExtras: { rerun: [boolean, boolean]; outsideDesign: { week10: boolean; week11: boolean } };
  /** The plan weeks in which nothing got done, in order (improvement A8). The first one before week 9 is absorbed by the flex week. */
  lostWeeks: number[];
  /** Checkpoint lines the learner ticked by hand because the record cannot measure them: an id the plan page chooses, to true. */
  checks: Record<string, boolean>;
};

/* ------------------------------------------------------------------ */
/* Fixed facts from the handbook and the critique                       */
/* ------------------------------------------------------------------ */

/** A module passes at 80% of its questions; a design round passes at 12 of 16. (Critique, improvement A4.) */
export const PASS_MARK = 0.8;
export const DESIGN_PASS = 12;
export const DESIGN_MAX = 16;

/** The eight steps of the handbook's answer framework, as scored in a design round. */
export const DESIGN_STEPS = [
  { name: "Clarify", standard: "Requirements in 5-8 minutes: users, success metric, scale, latency, budget, data sensitivity." },
  { name: "Is AI needed, and which kind", standard: "Rules, classical ML, an LLM workflow or an agent, with the reason." },
  { name: "High-level architecture", standard: "The layers drawn in the first 10 minutes." },
  { name: "Deep-dive", standard: "The hardest component taken apart: usually retrieval, agent control or serving." },
  { name: "Evaluation plan", standard: "Offline golden set, online metrics and a business KPI." },
  { name: "Security and governance", standard: "Access control, injection defence, PII and audit." },
  { name: "Scale, cost and latency", standard: "Back-of-envelope numbers, caching, routing, failure modes. A number is given." },
  { name: "Roll-out and evolution", standard: "MVP first, what comes later, what is deliberately skipped." },
] as const;

/** The six story subjects in the handbook's behavioral section. */
export const STORY_TITLES = [
  "Designing a multi-agent platform from zero",
  "Selling an AI initiative to a sceptical stakeholder",
  "A design that failed or had to change",
  "Leading multiple teams through change",
  "Multi-tenant AI product",
  "Saying no / descoping",
] as const;

/** The builds of the plan with the hour cap and finish line the critique gives each (improvement A9). */
export const BUILDS: { id: BuildId; title: string; weeks: string; capHours: number; finish: { id: string; text: string }[] }[] = [
  {
    id: "rag",
    title: "Hybrid RAG with a reranker",
    weeks: "Weeks 2-3",
    capHours: 8,
    finish: [
      { id: "naive", text: "A naive top-k run is scored on the 50-question golden set" },
      { id: "hybrid", text: "Hybrid search plus a reranker is scored on the same set" },
      { id: "numbers", text: "You can state recall@k and faithfulness for both runs" },
      { id: "note", text: "Half-page build note written: chosen, rejected, measured" },
    ],
  },
  {
    id: "agent",
    title: "MCP server and an agent with budgets",
    weeks: "Weeks 4-5",
    capHours: 6,
    finish: [
      { id: "budget", text: "Scripted run 1: the agent stops at its budget" },
      { id: "approval", text: "Scripted run 2: a write action waits for approval" },
      { id: "loop", text: "Scripted run 3: a looping task is cut off" },
      { id: "note", text: "Half-page build note written" },
    ],
  },
  {
    id: "ops",
    title: "Tracing and an eval gate on the RAG",
    weeks: "Weeks 6-7",
    capHours: 5,
    finish: [
      { id: "tracing", text: "Every LLM call, retrieval and tool call shows as a span" },
      { id: "gate", text: "A deliberately broken prompt fails the eval gate" },
      { id: "note", text: "Half-page build note written" },
    ],
  },
  {
    id: "threat",
    title: "Threat model of the agent",
    weeks: "Week 8",
    capHours: 2,
    finish: [
      { id: "rows", text: "One row per item of the OWASP Top 10 for LLM Applications" },
      { id: "mitigations", text: "Each row has a mitigation or an accepted risk" },
    ],
  },
];

/** The week the revised plan holds free, and the least time said aloud a week should have (improvements A8 and A9). */
export const FLEX_WEEK = 9;
export const ALOUD_HOURS_MIN = 3;
/** The code review asks for this many comments (improvement A10). */
export const REVIEW_COMMENTS = 5;

/** Where the critique puts the three mock loops (improvement A6). */
export const MOCK_WEEKS: Record<MockLoop["id"], number> = { "loop-1": 5, "loop-2": 9, "loop-3": 12 };

const MODULE_IDS = sections.filter((section) => section.kind === "module").map((section) => section.id);

/** Every interview question that has an answer pointer to mark against, with its section. */
export const scoredQuestions: { id: string; sectionId: SectionId; question: string; pointer: string }[] = sections.flatMap((section) =>
  interviewQuestions(section).map((item) => ({ id: item.id, sectionId: section.id, question: item.question, pointer: item.pointer })),
);

/**
 * The cold baseline (improvement A2): all the questions of Modules 1 and 2, then the first and the last
 * question of each later module.
 */
export const BASELINE_IDS: string[] = MODULE_IDS.flatMap((id, i) => {
  const ids = scoredQuestions.filter((q) => q.sectionId === id).map((q) => q.id);
  if (i < 2) return ids;
  return ids.length > 1 ? [ids[0]!, ids[ids.length - 1]!] : ids;
});

/* ------------------------------------------------------------------ */
/* Store                                                                */
/* ------------------------------------------------------------------ */

const KEY = "architect-prep:study:v1";

function empty(): Study {
  return {
    version: 1,
    startDate: null,
    attempts: {},
    baseline: null,
    baselineRepeat: null,
    designRounds: [],
    narrative: { text: "", whyRole: "", bestSeconds: null, takes: [] },
    stories: STORY_TITLES.map((title, i) => ({ id: `story-${i + 1}`, title, situation: "", task: "", action: "", result: "", number: "", rehearsals: [] })),
    builds: { rag: { hours: 0, done: [], note: "" }, agent: { hours: 0, done: [], note: "" }, ops: { hours: 0, done: [], note: "" }, threat: { hours: 0, done: [], note: "" } },
    mocks: (["loop-1", "loop-2", "loop-3"] as const).map((id) => ({ id, date: "", interviewer: "", done: false, designScore: null, weakest: ["", ""], notes: "", rounds: [false, false, false, false] })),
    drills: [],
    topicsOpened: {},
    customPointers: {},
    codeReview: { comments: Array.from({ length: REVIEW_COMMENTS }, () => ""), doneAt: null },
    hoursLog: {},
    reasks: [],
    mockExtras: { rerun: [false, false], outsideDesign: { week10: false, week11: false } },
    lostWeeks: [],
    checks: {},
  };
}

const BUILD_IDS: BuildId[] = ["rag", "agent", "ops", "threat"];
const asList = <T>(value: unknown): T[] => (Array.isArray(value) ? (value as T[]) : []);
const asRecord = <T>(value: unknown): Record<string, T> => (value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, T>) : {});

/**
 * Builds a whole record from whatever was saved. Every part is merged over its default, so a field added later,
 * or a part saved in an unexpected shape, never reaches a page as undefined.
 */
export function restore(saved: Partial<Study>): Study {
  const base = empty();
  const stories = asList<Story>(saved.stories);
  const mocks = asList<MockLoop>(saved.mocks);
  const builds = asRecord<Partial<BuildRecord>>(saved.builds);
  const review = asRecord<unknown>(saved.codeReview);
  const extras = asRecord<unknown>(saved.mockExtras);
  const rerun = asList<boolean>(extras.rerun);
  return {
    ...base,
    startDate: typeof saved.startDate === "string" ? saved.startDate : null,
    attempts: asRecord<Attempt[]>(saved.attempts),
    baseline:
      saved.baseline && typeof saved.baseline === "object"
        ? { at: saved.baseline.at, results: asRecord<boolean>(saved.baseline.results), ...(saved.baseline.points ? { points: asRecord<PointsHit>(saved.baseline.points) } : {}) }
        : null,
    baselineRepeat:
      saved.baselineRepeat && typeof saved.baselineRepeat === "object"
        ? { at: saved.baselineRepeat.at, results: asRecord<boolean>(saved.baselineRepeat.results), ...(saved.baselineRepeat.points ? { points: asRecord<PointsHit>(saved.baselineRepeat.points) } : {}) }
        : null,
    designRounds: asList<DesignRound>(saved.designRounds),
    narrative: { ...base.narrative, ...asRecord<never>(saved.narrative) },
    stories: base.stories.map((story) => ({ ...story, ...stories.find((entry) => entry?.id === story.id) })),
    builds: Object.fromEntries(BUILD_IDS.map((id) => [id, { ...base.builds[id], ...builds[id], done: asList<string>(builds[id]?.done) }])) as Study["builds"],
    mocks: base.mocks.map((mock) => ({ ...mock, ...mocks.find((entry) => entry?.id === mock.id) })),
    drills: asList<Drill>(saved.drills),
    topicsOpened: asRecord<number>(saved.topicsOpened),
    customPointers: asRecord<string>(saved.customPointers),
    codeReview: {
      comments: base.codeReview.comments.map((blank, i) => (typeof asList<string>(review.comments)[i] === "string" ? asList<string>(review.comments)[i]! : blank)),
      doneAt: typeof review.doneAt === "number" ? review.doneAt : null,
    },
    hoursLog: asRecord<WeekHours>(saved.hoursLog),
    reasks: asList<ReaskSession>(saved.reasks),
    mockExtras: {
      rerun: [rerun[0] === true, rerun[1] === true],
      outsideDesign: { ...base.mockExtras.outsideDesign, ...asRecord<boolean>(extras.outsideDesign) },
    },
    lostWeeks: asList<number>(saved.lostWeeks).filter((week) => Number.isInteger(week) && week >= 1 && week <= 12),
    checks: asRecord<boolean>(saved.checks),
  };
}

function read(): Study {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(KEY);
    if (!raw) return empty();
    const saved = JSON.parse(raw) as Partial<Study>;
    if (!saved || saved.version !== 1) throw new Error("not a version 1 record");
    return restore(saved);
  } catch {
    // A record that cannot be read is about to be replaced by the next save. Keep the text of it, once, so it is not lost for good.
    try {
      if (raw && !localStorage.getItem(`${KEY}:unreadable`)) localStorage.setItem(`${KEY}:unreadable`, raw);
    } catch {
      /* nothing more can be done */
    }
    return empty();
  }
}

let state: Study = read();
const listeners = new Set<() => void>();

function commit(next: Study) {
  state = next;
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    /* storage full or unavailable: the record lasts for this visit only */
  }
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

// Another tab saved the record (or cleared the storage). This tab takes it up at once, whether or not a page that
// shows the record is open: otherwise its next save would be built on a stale copy and wipe the other tab's work.
if (typeof window !== "undefined") {
  window.addEventListener("storage", (event) => {
    if (event.key !== KEY && event.key !== null) return;
    state = read();
    listeners.forEach((listener) => listener());
  });
}

export function useStudy(): Study {
  return useSyncExternalStore(subscribe, () => state);
}
export const getStudy = () => state;

const newId = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`);

/* ------------------------------------------------------------------ */
/* Mutations                                                            */
/* ------------------------------------------------------------------ */

export function setStartDate(date: string | null) {
  commit({ ...state, startDate: date });
}

/** A spoken answer marked against its pointer: passed only when every point was hit inside two minutes. */
export function recordAttempt(questionId: string, passed: boolean, at = Date.now()) {
  commit({ ...state, attempts: { ...state.attempts, [questionId]: [...(state.attempts[questionId] ?? []), { at, passed }] } });
}

export function clearAttempts(questionId: string) {
  const attempts = { ...state.attempts };
  delete attempts[questionId];
  commit({ ...state, attempts });
}

/** Saves a finished baseline run. The first run is the baseline; a later one is its repeat (week 11). `points` is optional: the points hit for each answer. */
export function recordBaseline(results: Record<string, boolean>, at = Date.now(), points?: Record<string, PointsHit>) {
  const run = { at, results, ...(points ? { points } : {}) };
  commit(state.baseline ? { ...state, baselineRepeat: run } : { ...state, baseline: run });
}
export function clearBaseline() {
  commit({ ...state, baseline: null, baselineRepeat: null });
}
/** Adds answers to a baseline run that is already saved, so a run is kept as it goes and can be finished in a later sitting. */
export function addBaselineResults(which: "baseline" | "baselineRepeat", results: Record<string, boolean>, points?: Record<string, PointsHit>) {
  const run = state[which];
  if (run) commit({ ...state, [which]: { ...run, results: { ...run.results, ...results }, ...(points ? { points: { ...run.points, ...points } } : {}) } });
}

/** Saves the learner's own pointer for a question (its points, one a line). Empty text removes it. */
export function setCustomPointer(questionId: string, text: string) {
  const customPointers = { ...state.customPointers };
  if (text.trim()) customPointers[questionId] = text.trim();
  else delete customPointers[questionId];
  commit({ ...state, customPointers });
}

export function recordDesignRound(round: Omit<DesignRound, "id" | "at">, at = Date.now()) {
  commit({ ...state, designRounds: [...state.designRounds, { ...round, id: newId(), at }] });
}
export function removeDesignRound(id: string) {
  commit({ ...state, designRounds: state.designRounds.filter((round) => round.id !== id) });
}

export function setNarrative(patch: Partial<Study["narrative"]>) {
  commit({ ...state, narrative: { ...state.narrative, ...patch } });
}
/** Keeps a stopwatch time of the narrative said aloud: it becomes the last time, and one of the last five takes. */
export function recordNarrativeTake(seconds: number) {
  commit({ ...state, narrative: { ...state.narrative, bestSeconds: seconds, takes: [...(state.narrative.takes ?? []), seconds].slice(-5) } });
}
export function setStory(id: string, patch: Partial<Omit<Story, "id" | "rehearsals">>) {
  commit({ ...state, stories: state.stories.map((story) => (story.id === id ? { ...story, ...patch } : story)) });
}
export function recordRehearsal(id: string, at = Date.now()) {
  commit({ ...state, stories: state.stories.map((story) => (story.id === id ? { ...story, rehearsals: [...story.rehearsals, at] } : story)) });
}

export function setBuild(id: BuildId, patch: Partial<BuildRecord>) {
  commit({ ...state, builds: { ...state.builds, [id]: { ...state.builds[id], ...patch } } });
}

export function setMock(id: MockLoop["id"], patch: Partial<Omit<MockLoop, "id">>) {
  commit({ ...state, mocks: state.mocks.map((mock) => (mock.id === id ? { ...mock, ...patch } : mock)) });
}

export function recordDrill(drill: Omit<Drill, "id" | "at">, at = Date.now()) {
  commit({ ...state, drills: [...state.drills, { ...drill, id: newId(), at }] });
}
export function removeDrill(id: string) {
  commit({ ...state, drills: state.drills.filter((drill) => drill.id !== id) });
}

/** The code review of the learner's own build: its comments as they are typed, and when it was marked done. */
export function setCodeReview(patch: Partial<Study["codeReview"]>) {
  commit({ ...state, codeReview: { ...state.codeReview, ...patch } });
}

const halfHours = (hours: number) => Math.min(99, Math.max(0, Math.round(hours * 2) / 2));

/** Sets one column of a plan week's hours, to the half hour. */
export function logHours(week: number, column: keyof WeekHours, hours: number) {
  if (!Number.isInteger(week) || week < 1 || week > 12) return;
  const key = String(week);
  const row: WeekHours = state.hoursLog[key] ?? { build: 0, aloud: 0 };
  commit({ ...state, hoursLog: { ...state.hoursLog, [key]: { ...row, [column]: halfHours(hours) } } });
}
/** Adds to (or, with a negative number, takes from) one column of a plan week's hours. */
export function addHours(week: number, column: keyof WeekHours, delta: number) {
  logHours(week, column, (state.hoursLog[String(week)]?.[column] ?? 0) + delta);
}

/** Records that a weekly re-ask (or a catalog check) was run. */
export function recordReask(session: Omit<ReaskSession, "at" | "week">, at = Date.now()) {
  const week = currentWeek(state, at);
  commit({ ...state, reasks: [...state.reasks, { ...session, at, week: week !== null && week >= 1 && week <= 12 ? week : null }] });
}

export function setMockExtras(patch: Partial<Study["mockExtras"]>) {
  commit({ ...state, mockExtras: { ...state.mockExtras, ...patch } });
}

/** Marks a plan week as lost, or takes the mark off again. */
export function setWeekLost(week: number, lost: boolean) {
  if (!Number.isInteger(week) || week < 1 || week > 12) return;
  const others = state.lostWeeks.filter((entry) => entry !== week);
  commit({ ...state, lostWeeks: (lost ? [...others, week] : others).sort((a, b) => a - b) });
}

/** Ticks (or unticks) a checkpoint line that only the learner can judge. */
export function setCheck(id: string, done: boolean) {
  const checks = { ...state.checks };
  if (done) checks[id] = true;
  else delete checks[id];
  commit({ ...state, checks });
}

export function markTopicOpened(topicId: string) {
  if (!state.topicsOpened[topicId]) commit({ ...state, topicsOpened: { ...state.topicsOpened, [topicId]: Date.now() } });
}

export function resetStudy() {
  commit(empty());
}

/* ------------------------------------------------------------------ */
/* Reading the record                                                   */
/* ------------------------------------------------------------------ */

export type QuestionStatus = "passed" | "missed" | "untried";

/** The result of the most recent attempt. */
export function questionStatus(study: Study, questionId: string): QuestionStatus {
  const last = study.attempts[questionId]?.at(-1);
  return last ? (last.passed ? "passed" : "missed") : "untried";
}

export type SectionScore = { total: number; tried: number; passed: number; percent: number; meetsPassMark: boolean };

export function sectionScore(study: Study, sectionId: SectionId): SectionScore {
  const ids = scoredQuestions.filter((q) => q.sectionId === sectionId).map((q) => q.id);
  let tried = 0;
  let passed = 0;
  for (const id of ids) {
    const status = questionStatus(study, id);
    if (status !== "untried") tried++;
    if (status === "passed") passed++;
  }
  const percent = ids.length ? Math.round((passed / ids.length) * 100) : 0;
  return { total: ids.length, tried, passed, percent, meetsPassMark: ids.length > 0 && passed / ids.length >= PASS_MARK };
}

export function overallScore(study: Study): SectionScore {
  let tried = 0;
  let passed = 0;
  for (const q of scoredQuestions) {
    const status = questionStatus(study, q.id);
    if (status !== "untried") tried++;
    if (status === "passed") passed++;
  }
  const total = scoredQuestions.length;
  return { total, tried, passed, percent: total ? Math.round((passed / total) * 100) : 0, meetsPassMark: total > 0 && passed / total >= PASS_MARK };
}

const DAY_MS = 24 * 60 * 60 * 1000;

/** A local calendar day as a whole number, so that two days are compared as days and not as elapsed hours. */
export function dayNumber(at: number): number {
  const date = new Date(at);
  return Math.round(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / DAY_MS);
}

/** Two clean answers count as "a week apart" when the second falls on the sixth calendar day after the first, or later. */
export const REASK_GAP_DAYS = 6;

/**
 * True while a question belongs on the re-ask list (improvement A7): it has been missed at some point and has
 * not yet had two clean answers at least six calendar days apart since the last miss.
 */
export function needsReask(attempts: Attempt[] | undefined): boolean {
  if (!attempts?.length) return false;
  const lastMiss = attempts.findLastIndex((attempt) => !attempt.passed);
  if (lastMiss === -1) return false;
  const clean = attempts.slice(lastMiss + 1);
  if (clean.length < 2) return true;
  return dayNumber(clean.at(-1)!.at) - dayNumber(clean[0]!.at) < REASK_GAP_DAYS;
}

/** Question ids on the re-ask list, the oldest miss first. */
export function missList(study: Study): string[] {
  return scoredQuestions
    .filter((q) => needsReask(study.attempts[q.id]))
    .map((q) => ({ id: q.id, missedAt: study.attempts[q.id]!.findLast((attempt) => !attempt.passed)!.at }))
    .sort((a, b) => a.missedAt - b.missedAt)
    .map((entry) => entry.id);
}

/** The total of a design round, out of 16. */
export const designTotal = (round: Pick<DesignRound, "scores">) => round.scores.reduce((sum, score) => sum + score, 0);

/** A story is ready when all four parts are written and its Result has a number. */
export const storyReady = (story: Story) => Boolean(story.situation.trim() && story.task.trim() && story.action.trim() && story.result.trim() && story.number.trim());

/* ------------------------------------------------------------------ */
/* The calendar                                                         */
/* ------------------------------------------------------------------ */

/**
 * Whole calendar days from a start date (yyyy-mm-dd, local) to now: 0 on the day itself, negative before it.
 * Counted in days, not in elapsed hours, so a daylight-saving change does not move a week's edge off midnight.
 */
export function daysSince(startDate: string, now = Date.now()): number | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(startDate);
  if (!match) return null;
  const start = Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  return Number.isNaN(start) ? null : dayNumber(now) - Math.round(start / DAY_MS);
}

/** Which week of the twelve today is: 1 to 12, 0 before the start date, 13 once the plan is over. Null when no start date is set. */
export function currentWeek(study: Pick<Study, "startDate">, now = Date.now()): number | null {
  if (!study.startDate) return null;
  const days = daysSince(study.startDate, now);
  if (days === null) return null;
  if (days < 0) return 0;
  return Math.min(13, Math.floor(days / 7) + 1);
}

/**
 * The plan week whose work a calendar week holds (improvement A8). With no week lost they are the same. Once a week
 * before the flex week is lost, each week after it up to the flex week does the work of the week before, and the
 * flex week is spent. A lost week from the flex week on moves nothing: weeks 10 to 12 are never borrowed from.
 */
export function planWeekFor(study: Pick<Study, "lostWeeks">, week: number): number {
  const lost = study.lostWeeks.find((entry) => entry < FLEX_WEEK);
  if (lost === undefined) return week;
  return week > lost && week <= FLEX_WEEK ? week - 1 : week;
}

/** Whether the flex week still stands free: no earlier week has been lost. */
export const flexWeekFree = (study: Pick<Study, "lostWeeks">) => !study.lostWeeks.some((entry) => entry < FLEX_WEEK);

/** The weeks a row of the plan covers: "Weeks 6-8" is [6, 8], "Week 9" is [9, 9]. */
export function weekRange(label: string): [number, number] | null {
  const match = /(\d+)(?:\s*[-–]\s*(\d+))?/.exec(label);
  if (!match) return null;
  const first = Number(match[1]);
  return [first, match[2] ? Number(match[2]) : first];
}

/** The row of the revised plan (from the critique) that covers a week. */
export function planRowForWeek(week: number) {
  return critique?.revisedPlan.find((row) => {
    const range = weekRange(row.weeks);
    return range ? week >= range[0] && week <= range[1] : false;
  });
}
