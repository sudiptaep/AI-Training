import { beforeEach, describe, expect, it } from "vitest";
import { BASELINE_IDS, getStudy, resetStudy, restore, scoredQuestions, type Attempt, type Study } from "../../../lib/study.ts";
import { tallyBars } from "./run.ts";
import {
  baselineComparison,
  baselineComplete,
  baselineGroups,
  baselineLeft,
  baselineRules,
  baselineScore,
  baselineStep,
  baselineTallies,
  boardRows,
  hasPoints,
  lowestSection,
  moduleSections,
  modulesAtPassMark,
  passCount,
  practiceIds,
  scoredSections,
  sectionTallies,
  studiedSections,
} from "./scores.ts";

const DAY = 24 * 60 * 60 * 1000;
const T0 = Date.UTC(2026, 10, 2, 9);

const idsOf = (sectionId: string) => scoredQuestions.filter((q) => q.sectionId === sectionId).map((q) => q.id);
const pass = (day = 0): Attempt => ({ at: T0 + day * DAY, passed: true });
const miss = (day = 0): Attempt => ({ at: T0 + day * DAY, passed: false });

let empty: Study;
beforeEach(() => {
  resetStudy();
  empty = getStudy();
});
const withAttempts = (attempts: Record<string, Attempt[]>): Study => ({ ...empty, attempts });

describe("the scoreboard", () => {
  it("has a row for the ten modules and the behavioral round, and a cell for each of the 87 questions", () => {
    const rows = boardRows(empty);
    expect(rows.map((row) => row.section.id)).toEqual([...moduleSections.map((section) => section.id), "behavioral"]);
    expect(rows.length).toBe(scoredSections.length);
    expect(rows.flatMap((row) => row.cells).length).toBe(scoredQuestions.length);
    expect(rows.every((row) => row.cells.every((cell) => cell.status === "untried" && !cell.onReaskList))).toBe(true);
    expect(rows[0]!.cells.map((cell) => cell.number)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
  });

  it("marks a cell by its latest attempt, and flags the re-ask list", () => {
    const [first, second, third] = idsOf("module-04");
    const rows = boardRows(withAttempts({ [first!]: [miss(0), pass(1)], [second!]: [pass(0), miss(1)], [third!]: [pass(0)] }));
    const cells = rows.find((row) => row.section.id === "module-04")!.cells;
    expect(cells.slice(0, 4).map((cell) => [cell.status, cell.onReaskList, cell.attempts.length])).toEqual([
      ["passed", true, 2],
      ["missed", true, 2],
      ["passed", false, 1],
      ["untried", false, 0],
    ]);
  });

  it("knows which behavioral questions still need a pointer written", () => {
    const needing = (study: Study) =>
      boardRows(study)
        .flatMap((row) => row.cells)
        .filter((cell) => cell.needsPointer)
        .map((cell) => cell.id);
    expect(needing(empty)).toEqual(["behavioral-iq01", "behavioral-iq02", "behavioral-iq03", "behavioral-iq04", "behavioral-iq05", "behavioral-iq06", "behavioral-iq08"]);
    expect(needing({ ...empty, customPointers: { "behavioral-iq02": "One\nTwo\nThree", "behavioral-iq03": "  " } })).not.toContain("behavioral-iq02");
    expect(needing({ ...empty, customPointers: { "behavioral-iq03": "  " } })).toContain("behavioral-iq03");
  });

  it("counts the modules at the pass mark", () => {
    expect(modulesAtPassMark(empty)).toEqual({ met: 0, total: 10 });
    const ten = idsOf("module-10");
    const study = withAttempts(Object.fromEntries(ten.slice(0, 4).map((id) => [id, [pass()]])));
    expect(modulesAtPassMark(study)).toEqual({ met: 1, total: 10 });
  });

  it("calls out the lowest section among those tried and still under the mark", () => {
    expect(lowestSection(empty)).toBeNull();
    const four = idsOf("module-04");
    const seven = idsOf("module-07");
    const ten = idsOf("module-10");
    const study = withAttempts({
      // Module 4: 3 of 10. Module 7: 1 of 8. Module 10: 4 of 5, at the mark.
      ...Object.fromEntries(four.slice(0, 3).map((id) => [id, [pass()]])),
      [seven[0]!]: [pass()],
      [seven[1]!]: [miss()],
      ...Object.fromEntries(ten.slice(0, 4).map((id) => [id, [pass()]])),
    });
    expect(lowestSection(study)?.section.id).toBe("module-07");
    expect(lowestSection(study)?.score.percent).toBe(13);
    expect(lowestSection(withAttempts(Object.fromEntries(ten.map((id) => [id, [pass()]]))))).toBeNull();
  });

  it("does not call a module the lowest when it is known only from its two baseline questions", () => {
    // A cold baseline: both questions of every later module missed, and 12 of the 17 in Modules 1 and 2 passed.
    const results = Object.fromEntries(BASELINE_IDS.map((id, i) => [id, i < 12]));
    const cold: Study = { ...withAttempts(Object.fromEntries(BASELINE_IDS.map((id, i) => [id, [i < 12 ? pass() : miss()]]))), baseline: { at: T0, results } };
    // With no start date, only Modules 1 and 2 are studied: the baseline asks them whole.
    expect(studiedSections(cold).map((section) => section.id)).toEqual(["module-01", "module-02"]);
    expect(lowestSection(cold)?.section.id).toBe("module-02");

    // Week 2 of the plan: the same. Module 3 and later are at 0% from the baseline, and are not named.
    const now = new Date(2026, 10, 9, 9).getTime();
    const weekTwo: Study = { ...cold, startDate: "2026-11-02" };
    expect(lowestSection(weekTwo, now)?.section.id).toBe("module-02");
    // Week 4: Modules 3 and 4 are behind, so they are ranked now.
    expect(lowestSection(weekTwo, now + 14 * DAY)?.section.id).toBe("module-03");

    // The behavioral round is not a module: it is ranked as soon as one of its questions has an answer.
    const behavioral = scoredQuestions.find((q) => q.sectionId === "behavioral")!.id;
    expect(studiedSections(withAttempts({ [behavioral]: [miss()] })).map((section) => section.id)).toEqual(["behavioral"]);
  });

  it("practises a section's misses first, then what is not tried, and everything once all are passed", () => {
    const ten = idsOf("module-10");
    expect(practiceIds(empty, "module-10")).toEqual(ten);
    expect(practiceIds(withAttempts({ [ten[0]!]: [pass()], [ten[3]!]: [miss()] }), "module-10")).toEqual([ten[3], ten[1], ten[2], ten[4]]);
    expect(practiceIds(withAttempts(Object.fromEntries(ten.map((id) => [id, [pass()]]))), "module-10")).toEqual(ten);
  });

  it("tallies every section for the bars, and says which are untried", () => {
    const ten = idsOf("module-10");
    const tallies = sectionTallies(withAttempts({ [ten[0]!]: [pass()] }));
    expect(tallies.length).toBe(11);
    expect(tallies.find((tally) => tally.sectionId === "module-10")).toEqual({ sectionId: "module-10", passed: 1, total: 5, percent: 20, meetsPassMark: false, untried: false });
    expect(tallies.find((tally) => tally.sectionId === "module-01")).toMatchObject({ passed: 0, untried: true });
  });

  it("works out how many passes reach the mark", () => {
    expect([5, 7, 8, 9, 10, 15].map(passCount)).toEqual([4, 6, 7, 8, 8, 12]);
  });
});

describe("the cold baseline", () => {
  const run = (passed: (id: string, i: number) => boolean, ids = BASELINE_IDS) => ({ at: T0, results: Object.fromEntries(ids.map((id, i) => [id, passed(id, i)])) });

  it("is 33 questions: all of Modules 1 and 2, then the first and last of each later module", () => {
    expect(BASELINE_IDS.length).toBe(33);
    expect(baselineGroups.map((group) => group.ids.length)).toEqual([8, 9, 2, 2, 2, 2, 2, 2, 2, 2]);
    expect(baselineGroups[3]!.ids).toEqual(["module-04-iq01", "module-04-iq10"]);
  });

  it("knows what is left of a run", () => {
    expect(baselineLeft(null)).toEqual(BASELINE_IDS);
    expect(baselineComplete(null)).toBe(false);
    const partial = run(() => true, BASELINE_IDS.slice(0, 20));
    expect(baselineLeft(partial)).toEqual(BASELINE_IDS.slice(20));
    expect(baselineComplete(partial)).toBe(false);
    expect(baselineComplete(run(() => false))).toBe(true);
  });

  it("says what to do next: start, finish, repeat, finish the repeat", () => {
    const full = run(() => true);
    const partial = run(() => true, BASELINE_IDS.slice(0, 20));
    expect(baselineStep(null, null)).toEqual({ slot: "baseline", fresh: true, held: false, ids: BASELINE_IDS, kind: "start" });
    expect(baselineStep(partial, null)).toEqual({ slot: "baseline", fresh: false, held: false, ids: BASELINE_IDS.slice(20), kind: "finish" });
    expect(baselineStep(full, null)).toEqual({ slot: "baselineRepeat", fresh: true, held: false, ids: BASELINE_IDS, kind: "repeat" });
    expect(baselineStep(full, partial)).toEqual({ slot: "baselineRepeat", fresh: false, held: false, ids: BASELINE_IDS.slice(20), kind: "finish-repeat" });
    // A repeat taken again is the one sitting that is held back until it is whole: it would replace a finished repeat.
    expect(baselineStep(full, full)).toEqual({ slot: "baselineRepeat", fresh: true, held: true, ids: BASELINE_IDS, kind: "repeat-again" });
  });

  it("scores a run per module and overall, and tells a module not reached from one that scored nothing", () => {
    const partial = run((_, i) => i % 2 === 0, BASELINE_IDS.slice(0, 19));
    expect(baselineScore(partial)).toEqual({ passed: 10, answered: 19, total: 33, percent: 30, meetsPassMark: false, points: null });
    const tallies = baselineTallies(partial);
    expect(tallies.slice(0, 4)).toEqual([
      { sectionId: "module-01", passed: 4, total: 8, percent: 50, meetsPassMark: false, answered: 8, untried: false, points: null },
      { sectionId: "module-02", passed: 5, total: 9, percent: 56, meetsPassMark: false, answered: 9, untried: false, points: null },
      { sectionId: "module-03", passed: 1, total: 2, percent: 50, meetsPassMark: false, answered: 2, untried: false, points: null },
      // Not asked yet: untried, which the bars draw as "not tried" and not as a red 0%.
      { sectionId: "module-04", passed: 0, total: 2, percent: 0, meetsPassMark: false, answered: 0, untried: true, points: null },
    ]);
    expect(tallies.slice(3).every((tally) => tally.untried)).toBe(true);
    expect(tallyBars(tallies).slice(2, 5)).toEqual([
      expect.objectContaining({ value: 50, tone: "redline", note: "1 of 2" }),
      { label: "Module 4: RAG architecture", value: 0, max: 100, mark: 80, tone: "guide", note: "not tried" },
      expect.objectContaining({ value: 0, tone: "guide", note: "not tried" }),
    ]);

    // A module left half way is scored on what was answered so far, and is not yet at the mark however that reads.
    const half = run(() => true, BASELINE_IDS.slice(0, 11));
    expect(baselineTallies(half)[1]).toMatchObject({ sectionId: "module-02", passed: 3, answered: 3, total: 9, percent: 100, meetsPassMark: false, untried: false });
    expect(tallyBars(baselineTallies(half))[1]).toMatchObject({ value: 100, tone: "prussian", note: "3 of 3 so far" });
  });

  it("scores a run saved with its points in pointer points, so a module of two questions is not only 0, 50 or 100", () => {
    // Every answer hit two of its three points, except in Module 3 (five of six) and Module 4 (all six).
    // And the very first answer, in Module 1, hit none.
    const points = Object.fromEntries(BASELINE_IDS.map((id, i) => [id, i === 0 ? { hit: 0, of: 3 } : id === "module-03-iq01" || id.startsWith("module-04") ? { hit: 3, of: 3 } : { hit: 2, of: 3 }]));
    const cold = { ...run((id) => id === "module-03-iq01" || id.startsWith("module-04")), points };
    expect(hasPoints(cold)).toBe(true);

    const tallies = baselineTallies(cold);
    // Module 3: one question passed of two, and five points hit of six: 83%, at the mark.
    expect(tallies[2]).toEqual({ sectionId: "module-03", passed: 1, total: 2, percent: 83, meetsPassMark: true, answered: 2, untried: false, points: { hit: 5, of: 6 } });
    expect(tallies[3]).toMatchObject({ percent: 100, meetsPassMark: true, points: { hit: 6, of: 6 } });
    // Module 5: no question passed, yet four points of six: 67%, where questions alone would read 0%.
    expect(tallies[4]).toMatchObject({ passed: 0, percent: 67, meetsPassMark: false, points: { hit: 4, of: 6 } });
    // Module 1: its first answer hit nothing, the other seven two of three: 14 of 24.
    expect(tallies[0]).toMatchObject({ percent: 58, points: { hit: 14, of: 24 } });
    expect(tallyBars(tallies)[2]).toMatchObject({ value: 83, tone: "stamp", note: "5 of 6 points" });

    // The same run asked in questions reads as before.
    expect(baselineTallies(cold, "questions")[2]).toMatchObject({ percent: 50, meetsPassMark: false, points: null });

    // The whole run in points, beside its questions passed.
    expect(baselineScore(cold)).toMatchObject({ passed: 3, percent: 9, points: { hit: 14 + 18 + 5 + 6 + 6 * 4, of: 99, percent: 68 } });

    // The rules follow the module percentages: Modules 3 and 4 can be skimmed, and the two lowest are named by points.
    expect(baselineRules(cold)).toEqual({
      foundations: { passed: 32, total: 51, percent: 63, met: false, unit: "points" },
      skim: ["module-03", "module-04"],
      lowest: ["module-01", "module-02"],
    });
  });

  it("falls back to questions passed where an answer was saved without its points", () => {
    const full = run((_, i) => i < 20);
    expect(hasPoints(full)).toBe(false);
    // Only Module 3 has points for both of its answers; Module 4 has them for one.
    const mixed = { ...full, points: { "module-03-iq01": { hit: 1, of: 4 }, [baselineGroups[2]!.ids[1]!]: { hit: 4, of: 4 }, "module-04-iq01": { hit: 1, of: 3 } } };
    expect(hasPoints(mixed)).toBe(false);
    const tallies = baselineTallies(mixed);
    expect(tallies[2]).toMatchObject({ percent: 63, points: { hit: 5, of: 8 } });
    expect(tallies[3]).toMatchObject({ passed: 1, percent: 50, points: null });
    expect(baselineScore(mixed).points).toBeNull();
    expect(baselineRules(mixed).foundations).toEqual({ passed: 17, total: 17, percent: 100, met: true, unit: "questions" });
    // A broken entry is not counted as points.
    expect(baselineTallies({ ...full, points: { "module-03-iq01": { hit: 1, of: 0 }, [baselineGroups[2]!.ids[1]!]: { hit: 4, of: 4 } } })[2]!.points).toBeNull();
  });

  it("keeps the points of a saved run when the record is read back", () => {
    const saved = { at: T0, results: { "module-03-iq01": false }, points: { "module-03-iq01": { hit: 2, of: 3 } } };
    const restored = restore({ version: 1, baseline: saved, baselineRepeat: { at: T0, results: { "module-03-iq01": true } } });
    expect(restored.baseline).toEqual(saved);
    // A run saved before points were kept comes back without any.
    expect(restored.baselineRepeat).toEqual({ at: T0, results: { "module-03-iq01": true } });
    expect("points" in restored.baselineRepeat!).toBe(false);
  });

  it("applies the two rules: restudy only the misses, and skim what you know to feed your two lowest modules", () => {
    // 14 of the 17 in Modules 1-2; Modules 4 and 5 both right; Module 3 one right; the rest missed.
    const strong = run((id, i) => (i < 17 ? i < 14 : id.startsWith("module-04") || id.startsWith("module-05") || id === "module-03-iq01"));
    expect(baselineRules(strong)).toEqual({
      foundations: { passed: 14, total: 17, percent: 82, met: true, unit: "questions" },
      skim: ["module-04", "module-05"],
      lowest: ["module-06", "module-07"],
    });

    const weak = run((id, i) => (i < 17 ? i < 13 : id.startsWith("module-04")));
    expect(baselineRules(weak).foundations).toEqual({ passed: 13, total: 17, percent: 76, met: false, unit: "questions" });
    expect(baselineRules(weak).lowest).toEqual(["module-03", "module-05"]);

    expect(baselineRules(run(() => true))).toMatchObject({ foundations: { met: true }, skim: moduleSections.slice(2).map((section) => section.id), lowest: [] });
  });

  it("sets the cold run and its repeat side by side", () => {
    const cold = run((_, i) => i < 4);
    const repeat = run((_, i) => i < 17);
    const { by, rows } = baselineComparison(cold, repeat);
    expect(by).toBe("questions");
    expect(rows.length).toBe(10);
    expect(rows[0]).toEqual({ sectionId: "module-01", cold: 50, repeat: 100, change: 50 });
    expect(rows[1]).toEqual({ sectionId: "module-02", cold: 0, repeat: 100, change: 100 });
    expect(rows[2]).toEqual({ sectionId: "module-03", cold: 0, repeat: 0, change: 0 });
  });

  it("compares the two runs in the same unit: in points only when both were saved with them", () => {
    const all = (hit: number) => Object.fromEntries(BASELINE_IDS.map((id) => [id, { hit, of: 4 }]));
    const cold = { ...run(() => false), points: all(1) };
    const repeat = { ...run(() => false), points: all(3) };
    expect(baselineComparison(cold, repeat)).toMatchObject({ by: "points", rows: expect.arrayContaining([{ sectionId: "module-05", cold: 25, repeat: 75, change: 50 }]) });
    // A cold run from before points were kept: both sides are counted in questions, never one in each.
    expect(baselineComparison(run(() => false), repeat)).toMatchObject({ by: "questions", rows: expect.arrayContaining([{ sectionId: "module-05", cold: 0, repeat: 0, change: 0 }]) });
  });
});
