import { describe, expect, it } from "vitest";
import { critique } from "../../../server/testing/fixtures.ts";
import { critiqueToMarkdown } from "../../../shared/render.ts";
import type { PlanCritique } from "../../../shared/schema.ts";
import {
  completeCritique,
  countMarks,
  gapsClosedBy,
  homeLinkLabel,
  improvementsClosing,
  isUnchanged,
  levelName,
  linkedIds,
  marksFor,
  phaseAnchor,
  reviewMarksLabel,
  scoreSegments,
  shortDimension,
  standingShare,
} from "./critiqueModel.ts";

const ids = (phase: number | null) => marksFor(critique, phase).map((mark) => mark.id);

describe("marksFor", () => {
  it("lists the marks pinned to a phase: strengths, then gaps, then improvements", () => {
    expect(ids(6)).toEqual(["S3", "G2"]);
    expect(ids(1)).toEqual(["G3", "A3"]);
    expect(marksFor(critique, 1)).toEqual([
      { id: "G3", kind: "gap", title: "No baseline" },
      { id: "A3", kind: "improvement", title: "Baseline quiz" },
    ]);
  });

  it("puts findings with no phase under the whole plan", () => {
    expect(ids(null)).toEqual(["S1", "G1", "A1", "A2"]);
  });

  it("returns nothing for a phase with no marks", () => {
    expect(ids(3)).toEqual([]);
  });

  it("places every finding exactly once", () => {
    const placed = [null, 1, 2, 3, 4, 5, 6].flatMap(ids).sort();
    const all = [...critique.strengths, ...critique.gaps, ...critique.improvements].map((item) => item.id).sort();
    expect(placed).toEqual(all);
  });
});

describe("countMarks and reviewMarksLabel", () => {
  it("counts each kind on a phase", () => {
    expect(countMarks(critique, 1)).toEqual({ strengths: 0, gaps: 1, improvements: 1 });
    expect(countMarks(critique, 2)).toEqual({ strengths: 1, gaps: 0, improvements: 0 });
    expect(countMarks(critique, null)).toEqual({ strengths: 1, gaps: 1, improvements: 2 });
  });

  it("words gaps and improvements, singular and plural", () => {
    expect(reviewMarksLabel({ gaps: 2, improvements: 1 })).toBe("2 gaps and 1 improvement");
    expect(reviewMarksLabel({ gaps: 1, improvements: 0 })).toBe("1 gap");
    expect(reviewMarksLabel({ gaps: 0, improvements: 3 })).toBe("3 improvements");
  });

  it("says nothing when a phase has only strengths or no marks", () => {
    expect(reviewMarksLabel(countMarks(critique, 2))).toBe("");
    expect(reviewMarksLabel(countMarks(critique, 4))).toBe("");
  });
});

describe("improvementsClosing", () => {
  it("finds the improvements that address a gap", () => {
    expect(improvementsClosing(critique, "G1")).toEqual([{ id: "A1", kind: "improvement", title: "Weekly review" }]);
    expect(improvementsClosing(critique, "G9")).toEqual([]);
  });
});

describe("the links between gaps and improvements", () => {
  it("lists the gaps an improvement closes, and says which of them the critique has", () => {
    expect(gapsClosedBy(critique, "A1")).toEqual([{ id: "G1", kind: "gap", title: "No spaced review", known: true }]);
    const withStray = { ...critique, improvements: [{ ...critique.improvements[0]!, addresses: ["G1", "G9"] }] };
    expect(gapsClosedBy(withStray, "A1").map((mark) => [mark.id, mark.title, mark.known])).toEqual([
      ["G1", "No spaced review", true],
      ["G9", "G9", false],
    ]);
    expect(gapsClosedBy(critique, "A9")).toEqual([]);
  });

  it("finds both ends of a link from either end", () => {
    expect(linkedIds(critique, "G2")).toEqual(["A2"]);
    expect(linkedIds(critique, "A3")).toEqual(["G3"]);
    expect(linkedIds(critique, "S1")).toEqual([]);
  });

  it("closes every gap of the fixture with one improvement, and ties every improvement to a gap", () => {
    for (const gap of critique.gaps) expect(improvementsClosing(critique, gap.id)).toHaveLength(1);
    for (const improvement of critique.improvements) expect(linkedIds(critique, improvement.id).length).toBeGreaterThan(0);
  });
});

describe("homeLinkLabel", () => {
  it("opens a practice tool and looks at the plan", () => {
    expect(homeLinkLabel("/practice/design-round")).toBe("Open the tool");
    expect(homeLinkLabel("/")).toBe("See it in the plan");
    expect(homeLinkLabel("/#lost-week")).toBe("See it in the plan");
  });
});

describe("standingShare", () => {
  it("is the share of the whole, kept between nothing and all of it", () => {
    expect(standingShare({ value: 3, max: 13 })).toBeCloseTo(3 / 13);
    expect(standingShare({ value: 90, max: 78 })).toBe(1);
    expect(standingShare({ value: 0, max: 2 })).toBe(0);
  });

  it("draws no bar for a yes-or-no step, or for a count with no whole", () => {
    expect(standingShare({ value: 1, max: 1 })).toBeNull();
    expect(standingShare({ value: 0, max: 0 })).toBeNull();
  });
});

describe("shortDimension", () => {
  it("keeps the first part of a two-part dimension", () => {
    expect(shortDimension("Sequencing and time allocation")).toBe("Sequencing");
    expect(shortDimension("Fit to you")).toBe("Fit to you");
    expect(shortDimension("")).toBe("");
  });
});

describe("phaseAnchor", () => {
  it("names the element a phase has on the critique page", () => {
    expect(phaseAnchor(3)).toBe("phase-3");
    expect(phaseAnchor(null)).toBe("whole-plan");
  });
});

describe("isUnchanged", () => {
  it("is true only when the whole cell says unchanged", () => {
    expect(isUnchanged("Unchanged")).toBe(true);
    expect(isUnchanged("  unchanged. ")).toBe(true);
    expect(isUnchanged("Unchanged, plus a weekly review")).toBe(false);
    expect(isUnchanged("Mocks moved to week 2")).toBe(false);
  });
});

describe("scoreSegments", () => {
  it("fills as many of five segments as the score", () => {
    expect(scoreSegments(4)).toEqual([true, true, true, true, false]);
    expect(scoreSegments(1)).toEqual([true, false, false, false, false]);
  });

  it("stays within the bar for values outside the scale", () => {
    expect(scoreSegments(9)).toEqual([true, true, true, true, true]);
    expect(scoreSegments(-2)).toEqual([false, false, false, false, false]);
    expect(scoreSegments(Number.NaN)).toEqual([false, false, false, false, false]);
  });
});

describe("levelName", () => {
  it("names the three levels and nothing else", () => {
    expect(["high", "medium", "low"].map(levelName)).toEqual(["High", "Medium", "Low"]);
    expect(levelName("")).toBeUndefined();
    expect(levelName("urgent")).toBeUndefined();
    expect(levelName("constructor")).toBeUndefined();
  });
});

describe("completeCritique", () => {
  it("leaves a complete critique as it is", () => {
    expect(completeCritique(critique)).toEqual(critique);
  });

  it("fills in the lists a half-written file is missing, so nothing downstream fails", () => {
    const partial = { verdict: "Started.", strengths: critique.strengths, improvements: [{ ...critique.improvements[0], addresses: undefined }] };
    const complete = completeCritique(partial as unknown as PlanCritique);
    expect(complete.gaps).toEqual([]);
    expect(complete.scorecard).toEqual([]);
    expect(complete.revisedPlan).toEqual([]);
    expect(complete.compressedPlans).toEqual([]);
    expect(complete.improvements[0]?.addresses).toEqual([]);
    expect(marksFor(complete, null).map((mark) => mark.id)).toEqual(["S1", "A1"]);
    expect(() => critiqueToMarkdown(complete)).not.toThrow();
  });

  it("copes with an empty file", () => {
    const complete = completeCritique({} as PlanCritique);
    expect(complete.verdict).toBe("");
    expect(countMarks(complete, null)).toEqual({ strengths: 0, gaps: 0, improvements: 0 });
  });

  it("copes with a file that is not an object at all", () => {
    for (const raw of [null, undefined, "critique", 3, []]) {
      expect(completeCritique(raw)).toEqual({ verdict: "", scorecard: [], strengths: [], gaps: [], improvements: [], revisedPlan: [], compressedPlans: [] });
    }
  });

  it("gives every sentence of an entry a string, so a half-written entry can be shown", () => {
    const complete = completeCritique({
      verdict: 4,
      strengths: [{ id: "S1" }],
      improvements: [{ id: "A1", title: "Weekly review", addresses: ["G1", 2, null], phase: "1" }],
      revisedPlan: [{ weeks: "Weeks 1-2" }],
      compressedPlans: [{ name: "Four-week plan", rows: [{ period: "Week 1" }, "Week 2"] }],
    });
    expect(complete.verdict).toBe("");
    expect(complete.strengths).toEqual([{ id: "S1", title: "", detail: "", evidence: "", phase: null }]);
    expect(complete.improvements[0]).toEqual({ id: "A1", title: "Weekly review", action: "", addresses: ["G1"], impact: "", effort: "", when: "", phase: null });
    expect(complete.revisedPlan).toEqual([{ weeks: "Weeks 1-2", title: "", focus: "", deliverable: "", checkpoint: "", change: "" }]);
    expect(complete.compressedPlans).toEqual([{ name: "Four-week plan", when: "", rows: [{ period: "Week 1", focus: "", cut: "" }] }]);
    expect(() => critiqueToMarkdown(complete)).not.toThrow();
  });

  it("leaves out entries that cannot be shown", () => {
    const complete = completeCritique({
      scorecard: [{ dimension: "Coverage" }, { dimension: "Practice", score: "2" }, { dimension: "Feedback", score: 2, note: "No checkpoint." }],
      strengths: [null, "S1", ["S2"], { title: "No id" }, { id: "  " }, { id: "S3", title: "Ends with mocks", phase: 6 }],
      gaps: "none yet",
    });
    expect(complete.scorecard).toEqual([{ dimension: "Feedback", score: 2, note: "No checkpoint." }]);
    expect(complete.strengths.map((finding) => finding.id)).toEqual(["S3"]);
    expect(complete.gaps).toEqual([]);
    expect(marksFor(complete, 6).map((mark) => mark.id)).toEqual(["S3"]);
  });

  it("pins an entry whose phase is not a phase of the plan to the whole plan, so it is still placed", () => {
    const complete = completeCritique({ gaps: [{ id: "G1", phase: 7 }, { id: "G2", phase: 0 }, { id: "G3", phase: 2.5 }, { id: "G4", phase: 2 }] });
    expect(marksFor(complete, null).map((mark) => mark.id)).toEqual(["G1", "G2", "G3"]);
    expect(marksFor(complete, 2).map((mark) => mark.id)).toEqual(["G4"]);
  });
});
