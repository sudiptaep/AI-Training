/**
 * The model behind a guided question run: what is asked, in what order, against which checklist, and how a
 * finished run adds up. Pure, so it is tested without a browser. QuestionRun.tsx draws it.
 */
import { getSection, interviewQuestions, sections, type SectionId } from "../../../lib/content.ts";
import { PASS_MARK, scoredQuestions, type PointsHit } from "../../../lib/study.ts";
import { ANSWER_SECONDS } from "../../../lib/timer.ts";
import type { BarRow } from "../../../ui/index.ts";
import { pointsFor, type PointerSource } from "./pointer.ts";

/** A pattern name gets a minute: say when to use it and one trade-off. */
export const PATTERN_SECONDS = 60;
/** The rapid-fire pace of the weekly re-ask from week 8 (improvement A7). */
export const RAPID_SECONDS = 45;

/** One row of a module's pattern table, with the module it comes from. */
export type PatternPick = { sectionId: SectionId; pattern: string; useWhen: string; tradeOff: string };

export type RunItem = {
  /** Unique within a run. */
  key: string;
  kind: "question" | "pattern";
  /** For a question: the id its attempts are recorded under. A pattern name is never recorded. */
  questionId?: string;
  sectionId: SectionId;
  /** What is asked: the interview question, or the pattern's name. */
  prompt: string;
  /** The checklist the answer is marked against. */
  points: string[];
  /** Where the checklist comes from. A catalog name has no row of its own in the handbook, so its checklist is what the learner said. */
  source: PointerSource | "pattern" | "catalog";
  /** Seconds on the clock. */
  seconds: number;
  /** The part of a session it belongs to, e.g. "Oldest misses". */
  group?: string;
  /** Where it comes from, when that is not a module's question or pattern table, e.g. "Catalog, retrieval". */
  where?: string;
  /** A line shown under the checklist once it is open, e.g. the catalog's one-line rule. */
  note?: string;
};

export type RunResult = {
  item: RunItem;
  /** Every point ticked, and the clock had not run out. */
  passed: boolean;
  /** The points that were not ticked. */
  missed: string[];
  timedOut: boolean;
};

/** How many points of its checklist an answer hit. A point counts as hit when it was ticked, whatever the clock said. */
export const pointsHit = (result: Pick<RunResult, "item" | "missed">): PointsHit => ({ hit: Math.max(0, result.item.points.length - result.missed.length), of: result.item.points.length });

/* ---------------- Names ---------------- */

const question = new Map(scoredQuestions.map((q) => [q.id, q]));
const numberInSection = new Map(sections.flatMap((section) => interviewQuestions(section).map((item, i) => [item.id, i + 1] as const)));

export const getQuestion = (id: string) => question.get(id);

/** Where a question sits in its section's list, from 1. */
export const questionNumber = (id: string) => numberInSection.get(id) ?? 0;

/** "Module 4", or the first word of a section that is not a module ("Behavioral"). */
export function sectionShort(id: SectionId): string {
  const section = getSection(id);
  if (!section) return id;
  return section.kind === "module" && section.number ? `Module ${section.number}` : (section.title.split(" ")[0] ?? section.title);
}

/** "Module 4: RAG architecture". */
export function sectionName(id: SectionId): string {
  const section = getSection(id);
  if (!section) return id;
  return section.kind === "module" && section.number ? `Module ${section.number}: ${section.title}` : section.title;
}

/** "Module 4", "Modules 4 and 5", "Modules 4, 5 and 9". Sections that are not modules are named in full. */
export function moduleList(ids: SectionId[]): string {
  const numbers = ids.flatMap((id) => getSection(id)?.number ?? []);
  const others = ids.filter((id) => !getSection(id)?.number).map(sectionShort);
  const joined = (parts: (string | number)[]) => (parts.length <= 1 ? parts.join("") : `${parts.slice(0, -1).join(", ")} and ${parts.at(-1)}`);
  const modules = numbers.length === 0 ? [] : [`${numbers.length === 1 ? "Module" : "Modules"} ${joined(numbers)}`];
  return joined([...modules, ...others]);
}

/* ---------------- Building a run ---------------- */

/** Run items for question ids, in the order given. Unknown ids are left out. */
export function questionItems(ids: string[], customPointers: Record<string, string> = {}, seconds: number = ANSWER_SECONDS, group?: string): RunItem[] {
  return ids.flatMap((id) => {
    const q = question.get(id);
    if (!q) return [];
    const { points, source } = pointsFor(q, customPointers);
    return [{ key: id, kind: "question" as const, questionId: id, sectionId: q.sectionId, prompt: q.question, points, source, seconds, ...(group ? { group } : {}) }];
  });
}

/** Run items for pattern names: the learner says when to use it and one trade-off, then checks the handbook's row. */
export function patternItems(picks: PatternPick[], seconds: number = PATTERN_SECONDS, group?: string): RunItem[] {
  return picks.map((pick, i) => ({
    key: `pattern-${i}-${pick.sectionId}-${pick.pattern}`,
    kind: "pattern" as const,
    sectionId: pick.sectionId,
    prompt: pick.pattern,
    points: [`**Use when:** ${pick.useWhen}`, `**Trade-off:** ${pick.tradeOff}`],
    source: "pattern" as const,
    seconds,
    ...(group ? { group } : {}),
  }));
}

/** Minutes a run takes when every answer uses its whole clock. */
export const runMinutes = (items: RunItem[]) => Math.round(items.reduce((sum, item) => sum + item.seconds, 0) / 60);

/* ---------------- Scoring a run ---------------- */

export type SectionTally = {
  sectionId: SectionId;
  passed: number;
  total: number;
  /** passed / total, 0 to 100. */
  percent: number;
  meetsPassMark: boolean;
};

export const percentOf = (passed: number, total: number) => (total > 0 ? Math.round((passed / total) * 100) : 0);
export const meetsPassMark = (passed: number, total: number) => total > 0 && passed / total >= PASS_MARK;

/** Passed and asked per section, in handbook order. Sections nothing was asked from are left out. */
export function tallyBySection(entries: { sectionId: SectionId; passed: boolean }[]): SectionTally[] {
  return sections.flatMap((section) => {
    const mine = entries.filter((entry) => entry.sectionId === section.id);
    if (mine.length === 0) return [];
    const passed = mine.filter((entry) => entry.passed).length;
    return [{ sectionId: section.id, passed, total: mine.length, percent: percentOf(passed, mine.length), meetsPassMark: meetsPassMark(passed, mine.length) }];
  });
}

export const tallyResults = (results: RunResult[]) => tallyBySection(results.map((result) => ({ sectionId: result.item.sectionId, passed: result.passed })));

/** What a run adds up to. */
export function runScore(results: RunResult[]): { passed: number; total: number; percent: number; meetsPassMark: boolean } {
  const passed = results.filter((result) => result.passed).length;
  return { passed, total: results.length, percent: percentOf(passed, results.length), meetsPassMark: meetsPassMark(passed, results.length) };
}

const PASS_PERCENT = PASS_MARK * 100;

/** What a bar may also carry: nothing tried yet, only part of it answered so far, or a score counted in pointer points. */
export type TallyExtras = { untried?: boolean; answered?: number; points?: PointsHit | null };

/**
 * Tallies as rows for the kit's Bars: a percentage bar for each section with the pass mark drawn at 80.
 * Green at the mark, red below it, neutral where nothing has been tried yet (pass `untried`) and while a section
 * is only part answered (pass `answered`): a score is not a verdict until every question has an answer.
 */
export function tallyBars(tallies: (SectionTally & TallyExtras)[]): BarRow[] {
  return tallies.map((tally) => {
    const partWay = tally.answered !== undefined && tally.answered > 0 && tally.answered < tally.total;
    const count = tally.points ? `${tally.points.hit} of ${tally.points.of} points` : `${tally.passed} of ${partWay ? tally.answered : tally.total}`;
    return {
      label: sectionName(tally.sectionId),
      value: tally.percent,
      max: 100,
      mark: PASS_PERCENT,
      tone: tally.untried ? "guide" : partWay ? "prussian" : tally.meetsPassMark ? "stamp" : "redline",
      note: tally.untried ? "not tried" : partWay ? `${count} so far` : count,
    };
  });
}
