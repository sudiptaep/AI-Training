import { describe, expect, it } from "vitest";
import critique from "../../../content/plan-critique.json";
import { critique as fixture } from "../../../server/testing/fixtures.ts";
import { ACTION_STEPS, GAP_FIGURES, actionSteps, figureReading, gapFigure, weeksReading, type GapFigure } from "./findings.ts";

// The figures on the gap cards and the steps on the improvement cards were read from the critique's own text.
// These tests hold them to it: a reworded finding, or a number that is not in the text, fails here.

const WORDS: Record<string, string> = { "0": "no", "2": "two", "3": "three", "4": "four", "5": "five", "6": "six", "7": "seven", "8": "eight", "9": "nine", "12": "twelve" };

/** The numbers written in a piece of text, as written: "13.5", "8", "10". */
const numbersIn = (text: string) => text.match(/\d+(?:\.\d+)?/g) ?? [];

/** True when a number is in the source, in figures or as a word ("six phase outputs"). */
function sourced(number: string, source: string): boolean {
  const inFigures = new RegExp(`(^|[^\\d.])${number.replace(".", "\\.")}(?![\\d])`).test(source);
  const word = WORDS[number];
  return inFigures || (word !== undefined && new RegExp(`\\b${word}\\b`, "i").test(source));
}

/** Every number a figure puts on the card: in its caption and labels, and as the amounts it draws. */
function numbersShown(figure: GapFigure): string[] {
  const texts = [figure.caption];
  const amounts: number[] = [];
  if (figure.kind === "weeks") amounts.push(...figure.perWeek);
  if (figure.kind === "bars") {
    for (const row of figure.rows) {
      texts.push(row.label, row.shown ?? "");
      amounts.push(row.value);
    }
    if (figure.band) {
      texts.push(figure.band.label);
      amounts.push(figure.band.from, figure.band.to);
    }
  }
  if (figure.kind === "units") {
    for (const row of figure.rows) {
      texts.push(row.label, row.shown);
      amounts.push(row.count, row.of);
    }
  }
  if (figure.kind === "split") amounts.push(...figure.parts, figure.whole);
  // None and one need no source: an empty week, a thing that is absent, a week in which something happens.
  return [...texts.flatMap(numbersIn), ...amounts.filter((amount) => amount > 1).map(String)];
}

describe("the figures on the gap cards", () => {
  it("has one for every gap of the critique", () => {
    expect(Object.keys(GAP_FIGURES)).toEqual(critique.gaps.map((gap) => gap.id));
    for (const gap of critique.gaps) expect(gapFigure(gap), gap.id).not.toBeNull();
  });

  it("was read from words the gap still uses", () => {
    for (const gap of critique.gaps) {
      for (const phrase of GAP_FIGURES[gap.id]!.phrases) expect(`${gap.detail} ${gap.evidence}`, `${gap.id}: ${phrase}`).toContain(phrase);
    }
  });

  it("shows no number that is not in those words", () => {
    for (const [id, figure] of Object.entries(GAP_FIGURES)) {
      const source = figure.phrases.join(" | ");
      for (const number of numbersShown(figure)) expect(sourced(number, source), `${id}: ${number} in "${source}"`).toBe(true);
    }
  });

  it("draws the two the owner asked for: questions a week, and designs only in weeks 10 to 12", () => {
    const load = GAP_FIGURES.G2!;
    expect(load.kind === "bars" && load.rows.map((row) => [row.label, row.value])).toEqual([
      ["Weeks 8-9", 13.5],
      ["Weeks 5-7", 5.7],
    ]);
    const designs = GAP_FIGURES.G1!;
    expect(designs.kind === "weeks" && designs.perWeek).toEqual([0, 0, 0, 0, 0, 0, 0, 0, 0, 2, 2, 3]);
    // The plan "totals about seven", which is what the dots add up to.
    expect(designs.kind === "weeks" && designs.perWeek.reduce((sum, count) => sum + count, 0)).toBe(7);
  });

  it("keeps a split inside its whole and a count inside its squares", () => {
    for (const figure of Object.values(GAP_FIGURES)) {
      if (figure.kind === "split") expect(figure.parts.reduce((sum, part) => sum + part, 0)).toBeLessThanOrEqual(figure.whole);
      if (figure.kind === "units") for (const row of figure.rows) expect(row.count).toBeLessThanOrEqual(row.of);
      if (figure.kind === "weeks") expect(figure.perWeek).toHaveLength(12);
    }
  });

  it("is not drawn for a gap that says something else, whatever its id", () => {
    expect(fixture.gaps.map((gap) => gap.id)).toContain("G1");
    for (const gap of fixture.gaps) expect(gapFigure(gap)).toBeNull();
    expect(gapFigure({ id: "constructor", detail: "", evidence: "" })).toBeNull();
  });
});

describe("a figure in words", () => {
  it("runs equal weeks together", () => {
    expect(weeksReading([0, 0, 0, 0, 0, 0, 0, 0, 0, 2, 2, 3])).toBe("none in weeks 1-9, 2 in weeks 10-11, 3 in week 12");
    expect(weeksReading([1, 0])).toBe("1 in week 1, none in week 2");
  });

  it("reads out each kind of figure", () => {
    expect(figureReading(GAP_FIGURES.G1!)).toBe("Timed designs, week by week: none in weeks 1-9, 2 in weeks 10-11, 3 in week 12.");
    expect(figureReading(GAP_FIGURES.G2!)).toBe("Questions a week: Weeks 8-9, 13.5; Weeks 5-7, 5.7.");
    expect(figureReading(GAP_FIGURES.G4!)).toBe("Hours of mock loops in week 12: Three 4-round loops, 9; Three 6-round loops, 13.5; the week has 8-10 hours.");
    expect(figureReading(GAP_FIGURES.G3!)).toBe("Nothing to be marked against: Phase outputs with no pass mark, 6 of 6; Behavioral questions with no pointer, 7 of 9.");
    expect(figureReading(GAP_FIGURES.G7!)).toBe("Twelve weeks, six phases: 2, 2, 3, 2, 2, 1 weeks, 0 spare.");
  });
});

describe("the steps on the improvement cards", () => {
  it("has three to five for every improvement of the critique", () => {
    expect(Object.keys(ACTION_STEPS)).toEqual(critique.improvements.map((improvement) => improvement.id));
    for (const improvement of critique.improvements) {
      const steps = actionSteps(improvement);
      expect(steps.length, improvement.id).toBeGreaterThanOrEqual(3);
      expect(steps.length, improvement.id).toBeLessThanOrEqual(5);
    }
  });

  it("was read from words the action still uses", () => {
    for (const improvement of critique.improvements) {
      for (const step of ACTION_STEPS[improvement.id]!) {
        for (const phrase of step.phrases) expect(improvement.action, `${improvement.id}: ${phrase}`).toContain(phrase);
      }
    }
  });

  it("gives no number that is not in those words, and stays short enough for a chip", () => {
    for (const [id, steps] of Object.entries(ACTION_STEPS)) {
      for (const step of steps) {
        const source = step.phrases.join(" | ");
        for (const number of numbersIn(step.text)) expect(sourced(number, source), `${id}: ${number} in "${step.text}"`).toBe(true);
        expect(step.text.length, step.text).toBeLessThanOrEqual(64);
        expect(step.text.endsWith("."), step.text).toBe(false);
      }
    }
  });

  it("is not shown for an improvement that says something else, whatever its id", () => {
    expect(fixture.improvements.map((improvement) => improvement.id)).toContain("A1");
    for (const improvement of fixture.improvements) expect(actionSteps(improvement)).toEqual([]);
    expect(actionSteps({ id: "A1", action: "" })).toEqual([]);
    expect(actionSteps({ id: "toString", action: "" })).toEqual([]);
  });
});
