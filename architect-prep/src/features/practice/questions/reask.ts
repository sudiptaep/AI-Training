/**
 * The weekly re-ask (improvement A7): 25 minutes on old material at the start of one session a week.
 *
 *   the five oldest misses on the scoreboard
 *   five questions picked at random from the modules already studied
 *   five pattern names from those modules' tables: say when to use it and one trade-off
 *
 * "Already studied" is the shared `finishedModules`: the cold baseline answers two questions of every module, and
 * that alone must not bring a module into the re-ask before the plan has reached it.
 *
 * The random picks are seeded, so the set stays the same all week. In weeks 10 to 12 the critique raises the
 * set to 15 questions and brings Modules 1 and 2 back every time.
 */
import { interviewQuestions, type SectionId } from "../../../lib/content.ts";
import { REASK_FIRST_WEEK, finishedModules, reaskWeeks } from "../../../lib/practice.ts";
import { REASK_GAP_DAYS, currentWeek, dayNumber, missList, needsReask, type Attempt, type Study } from "../../../lib/study.ts";
import { ANSWER_SECONDS } from "../../../lib/timer.ts";
import { PATTERN_SECONDS, RAPID_SECONDS, getQuestion, patternItems, questionItems, type PatternPick, type RunItem, type RunResult } from "./run.ts";
import { moduleSections } from "./scores.ts";

export const MISS_COUNT = 5;
export const RANDOM_COUNT = 5;
export const PATTERN_COUNT = 5;
/** Weeks 10 to 12: fifteen questions in all, so the random ones make up whatever the misses leave. */
export const LATE_QUESTION_COUNT = 15;
/** In those weeks, this many questions from each of Modules 1 and 2 are always in the set. */
export const FOUNDATION_EACH = 2;
/** Rapid-fire is offered from this week of the plan. */
export const RAPID_FROM_WEEK = 8;
/** The last week of the plan, and so of the re-ask. */
export const REASK_LAST_WEEK = 12;

export const GROUPS = { misses: "Oldest misses", random: "Random questions", patterns: "Pattern names" } as const;

export type ReaskSet = {
  /** The oldest misses on the re-ask list that are due, oldest first. */
  misses: string[];
  random: string[];
  patterns: PatternPick[];
  /** The modules the set draws from: the ones already studied. */
  modules: SectionId[];
  /** Misses on the list that wait for their module: it has not been studied yet, so they are not asked. */
  held: string[];
};

/* ---------------- A seed for the week ---------------- */

/** The ISO calendar week a moment falls in, e.g. "2026-W48". Weeks start on Monday. */
export function weekKey(now: number): string {
  const date = new Date(now);
  const day = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  // Week 1 is the week with the year's first Thursday, so move to this week's Thursday and count from 1 January.
  day.setUTCDate(day.getUTCDate() + 4 - (day.getUTCDay() || 7));
  const yearStart = Date.UTC(day.getUTCFullYear(), 0, 1);
  const week = Math.ceil(((day.getTime() - yearStart) / 86_400_000 + 1) / 7);
  return `${day.getUTCFullYear()}-W${String(week).padStart(2, "0")}`;
}

/** A number from text, the same every time: FNV-1a, then one round of mixing so near-equal texts land far apart. */
export function hash(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  return h >>> 0;
}

/**
 * Items in a random order fixed by the seed. Each item is ranked on its own, so the order of the others does
 * not change when one is added or taken away: the week's picks hold still while the record changes.
 */
export function seededOrder<T>(items: T[], seed: string, key: (item: T) => string): T[] {
  return items
    .map((item) => ({ item, rank: hash(`${seed}|${key(item)}`), key: key(item) }))
    .sort((a, b) => a.rank - b.rank || a.key.localeCompare(b.key))
    .map((entry) => entry.item);
}

/* ---------------- The set ---------------- */

/** True in weeks 10 to 12 of the plan, and after it. */
export const isLateWeek = (week: number | null) => week !== null && week >= 10;

const MODULE_IDS = new Set<string>(moduleSections.map((section) => section.id));

/**
 * This week's set. Everything in it comes from modules already studied: the random questions, the pattern names
 * and the misses too. A miss in a module the plan has not reached (a cold-baseline miss, say) stays on the list
 * and waits in `held`. Questions outside the modules, such as the behavioral round, are never held.
 */
export function buildReaskSet(study: Study, options: { seed: string; now?: number }): ReaskSet {
  const { seed, now = Date.now() } = options;
  const late = isLateWeek(currentWeek(study, now));

  const finished = new Set<string>(finishedModules(study, now));
  const foundations = late ? moduleSections.slice(0, 2).map((section) => section.id) : [];
  const pool = moduleSections.filter((section) => finished.has(section.id) || foundations.includes(section.id));
  const studied = new Set<string>(pool.map((section) => section.id));

  const due: string[] = [];
  const held: string[] = [];
  for (const id of missList(study)) {
    const sectionId = getQuestion(id)?.sectionId;
    (sectionId && MODULE_IDS.has(sectionId) && !studied.has(sectionId) ? held : due).push(id);
  }
  const misses = due.slice(0, MISS_COUNT);

  const taken = new Set(misses);
  const random: string[] = [];
  const take = (ids: string[], count: number) => {
    for (const id of seededOrder(ids, seed, (value) => value)) {
      if (count <= 0) break;
      if (taken.has(id)) continue;
      taken.add(id);
      random.push(id);
      count--;
    }
  };
  const idsOf = (sectionId: SectionId) => interviewQuestions(pool.find((section) => section.id === sectionId)!).map((item) => item.id);

  for (const sectionId of foundations) take(idsOf(sectionId), FOUNDATION_EACH);
  // In the late weeks the set is fifteen questions whatever the miss list holds: a short list is made up with random ones.
  const wanted = late ? LATE_QUESTION_COUNT - misses.length : RANDOM_COUNT;
  take(
    pool.flatMap((section) => interviewQuestions(section).map((item) => item.id)),
    wanted - random.length,
  );

  const rows: PatternPick[] = pool.flatMap((section) =>
    section.blocks.flatMap((block) => (block.type === "patterns" ? block.rows.map((row) => ({ sectionId: section.id, pattern: row.pattern, useWhen: row.useWhen, tradeOff: row.tradeOff })) : [])),
  );
  const patterns = seededOrder(rows, seed, (row) => `${row.sectionId}/${row.pattern}`).slice(0, PATTERN_COUNT);

  return { misses, random: seededOrder(random, seed, (value) => value), patterns, modules: pool.map((section) => section.id), held };
}

export const reaskSize = (set: ReaskSet) => set.misses.length + set.random.length + set.patterns.length;

/**
 * The set as a run. Misses keep the full two minutes. With rapid-fire on, the rest of the session (the random
 * questions and the pattern names) goes at 45 seconds an answer.
 */
export function reaskItems(set: ReaskSet, customPointers: Record<string, string>, rapid: boolean): RunItem[] {
  return [
    ...questionItems(set.misses, customPointers, ANSWER_SECONDS, GROUPS.misses),
    ...questionItems(set.random, customPointers, rapid ? RAPID_SECONDS : ANSWER_SECONDS, GROUPS.random),
    ...patternItems(set.patterns, rapid ? RAPID_SECONDS : PATTERN_SECONDS, GROUPS.patterns),
  ];
}

/** What a finished (or ended) session comes to for the record: every answer counts, the pattern names too. */
export const sessionCount = (results: RunResult[]): { asked: number; clean: number } => ({ asked: results.length, clean: results.filter((result) => result.passed).length });

/* ---------------- Coming off the list ---------------- */

const DAY_MS = 24 * 60 * 60 * 1000;

/** The first moment of a local calendar day, given as the store's whole day number. */
function startOfDay(day: number): number {
  const date = new Date(day * DAY_MS);
  return new Date(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()).getTime();
}

export type ReaskProgress = {
  /** Clean answers since the last miss that count towards the two: 0, 1 or 2. */
  clean: 0 | 1 | 2;
  /**
   * When one clean answer is in: the first moment a second one takes the question off the list. The store counts in
   * calendar days, so this is the local midnight that starts the sixth day after the first clean answer.
   */
  secondCountsFrom: number | null;
};

/** How far a question on the re-ask list is from leaving it: two clean answers at least a week apart. */
export function reaskProgress(attempts: Attempt[] | undefined): ReaskProgress {
  if (!attempts?.length || !needsReask(attempts)) return { clean: attempts?.length ? 2 : 0, secondCountsFrom: null };
  const lastMiss = attempts.findLastIndex((attempt) => !attempt.passed);
  const clean = attempts.slice(lastMiss + 1);
  if (clean.length === 0) return { clean: 0, secondCountsFrom: null };
  return { clean: 1, secondCountsFrom: startOfDay(dayNumber(clean[0]!.at) + REASK_GAP_DAYS) };
}

/* ---------------- Week by week ---------------- */

export type WeekCell = {
  week: number;
  /** A session was run that week ("kept"), the week went by without one ("missed"), it is this week and not run yet ("due"), or it is still to come. */
  state: "kept" | "missed" | "due" | "ahead";
  /** The week's last re-ask: how many were asked and how many came out clean. Null when none was run. */
  last: { asked: number; clean: number } | null;
  /** The week-11 repeat of the baseline stood in for that week's re-ask. */
  standIn: boolean;
  /** A catalog check was run that week. */
  catalog: boolean;
};

export type WeekRecord = {
  /** Weeks 2 to 12, in order. */
  cells: WeekCell[];
  /** The weeks so far in which a re-ask was due, and how many of them had one: the shared `reaskWeeks`. */
  due: number;
  kept: number;
  /** Sessions run while no start date was set, which no week can show. */
  undated: number;
};

/** The weekly re-ask as a record of weeks 2 to 12: which had a session, which went by without one, which are to come. */
export function weekRecord(study: Study, now = Date.now()): WeekRecord {
  const week = currentWeek(study, now);
  const { due, kept } = reaskWeeks(study, now);
  const cells: WeekCell[] = [];
  for (let w = REASK_FIRST_WEEK; w <= REASK_LAST_WEEK; w++) {
    const reached = week !== null && w <= week;
    const sessions = reached ? study.reasks.filter((session) => session.week === w) : [];
    const last = sessions.findLast((session) => session.kind === "re-ask") ?? null;
    const standIn = reached && w === 11 && Boolean(study.baselineRepeat);
    const state = last || standIn ? "kept" : !reached ? "ahead" : w === week ? "due" : "missed";
    cells.push({ week: w, state, last: last ? { asked: last.asked, clean: last.clean } : null, standIn, catalog: sessions.some((session) => session.kind === "catalog") });
  }
  return { cells, due, kept, undated: study.reasks.filter((session) => session.week === null).length };
}
