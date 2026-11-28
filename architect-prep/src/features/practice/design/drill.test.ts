import { describe, expect, it } from "vitest";
import { failureModesOf, hasAnswers, missingOf, suggestDrill, toDrillRecord, type DrillAnswers } from "./drill.ts";
import { caseLabel, cases } from "./handbook.ts";

const label = (number: number) => caseLabel(cases.find((item) => item.number === number)!);
const drill = (number: number, at: number) => ({ subject: label(number), at });

describe("which case to drill next", () => {
  it("starts with Case 2, as the critique does", () => {
    expect(suggestDrill([], cases)?.number).toBe(2);
  });

  it("moves on through the cases not drilled yet", () => {
    expect(suggestDrill([drill(2, 100)], cases)?.number).toBe(3);
    expect(suggestDrill([drill(2, 100), drill(3, 200), drill(4, 300), drill(5, 400)], cases)?.number).toBe(1);
  });

  it("skips the case of the latest timed design while another is free", () => {
    expect(suggestDrill([], cases, label(2))?.number).toBe(3);
    expect(suggestDrill([drill(2, 100)], cases, label(3))?.number).toBe(4);
    expect(suggestDrill([], cases, "A practice prompt")?.number).toBe(2);
  });

  it("returns to the case drilled longest ago once all have been drilled", () => {
    const all = [drill(2, 100), drill(3, 200), drill(4, 300), drill(5, 400), drill(1, 500)];
    expect(suggestDrill(all, cases)?.number).toBe(2);
    expect(suggestDrill([...all, drill(2, 600)], cases)?.number).toBe(3);
    expect(suggestDrill([...all, drill(2, 600)], cases, label(3))?.number).toBe(4);
  });

  it("still suggests the only case there is, and nothing when there are none", () => {
    const only = cases.slice(0, 1);
    expect(suggestDrill([], only, caseLabel(only[0]!))?.number).toBe(1);
    expect(suggestDrill([], [])).toBeUndefined();
  });
});

describe("writing a drill into the record", () => {
  const answers: DrillAnswers = {
    subject: label(2),
    missing: ["Evaluation", "Governance"],
    antiPatterns: ["No eval set"],
    failureModes: [" Refund issued twice ", "", "Injection through a customer message"],
    firstChange: "  Add an eval gate  ",
  };

  it("joins the missing layers with commas and the failure modes one a line, dropping blanks", () => {
    expect(toDrillRecord(answers)).toEqual({
      subject: label(2),
      missing: "Evaluation, Governance",
      antiPatterns: ["No eval set"],
      failureModes: "Refund issued twice\nInjection through a customer message",
      firstChange: "Add an eval gate",
    });
  });

  it("reads the lists back out of a saved drill", () => {
    const saved = toDrillRecord(answers);
    expect(missingOf(saved)).toEqual(["Evaluation", "Governance"]);
    expect(failureModesOf(saved)).toEqual(["Refund issued twice", "Injection through a customer message"]);
    expect(missingOf({ missing: "" })).toEqual([]);
    expect(failureModesOf({ failureModes: "" })).toEqual([]);
  });

  it("knows an empty drill from one with something in it", () => {
    const blank: DrillAnswers = { subject: label(2), missing: [], antiPatterns: [], failureModes: ["", " ", ""], firstChange: " " };
    expect(hasAnswers(blank)).toBe(false);
    expect(hasAnswers({ ...blank, missing: ["Evaluation"] })).toBe(true);
    expect(hasAnswers({ ...blank, failureModes: ["", "x", ""] })).toBe(true);
    expect(hasAnswers({ ...blank, firstChange: "x" })).toBe(true);
  });
});
