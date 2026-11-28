import { describe, expect, it } from "vitest";
import { getSection, type Section } from "../../../lib/content.ts";
import { STORY_TITLES, type Story } from "../../../lib/study.ts";
import {
  behavioralQuestions,
  briefFor,
  checkStory,
  formatSeconds,
  handbookNarrative,
  narrativePace,
  numbersToAskFor,
  oneLine,
  paceLabel,
  questionsToAsk,
  readyCount,
  rehearsedThisWeek,
  sentenceCount,
  speakingSeconds,
  storyBriefs,
  wordCount,
} from "./storyModel.ts";

const behavioral = getSection("behavioral");

const story = (patch: Partial<Story> = {}): Story => ({ id: "story-1", title: "A story", situation: "", task: "", action: "", result: "", number: "", rehearsals: [], ...patch });
const written = { situation: "Two teams shipped late.", task: "Cut review time.", action: "Added an eval gate.", result: "Reviews got faster." };

const section = (blocks: Section["blocks"]): Section => ({ id: "behavioral", kind: "behavioral", title: "Behavioral", pages: [31, 32], summary: "Stories.", blocks });

describe("the story table of the handbook", () => {
  it("gives one brief per story of the record, in the same order", () => {
    const briefs = storyBriefs(behavioral);
    expect(briefs.map((brief) => brief.title)).toEqual([...STORY_TITLES]);
    expect(briefs.every((brief) => brief.drawFrom.length > 0 && brief.answers.length >= 2)).toBe(true);
  });

  it("splits what a story answers into one chip a theme, in sentence case", () => {
    expect(storyBriefs(behavioral)[0]!.answers).toEqual(["Architecture ownership", "Ambiguity", "Technical vision"]);
    expect(storyBriefs(behavioral)[5]!.answers).toEqual(["Judgment", "Trade-offs", "Pragmatism"]);
  });

  it("reads the columns by name, wherever they stand, and skips other tables and blank rows", () => {
    const briefs = storyBriefs(
      section([
        { type: "table", columns: ["Number", "Value"], rows: [["p95", "3 s"]] },
        {
          type: "table",
          columns: ["Answers questions about", "Story", "Draw from"],
          rows: [
            ["failure, learning", "A design that failed", "Something you replaced"],
            ["", "", ""],
          ],
        },
      ]),
    );
    expect(briefs).toEqual([{ title: "A design that failed", drawFrom: "Something you replaced", answers: ["Failure", "Learning"] }]);
  });

  it("gives nothing when the section or the table is missing", () => {
    expect(storyBriefs(undefined)).toEqual([]);
    expect(storyBriefs(section([{ type: "paragraph", text: "No table here." }]))).toEqual([]);
  });

  it("finds a story's brief by its title, or by its place when the titles differ", () => {
    const briefs = storyBriefs(behavioral);
    expect(briefFor(briefs, { title: "multi-tenant ai product" }, 0)?.title).toBe("Multi-tenant AI product");
    expect(briefFor(briefs, { title: "Renamed by the learner" }, 2)?.title).toBe("A design that failed or had to change");
    expect(briefFor([], { title: "Anything" }, 0)).toBeUndefined();
  });
});

describe("the rest of the behavioral section", () => {
  it("takes the transition narrative out of its quotation marks", () => {
    const narrative = handbookNarrative(behavioral);
    expect(narrative.startsWith("I've spent 14 years")).toBe(true);
    expect(narrative.endsWith("team scale.")).toBe(true);
    expect(narrative).not.toMatch(/["“”]/);
    expect(handbookNarrative(section([{ type: "paragraph", text: "Nothing." }]))).toBe("");
  });

  it("lists the nine behavioral questions and the five to ask the interviewer", () => {
    expect(behavioralQuestions(behavioral)).toHaveLength(9);
    expect(behavioralQuestions(behavioral)[0]).toEqual({ id: "behavioral-iq01", question: "Tell me about the most complex AI system you have designed." });
    expect(questionsToAsk(behavioral)).toHaveLength(5);
    expect(questionsToAsk(behavioral)[4]).toBe("What would make this role a clear success after 12 months?");
  });

  it("takes only the list under its own heading", () => {
    const blocks: Section["blocks"] = [
      { type: "list", ordered: false, items: ["Not this one"] },
      { type: "heading", text: "Questions to ask the interviewer" },
      { type: "heading", text: "Something else" },
      { type: "list", ordered: false, items: ["Nor this one"] },
    ];
    expect(questionsToAsk(section(blocks))).toEqual([]);
    expect(questionsToAsk(section([{ type: "paragraph", text: "No heading." }]))).toEqual([]);
  });
});

describe("how complete a story is", () => {
  it("marks an untouched story as missing its number", () => {
    const check = checkStory(story());
    expect(check).toMatchObject({ count: 0, total: 5, numberMissing: true, state: "number-missing" });
    expect(check.filled).toEqual([false, false, false, false, false]);
    expect(check.summary).toBe("0 of 5 parts written. Missing: Situation, Task, Action, Result, Number.");
  });

  it("keeps a story with four lines and no number unfinished", () => {
    const check = checkStory(story(written));
    expect(check).toMatchObject({ count: 4, numberMissing: true, state: "number-missing" });
    expect(check.summary).toBe("4 of 5 parts written. Missing: Number.");
  });

  it("says which lines are missing when the number is there", () => {
    const check = checkStory(story({ ...written, task: "   ", number: "38%" }));
    expect(check).toMatchObject({ count: 4, numberMissing: false, state: "parts-missing" });
    expect(check.filled).toEqual([true, false, true, true, true]);
  });

  it("calls a story ready with all four lines and a number", () => {
    const check = checkStory(story({ ...written, number: "38% less rework" }));
    expect(check).toMatchObject({ count: 5, numberMissing: false, state: "ready", summary: "5 of 5 parts written." });
  });

  it("counts the stories that are ready and lists those with no number", () => {
    const stories = [story({ id: "a", ...written, number: "12" }), story({ id: "b", ...written }), story({ id: "c", number: " " })];
    expect(readyCount(stories)).toBe(1);
    expect(numbersToAskFor(stories).map((entry) => entry.id)).toEqual(["b", "c"]);
  });

  it("keeps a story line on one line", () => {
    expect(oneLine("Two teams\nshipped late.\r\n  Twice.")).toBe("Two teams shipped late. Twice.");
    expect(oneLine("Already one line")).toBe("Already one line");
  });
});

describe("rehearsals", () => {
  it("counts the different stories rehearsed in the last seven days", () => {
    const now = Date.UTC(2026, 10, 27, 10);
    const day = 24 * 60 * 60 * 1000;
    const stories = [
      story({ id: "a", rehearsals: [now - 10 * day, now - 2 * day, now - day] }),
      story({ id: "b", rehearsals: [now - 8 * day] }),
      story({ id: "c", rehearsals: [now - 6 * day] }),
      story({ id: "d" }),
    ];
    expect(rehearsedThisWeek(stories, now)).toBe(2);
    expect(rehearsedThisWeek([], now)).toBe(0);
  });
});

describe("the narrative", () => {
  it("reads a take against the 30-second mark", () => {
    expect([24.9, 25, 30, 32, 32.1].map(narrativePace)).toEqual(["short", "on-mark", "on-mark", "on-mark", "over"]);
    expect(paceLabel(28.4)).toBe("28.4 seconds, on the mark");
    expect(paceLabel(36)).toBe("36 seconds, 6 over the mark");
    expect(paceLabel(18.2)).toBe("18.2 seconds, 12 under the mark");
  });

  it("writes seconds to a tenth, without a trailing zero", () => {
    expect([28.44, 30, 0.96, 12.5].map(formatSeconds)).toEqual(["28.4", "30", "1", "12.5"]);
  });

  it("counts words and estimates the time to say them", () => {
    expect(wordCount("")).toBe(0);
    expect(wordCount("  I've spent\n14 years  ")).toBe(4);
    expect(speakingSeconds(Array.from({ length: 75 }, () => "word").join(" "))).toBe(30);
    // The handbook's own wording fits inside the mark.
    expect(narrativePace(speakingSeconds(handbookNarrative(behavioral)))).not.toBe("over");
  });

  it("counts sentences for the three on why this role", () => {
    expect(sentenceCount("")).toBe(0);
    expect(sentenceCount("No full stop yet")).toBe(1);
    expect(sentenceCount("One. Two! Three?")).toBe(3);
    expect(sentenceCount("I have built this for 3.5 years. It works.")).toBe(2);
  });
});
