import { describe, expect, it } from "vitest";
import type { DesignRound, MockLoop, Study } from "../../../lib/study.ts";
import {
  LOOP_ASKS,
  LOOP_ROUNDS,
  RERUN_LOOP,
  dateLabel,
  interviewerMessage,
  loopState,
  minutesLabel,
  offWeekNote,
  outsideDesigns,
  parseScore,
  reruns,
  roundsDone,
  scoreReading,
  scoreRows,
  scoreTrend,
  stateLabel,
  toggleRound,
  tutorRoundDraft,
  weekDates,
  weekOfDate,
  weekStrip,
} from "./loopModel.ts";

const loop = (id: MockLoop["id"], patch: Partial<MockLoop> = {}): MockLoop => ({ id, date: "", interviewer: "", done: false, designScore: null, weakest: ["", ""], notes: "", rounds: [false, false, false, false], ...patch });
const three = (first: Partial<MockLoop> = {}, second: Partial<MockLoop> = {}, third: Partial<MockLoop> = {}) => [loop("loop-1", first), loop("loop-2", second), loop("loop-3", third)];

describe("what a loop is", () => {
  it("has four rounds and four things to ask the interviewer for", () => {
    expect(LOOP_ROUNDS.map((round) => round.name)).toEqual(["Screen and story", "Rapid-fire fundamentals", "System design", "Behavioral"]);
    expect(LOOP_ASKS.map((ask) => ask.text)).toEqual(["Set their own design prompt", "Interrupt with follow-ups", "Mark the design against the 8 steps", "Name your two weakest answers"]);
  });
});

describe("the state of a loop", () => {
  it("is not booked, booked or done", () => {
    expect(loopState(loop("loop-1"))).toBe("not-booked");
    expect(loopState(loop("loop-1", { date: "2026-12-30" }))).toBe("booked");
    expect(loopState(loop("loop-1", { date: "2026-12-30", done: true }))).toBe("done");
    // A loop that happened without a date written down still happened.
    expect(loopState(loop("loop-1", { done: true }))).toBe("done");
  });

  it("says the state in words, with the date or the score", () => {
    expect(stateLabel(loop("loop-1"))).toBe("Not booked");
    expect(stateLabel(loop("loop-1", { date: "2026-12-30" }), "en-GB")).toBe("Booked for 30 Dec");
    expect(stateLabel(loop("loop-1", { done: true }))).toBe("Done");
    expect(stateLabel(loop("loop-1", { done: true, designScore: 13 }))).toBe("Done, 13 of 16");
  });

  it("reads the rounds of any saved record as four ticks", () => {
    expect(roundsDone({})).toEqual([false, false, false, false]);
    expect(roundsDone({ rounds: [true] })).toEqual([true, false, false, false]);
    expect(roundsDone({ rounds: [true, false, true, true, true] })).toEqual([true, false, true, true]);
  });

  it("ticks and unticks one round", () => {
    expect(toggleRound({}, 2)).toEqual([false, false, true, false]);
    expect(toggleRound({ rounds: [true, true, true, false] }, 0)).toEqual([false, true, true, false]);
  });

  it("writes minutes as hours of a loop", () => {
    expect([0, 45, 90, 135, 180].map(minutesLabel)).toEqual(["0 min", "45 min", "1 h 30", "2 h 15", "3 h"]);
  });
});

describe("the twelve-week strip", () => {
  it("puts the loops in weeks 5, 9 and 12 with their states", () => {
    const strip = weekStrip(three({}, { date: "2027-01-27" }, { done: true }), 4);
    expect(strip).toHaveLength(12);
    expect(strip.filter((cell) => cell.loop).map((cell) => [cell.week, cell.loop!.id, cell.state])).toEqual([
      [5, "loop-1", "not-booked"],
      [9, "loop-2", "booked"],
      [12, "loop-3", "done"],
    ]);
    expect(strip.filter((cell) => cell.current).map((cell) => cell.week)).toEqual([4]);
    expect(strip[0]).toEqual({ week: 1, current: false, loop: null, state: null });
  });

  it("marks no week as current before, after or without the plan", () => {
    for (const week of [null, 0, 13]) expect(weekStrip(three(), week).some((cell) => cell.current)).toBe(false);
  });
});

describe("after the loops", () => {
  const round = (ranBy: DesignRound["ranBy"], day: string): DesignRound => ({ id: day, at: new Date(`${day}T12:00:00`).getTime(), prompt: "A prompt", plannedMinutes: 45, usedMinutes: 45, scores: [1, 1, 1, 1, 1, 1, 1, 1], notes: "", ranBy });
  const study = (patch: Partial<Pick<Study, "startDate" | "designRounds" | "mockExtras">> = {}) => ({
    // Week 10 runs 1 to 7 February 2027, week 11 the seven days after.
    startDate: "2026-11-30",
    designRounds: [] as DesignRound[],
    mockExtras: { rerun: [false, false] as [boolean, boolean], outsideDesign: { week10: false, week11: false } },
    ...patch,
  });

  it("re-runs the two weakest answers of the loop of week 12", () => {
    expect(RERUN_LOOP).toBe("loop-3");
    expect(reruns(loop("loop-3", { weakest: ["GPU memory arithmetic", "  Why this role "] }), [true, false])).toEqual([
      { name: "GPU memory arithmetic", named: true, done: true },
      { name: "Why this role", named: true, done: false },
    ]);
  });

  it("still gives two re-runs to tick before the weakest answers are named", () => {
    expect(reruns(loop("loop-3", { weakest: ["", "   "] }), [])).toEqual([
      { name: "Weakest answer 1", named: false, done: false },
      { name: "Weakest answer 2", named: false, done: false },
    ]);
  });

  it("has a design run by someone else to do in each of weeks 10 and 11", () => {
    expect(outsideDesigns(study())).toEqual([
      { week: 10, done: false, recorded: false },
      { week: 11, done: false, recorded: false },
    ]);
  });

  it("takes the learner's tick for a week", () => {
    const ticked = study({ mockExtras: { rerun: [false, false], outsideDesign: { week10: false, week11: true } } });
    expect(outsideDesigns(ticked).map((entry) => [entry.done, entry.recorded])).toEqual([
      [false, false],
      [true, false],
    ]);
  });

  it("takes the record for a week: a design round saved in it as run by another person", () => {
    const recorded = study({ designRounds: [round("self", "2027-02-02"), round("other", "2027-02-03"), round("self", "2027-02-10")] });
    expect(outsideDesigns(recorded).map((entry) => [entry.done, entry.recorded])).toEqual([
      [true, true],
      [false, false],
    ]);
    // The first and the last day of week 11.
    for (const day of ["2027-02-08", "2027-02-14"]) expect(outsideDesigns(study({ designRounds: [round("other", day)] }))[1]).toEqual({ week: 11, done: true, recorded: true });
  });

  it("does not take a round from another week, or any round while the plan has no start date", () => {
    expect(outsideDesigns(study({ designRounds: [round("other", "2027-01-31"), round("other", "2027-02-15")] })).some((entry) => entry.done)).toBe(false);
    expect(outsideDesigns(study({ startDate: null, designRounds: [round("other", "2027-02-03")] })).some((entry) => entry.done)).toBe(false);
  });
});

describe("dates", () => {
  it("labels a date shortly, with the year on request", () => {
    expect(dateLabel("2026-12-30", { locale: "en-GB" })).toBe("30 Dec");
    expect(dateLabel("2026-12-30", { locale: "en-GB", year: true })).toBe("30 Dec 2026");
    expect(dateLabel("")).toBe("");
    expect(dateLabel("not a date")).toBe("");
  });

  it("gives the first and last day of a week of the plan", () => {
    expect(weekDates("2026-11-30", 1)).toEqual(["2026-11-30", "2026-12-06"]);
    expect(weekDates("2026-11-30", 5)).toEqual(["2026-12-28", "2027-01-03"]);
    expect(weekDates(null, 5)).toBeNull();
    expect(weekDates("nonsense", 5)).toBeNull();
  });

  it("tells which week of the plan a date falls in", () => {
    expect(weekOfDate("2026-11-30", "2026-11-30")).toBe(1);
    expect(weekOfDate("2026-11-30", "2026-12-06")).toBe(1);
    expect(weekOfDate("2026-11-30", "2026-12-07")).toBe(2);
    expect(weekOfDate("2026-11-30", "2027-01-02")).toBe(5);
    expect(weekOfDate("2026-11-30", "2026-11-29")).toBe(0);
    expect(weekOfDate(null, "2026-12-07")).toBeNull();
    expect(weekOfDate("2026-11-30", "")).toBeNull();
  });

  it("stays right across a clock change", () => {
    // Late March and late October move the clocks in much of the world; the answer is in whole days either way.
    expect(weekOfDate("2027-03-22", "2027-03-29")).toBe(2);
    expect(weekOfDate("2026-10-19", "2026-10-26")).toBe(2);
  });

  it("says when a booked date is outside the loop's week, and nothing when it is inside", () => {
    expect(offWeekNote("2026-11-30", loop("loop-1", { date: "2027-01-02" }))).toBe("");
    expect(offWeekNote("2026-11-30", loop("loop-1", { date: "2027-01-05" }))).toBe("This date is in week 6 of your plan. The loop belongs in week 5.");
    expect(offWeekNote("2026-11-30", loop("loop-2", { date: "2026-11-01" }))).toBe("This date is before your plan starts. The loop belongs in week 9.");
    expect(offWeekNote("2026-11-30", loop("loop-3", { date: "2027-06-01" }))).toBe("This date is after week 12. The loop belongs in week 12.");
    expect(offWeekNote(null, loop("loop-1", { date: "2027-01-05" }))).toBe("");
    expect(offWeekNote("2026-11-30", loop("loop-1"))).toBe("");
  });
});

describe("scores", () => {
  it("reads the score box as a whole number from 0 to 16", () => {
    expect(["", "  ", "abc", "13", "12.6", "-3", "40", "0"].map(parseScore)).toEqual([null, null, null, 13, 13, 0, 16, 0]);
  });

  it("reads a score against the pass line of 12", () => {
    expect(scoreReading(null)).toBe("Not scored yet");
    expect(scoreReading(12)).toBe("12 of 16, at the pass line");
    expect(scoreReading(15)).toBe("15 of 16, 3 over the pass line");
    expect(scoreReading(9)).toBe("9 of 16, 3 under the pass line");
  });

  it("gives a row a loop for the chart", () => {
    expect(scoreRows(three({ designScore: 10 }, { designScore: 12 }))).toEqual([
      { id: "loop-1", name: "Loop 1", week: 5, score: 10, passed: false, reading: "10 of 16, 2 under the pass line" },
      { id: "loop-2", name: "Loop 2", week: 9, score: 12, passed: true, reading: "12 of 16, at the pass line" },
      { id: "loop-3", name: "Loop 3", week: 12, score: null, passed: null, reading: "Not scored yet" },
    ]);
  });

  it("compares each scored loop with the scored loop before it", () => {
    expect(scoreTrend(three())).toEqual([]);
    expect(scoreTrend(three({ designScore: 10 }))).toEqual([]);
    expect(scoreTrend(three({ designScore: 10 }, { designScore: 13 }, { designScore: 13 }))).toEqual(["Loop 2 is 3 higher than loop 1.", "Loop 3 matched loop 2."]);
    // A loop with no score is skipped, not counted as zero.
    expect(scoreTrend(three({ designScore: 14 }, {}, { designScore: 11 }))).toEqual(["Loop 3 is 3 lower than loop 1."]);
  });
});

describe("words to send", () => {
  it("writes the ask for an interviewer, with the date, the rounds and the 8 steps", () => {
    const message = interviewerMessage(loop("loop-1", { date: "2026-12-30" }), "en-GB");
    expect(message).toContain("Could you run a mock interview loop for me on 30 Dec 2026?");
    expect(message).toContain("four 45-minute rounds, 3 h in all");
    expect(message).toContain("3. System design");
    expect(message).toContain("Set a system design prompt of your own");
    expect(message).toContain("Interrupt me with follow-up questions.");
    expect(message).toContain("out of 16: Clarify; Is AI needed, and which kind; High-level architecture; Deep-dive; Evaluation plan; Security and governance; Scale, cost and latency; Roll-out and evolution.");
    expect(message).toContain("name my two weakest answers");
    expect(interviewerMessage(loop("loop-1"))).toContain("Could you run a mock interview loop for me? It is");
  });

  it("drafts one round for the tutor, with interruptions and marking against the answer pointers", () => {
    for (const round of LOOP_ROUNDS) {
      const draft = tutorRoundDraft(round.id);
      expect(draft.startsWith("Run one mock interview round with me: ")).toBe(true);
      expect(draft).toContain("Interrupt me with follow-up questions");
      expect(draft).toMatch(/answer pointers?/);
      expect(draft).toContain("name my two weakest answers");
    }
    expect(tutorRoundDraft("design")).toContain("not one of the handbook's cases or practice prompts");
    expect(tutorRoundDraft("design")).toContain("out of 16");
    expect(tutorRoundDraft("behavioral")).toContain("a number in the Result");
  });
});
