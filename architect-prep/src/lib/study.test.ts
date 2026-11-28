// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import {
  addHours,
  currentWeek,
  daysSince,
  flexWeekFree,
  getStudy,
  logHours,
  needsReask,
  planWeekFor,
  recordAttempt,
  recordBaseline,
  recordReask,
  resetStudy,
  restore,
  setStartDate,
  setWeekLost,
  type Study,
} from "./study.ts";

const KEY = "architect-prep:study:v1";
const at = (year: number, month: number, day: number, hour = 12, minute = 0) => new Date(year, month - 1, day, hour, minute).getTime();
const iso = (time: number) => {
  const date = new Date(time);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
};

beforeEach(() => {
  localStorage.clear();
  resetStudy();
});

describe("the plan week", () => {
  const study = { startDate: "2026-11-27" };

  it("is 0 before the start date and 1 from the first minute of it", () => {
    expect(currentWeek(study, at(2026, 11, 26, 23, 59))).toBe(0);
    expect(currentWeek(study, at(2026, 11, 27, 0, 0))).toBe(1);
  });

  it("turns over at local midnight, seven calendar days on", () => {
    expect(currentWeek(study, at(2026, 12, 3, 23, 59))).toBe(1);
    expect(currentWeek(study, at(2026, 12, 4, 0, 0))).toBe(2);
    expect(currentWeek(study, at(2027, 2, 18, 23, 59))).toBe(12);
    expect(currentWeek(study, at(2027, 2, 19, 0, 0))).toBe(13);
  });

  it("counts calendar days, not elapsed hours", () => {
    // 23 hours after the start is still day 0; 1 hour into the next calendar day is day 1.
    expect(daysSince("2026-11-27", at(2026, 11, 27, 23, 0))).toBe(0);
    expect(daysSince("2026-11-27", at(2026, 11, 28, 1, 0))).toBe(1);
    expect(daysSince("2026-11-27", at(2026, 11, 20))).toBe(-7);
  });

  it("is null for no start date or one it cannot read", () => {
    expect(currentWeek({ startDate: null })).toBeNull();
    expect(currentWeek({ startDate: "next Monday" })).toBeNull();
  });
});

describe("a lost week", () => {
  it("moves each later week up to the flex week back by one", () => {
    const study = { lostWeeks: [4] };
    expect([3, 4, 5, 8, 9, 10, 12].map((week) => planWeekFor(study, week))).toEqual([3, 4, 4, 7, 8, 10, 12]);
    expect(flexWeekFree(study)).toBe(false);
  });

  it("moves nothing when the week lost is the flex week or later", () => {
    const study = { lostWeeks: [10] };
    expect([8, 9, 10, 11].map((week) => planWeekFor(study, week))).toEqual([8, 9, 10, 11]);
    expect(flexWeekFree(study)).toBe(true);
  });

  it("is kept in order, once each, and can be unmarked", () => {
    setWeekLost(6, true);
    setWeekLost(3, true);
    setWeekLost(6, true);
    setWeekLost(13, true);
    expect(getStudy().lostWeeks).toEqual([3, 6]);
    setWeekLost(3, false);
    expect(getStudy().lostWeeks).toEqual([6]);
  });
});

describe("the re-ask rule", () => {
  const miss = { at: at(2026, 11, 28), passed: false };

  it("counts two clean answers as a week apart by calendar day, whatever the time of day", () => {
    // Monday evening, then the following Sunday before that hour: 6 calendar days, though under 144 hours.
    const clean = [miss, { at: at(2026, 11, 30, 21, 0), passed: true }, { at: at(2026, 12, 6, 19, 0), passed: true }];
    expect(needsReask(clean)).toBe(false);
  });

  it("keeps the question on the list when the second clean answer comes a day too soon", () => {
    const early = [miss, { at: at(2026, 11, 30, 9, 0), passed: true }, { at: at(2026, 12, 5, 23, 0), passed: true }];
    expect(needsReask(early)).toBe(true);
  });

  it("stamps a session with the plan week it was run in", () => {
    setStartDate(iso(Date.now() - 15 * 24 * 60 * 60 * 1000));
    recordReask({ asked: 15, clean: 11, kind: "re-ask" });
    expect(getStudy().reasks).toMatchObject([{ week: 3, asked: 15, clean: 11, kind: "re-ask" }]);
  });
});

describe("hours", () => {
  it("are kept to the half hour, never below zero, for weeks 1 to 12 only", () => {
    logHours(3, "aloud", 2.26);
    expect(getStudy().hoursLog["3"]).toEqual({ build: 0, aloud: 2.5 });
    addHours(3, "aloud", -5);
    addHours(3, "build", 0.5);
    expect(getStudy().hoursLog["3"]).toEqual({ build: 0.5, aloud: 0 });
    logHours(13, "build", 4);
    expect(getStudy().hoursLog["13"]).toBeUndefined();
  });
});

describe("a saved record", () => {
  it("is rebuilt whole from a partial or oddly shaped save", () => {
    const odd = { version: 1, mocks: {}, builds: { rag: { hours: 2 } }, stories: [{ id: "story-2", number: "40%" }], drills: "none" } as unknown as Partial<Study>;
    const study = restore(odd);
    expect(study.mocks).toHaveLength(3);
    expect(study.builds.rag).toEqual({ hours: 2, done: [], note: "" });
    expect(study.builds.threat).toEqual({ hours: 0, done: [], note: "" });
    expect(study.stories[1]).toMatchObject({ id: "story-2", number: "40%", situation: "", rehearsals: [] });
    expect(study.drills).toEqual([]);
    expect(study.codeReview.comments).toHaveLength(5);
    expect(study.lostWeeks).toEqual([]);
  });

  it("is taken up from another tab even when no page is showing it", () => {
    // The other tab took the baseline. Nothing in this tab is subscribed to the record.
    const other = { ...getStudy(), baseline: { at: 1, results: { "module-01-iq01": true } } };
    localStorage.setItem(KEY, JSON.stringify(other));
    window.dispatchEvent(new StorageEvent("storage", { key: KEY }));

    recordAttempt("module-02-iq01", false);

    const saved = JSON.parse(localStorage.getItem(KEY)!) as Study;
    expect(saved.baseline?.results).toEqual({ "module-01-iq01": true });
    expect(saved.attempts["module-02-iq01"]).toHaveLength(1);
  });

  it("keeps a copy of a record it cannot read before the next save replaces it", () => {
    localStorage.setItem(KEY, "{not json");
    window.dispatchEvent(new StorageEvent("storage", { key: KEY }));
    expect(getStudy().attempts).toEqual({});

    recordBaseline({ "module-01-iq01": true });

    expect(localStorage.getItem(`${KEY}:unreadable`)).toBe("{not json");
    expect(JSON.parse(localStorage.getItem(KEY)!).baseline.results).toEqual({ "module-01-iq01": true });
  });
});
