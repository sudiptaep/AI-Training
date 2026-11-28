import { describe, expect, it } from "vitest";
import { BUILDS, type BuildId, type BuildRecord, type Study } from "../../../lib/study.ts";
import {
  SCOPE,
  SHORT_NAME,
  TOTAL_CAP,
  aloudReading,
  aloudShort,
  atFinishLine,
  buildState,
  buildTotals,
  capReached,
  hoursBar,
  hoursLabel,
  hoursReading,
  hoursScale,
  hoursWords,
  linesDone,
  loggingWeek,
  stepHours,
  toggleLine,
  weekReading,
  weekRows,
} from "./buildModel.ts";

const rag = BUILDS.find((build) => build.id === "rag")!;
const threat = BUILDS.find((build) => build.id === "threat")!;
const record = (patch: Partial<BuildRecord> = {}): BuildRecord => ({ hours: 0, done: [], note: "", ...patch });
const allLines = (id: BuildId) => BUILDS.find((build) => build.id === id)!.finish.map((line) => line.id);
const builds = (patch: Partial<Study["builds"]> = {}): Study["builds"] => ({ rag: record(), agent: record(), ops: record(), threat: record(), ...patch });

describe("the four builds", () => {
  it("have caps of 8, 6, 5 and 2 hours: 21 in all", () => {
    expect(BUILDS.map((build) => [build.id, build.capHours])).toEqual([
      ["rag", 8],
      ["agent", 6],
      ["ops", 5],
      ["threat", 2],
    ]);
    expect(TOTAL_CAP).toBe(21);
  });

  it("each have a short name and a line on how to keep them small", () => {
    for (const build of BUILDS) {
      expect(SHORT_NAME[build.id].length).toBeGreaterThan(0);
      expect(SCOPE[build.id].length).toBeGreaterThan(0);
    }
  });
});

describe("hours", () => {
  it("moves by half an hour and never goes below zero", () => {
    expect(stepHours(0, 0.5)).toBe(0.5);
    expect(stepHours(7.5, 0.5)).toBe(8);
    expect(stepHours(0.5, -0.5)).toBe(0);
    expect(stepHours(0, -0.5)).toBe(0);
    // A saved value that is off the half hour is put back on it.
    expect(stepHours(1.2, 0.5)).toBe(1.5);
    expect(stepHours(99, 0.5)).toBe(99);
  });

  it("writes hours without a needless decimal", () => {
    expect([0, 3, 3.5, 12.5].map(hoursLabel)).toEqual(["0", "3", "3.5", "12.5"]);
  });

  it("places the cap four fifths of the way along the bar and shows time past it", () => {
    expect(hoursBar(8, 0)).toEqual({ cap: 0.8, within: 0, over: 0 });
    expect(hoursBar(8, 4)).toEqual({ cap: 0.8, within: 0.4, over: 0 });
    expect(hoursBar(8, 8)).toEqual({ cap: 0.8, within: 0.8, over: 0 });
    const over = hoursBar(8, 9);
    expect(over.within).toBe(0.8);
    expect(over.over).toBeCloseTo(0.1);
    // Far past the cap, the bar is full and no wider.
    expect(hoursBar(8, 30).over).toBeCloseTo(0.2);
  });

  it("reads hours against the cap in words", () => {
    expect(hoursReading(rag, record({ hours: 3.5 }))).toBe("3.5 of 8 hours");
    expect(hoursReading(rag, record({ hours: 8 }))).toBe("8 of 8 hours");
    expect(hoursReading(rag, record({ hours: 9.5 }))).toBe("9.5 of 8 hours, 1.5 over the cap");
  });
});

describe("the finish line", () => {
  it("ticks and unticks a line", () => {
    expect(toggleLine([], "naive")).toEqual(["naive"]);
    expect(toggleLine(["naive", "hybrid"], "naive")).toEqual(["hybrid"]);
  });

  it("counts only lines the build has", () => {
    expect(linesDone(rag, record({ done: ["naive", "gone", "note"] }))).toBe(2);
    expect(atFinishLine(rag, record({ done: ["naive", "hybrid", "numbers"] }))).toBe(false);
    expect(atFinishLine(rag, record({ done: allLines("rag") }))).toBe(true);
    expect(atFinishLine(threat, record({ done: ["rows", "mitigations"] }))).toBe(true);
  });
});

describe("the state of a build", () => {
  it("is not started with no hours and no ticks, whatever the note says", () => {
    expect(buildState(rag, record())).toBe("not-started");
    expect(buildState(rag, record({ note: "Will start on Saturday." }))).toBe("not-started");
  });

  it("is in progress with hours or a tick, up to and at the cap", () => {
    expect(buildState(rag, record({ hours: 0.5 }))).toBe("in-progress");
    expect(buildState(rag, record({ done: ["naive"] }))).toBe("in-progress");
    expect(buildState(rag, record({ hours: 8 }))).toBe("in-progress");
  });

  it("is over the cap once the hours pass it with the finish line not reached", () => {
    expect(buildState(rag, record({ hours: 8.5 }))).toBe("over-cap");
    expect(buildState(threat, record({ hours: 2.5, done: ["rows"] }))).toBe("over-cap");
  });

  it("is at the finish line once every line is ticked, even if it ran over", () => {
    expect(buildState(rag, record({ hours: 6, done: allLines("rag") }))).toBe("finished");
    expect(buildState(rag, record({ hours: 10, done: allLines("rag") }))).toBe("finished");
  });

  it("applies the stopping rule when the cap arrives before the finish line", () => {
    expect(capReached(rag, record({ hours: 7.5 }))).toBe(false);
    expect(capReached(rag, record({ hours: 8 }))).toBe(true);
    expect(capReached(rag, record({ hours: 9 }))).toBe(true);
    expect(capReached(rag, record({ hours: 9, done: allLines("rag") }))).toBe(false);
  });
});

describe("hours by week, in two columns", () => {
  it("logs to the week the calendar is in, when it is one of the twelve", () => {
    expect([1, 7, 12].map(loggingWeek)).toEqual([1, 7, 12]);
    // No start date, before week 1, after week 12.
    expect([null, 0, 13].map(loggingWeek)).toEqual([null, null, null]);
  });

  it("lays the log out as twelve weeks, with nothing for a week not logged", () => {
    const rows = weekRows({ "2": { build: 3, aloud: 1.5 }, "12": { build: 0, aloud: 4 } }, 2);
    expect(rows).toHaveLength(12);
    expect(rows[0]).toEqual({ week: 1, build: 0, aloud: 0, current: false });
    expect(rows[1]).toEqual({ week: 2, build: 3, aloud: 1.5, current: true });
    expect(rows[11]).toEqual({ week: 12, build: 0, aloud: 4, current: false });
    expect(weekRows({}, null).some((row) => row.current)).toBe(false);
  });

  it("reads a week that was saved in an odd shape as hours, or as none", () => {
    const saved = { "3": { build: "4", aloud: -2 }, "4": null, "5": { aloud: 2 } } as unknown as Study["hoursLog"];
    const rows = weekRows(saved, null);
    expect(rows.slice(2, 5).map((row) => [row.build, row.aloud])).toEqual([
      [0, 0],
      [0, 0],
      [0, 2],
    ]);
  });

  it("holds out loud to three hours", () => {
    expect([0, 1.5, 3, 4.5].map(aloudShort)).toEqual([3, 1.5, 0, 0]);
    expect(aloudReading(1.5)).toBe("1.5 hours out loud, under 3");
    expect(aloudReading(1)).toBe("1 hour out loud, under 3");
    expect(aloudReading(3)).toBe("3 hours out loud, at 3 or more");
  });

  it("says a week in words", () => {
    expect([0, 0.5, 1, 2.5].map(hoursWords)).toEqual(["0 hours", "0.5 hours", "1 hour", "2.5 hours"]);
    expect(weekReading({ week: 4, build: 2, aloud: 1, current: true })).toBe("Week 4, this week: 2 hours build, 1 hour out loud");
    expect(weekReading({ week: 9, build: 0, aloud: 3.5, current: false })).toBe("Week 9: 0 hours build, 3.5 hours out loud");
  });

  it("scales the chart in threes, so the three-hour line sits on a gridline, and never below six", () => {
    expect(hoursScale(weekRows({}, null))).toBe(6);
    expect(hoursScale(weekRows({ "1": { build: 6, aloud: 3 } }, null))).toBe(6);
    expect(hoursScale(weekRows({ "1": { build: 6.5, aloud: 3 } }, null))).toBe(9);
    expect(hoursScale(weekRows({ "8": { build: 2, aloud: 11 } }, null))).toBe(12);
  });
});

describe("the totals", () => {
  it("adds up hours, finish lines and overruns across the four builds", () => {
    expect(buildTotals(builds())).toEqual({ hours: 0, cap: 21, finished: 0, over: 0, count: 4 });
    const totals = buildTotals(
      builds({
        rag: record({ hours: 9, done: allLines("rag") }),
        agent: record({ hours: 3.5 }),
        threat: record({ hours: 2, done: allLines("threat") }),
      }),
    );
    expect(totals).toEqual({ hours: 14.5, cap: 21, finished: 2, over: 1, count: 4 });
  });
});
