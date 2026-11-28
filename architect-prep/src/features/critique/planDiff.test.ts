import { describe, expect, it } from "vitest";
import critique from "../../../content/plan-critique.json";
import studyPlan from "../../../content/study-plan.json";
import { blockLength, matchPhases, moveLabel, originalCalendar, planMoves, revisedCalendar, ribbons, shortName, weekOwners } from "./planDiff.ts";

// The two plans the page compares: the handbook's six phases and the critique's seven rows.
const original = originalCalendar(studyPlan.phases);
const revised = revisedCalendar(critique.revisedPlan, studyPlan.phases);
const moves = planMoves(original, revised);
const move = (name: string) => moves.find((candidate) => candidate.name === name)!;

describe("the two calendars", () => {
  it("lays the original six phases on the twelve weeks", () => {
    expect(weekOwners(original).map((block) => block?.phase)).toEqual([1, 1, 2, 2, 3, 3, 3, 4, 4, 5, 5, 6]);
  });

  it("lays the revised rows on the same weeks, each tied to the phase it continues", () => {
    expect(weekOwners(revised).map((block) => block?.phase)).toEqual([1, 2, 2, 3, 3, 4, 4, 4, null, 5, 5, 6]);
    expect(weekOwners(revised).every(Boolean)).toBe(true);
    expect(revised.map((block) => block.name)).toEqual(["Foundations", "Retrieval", "Agents", "Production", "Flex week", "System design practice", "Mock interviews"]);
  });

  it("leaves out a row whose weeks cannot be read, and keeps blocks inside the twelve weeks", () => {
    const blocks = revisedCalendar([{ weeks: "", title: "No weeks" }, { weeks: "Weeks 11-14", title: "Runs over" }, { weeks: "Week 3", title: "One week" }], []);
    expect(blocks.map((block) => [block.key, block.first, block.last])).toEqual([
      ["row-2", 11, 12],
      ["row-3", 3, 3],
    ]);
    expect(weekOwners(blocks).filter(Boolean)).toHaveLength(3);
    expect(originalCalendar([{ phase: 1, weeks: "Later", title: "Unscheduled" }])).toEqual([]);
  });
});

describe("matchPhases", () => {
  it("ties each revised row to the original phase whose title it shares words with", () => {
    expect(matchPhases(critique.revisedPlan, studyPlan.phases)).toEqual([1, 2, 3, 4, null, 5, 6]);
  });

  it("gives a phase to one row only: the flex week mentions a mock loop but is not the mock phase", () => {
    const phases = [{ phase: 6, title: "Mock interviews and polish" }];
    expect(matchPhases([{ title: "Flex week and mock loop 2" }, { title: "Mock loop 3 and polish" }], phases)).toEqual([null, 6]);
  });

  it("matches nothing when no words are shared", () => {
    expect(matchPhases([{ title: "Block 1" }, { title: "Block 2" }], studyPlan.phases)).toEqual([null, null]);
  });
});

describe("planMoves", () => {
  it("shows foundations giving up a week and production gaining one", () => {
    expect([blockLength(move("Foundations").original!), blockLength(move("Foundations").revised!)]).toEqual([2, 1]);
    expect([blockLength(move("Agents").original!), blockLength(move("Agents").revised!)]).toEqual([3, 2]);
    expect([blockLength(move("Production").original!), blockLength(move("Production").revised!)]).toEqual([2, 3]);
    expect(moves.map((candidate) => candidate.delta).reduce((sum, delta) => sum + delta, 0)).toBe(0);
  });

  it("lists every phase once, in calendar order, with the flex week as new", () => {
    expect(moves.map((candidate) => [candidate.name, moveLabel(candidate)])).toEqual([
      ["Foundations", "1 week shorter"],
      ["Retrieval", "Starts 1 week earlier"],
      ["Agents", "1 week shorter, starts 1 week earlier"],
      ["Production", "1 week longer, starts 2 weeks earlier"],
      ["Flex week", "New"],
      ["System design practice", "Unchanged"],
      ["Mock interviews", "Unchanged"],
    ]);
    expect(move("Flex week")).toMatchObject({ kind: "new", phase: null, original: null });
  });

  it("marks a phase the revised plan no longer has as removed", () => {
    const removed = planMoves(original, revised.filter((block) => block.phase !== 6)).find((candidate) => candidate.phase === 6)!;
    expect(removed.kind).toBe("removed");
    expect(moveLabel(removed)).toBe("Removed");
  });

  it("joins each phase to its new place with a band, and gives the new week none", () => {
    const bands = ribbons(moves);
    expect(bands).toHaveLength(6);
    expect(bands.find((band) => band.phase === 4)).toMatchObject({ top: [7, 9], bottom: [5, 8] });
    expect(bands.find((band) => band.phase === 1)).toMatchObject({ top: [0, 2], bottom: [0, 1] });
    expect(bands.some((band) => band.phase === null)).toBe(false);
  });
});

describe("moveLabel and shortName", () => {
  it("words a move in weeks, singular and plural", () => {
    expect(moveLabel({ kind: "changed", delta: -2, shift: 0 })).toBe("2 weeks shorter");
    expect(moveLabel({ kind: "changed", delta: 0, shift: 1 })).toBe("Starts 1 week later");
    expect(moveLabel({ kind: "unchanged", delta: 0, shift: 0 })).toBe("Unchanged");
  });

  it("shortens a title to the part before its first colon, comma or 'and'", () => {
    expect(shortName("Retrieval and context: Modules 3-4")).toBe("Retrieval");
    expect(shortName("System design practice: 5 case studies + patterns catalog")).toBe("System design practice");
    expect(shortName("Baseline, foundations and your story")).toBe("Baseline");
    expect(shortName("Phase 2")).toBe("Phase 2");
    expect(shortName("")).toBe("");
  });
});
