import { describe, expect, it } from "vitest";
import type { Question } from "../../../shared/schema.ts";
import type { SectionId } from "../../../shared/sections.ts";
import {
  MAX_TOPICS_IN_DRAFT,
  buildPool,
  buildSession,
  countWord,
  createRng,
  examSeconds,
  formatClock,
  formatDuration,
  isPlayable,
  joinWords,
  missedQuestions,
  missesDraft,
  pickQuestions,
  readResult,
  resolveCount,
  scopeFromSearch,
  scopeLabel,
  scoreSession,
  shuffleOptions,
  shuffled,
  type AnswerHistory,
  type Answers,
  type SectionNamer,
  type SessionQuestion,
} from "./quizEngine.ts";

/* ---- Fixtures: a small bank shaped like content/quiz, which may not exist yet ---- */

function question(sectionId: SectionId, n: number, overrides: Partial<Question> = {}): Question {
  const id = `${sectionId}-q${String(n).padStart(2, "0")}`;
  return {
    id,
    sectionId,
    topic: `Topic ${n}`,
    type: "recall",
    difficulty: ((n % 3) + 1) as Question["difficulty"],
    stem: `Stem of ${id}?`,
    options: [`${id} option A`, `${id} option B`, `${id} option C`, `${id} option D`],
    answerIndex: n % 4,
    explanation: `Why ${id} is keyed the way it is.`,
    source: { page: 9, quote: `Quote for ${id}.` },
    ...overrides,
  };
}

const many = (sectionId: SectionId, count: number) => Array.from({ length: count }, (_, i) => question(sectionId, i + 1));

/** 6 + 4 + 2 + 1 = 13 questions over four sections, in handbook order. */
const bank: Question[] = [...many("module-01", 6), ...many("module-04", 4), ...many("module-05", 2), ...many("cheat-sheet", 1)];

const ids = (questions: readonly Question[]) => questions.map((q) => q.id);
const sectionCounts = (questions: readonly Question[]) => {
  const counts: Record<string, number> = {};
  for (const q of questions) counts[q.sectionId] = (counts[q.sectionId] ?? 0) + 1;
  return counts;
};

const names: SectionNamer = (id) => ({ full: `Full ${id}`, short: `Short ${id}` });

/* ---- Seeded randomness ---- */

describe("createRng", () => {
  it("gives the same sequence for the same seed", () => {
    const a = createRng(42);
    const b = createRng(42);
    expect(Array.from({ length: 20 }, a)).toEqual(Array.from({ length: 20 }, b));
  });

  it("gives a different sequence for a different seed", () => {
    const a = createRng(1);
    const b = createRng(2);
    expect(Array.from({ length: 5 }, a)).not.toEqual(Array.from({ length: 5 }, b));
  });

  it("stays in [0, 1)", () => {
    for (const seed of [0, 1, -7, 2 ** 32 - 1, 123456789, Number.NaN]) {
      const rng = createRng(seed);
      for (let i = 0; i < 500; i++) {
        const value = rng();
        expect(value).toBeGreaterThanOrEqual(0);
        expect(value).toBeLessThan(1);
      }
    }
  });
});

describe("shuffled", () => {
  it("keeps every item and leaves the input alone", () => {
    const input = [1, 2, 3, 4, 5, 6, 7, 8];
    const copy = input.slice();
    const out = shuffled(input, createRng(7));
    expect(input).toEqual(copy);
    expect(out.slice().sort((a, b) => a - b)).toEqual(copy);
  });

  it("handles empty and single-item lists", () => {
    expect(shuffled([], createRng(1))).toEqual([]);
    expect(shuffled(["only"], createRng(1))).toEqual(["only"]);
  });

  it("does change the order for at least some seeds", () => {
    const input = [1, 2, 3, 4, 5, 6, 7, 8];
    const changed = [1, 2, 3, 4, 5].some((seed) => shuffled(input, createRng(seed)).join() !== input.join());
    expect(changed).toBe(true);
  });
});

/* ---- Pool ---- */

describe("buildPool", () => {
  const history: AnswerHistory = {
    "module-01-q01": { lastCorrect: false },
    "module-01-q02": { lastCorrect: true },
    "module-04-q01": { lastCorrect: false },
  };

  it("returns the whole bank for everything at any difficulty", () => {
    expect(ids(buildPool(bank, { kind: "all" }, "any", history))).toEqual(ids(bank));
  });

  it("returns an empty pool for an empty bank", () => {
    expect(buildPool([], { kind: "all" }, "any")).toEqual([]);
    expect(buildPool([], { kind: "missed" }, 2, history)).toEqual([]);
  });

  it("keeps only the chosen sections", () => {
    const pool = buildPool(bank, { kind: "sections", sectionIds: ["module-04", "cheat-sheet"] }, "any", history);
    expect(sectionCounts(pool)).toEqual({ "module-04": 4, "cheat-sheet": 1 });
  });

  it("returns nothing when no section is chosen or the section has no questions", () => {
    expect(buildPool(bank, { kind: "sections", sectionIds: [] }, "any")).toEqual([]);
    expect(buildPool(bank, { kind: "sections", sectionIds: ["behavioral"] }, "any")).toEqual([]);
  });

  it("keeps only questions whose last try was wrong", () => {
    expect(ids(buildPool(bank, { kind: "missed" }, "any", history))).toEqual(["module-01-q01", "module-04-q01"]);
    expect(buildPool(bank, { kind: "missed" }, "any", {})).toEqual([]);
  });

  it("keeps only questions never tried", () => {
    const pool = buildPool(bank, { kind: "unseen" }, "any", history);
    expect(pool).toHaveLength(bank.length - 3);
    expect(ids(pool)).not.toContain("module-01-q02");
    expect(buildPool(bank, { kind: "unseen" }, "any", {})).toHaveLength(bank.length);
  });

  it("applies the difficulty filter on top of the scope", () => {
    const hard = buildPool(bank, { kind: "all" }, 3, history);
    expect(hard.length).toBeGreaterThan(0);
    expect(hard.every((q) => q.difficulty === 3)).toBe(true);

    const hardInSection = buildPool(bank, { kind: "sections", sectionIds: ["module-05"] }, 1, history);
    expect(hardInSection).toEqual([]); // module-05 has q01 (difficulty 2) and q02 (difficulty 3)

    const total = ([1, 2, 3] as const).reduce((sum, level) => sum + buildPool(bank, { kind: "all" }, level).length, 0);
    expect(total).toBe(bank.length);
  });

  it("drops repeated ids and questions without a usable key", () => {
    const broken = [
      question("module-01", 1),
      question("module-01", 1, { stem: "A second question with the same id" }),
      question("module-01", 2, { answerIndex: 9 }),
      question("module-01", 3, { options: [] }),
      question("module-01", 4),
    ];
    expect(ids(buildPool(broken, { kind: "all" }, "any"))).toEqual(["module-01-q01", "module-01-q04"]);
    expect(isPlayable(broken[2]!)).toBe(false);
    expect(isPlayable(broken[4]!)).toBe(true);
  });
});

describe("resolveCount", () => {
  it("caps a number to what is available", () => {
    expect(resolveCount(10, 13)).toBe(10);
    expect(resolveCount(20, 13)).toBe(13);
    expect(resolveCount(40, 0)).toBe(0);
  });

  it("gives everything for all", () => {
    expect(resolveCount("all", 13)).toBe(13);
    expect(resolveCount("all", 0)).toBe(0);
  });
});

/* ---- Picking ---- */

describe("pickQuestions", () => {
  it("returns nothing from an empty pool", () => {
    expect(pickQuestions([], 10, createRng(1))).toEqual([]);
  });

  it("returns nothing when asked for zero, a negative number or not a number", () => {
    expect(pickQuestions(bank, 0, createRng(1))).toEqual([]);
    expect(pickQuestions(bank, -3, createRng(1))).toEqual([]);
    expect(pickQuestions(bank, Number.NaN, createRng(1))).toEqual([]);
  });

  it("returns the whole pool, once each, when asked for more than exist", () => {
    for (const count of [14, 40, Number.POSITIVE_INFINITY]) {
      const picked = pickQuestions(bank, count, createRng(3));
      expect(picked).toHaveLength(bank.length);
      expect(ids(picked).sort()).toEqual(ids(bank).sort());
    }
  });

  it("never repeats a question", () => {
    for (let seed = 0; seed < 25; seed++) {
      const picked = pickQuestions(bank, 9, createRng(seed));
      expect(new Set(ids(picked)).size).toBe(9);
    }
  });

  it("touches every section before taking a second question from any", () => {
    for (let seed = 0; seed < 25; seed++) {
      expect(sectionCounts(pickQuestions(bank, 4, createRng(seed)))).toEqual({
        "module-01": 1,
        "module-04": 1,
        "module-05": 1,
        "cheat-sheet": 1,
      });
      const three = pickQuestions(bank, 3, createRng(seed));
      expect(new Set(three.map((q) => q.sectionId)).size).toBe(3);
    }
  });

  it("spreads a longer quiz evenly, limited only by how many a section has", () => {
    for (let seed = 0; seed < 25; seed++) {
      // Rounds: 4 (one each), then 3 (cheat-sheet is empty), then 2 of the next round.
      const counts = sectionCounts(pickQuestions(bank, 9, createRng(seed)));
      expect(counts["cheat-sheet"]).toBe(1);
      expect(counts["module-05"]).toBe(2);
      expect(counts["module-01"]! + counts["module-04"]!).toBe(6);
      expect(Math.abs(counts["module-01"]! - counts["module-04"]!)).toBeLessThanOrEqual(1);
    }
  });

  it("does not put one section back to back while another still has questions", () => {
    const even = [...many("module-01", 5), ...many("module-04", 5), ...many("module-05", 5)];
    for (let seed = 0; seed < 50; seed++) {
      const picked = pickQuestions(even, 15, createRng(seed));
      for (let i = 1; i < picked.length; i++) expect(picked[i]!.sectionId).not.toBe(picked[i - 1]!.sectionId);
    }
  });

  it("works with a single section", () => {
    const picked = pickQuestions(many("module-04", 5), 3, createRng(9));
    expect(picked).toHaveLength(3);
    expect(new Set(ids(picked)).size).toBe(3);
  });

  it("does not change the pool it is given", () => {
    const before = ids(bank);
    pickQuestions(bank, 8, createRng(5));
    expect(ids(bank)).toEqual(before);
  });
});

/* ---- Option shuffling ---- */

describe("shuffleOptions", () => {
  it("keeps exactly one correct option, and it is the keyed one", () => {
    for (let seed = 0; seed < 40; seed++) {
      const rng = createRng(seed);
      for (const q of bank) {
        const item = shuffleOptions(q, rng);
        expect(item.options).toHaveLength(4);
        expect(item.options.map((o) => o.text).sort()).toEqual(q.options.slice().sort());
        expect(item.options.filter((o) => o.sourceIndex === q.answerIndex)).toHaveLength(1);
        expect(item.correctIndex).toBeGreaterThanOrEqual(0);
        expect(item.options[item.correctIndex]!.text).toBe(q.options[q.answerIndex]);
        expect(item.options.map((o) => o.sourceIndex).sort()).toEqual([0, 1, 2, 3]);
      }
    }
  });

  it("moves the key around rather than leaving it where the bank has it", () => {
    const q = question("module-04", 1, { answerIndex: 0 });
    const positions = new Set(Array.from({ length: 60 }, (_, seed) => shuffleOptions(q, createRng(seed)).correctIndex));
    expect(positions.size).toBe(4);
  });

  it("does not change the question", () => {
    const q = question("module-04", 2);
    const before = JSON.stringify(q);
    shuffleOptions(q, createRng(11));
    expect(JSON.stringify(q)).toBe(before);
  });
});

/* ---- Sessions ---- */

describe("buildSession", () => {
  it("gives the same quiz for the same seed", () => {
    expect(buildSession(bank, 8, 2024)).toEqual(buildSession(bank, 8, 2024));
  });

  it("gives a different quiz for a different seed", () => {
    const a = JSON.stringify(buildSession(bank, 8, 1));
    const b = JSON.stringify(buildSession(bank, 8, 2));
    expect(a).not.toBe(b);
  });

  it("returns an empty session for an empty pool", () => {
    expect(buildSession([], 10, 1)).toEqual([]);
  });

  it("returns every question when asked for more than exist, each with one correct option", () => {
    const session = buildSession(bank, 40, 77);
    expect(session).toHaveLength(bank.length);
    expect(new Set(session.map((item) => item.question.id)).size).toBe(bank.length);
    for (const item of session) {
      expect(item.options[item.correctIndex]!.sourceIndex).toBe(item.question.answerIndex);
      expect(item.options.filter((o) => o.sourceIndex === item.question.answerIndex)).toHaveLength(1);
    }
  });
});

describe("examSeconds", () => {
  it("allows one minute per question", () => {
    expect(examSeconds(10)).toBe(600);
    expect(examSeconds(0)).toBe(0);
    expect(examSeconds(-2)).toBe(0);
  });
});

/* ---- Scoring ---- */

describe("scoreSession", () => {
  const session: SessionQuestion[] = buildSession(bank, 13, 5);
  const right = (item: SessionQuestion) => item.correctIndex;
  const wrong = (item: SessionQuestion) => (item.correctIndex + 1) % item.options.length;
  const answersFor = (pick: (item: SessionQuestion, index: number) => number | undefined): Answers =>
    Object.fromEntries(session.map((item, index) => [item.question.id, pick(item, index)]));

  it("scores a perfect session", () => {
    const score = scoreSession(session, answersFor(right));
    expect(score).toMatchObject({ total: 13, correct: 13, percent: 100, unanswered: 0, leftOut: 0 });
    expect(score.results.every((r) => r.correct)).toBe(true);
    expect(missedQuestions(score)).toEqual([]);
  });

  it("scores a session with every answer wrong", () => {
    const score = scoreSession(session, answersFor(wrong));
    expect(score).toMatchObject({ total: 13, correct: 0, percent: 0 });
    expect(missedQuestions(score)).toHaveLength(13);
  });

  it("scores an empty session without dividing by zero", () => {
    expect(scoreSession([], {})).toEqual({ total: 0, correct: 0, percent: 0, unanswered: 0, leftOut: 0, sections: [], results: [] });
  });

  it("leaves unanswered questions out by default", () => {
    // Answer the first five: three right, two wrong.
    const answers = answersFor((item, index) => (index >= 5 ? undefined : index < 3 ? right(item) : wrong(item)));
    const score = scoreSession(session, answers);
    expect(score).toMatchObject({ total: 5, correct: 3, percent: 60, unanswered: 0, leftOut: 8 });
    expect(score.results.map((r) => r.item.question.id)).toEqual(session.slice(0, 5).map((item) => item.question.id));
  });

  it("counts unanswered questions as missed when asked to", () => {
    const answers = answersFor((item, index) => (index >= 5 ? undefined : right(item)));
    const score = scoreSession(session, answers, { countUnanswered: true });
    expect(score).toMatchObject({ total: 13, correct: 5, percent: 38, unanswered: 8, leftOut: 0 });
    expect(score.results[12]).toMatchObject({ chosenIndex: null, correct: false });
    expect(missedQuestions(score)).toHaveLength(8);
  });

  it("treats an out-of-range choice as unanswered", () => {
    const first = session[0]!;
    const score = scoreSession([first], { [first.question.id]: 7 });
    expect(score).toMatchObject({ total: 0, leftOut: 1 });
  });

  it("breaks the score down by section, in handbook order", () => {
    const answers = answersFor((item) => (item.question.sectionId === "module-04" ? wrong(item) : right(item)));
    const score = scoreSession(session, answers);
    expect(score.sections).toEqual([
      { sectionId: "module-01", total: 6, correct: 6 },
      { sectionId: "module-04", total: 4, correct: 0 },
      { sectionId: "module-05", total: 2, correct: 2 },
      { sectionId: "cheat-sheet", total: 1, correct: 1 },
    ]);
    expect(score.sections.reduce((sum, s) => sum + s.total, 0)).toBe(score.total);
    expect(score.sections.reduce((sum, s) => sum + s.correct, 0)).toBe(score.correct);
  });

  it("keeps results in the order the questions were asked", () => {
    const score = scoreSession(session, answersFor(right));
    expect(score.results.map((r) => r.item)).toEqual(session);
  });
});

/* ---- Wording ---- */

describe("readResult", () => {
  it("reads each band differently", () => {
    const lines = [readResult(10, 10), readResult(8, 10), readResult(6, 10), readResult(4, 10), readResult(1, 10)];
    expect(new Set(lines).size).toBe(5);
  });

  it("handles a quiz with nothing answered and a quiz of one", () => {
    expect(readResult(0, 0)).toMatch(/nothing to score/);
    expect(readResult(1, 1)).toBe("You got it right.");
  });
});

describe("formatDuration and formatClock", () => {
  it("formats durations in words", () => {
    expect(formatDuration(0)).toBe("0 s");
    expect(formatDuration(45)).toBe("45 s");
    expect(formatDuration(60)).toBe("1 min");
    expect(formatDuration(372)).toBe("6 min 12 s");
    expect(formatDuration(3840)).toBe("1 h 4 min");
    expect(formatDuration(-5)).toBe("0 s");
  });

  it("formats a countdown", () => {
    expect(formatClock(522)).toBe("8:42");
    expect(formatClock(7)).toBe("0:07");
    expect(formatClock(60)).toBe("1:00");
    expect(formatClock(3725)).toBe("1:02:05");
    expect(formatClock(-1)).toBe("0:00");
  });
});

describe("countWord", () => {
  it("picks the singular for one and the plural otherwise", () => {
    expect(countWord(1, "question")).toBe("1 question");
    expect(countWord(0, "question")).toBe("0 questions");
    expect(countWord(12, "question")).toBe("12 questions");
    expect(countWord(1, "section has", "sections have")).toBe("1 section has");
    expect(countWord(3, "section has", "sections have")).toBe("3 sections have");
  });
});

describe("joinWords", () => {
  it("joins the way a sentence would", () => {
    expect(joinWords([])).toBe("");
    expect(joinWords(["a"])).toBe("a");
    expect(joinWords(["a", "b"])).toBe("a and b");
    expect(joinWords(["a", "b", "c"])).toBe("a, b and c");
  });
});

describe("scopeLabel", () => {
  it("names each scope", () => {
    expect(scopeLabel({ kind: "all" }, "any", names)).toBe("All sections");
    expect(scopeLabel({ kind: "missed" }, "any", names)).toBe("Questions I got wrong");
    expect(scopeLabel({ kind: "unseen" }, "any", names)).toBe("Questions I have not seen");
  });

  it("names chosen sections by how many there are", () => {
    expect(scopeLabel({ kind: "sections", sectionIds: ["module-04"] }, "any", names)).toBe("Full module-04");
    expect(scopeLabel({ kind: "sections", sectionIds: ["module-04", "module-05"] }, "any", names)).toBe("Short module-04 and Short module-05");
    expect(scopeLabel({ kind: "sections", sectionIds: ["module-01", "module-02", "module-03", "module-04"] }, "any", names)).toBe("4 sections");
  });

  it("adds the difficulty when one is set", () => {
    expect(scopeLabel({ kind: "all" }, 3, names)).toBe("All sections, hard questions only");
  });
});

describe("scopeFromSearch", () => {
  it("defaults to everything", () => {
    expect(scopeFromSearch("")).toEqual({ kind: "all" });
    expect(scopeFromSearch("?other=1")).toEqual({ kind: "all" });
  });

  it("reads chosen sections, in handbook order, ignoring unknown ids", () => {
    expect(scopeFromSearch("?sections=module-05,module-04")).toEqual({ kind: "sections", sectionIds: ["module-04", "module-05"] });
    expect(scopeFromSearch("?sections=module-04, nope ,module-04")).toEqual({ kind: "sections", sectionIds: ["module-04"] });
    expect(scopeFromSearch("?sections=nope")).toEqual({ kind: "all" });
    expect(scopeFromSearch("?sections=")).toEqual({ kind: "all" });
  });

  it("reads the missed and unseen modes", () => {
    expect(scopeFromSearch("?mode=missed")).toEqual({ kind: "missed" });
    expect(scopeFromSearch("?mode=unseen")).toEqual({ kind: "unseen" });
    expect(scopeFromSearch("?mode=exam")).toEqual({ kind: "all" });
  });

  it("prefers sections when both are given", () => {
    expect(scopeFromSearch("?mode=missed&sections=module-04")).toEqual({ kind: "sections", sectionIds: ["module-04"] });
  });
});

describe("missesDraft", () => {
  const session = buildSession(bank, 13, 8);

  it("lists each missed topic once, with its section", () => {
    const answers: Answers = Object.fromEntries(
      session.map((item) => [item.question.id, item.question.sectionId === "module-05" ? (item.correctIndex + 1) % 4 : item.correctIndex]),
    );
    const draft = missesDraft(scoreSession(session, answers), names);
    expect(draft).toContain("- Topic 1 (Full module-05)");
    expect(draft).toContain("- Topic 2 (Full module-05)");
    expect(draft.match(/^- /gm)).toHaveLength(2);
    expect(draft).toMatch(/^I missed quiz questions on these topics:/);
  });

  it("is empty when nothing was missed", () => {
    const answers: Answers = Object.fromEntries(session.map((item) => [item.question.id, item.correctIndex]));
    expect(missesDraft(scoreSession(session, answers), names)).toBe("");
  });

  it("asks about a single miss in the singular", () => {
    const draft = missesDraft(scoreSession(session.slice(0, 1), {}, { countUnanswered: true }), names);
    expect(draft).toMatch(/^I missed a quiz question on this topic:\n- Topic \d+ \(Full [a-z0-9-]+\)\n\nExplain it with a tight focus/);
  });

  it("lists only so many topics from a long run of misses, and says how many it left out", () => {
    // A long exam with every question missed. Each topic is different, so each would be a line of its own.
    const size = MAX_TOPICS_IN_DRAFT + 12;
    const long = buildSession(many("module-04", size), size, 3);
    const draft = missesDraft(scoreSession(long, {}, { countUnanswered: true }), names);
    expect(draft.match(/^- /gm)).toHaveLength(MAX_TOPICS_IN_DRAFT);
    expect(draft).toContain("I also missed 12 other topics. Start with the ones listed");
    // The first questions asked are the ones listed.
    expect(draft).toContain(`- ${long[0]!.question.topic} (Full module-04)\n`);
    expect(draft).not.toContain(`- ${long[size - 1]!.question.topic} (Full module-04)\n`);

    const exact = buildSession(many("module-04", MAX_TOPICS_IN_DRAFT), MAX_TOPICS_IN_DRAFT, 3);
    const whole = missesDraft(scoreSession(exact, {}, { countUnanswered: true }), names);
    expect(whole.match(/^- /gm)).toHaveLength(MAX_TOPICS_IN_DRAFT);
    expect(whole).not.toContain("I also missed");
  });
});
