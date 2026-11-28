import { describe, expect, it } from "vitest";
import { scoredQuestions } from "../../../lib/study.ts";
import { STAR_POINT, isPassed, joinOwnPoints, ownPoints, pointsFor, splitPointer } from "./pointer.ts";

describe("splitPointer", () => {
  it("cuts at semicolons and at the end of each sentence", () => {
    expect(splitPointer("Class imbalance; accuracy hides poor minority-class recall. Use PR-AUC, confusion matrix, cost-weighted metrics.")).toEqual([
      "Class imbalance",
      "Accuracy hides poor minority-class recall",
      "Use PR-AUC, confusion matrix, cost-weighted metrics",
    ]);
  });

  it("keeps a question mark and drops a full stop", () => {
    expect(splitPointer("Can you draw the flowchart? If yes, workflow. Agents for open-ended paths; consider cost, latency, testability, blast radius.")).toEqual([
      "Can you draw the flowchart?",
      "If yes, workflow",
      "Agents for open-ended paths",
      "Consider cost, latency, testability, blast radius",
    ]);
  });

  it("does not cut inside brackets, at an abbreviation, in a number or in code", () => {
    expect(splitPointer("Measure agreement with human labels (e.g. Cohen's kappa; or similar), clear rubric.")).toEqual([
      "Measure agreement with human labels (e.g. Cohen's kappa; or similar), clear rubric",
    ]);
    expect(splitPointer("Fraud vs. Moderation differ. Cost is 0.5 per call; use `a; b. C` as is.")).toEqual(["Fraud vs. Moderation differ", "Cost is 0.5 per call", "Use `a; b. C` as is"]);
  });

  it("leaves a first word alone when a capital would be wrong", () => {
    expect(splitPointer("p95 under 3 s; recall@k first; dense models blur them")).toEqual(["p95 under 3 s", "recall@k first", "Dense models blur them"]);
  });

  it("cuts a pointer that is one plain list at its commas, so each item is a point", () => {
    expect(splitPointer("Golden dataset, automated metrics + LLM-as-judge, regression comparison vs current, canary release, online metrics.")).toEqual([
      "Golden dataset",
      "Automated metrics + LLM-as-judge",
      "Regression comparison vs current",
      "Canary release",
      "Online metrics",
    ]);
    // Brackets are not cut, a number keeps its comma, and a closing "and" is dropped.
    expect(splitPointer("Listen and map use cases, establish platform basics (gateway, eval, governance), ship one visible win, publish a reference architecture.")).toEqual([
      "Listen and map use cases",
      "Establish platform basics (gateway, eval, governance)",
      "Ship one visible win",
      "Publish a reference architecture",
    ]);
    expect(splitPointer("Often 500-5,000 examples, a learning curve, and a held-out set")).toEqual(["Often 500-5,000 examples", "A learning curve", "A held-out set"]);
  });

  it("leaves commas alone in a phrase of two, and in a pointer that has other breaks", () => {
    expect(splitPointer("Depends on the task, measure it.")).toEqual(["Depends on the task, measure it"]);
    expect(splitPointer("Exact terms, product codes, names; dense models blur them.")).toEqual(["Exact terms, product codes, names", "Dense models blur them"]);
  });

  it("gives one point for a pointer with no break, and none for an empty one", () => {
    expect(splitPointer("Treat content as data.")).toEqual(["Treat content as data"]);
    expect(splitPointer("")).toEqual([]);
    expect(splitPointer("  ;  . ")).toEqual([]);
  });

  it("gives every pointer in the handbook at least one point, and loses none of its words", () => {
    const withPointer = scoredQuestions.filter((q) => q.pointer);
    expect(withPointer.length).toBeGreaterThan(70);
    // A list item may lose a leading "and" or "or"; nothing else goes.
    const letters = (text: string) =>
      text
        .toLowerCase()
        .replace(/\b(and|or)\b/g, "")
        .replace(/[^a-z0-9]/g, "");
    for (const q of withPointer) {
      const points = splitPointer(q.pointer);
      expect(points.length, q.id).toBeGreaterThan(0);
      expect(letters(points.join(" ")), q.id).toBe(letters(q.pointer));
      for (const point of points) expect(point, q.id).not.toMatch(/^[;,.\s]|[;,.\s]$/);
    }
    // Most pointers give several points to tick; only a few are a single phrase.
    expect(withPointer.filter((q) => splitPointer(q.pointer).length === 1).length).toBeLessThan(5);
  });
});

describe("the learner's own pointer", () => {
  it("is stored one point a line, without empty lines", () => {
    expect(joinOwnPoints(["  The system and its scale ", "", "What I chose,   and why"])).toBe("The system and its scale\nWhat I chose, and why");
    expect(ownPoints("One\n\n Two \nThree")).toEqual(["One", "Two", "Three"]);
    expect(ownPoints(undefined)).toEqual([]);
  });
});

describe("pointsFor", () => {
  const withPointer = { id: "q1", pointer: "First point; second point." };
  const without = { id: "q2", pointer: "" };

  it("uses the handbook's pointer when there is one, whatever the learner wrote", () => {
    expect(pointsFor(withPointer, { q1: "Mine" })).toEqual({ points: ["First point", "Second point"], source: "handbook" });
  });

  it("uses the learner's own pointer for a question without one", () => {
    expect(pointsFor(without, { q2: "Situation in one line\nWhat I did. And why\nThe number" })).toEqual({
      points: ["Situation in one line", "What I did. And why", "The number"],
      source: "own",
    });
  });

  it("falls back to a single STAR tick", () => {
    expect(pointsFor(without)).toEqual({ points: [STAR_POINT], source: "standard" });
    expect(pointsFor(without, { q2: "   " })).toEqual({ points: [STAR_POINT], source: "standard" });
  });
});

describe("isPassed", () => {
  it("needs every point ticked and the clock not run out", () => {
    expect(isPassed([true, true, true], false)).toBe(true);
    expect(isPassed([true, false, true], false)).toBe(false);
    expect(isPassed([true, true, true], true)).toBe(false);
    expect(isPassed([], false)).toBe(false);
  });
});
