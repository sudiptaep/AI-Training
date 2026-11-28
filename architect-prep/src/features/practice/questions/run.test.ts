import { describe, expect, it } from "vitest";
import { BASELINE_IDS } from "../../../lib/study.ts";
import { STAR_POINT } from "./pointer.ts";
import {
  PATTERN_SECONDS,
  moduleList,
  patternItems,
  pointsHit,
  questionItems,
  questionNumber,
  runMinutes,
  runScore,
  sectionName,
  sectionShort,
  tallyBars,
  tallyBySection,
  tallyResults,
  type RunItem,
  type RunResult,
} from "./run.ts";

const result = (item: RunItem, passed: boolean): RunResult => ({ item, passed, missed: passed ? [] : item.points.slice(0, 1), timedOut: false });

describe("building a run", () => {
  it("turns question ids into items with a checklist and two minutes each, in the order given", () => {
    const items = questionItems(["module-04-iq04", "module-01-iq03", "no-such-question"]);
    expect(items.map((item) => item.key)).toEqual(["module-04-iq04", "module-01-iq03"]);
    expect(items[0]).toMatchObject({
      kind: "question",
      questionId: "module-04-iq04",
      sectionId: "module-04",
      prompt: "Why add BM25 if you have embeddings?",
      points: ["Exact terms, product codes, names, acronyms, rare words", "Dense models blur them", "Fuse with RRF"],
      source: "handbook",
      seconds: 120,
    });
  });

  it("uses the learner's own pointer for a behavioral question, or the STAR tick", () => {
    const [own] = questionItems(["behavioral-iq01"], { "behavioral-iq01": "The system\nMy decision\nThe number" });
    expect(own).toMatchObject({ points: ["The system", "My decision", "The number"], source: "own" });
    const [plain] = questionItems(["behavioral-iq01"]);
    expect(plain).toMatchObject({ points: [STAR_POINT], source: "standard" });
  });

  it("asks a pattern name against the two cells of its row, and never records it", () => {
    const [item] = patternItems([{ sectionId: "module-04", pattern: "Semantic cache", useWhen: "Repeated similar questions", tradeOff: "Big cost saving; stale or wrong-match risk" }]);
    expect(item).toMatchObject({
      kind: "pattern",
      sectionId: "module-04",
      prompt: "Semantic cache",
      points: ["**Use when:** Repeated similar questions", "**Trade-off:** Big cost saving; stale or wrong-match risk"],
      seconds: PATTERN_SECONDS,
    });
    expect(item!.questionId).toBeUndefined();
  });

  it("adds up the time of a run", () => {
    expect(runMinutes(questionItems(BASELINE_IDS))).toBe(66);
    expect(runMinutes([...questionItems(["module-01-iq01"], {}, 45), ...patternItems([{ sectionId: "module-01", pattern: "P", useWhen: "U", tradeOff: "T" }], 45)])).toBe(2);
  });
});

describe("names", () => {
  it("names sections short and long, and numbers a question within its section", () => {
    expect(sectionShort("module-04")).toBe("Module 4");
    expect(sectionShort("behavioral")).toBe("Behavioral");
    expect(sectionName("module-04")).toBe("Module 4: RAG architecture");
    expect(questionNumber("module-04-iq03")).toBe(3);
    expect(questionNumber("behavioral-iq09")).toBe(9);
    expect(moduleList(["module-04"])).toBe("Module 4");
    expect(moduleList(["module-04", "module-05"])).toBe("Modules 4 and 5");
    expect(moduleList(["module-04", "module-05", "module-09"])).toBe("Modules 4, 5 and 9");
    expect(moduleList(["module-04", "behavioral"])).toBe("Module 4 and Behavioral");
    expect(moduleList([])).toBe("");
  });
});

describe("scoring a run", () => {
  const items = questionItems(["module-01-iq01", "module-01-iq02", "module-01-iq03", "module-01-iq04", "module-01-iq05", "module-04-iq01", "module-04-iq02"]);
  const results = items.map((item, i) => result(item, i !== 4 && i !== 5));

  it("tallies by section in handbook order, against the 80% pass mark", () => {
    expect(tallyResults(results)).toEqual([
      { sectionId: "module-01", passed: 4, total: 5, percent: 80, meetsPassMark: true },
      { sectionId: "module-04", passed: 1, total: 2, percent: 50, meetsPassMark: false },
    ]);
    expect(tallyBySection([{ sectionId: "module-09", passed: true }, { sectionId: "module-02", passed: false }]).map((tally) => tally.sectionId)).toEqual(["module-02", "module-09"]);
  });

  it("adds a run up", () => {
    expect(runScore(results)).toEqual({ passed: 5, total: 7, percent: 71, meetsPassMark: false });
    expect(runScore([])).toEqual({ passed: 0, total: 0, percent: 0, meetsPassMark: false });
  });

  it("draws each section as a percentage bar with the pass mark at 80", () => {
    expect(tallyBars(tallyResults(results))).toEqual([
      { label: "Module 1: ML and deep learning foundations", value: 80, max: 100, mark: 80, tone: "stamp", note: "4 of 5" },
      { label: "Module 4: RAG architecture", value: 50, max: 100, mark: 80, tone: "redline", note: "1 of 2" },
    ]);
    expect(tallyBars([{ sectionId: "module-02", passed: 0, total: 9, percent: 0, meetsPassMark: false, untried: true }])[0]).toMatchObject({ tone: "guide", note: "not tried" });
  });

  it("draws a section that is only part answered as a score so far, and one counted in points with its points", () => {
    const partWay = { sectionId: "module-02" as const, passed: 3, total: 9, percent: 100, meetsPassMark: false, answered: 3 };
    // Neither green nor red: three answers of nine are not a verdict on the module.
    expect(tallyBars([partWay])[0]).toMatchObject({ value: 100, tone: "prussian", note: "3 of 3 so far" });
    expect(tallyBars([{ ...partWay, points: { hit: 7, of: 8 } }])[0]).toMatchObject({ tone: "prussian", note: "7 of 8 points so far" });
    // Answered whole: the usual green or red, with the points where they were kept.
    expect(tallyBars([{ ...partWay, answered: 9, passed: 7, percent: 83, meetsPassMark: true, points: { hit: 25, of: 30 } }])[0]).toMatchObject({ value: 83, tone: "stamp", note: "25 of 30 points" });
    expect(tallyBars([{ ...partWay, answered: 9, passed: 5, percent: 56 }])[0]).toMatchObject({ tone: "redline", note: "5 of 9" });
    // Nothing answered wins over everything else.
    expect(tallyBars([{ ...partWay, answered: 0, passed: 0, percent: 0, untried: true, points: null }])[0]).toMatchObject({ tone: "guide", note: "not tried" });
  });

  it("counts the points an answer hit: those ticked, out of the checklist's", () => {
    const item = questionItems(["module-04-iq04"])[0]!;
    expect(pointsHit({ item, missed: [] })).toEqual({ hit: 3, of: 3 });
    expect(pointsHit({ item, missed: item.points.slice(1) })).toEqual({ hit: 1, of: 3 });
    expect(pointsHit({ item, missed: item.points })).toEqual({ hit: 0, of: 3 });
  });
});
