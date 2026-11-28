import { beforeEach, describe, expect, it } from "vitest";
import { reaskWeeks } from "../../../lib/practice.ts";
import { BASELINE_IDS, getStudy, needsReask, resetStudy, scoredQuestions, type Attempt, type ReaskSession, type Study } from "../../../lib/study.ts";
import { GROUPS, LATE_QUESTION_COUNT, buildReaskSet, hash, isLateWeek, reaskItems, reaskProgress, reaskSize, seededOrder, sessionCount, weekKey, weekRecord } from "./reask.ts";
import { patternItems, questionItems, runMinutes, type RunResult } from "./run.ts";

const DAY = 24 * 60 * 60 * 1000;
/** Monday 2 November 2026, nine in the morning. */
const T0 = new Date(2026, 10, 2, 9).getTime();

const idsOf = (sectionId: string) => scoredQuestions.filter((q) => q.sectionId === sectionId).map((q) => q.id);
const sectionOf = (id: string) => scoredQuestions.find((q) => q.id === id)!.sectionId;
const pass = (day = 0): Attempt => ({ at: T0 + day * DAY, passed: true });
const miss = (day = 0): Attempt => ({ at: T0 + day * DAY, passed: false });
const iso = (time: number) => {
  const date = new Date(time);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
};
/** A start date that makes T0 the first day of the given plan week. */
const startFor = (week: number) => iso(T0 - (week - 1) * 7 * DAY);

let empty: Study;
beforeEach(() => {
  resetStudy();
  empty = getStudy();
});
const withAttempts = (attempts: Record<string, Attempt[]>, more: Partial<Study> = {}): Study => ({ ...empty, attempts, ...more });

/** Modules 3 and 4 studied (each has an answer outside the baseline's two questions), with seven misses of different ages in Module 4. */
function busyStudy(more: Partial<Study> = {}): Study {
  const three = idsOf("module-03");
  const four = idsOf("module-04");
  return withAttempts(
    {
      [three[1]!]: [pass(0)],
      ...Object.fromEntries(four.slice(0, 7).map((id, i) => [id, [miss(10 - i)]])),
    },
    more,
  );
}

/** A cold baseline, finished, with every one of its 33 questions missed: the worst case for what it drags into the re-ask. */
function baselineOnly(more: Partial<Study> = {}): Study {
  return withAttempts(Object.fromEntries(BASELINE_IDS.map((id, i) => [id, [{ at: T0 + i * 60_000, passed: false }]])), {
    baseline: { at: T0, results: Object.fromEntries(BASELINE_IDS.map((id) => [id, false])) },
    ...more,
  });
}

describe("the seed", () => {
  it("names the calendar week, Monday to Sunday", () => {
    expect(weekKey(new Date(2026, 10, 23, 8).getTime())).toBe("2026-W48");
    expect(weekKey(new Date(2026, 10, 29, 23).getTime())).toBe("2026-W48");
    expect(weekKey(new Date(2026, 10, 30, 0).getTime())).toBe("2026-W49");
    // 1 January 2027 is a Friday, so it still belongs to the last week of 2026.
    expect(weekKey(new Date(2027, 0, 1, 12).getTime())).toBe("2026-W53");
    expect(weekKey(new Date(2027, 0, 4, 12).getTime())).toBe("2027-W01");
  });

  it("orders the same way for the same seed, and differently for another", () => {
    const items = Array.from({ length: 30 }, (_, i) => `item-${i}`);
    const a = seededOrder(items, "2026-W48:0", (item) => item);
    expect(seededOrder([...items].reverse(), "2026-W48:0", (item) => item)).toEqual(a);
    expect(seededOrder(items, "2026-W48:1", (item) => item)).not.toEqual(a);
    expect([...a].sort()).toEqual([...items].sort());
    expect(hash("a")).toBe(hash("a"));
    expect(hash("a")).not.toBe(hash("b"));
  });

  it("keeps the others in order when one item goes", () => {
    const items = Array.from({ length: 12 }, (_, i) => `item-${i}`);
    const all = seededOrder(items, "seed", (item) => item);
    const without = seededOrder(
      items.filter((item) => item !== all[0]),
      "seed",
      (item) => item,
    );
    expect(without).toEqual(all.slice(1));
  });
});

describe("buildReaskSet", () => {
  it("is empty while nothing has been studied", () => {
    const set = buildReaskSet(empty, { seed: "2026-W48:0", now: T0 });
    expect(set).toEqual({ misses: [], random: [], patterns: [], modules: [], held: [] });
    expect(reaskSize(set)).toBe(0);
  });

  it("takes the five oldest misses, five random questions and five pattern names from the modules studied", () => {
    const study = busyStudy();
    const four = idsOf("module-04");

    const set = buildReaskSet(study, { seed: "2026-W48:0", now: T0 });
    // The seventh question was missed first (day 4), then the sixth (day 5), and so on.
    expect(set.misses).toEqual([four[6], four[5], four[4], four[3], four[2]]);
    expect(set.random.length).toBe(5);
    expect(new Set([...set.misses, ...set.random]).size).toBe(10);
    expect(set.random.every((id) => ["module-03", "module-04"].includes(sectionOf(id)))).toBe(true);
    expect(set.patterns.length).toBe(5);
    expect(set.patterns.every((row) => ["module-03", "module-04"].includes(row.sectionId) && row.useWhen && row.tradeOff)).toBe(true);
    expect(new Set(set.patterns.map((row) => `${row.sectionId}/${row.pattern}`)).size).toBe(5);
    expect(set.modules).toEqual(["module-03", "module-04"]);
    expect(set.held).toEqual([]);
    expect(reaskSize(set)).toBe(15);
  });

  it("does not take the cold baseline for study: in week 2 it draws on Modules 1 and 2 only, and later misses wait", () => {
    // The baseline answers two questions of every module. In week 2 the plan has finished Modules 1 and 2 and nothing else.
    for (const study of [baselineOnly({ startDate: startFor(2) }), baselineOnly()]) {
      for (const seed of ["2026-W45:0", "2026-W45:1", "2026-W45:2"]) {
        const set = buildReaskSet(study, { seed, now: T0 });
        expect(set.modules).toEqual(["module-01", "module-02"]);
        expect(set.random.length).toBe(5);
        expect(set.random.every((id) => ["module-01", "module-02"].includes(sectionOf(id)))).toBe(true);
        expect(set.patterns.every((row) => ["module-01", "module-02"].includes(row.sectionId))).toBe(true);
        // The five oldest misses are the first five of the baseline, all in Module 1.
        expect(set.misses).toEqual(BASELINE_IDS.slice(0, 5));
        // The 16 misses in Modules 3 to 10 stay on the list and wait for their module.
        expect(set.held).toEqual(BASELINE_IDS.slice(17));
      }
    }
  });

  it("lets a waiting miss in as soon as the plan has finished its module, and never holds a behavioral question", () => {
    // Week 4: Modules 1 to 4 are behind. The misses of Modules 3 and 4 are due; those of Modules 5 to 10 still wait.
    const study = baselineOnly({ startDate: startFor(4) });
    const set = buildReaskSet(study, { seed: "s", now: T0 });
    expect(set.modules).toEqual(["module-01", "module-02", "module-03", "module-04"]);
    expect(set.held).toEqual(BASELINE_IDS.slice(21));

    // An old miss in a module not yet studied does not shut a newer one out of the five.
    const five = idsOf("module-05");
    const two = idsOf("module-02");
    const behavioral = idsOf("behavioral");
    const mixed = withAttempts({ [five[0]!]: [miss(0)], [two[0]!]: [miss(1)], [behavioral[0]!]: [miss(2)] }, { startDate: startFor(2) });
    const next = buildReaskSet(mixed, { seed: "s", now: T0 + 3 * DAY });
    expect(next.misses).toEqual([two[0], behavioral[0]]);
    expect(next.held).toEqual([five[0]]);
  });

  it("gives the same set all week and another one for another draw", () => {
    const study = busyStudy();
    const a = buildReaskSet(study, { seed: "2026-W48:0", now: T0 });
    expect(buildReaskSet(study, { seed: "2026-W48:0", now: T0 })).toEqual(a);
    const b = buildReaskSet(study, { seed: "2026-W48:1", now: T0 });
    expect(b.misses).toEqual(a.misses);
    expect([b.random, b.patterns]).not.toEqual([a.random, a.patterns]);
  });

  it("has no misses to give when every answer was clean, and still draws the random picks", () => {
    const set = buildReaskSet(withAttempts({ [idsOf("module-05")[1]!]: [pass()] }), { seed: "s", now: T0 });
    expect(set.misses).toEqual([]);
    expect(set.random.length).toBe(5);
    expect(set.random.every((id) => sectionOf(id) === "module-05")).toBe(true);
    expect(set.patterns.every((row) => row.sectionId === "module-05")).toBe(true);
  });

  it("raises the set to 15 questions in weeks 10 to 12, with Modules 1 and 2 every time", () => {
    expect([null, 0, 9, 10, 12, 13].map(isLateWeek)).toEqual([false, false, false, true, true, true]);
    const study = busyStudy({ startDate: startFor(10) });
    for (const seed of ["2027-W02:0", "2027-W02:1", "2027-W03:0"]) {
      const set = buildReaskSet(study, { seed, now: T0 });
      expect(set.misses.length).toBe(5);
      expect(set.misses.length + set.random.length).toBe(LATE_QUESTION_COUNT);
      expect(set.random.filter((id) => sectionOf(id) === "module-01").length).toBeGreaterThanOrEqual(2);
      expect(set.random.filter((id) => sectionOf(id) === "module-02").length).toBeGreaterThanOrEqual(2);
      expect(new Set(set.random).size).toBe(10);
      expect(set.modules.length).toBe(10);
      expect(set.patterns.length).toBe(5);
    }
  });

  it("makes the fifteen up with random questions when the miss list is short or empty", () => {
    for (const week of [10, 11, 12]) {
      // No miss at all: fifteen random questions, not ten.
      const none = buildReaskSet({ ...empty, startDate: startFor(week) }, { seed: `w${week}`, now: T0 });
      expect(none.misses).toEqual([]);
      expect(none.random.length).toBe(LATE_QUESTION_COUNT);
      expect(new Set(none.random).size).toBe(LATE_QUESTION_COUNT);

      // Two misses: thirteen random questions.
      const four = idsOf("module-04");
      const two = buildReaskSet(withAttempts({ [four[0]!]: [miss(-3)], [four[1]!]: [miss(-2)] }, { startDate: startFor(week) }), { seed: `w${week}`, now: T0 });
      expect(two.misses.length).toBe(2);
      expect(two.random.length).toBe(13);
      expect(two.random.some((id) => two.misses.includes(id))).toBe(false);
    }
    // Before week 10 the set is not padded: five random questions whatever the miss list holds.
    expect(buildReaskSet({ ...empty, startDate: startFor(9) }, { seed: "w9", now: T0 }).random.length).toBe(5);
  });
});

describe("reaskItems", () => {
  it("runs misses, then random questions, then pattern names: 25 minutes", () => {
    const set = buildReaskSet(busyStudy(), { seed: "2026-W48:0", now: T0 });
    const items = reaskItems(set, {}, false);
    expect(items.map((item) => item.group)).toEqual([...Array(5).fill(GROUPS.misses), ...Array(5).fill(GROUPS.random), ...Array(5).fill(GROUPS.patterns)]);
    expect(items.map((item) => item.kind)).toEqual([...Array(10).fill("question"), ...Array(5).fill("pattern")]);
    expect(items.map((item) => item.seconds)).toEqual([...Array(10).fill(120), ...Array(5).fill(60)]);
    expect(runMinutes(items)).toBe(25);
    expect(new Set(items.map((item) => item.key)).size).toBe(15);
  });

  it("goes rapid-fire after the misses: 45 seconds an answer", () => {
    const set = buildReaskSet(busyStudy(), { seed: "2026-W48:0", now: T0 });
    expect(reaskItems(set, {}, true).map((item) => item.seconds)).toEqual([...Array(5).fill(120), ...Array(10).fill(45)]);
  });

  it("counts a session for the record with its pattern names", () => {
    const question = questionItems([idsOf("module-04")[0]!])[0]!;
    const pattern = patternItems([{ sectionId: "module-04", pattern: "Semantic cache", useWhen: "Repeats", tradeOff: "Stale answers" }])[0]!;
    const result = (item: RunResult["item"], passed: boolean): RunResult => ({ item, passed, missed: [], timedOut: false });
    expect(sessionCount([result(question, false), result(pattern, true), result(pattern, true)])).toEqual({ asked: 3, clean: 2 });
    expect(sessionCount([])).toEqual({ asked: 0, clean: 0 });
  });
});

describe("reaskProgress", () => {
  it("counts the clean answers since the last miss, and says when a second one counts", () => {
    // The first clean answer is on Wednesday 4 November. The sixth calendar day after it is Tuesday 10 November.
    const from = new Date(2026, 10, 10).getTime();
    expect(reaskProgress([miss(0)])).toEqual({ clean: 0, secondCountsFrom: null });
    expect(reaskProgress([pass(0), miss(1)])).toEqual({ clean: 0, secondCountsFrom: null });
    expect(reaskProgress([miss(0), pass(2)])).toEqual({ clean: 1, secondCountsFrom: from });
    // A second clean answer the next day is too soon: still one counted, from the first.
    expect(reaskProgress([miss(0), pass(2), pass(3)])).toEqual({ clean: 1, secondCountsFrom: from });
    expect(reaskProgress([miss(0), pass(2), pass(9)])).toEqual({ clean: 2, secondCountsFrom: null });
  });

  it("names a moment that is true for the whole of its day: the store's own rule agrees on both sides of it", () => {
    // A first clean answer late in the evening, and one early in the morning: the date is the same either way.
    for (const hour of [0, 9, 23]) {
      const first: Attempt = { at: new Date(2026, 10, 30, hour, 30).getTime(), passed: true };
      const from = reaskProgress([miss(0), first]).secondCountsFrom!;
      expect(new Date(from)).toEqual(new Date(2026, 11, 6, 0, 0, 0, 0));
      // From the first moment of that day a second clean answer takes the question off the list; a moment before, it does not.
      expect(needsReask([miss(0), first, { at: from, passed: true }])).toBe(false);
      expect(needsReask([miss(0), first, { at: from + 23 * 60 * 60 * 1000, passed: true }])).toBe(false);
      expect(needsReask([miss(0), first, { at: from - 1, passed: true }])).toBe(true);
    }
  });
});

describe("weekRecord", () => {
  const session = (week: number | null, kind: ReaskSession["kind"] = "re-ask", clean = 12): ReaskSession => ({ at: T0, week, asked: 15, clean, kind });
  const states = (study: Study, now = T0) => weekRecord(study, now).cells.map((cell) => cell.state);

  it("is weeks 2 to 12, all still to come until a start date is set", () => {
    const record = weekRecord({ ...empty, reasks: [session(null), session(null, "catalog")] }, T0);
    expect(record.cells.map((cell) => cell.week)).toEqual([2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
    expect(record.cells.every((cell) => cell.state === "ahead" && cell.last === null && !cell.catalog)).toBe(true);
    expect(record).toMatchObject({ due: 0, kept: 0, undated: 2 });
  });

  it("marks each week run, not run, this week or to come, and agrees with the shared count of weeks kept", () => {
    // Week 6 today. Re-asks were run in weeks 2, 3 and 5; week 4 went by without one.
    const study: Study = { ...empty, startDate: startFor(6), reasks: [session(2, "re-ask", 9), session(3), session(3, "re-ask", 14), session(5)] };
    expect(states(study)).toEqual(["kept", "kept", "missed", "kept", "due", "ahead", "ahead", "ahead", "ahead", "ahead", "ahead"]);
    const record = weekRecord(study, T0);
    expect(record.cells[0]!.last).toEqual({ asked: 15, clean: 9 });
    // The week's last session is the one shown.
    expect(record.cells[1]!.last).toEqual({ asked: 15, clean: 14 });
    expect({ due: record.due, kept: record.kept }).toEqual({ due: 5, kept: 3 });
    expect(record.cells.filter((cell) => cell.state === "kept").length).toBe(reaskWeeks(study, T0).kept);

    // Once this week's is run, the week is kept.
    expect(states({ ...study, reasks: [...study.reasks, session(6)] })[4]).toBe("kept");
  });

  it("takes the week-11 repeat of the baseline for that week's re-ask, and badges a catalog check on its week", () => {
    const study: Study = {
      ...empty,
      startDate: startFor(12),
      baselineRepeat: { at: T0 - 5 * DAY, results: {} },
      reasks: [session(10), session(10, "catalog", 17), session(11, "catalog", 19)],
    };
    const record = weekRecord(study, T0);
    const [ten, eleven, twelve] = record.cells.slice(8);
    expect(ten).toMatchObject({ week: 10, state: "kept", standIn: false, catalog: true });
    // A catalog check alone is not that week's re-ask; the baseline repeat is.
    expect(eleven).toMatchObject({ week: 11, state: "kept", last: null, standIn: true, catalog: true });
    expect(twelve).toMatchObject({ week: 12, state: "due", catalog: false });
    expect(record.cells.filter((cell) => cell.state === "kept").length).toBe(reaskWeeks(study, T0).kept);
    // Without the repeat, week 11 went by without a re-ask.
    expect(weekRecord({ ...study, baselineRepeat: null }, T0).cells[9]).toMatchObject({ state: "missed", standIn: false });
  });
});
