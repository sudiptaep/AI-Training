/**
 * Quiz logic with no React and no storage: building the pool, picking questions, shuffling options, scoring,
 * and the small pieces of wording that depend on those results.
 * Everything random takes a seeded generator, so the same seed always produces the same quiz.
 * Nothing here reads the clock, storage or Math.random.
 */
import type { Question } from "../../../shared/schema.ts";
import { SECTION_IDS, type SectionId } from "../../../shared/sections.ts";

/* ------------------------------------------------------------------ */
/* Seeded randomness                                                    */
/* ------------------------------------------------------------------ */

/** Returns a number in [0, 1). */
export type Rng = () => number;

/** Mulberry32: tiny, fast and even enough for shuffling a question bank. */
export function createRng(seed: number): Rng {
  let state = Math.trunc(Number.isFinite(seed) ? seed : 0) >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Fisher-Yates. Returns a new array; the input is left alone. */
export function shuffled<T>(items: readonly T[], rng: Rng): T[] {
  const out = items.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const held = out[i]!;
    out[i] = out[j]!;
    out[j] = held;
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* The pool: which questions a setup allows                             */
/* ------------------------------------------------------------------ */

export type Scope =
  | { kind: "all" }
  | { kind: "sections"; sectionIds: readonly SectionId[] }
  /** Questions whose most recent attempt was wrong. */
  | { kind: "missed" }
  /** Questions never attempted. */
  | { kind: "unseen" };

export type Difficulty = Question["difficulty"];
export type DifficultyFilter = "any" | Difficulty;
export const DIFFICULTY_FILTERS: readonly DifficultyFilter[] = ["any", 1, 2, 3];
export const DIFFICULTY_NAMES: Record<Difficulty, string> = { 1: "Basic", 2: "Solid", 3: "Hard" };

/** The part of saved progress the quiz needs: per question id, whether the last try was right. */
export type AnswerHistory = Readonly<Record<string, { lastCorrect: boolean } | undefined>>;

/** A question can be asked only if it has options and its key points at one of them. */
export function isPlayable(question: Question): boolean {
  return (
    Array.isArray(question.options) &&
    question.options.length >= 2 &&
    Number.isInteger(question.answerIndex) &&
    question.answerIndex >= 0 &&
    question.answerIndex < question.options.length
  );
}

function inScope(question: Question, scope: Scope, history: AnswerHistory): boolean {
  switch (scope.kind) {
    case "all":
      return true;
    case "sections":
      return scope.sectionIds.includes(question.sectionId);
    case "missed":
      return history[question.id] !== undefined && !history[question.id]!.lastCorrect;
    case "unseen":
      return history[question.id] === undefined;
  }
}

/** Questions that match a scope and a difficulty, in bank order. Unplayable and repeated ids are dropped. */
export function buildPool(bank: readonly Question[], scope: Scope, difficulty: DifficultyFilter, history: AnswerHistory = {}): Question[] {
  const seen = new Set<string>();
  const pool: Question[] = [];
  for (const question of bank) {
    if (seen.has(question.id) || !isPlayable(question)) continue;
    if (difficulty !== "any" && question.difficulty !== difficulty) continue;
    if (!inScope(question, scope, history)) continue;
    seen.add(question.id);
    pool.push(question);
  }
  return pool;
}

export const COUNT_CHOICES = [10, 20, 40, "all"] as const;
export type CountChoice = (typeof COUNT_CHOICES)[number];

/** How many questions a choice really gives when only `available` match. */
export function resolveCount(choice: CountChoice, available: number): number {
  const have = Math.max(0, Math.floor(available));
  return choice === "all" ? have : Math.min(choice, have);
}

/* ------------------------------------------------------------------ */
/* Picking and shuffling                                                */
/* ------------------------------------------------------------------ */

/**
 * Picks `count` questions spread across sections: one from each section in turn, in a fresh random
 * section order each round. A short quiz therefore touches as many sections as it can, no section gets
 * two questions more than another while both still have some, and a section does not repeat back to back
 * while another is available. Asking for more than the pool holds returns the whole pool.
 */
export function pickQuestions(pool: readonly Question[], count: number, rng: Rng): Question[] {
  const want = Number.isNaN(count) ? 0 : Math.max(0, Math.min(Math.floor(count), pool.length));
  if (want === 0) return [];

  const bySection = new Map<SectionId, Question[]>();
  for (const question of pool) {
    const group = bySection.get(question.sectionId);
    if (group) group.push(question);
    else bySection.set(question.sectionId, [question]);
  }
  const queues = [...bySection.values()].map((group) => shuffled(group, rng));

  const picked: Question[] = [];
  while (picked.length < want) {
    const round = shuffled(
      queues.filter((queue) => queue.length > 0),
      rng,
    );
    const previous = picked[picked.length - 1]?.sectionId;
    if (round.length > 1 && round[0]![0]!.sectionId === previous) round.push(round.shift()!);
    for (const queue of round) {
      if (picked.length === want) break;
      picked.push(queue.pop()!);
    }
  }
  return picked;
}

export type SessionOption = {
  text: string;
  /** Where this option sits in the question's own `options` array. */
  sourceIndex: number;
};

/** A question as one session shows it: options in a fixed shuffled order, with the key tracked. */
export type SessionQuestion = {
  question: Question;
  options: SessionOption[];
  /** Index into `options` of the keyed answer. */
  correctIndex: number;
};

export function shuffleOptions(question: Question, rng: Rng): SessionQuestion {
  const options = shuffled(
    question.options.map((text, sourceIndex) => ({ text, sourceIndex })),
    rng,
  );
  return { question, options, correctIndex: options.findIndex((option) => option.sourceIndex === question.answerIndex) };
}

/** Picks the questions and shuffles each one's options once. The same pool, count and seed give the same quiz. */
export function buildSession(pool: readonly Question[], count: number, seed: number): SessionQuestion[] {
  const rng = createRng(seed);
  return pickQuestions(pool, count, rng).map((question) => shuffleOptions(question, rng));
}

export type QuizMode = "practice" | "exam";

/** One run of the quiz, as the session and results screens need it. */
export type QuizRun = {
  items: SessionQuestion[];
  mode: QuizMode;
  /** What is being practised, in words the learner would recognise. */
  scopeLabel: string;
};

/** How a run stopped: every question done, ended by the learner, or out of time. */
export type SessionEnd = "completed" | "ended-early" | "time-up";

/** A timed exam allows one minute per question, for the exam as a whole. */
export function examSeconds(questionCount: number): number {
  return Math.max(0, Math.floor(questionCount)) * 60;
}

/* ------------------------------------------------------------------ */
/* Scoring                                                              */
/* ------------------------------------------------------------------ */

/** The option chosen per question id, as an index into that session question's shuffled options. */
export type Answers = Readonly<Record<string, number | undefined>>;

export type QuestionResult = {
  item: SessionQuestion;
  /** Index into `item.options`, or null when the question was left unanswered. */
  chosenIndex: number | null;
  correct: boolean;
};

export type SectionScore = { sectionId: SectionId; total: number; correct: number };

export type Score = {
  /** Questions counted in this score. */
  total: number;
  correct: number;
  /** correct / total as 0-100; 0 when nothing was counted. */
  percent: number;
  /** Counted questions that had no answer (only when `countUnanswered` is set). */
  unanswered: number;
  /** Session questions left out of the score because they were never answered. */
  leftOut: number;
  /** Per section, in handbook order. */
  sections: SectionScore[];
  /** Counted questions, in the order they were asked. */
  results: QuestionResult[];
};

/**
 * Scores a session. By default only answered questions count, which is what ending a quiz early means.
 * With `countUnanswered`, unanswered questions count as missed, which is what running out of time means.
 */
export function scoreSession(items: readonly SessionQuestion[], answers: Answers, options: { countUnanswered?: boolean } = {}): Score {
  const results: QuestionResult[] = [];
  let leftOut = 0;
  for (const item of items) {
    const chosen = answers[item.question.id];
    const answered = typeof chosen === "number" && chosen >= 0 && chosen < item.options.length;
    if (!answered && !options.countUnanswered) {
      leftOut++;
      continue;
    }
    results.push({ item, chosenIndex: answered ? chosen : null, correct: answered && chosen === item.correctIndex });
  }

  const bySection = new Map<SectionId, SectionScore>();
  for (const result of results) {
    const sectionId = result.item.question.sectionId;
    const entry = bySection.get(sectionId) ?? { sectionId, total: 0, correct: 0 };
    entry.total++;
    if (result.correct) entry.correct++;
    bySection.set(sectionId, entry);
  }
  const order = (id: SectionId) => {
    const index = SECTION_IDS.indexOf(id);
    return index === -1 ? SECTION_IDS.length : index;
  };
  const sections = [...bySection.values()].sort((a, b) => order(a.sectionId) - order(b.sectionId));

  const correct = results.filter((result) => result.correct).length;
  return {
    total: results.length,
    correct,
    percent: results.length > 0 ? Math.round((correct / results.length) * 100) : 0,
    unanswered: results.filter((result) => result.chosenIndex === null).length,
    leftOut,
    sections,
    results,
  };
}

/** The questions of a scored session that were not answered correctly, in the order asked. */
export function missedQuestions(score: Score): Question[] {
  return score.results.filter((result) => !result.correct).map((result) => result.item.question);
}

/* ------------------------------------------------------------------ */
/* Wording that follows from the logic                                  */
/* ------------------------------------------------------------------ */

/** One line that reads a score in plain words. */
export function readResult(correct: number, total: number): string {
  if (total <= 0) return "You did not answer a question, so there is nothing to score.";
  const share = correct / total;
  if (correct === total) return total === 1 ? "You got it right." : "You got every question right.";
  if (share >= 0.8) return "A strong result: only a few gaps left to close.";
  if (share >= 0.6) return "A fair result: the main ideas are in place, and several details need another pass.";
  if (share >= 0.4) return "A mixed result: about half of this needs another read.";
  return "Most of this is not in place yet. Reread the sections below, then try again.";
}

/** "45 s", "6 min 12 s", "1 h 4 min". */
export function formatDuration(totalSeconds: number): string {
  const all = Math.max(0, Math.round(Number.isFinite(totalSeconds) ? totalSeconds : 0));
  const hours = Math.floor(all / 3600);
  const minutes = Math.floor((all % 3600) / 60);
  const seconds = all % 60;
  if (hours > 0) return minutes > 0 ? `${hours} h ${minutes} min` : `${hours} h`;
  if (minutes > 0) return seconds > 0 ? `${minutes} min ${seconds} s` : `${minutes} min`;
  return `${seconds} s`;
}

/** A countdown reading: "8:42", "0:07", "1:02:05". */
export function formatClock(totalSeconds: number): string {
  const all = Math.max(0, Math.ceil(Number.isFinite(totalSeconds) ? totalSeconds : 0));
  const hours = Math.floor(all / 3600);
  const minutes = Math.floor((all % 3600) / 60);
  const seconds = String(all % 60).padStart(2, "0");
  return hours > 0 ? `${hours}:${String(minutes).padStart(2, "0")}:${seconds}` : `${minutes}:${seconds}`;
}

/** "1 question", "3 questions". */
export function countWord(count: number, singular: string, plural = `${singular}s`): string {
  return `${count} ${count === 1 ? singular : plural}`;
}

/** "a", "a and b", "a, b and c". */
export function joinWords(words: readonly string[]): string {
  if (words.length <= 1) return words[0] ?? "";
  return `${words.slice(0, -1).join(", ")} and ${words[words.length - 1]}`;
}

export type SectionNamer = (id: SectionId) => { full: string; short: string };

/** A label for what a setup practises, e.g. "All sections" or "Module 4 — RAG architecture, hard questions only". */
export function scopeLabel(scope: Scope, difficulty: DifficultyFilter, name: SectionNamer): string {
  let base: string;
  switch (scope.kind) {
    case "all":
      base = "All sections";
      break;
    case "missed":
      base = "Questions I got wrong";
      break;
    case "unseen":
      base = "Questions I have not seen";
      break;
    case "sections": {
      const ids = scope.sectionIds;
      if (ids.length === 0) base = "No sections";
      else if (ids.length === 1) base = name(ids[0]!).full;
      else if (ids.length <= 3) base = joinWords(ids.map((id) => name(id).short));
      else base = `${ids.length} sections`;
      break;
    }
  }
  return difficulty === "any" ? base : `${base}, ${DIFFICULTY_NAMES[difficulty].toLowerCase()} questions only`;
}

/**
 * Reads the quiz address: ?sections=module-04,module-05 chooses sections; ?mode=missed and ?mode=unseen
 * choose those scopes. Unknown values are ignored, and section ids come back in handbook order.
 */
export function scopeFromSearch(search: string): Scope {
  const params = new URLSearchParams(search);
  const requested = new Set(
    (params.get("sections") ?? "")
      .split(",")
      .map((id) => id.trim())
      .filter(Boolean),
  );
  const sectionIds = SECTION_IDS.filter((id) => requested.has(id));
  if (sectionIds.length > 0) return { kind: "sections", sectionIds };
  const mode = params.get("mode");
  if (mode === "missed" || mode === "unseen") return { kind: mode };
  return { kind: "all" };
}

/**
 * The most topics one message to Claude lists. A long exam can miss a hundred or more: that many cannot be
 * explained with any focus in one answer, and the list would run past the length a message may have.
 */
export const MAX_TOPICS_IN_DRAFT = 30;

/** A first message for Claude that lists what was missed, one line per topic, in the order asked. */
export function missesDraft(score: Score, name: SectionNamer): string {
  const lines: string[] = [];
  for (const result of score.results) {
    if (result.correct) continue;
    const line = `- ${result.item.question.topic} (${name(result.item.question.sectionId).full})`;
    if (!lines.includes(line)) lines.push(line);
  }
  if (lines.length === 0) return "";
  const listed = lines.slice(0, MAX_TOPICS_IN_DRAFT);
  const more = lines.length - listed.length;
  const subject = lines.length === 1 ? "a quiz question on this topic" : "quiz questions on these topics";
  const ask =
    lines.length === 1
      ? "Explain it with a tight focus: the idea I most likely got wrong, and how to keep it straight in an interview."
      : more > 0
        ? `I also missed ${countWord(more, "other topic")}. Start with the ones listed: for each, the idea I most likely got wrong, and how to keep it straight in an interview.`
        : "Explain each one with a tight focus: the idea I most likely got wrong, and how to keep it straight in an interview.";
  return [`I missed ${subject}:`, ...listed, "", ask].join("\n");
}
