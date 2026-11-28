import { describe, expect, it } from "vitest";
import { quizLink, scoreLabel } from "./homeModel.ts";

describe("quizLink", () => {
  it("limits the quiz to the given sections, comma-separated", () => {
    expect(quizLink(["module-01", "module-02"])).toBe("/quiz?sections=module-01,module-02");
    expect(quizLink(["case-studies"])).toBe("/quiz?sections=case-studies");
  });

  it("opens the whole bank when no sections are given", () => {
    expect(quizLink([])).toBe("/quiz");
  });
});

describe("scoreLabel", () => {
  it("says how many were right", () => {
    expect(scoreLabel(7, 10)).toBe("7 of 10 right");
  });
});
