import { describe, expect, it } from "vitest";
import { afterFirstSentence, clip, firstLine, sentences, verdictLines, withoutFullStop } from "./text.ts";

describe("sentences", () => {
  it("splits prose at the end of each sentence", () => {
    expect(sentences("Starts a week earlier. The build gains an 8-hour cap. The re-ask is new.")).toEqual(["Starts a week earlier.", "The build gains an 8-hour cap.", "The re-ask is new."]);
  });

  it("does not break inside a number, a range or a label with a colon", () => {
    expect(sentences("About 8 hours: 3.5 out loud, 4.5 reading. Week 5: mock loop 1 (four 45-minute rounds).")).toEqual([
      "About 8 hours: 3.5 out loud, 4.5 reading.",
      "Week 5: mock loop 1 (four 45-minute rounds).",
    ]);
  });

  it("keeps a closing quote or bracket with its sentence", () => {
    expect(sentences('The handbook allows it ("compress weeks 1-2 into a weekend"). Production gets the week.')).toEqual([
      'The handbook allows it ("compress weeks 1-2 into a weekend").',
      "Production gets the week.",
    ]);
  });

  it("gives nothing for nothing", () => {
    expect(sentences("")).toEqual([]);
    expect(sentences("   ")).toEqual([]);
  });
});

describe("withoutFullStop, clip, firstLine and afterFirstSentence", () => {
  it("drops the closing full stop of a list item", () => {
    expect(withoutFullStop("The narrative runs 30 seconds. ")).toBe("The narrative runs 30 seconds");
    expect(withoutFullStop("Is AI needed?")).toBe("Is AI needed?");
  });

  it("cuts at a word and says so with an ellipsis", () => {
    expect(clip("One timed design a week, starting now", 24)).toBe("One timed design a week…");
    expect(clip("Short enough", 24)).toBe("Short enough");
  });

  it("takes the first sentence as the line, and the rest as what is behind it", () => {
    const focus = "Start with the cold baseline: 33 questions and a timed Case 1 design. Then Modules 1-2. About 8 hours.";
    expect(firstLine(focus)).toBe("Start with the cold baseline: 33 questions and a timed Case 1 design.");
    expect(firstLine(focus, 30)).toBe("Start with the cold baseline…");
    expect(afterFirstSentence(focus)).toBe("Then Modules 1-2. About 8 hours.");
    expect(afterFirstSentence("Only one sentence.")).toBe("");
    expect(firstLine("")).toBe("");
  });
});

describe("verdictLines", () => {
  it("keeps the claim of the first two sentences and drops the reasons after the colon", () => {
    const verdict =
      "The plan has the right content and the right study method: it covers all seven dimensions. The calendar is the weak part: timed design, the mocks and your stories all arrive late. Keep the content and move the practice earlier.";
    expect(verdictLines(verdict)).toEqual(["The plan has the right content and the right study method.", "The calendar is the weak part."]);
  });

  it("keeps a sentence whole when its colon only follows a label", () => {
    expect(verdictLines("FIXTURE-VERDICT: a sound plan that leaves practice until too late.")).toEqual(["FIXTURE-VERDICT: a sound plan that leaves practice until too late."]);
  });

  it("copes with a short or missing verdict", () => {
    expect(verdictLines("Started.")).toEqual(["Started."]);
    expect(verdictLines("")).toEqual([]);
  });
});
