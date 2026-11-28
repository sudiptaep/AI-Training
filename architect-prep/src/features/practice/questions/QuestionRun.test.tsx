// @vitest-environment jsdom
/**
 * The guided run in jsdom: the clock, the pointer as a checklist, the pass rule, the keys, and what is recorded.
 * The questions are real ones from the handbook.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../../lib/chat.ts", () => ({ useTutorName: () => "Claude", askClaude: vi.fn(), useScreenContext: vi.fn() }));

import { act } from "react";
import { askClaude, useScreenContext } from "../../../lib/chat.ts";
import { getProgress, resetProgress } from "../../../lib/progress.ts";
import { getStudy, resetStudy } from "../../../lib/study.ts";
import { catalogItems, catalogNames, classicNames, tradeOffKey } from "./catalog.ts";
import { STAR_POINT } from "./pointer.ts";
import { QuestionRun } from "./QuestionRun.tsx";
import { patternItems, questionItems, type RunResult } from "./run.ts";
import { click, mount, press, text, type Mounted } from "./testing.tsx";

const BM25 = "module-04-iq04"; // three points
const ACCURACY = "module-01-iq03"; // three points

let page: Mounted | undefined;
let finished: RunResult[] | undefined;
let answered: RunResult[];

async function start(items = questionItems([BM25, ACCURACY])) {
  finished = undefined;
  answered = [];
  page = await mount(<QuestionRun label="Test run" items={items} onAnswer={(result) => answered.push(result)} onFinish={(results) => (finished = results)} />);
  return page;
}
const wait = (ms: number) =>
  act(async () => {
    vi.advanceTimersByTime(ms);
  });
const dial = () => text(page!.container.querySelector("[role='timer']"));
const boxes = () => page!.all<HTMLInputElement>("fieldset input[type='checkbox']");
const live = () => text(page!.container.querySelector("p.visually-hidden[role='status']"));

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-11-27T10:00:00Z"));
  resetStudy();
  resetProgress();
  vi.mocked(askClaude).mockClear();
  vi.mocked(useScreenContext).mockClear();
});

afterEach(async () => {
  await page?.unmount();
  page = undefined;
  vi.useRealTimers();
});

describe("QuestionRun", () => {
  it("runs a question by keyboard: Space starts the clock, Enter shows the pointer, numbers tick, Enter saves", async () => {
    await start();
    expect(page!.heading(2)).toBe("Why add BM25 if you have embeddings?");
    expect(document.activeElement).toBe(page!.container.querySelector("h2"));
    expect(text(page!.container.querySelector("[role='group']"))).toContain("1 of 2");
    expect(dial()).toBe("2:00");
    expect(boxes()).toHaveLength(0);
    // The tutor is told which question is on screen.
    expect(vi.mocked(useScreenContext).mock.calls.at(-1)![0]).toEqual({ kind: "interview-question", sectionId: "module-04", questionId: BM25 });

    await press(" ");
    await wait(30_000);
    expect(dial()).toBe("1:30");
    expect(page!.button("Pause the clock")).toBeDefined();

    await press("Enter");
    // The pointer is its three separate points, and focus is on the first of them.
    expect(boxes()).toHaveLength(3);
    expect(page!.all("fieldset label").map(text)).toEqual(["Exact terms, product codes, names, acronyms, rare words1", "Dense models blur them2", "Fuse with RRF3"]);
    expect(document.activeElement).toBe(boxes()[0]);

    // A second Enter straight away is a double press: nothing is saved with nothing ticked.
    await wait(100);
    await press("Enter");
    expect(getStudy().attempts).toEqual({});
    expect(page!.heading(2)).toBe("Why add BM25 if you have embeddings?");

    // The clock has stopped.
    await wait(20_000);
    expect(dial()).toBe("1:30");
    expect(text(page!.container)).toContain("Answered in 0:30");
    expect(text(page!.container)).toContain("0 of 3 points: this saves as missed.");

    await press("1");
    await press("3");
    expect(boxes().map((box) => box.checked)).toEqual([true, false, true]);
    expect(text(page!.container)).toContain("2 of 3 points: this saves as missed.");
    await press("2");
    expect(text(page!.container)).toContain("Every point, inside the time: this saves as passed.");
    await press("9");
    expect(boxes().map((box) => box.checked)).toEqual([true, true, true]);

    await press("Enter");
    expect(getStudy().attempts[BM25]).toEqual([{ at: Date.now(), passed: true }]);
    expect(Object.keys(getProgress().practised)).toEqual([BM25]);
    expect(answered).toHaveLength(1);
    expect(finished).toBeUndefined();

    // The next question takes its place, with focus on it and a fresh clock.
    expect(page!.heading(2)).toBe("Your model has 98% accuracy but the business says it is useless. Why?");
    expect(document.activeElement).toBe(page!.container.querySelector("h2"));
    expect(dial()).toBe("2:00");
    expect(live()).toBe("Saved as passed. Now 2 of 2.");
    expect(page!.all("[data-state]").map((segment) => segment.dataset.state)).toEqual(["passed", "current"]);
  });

  it("saves a miss when a point is left unticked, and finishes after the last question", async () => {
    await start();
    await click(page!.button("Show the answer pointer"));
    await click(page!.button("Tick every point"));
    await click(page!.button("Save and go on"));

    await click(page!.button("Show the answer pointer"));
    expect(text(page!.container)).toContain("Clock not used");
    await click(boxes()[0]);
    expect(page!.button("Save and go on")).toBeUndefined();
    await click(page!.button("Save and finish"));

    expect(getStudy().attempts[ACCURACY]).toEqual([{ at: Date.now(), passed: false }]);
    expect(finished).toHaveLength(2);
    expect(finished!.map((result) => result.passed)).toEqual([true, false]);
    expect(finished![1]!.missed).toEqual(["Accuracy hides poor minority-class recall", "Use PR-AUC, confusion matrix, cost-weighted metrics"]);
    expect(finished![1]!.timedOut).toBe(false);
  });

  it("counts an answer as missed when the clock runs out, even with every point ticked", async () => {
    await start(questionItems([BM25]));
    await click(page!.button("Start the clock"));
    // Starting it by its button puts focus back on the question, where the run's own keys work.
    expect(document.activeElement).toBe(page!.container.querySelector("h2"));
    await wait(90_000);
    expect(text(page!.container.querySelector("span[role='status']"))).toBe("30 seconds left");
    expect(page!.container.querySelector("[role='alert']")).toBeNull();
    await wait(31_000);
    expect(dial()).toBe("0:00");
    expect(text(page!.container.querySelector("[role='alert']"))).toBe("Time is up");
    // Time that has run out cannot be started again.
    expect(page!.button("Start the clock")?.disabled).toBe(true);
    await press(" ", document.body);
    expect(dial()).toBe("0:00");

    await click(page!.button("Show the answer pointer"));
    await click(page!.button("Tick every point"));
    expect(text(page!.container)).toContain("The clock ran out, so this saves as missed.");
    await click(page!.button("Save and finish"));
    expect(getStudy().attempts[BM25]).toEqual([{ at: Date.now(), passed: false }]);
    expect(finished).toEqual([expect.objectContaining({ passed: false, timedOut: true, missed: [] })]);
  });

  it("pauses and resumes the clock with Space, and stops it for good when the pointer is shown", async () => {
    await start(questionItems([BM25]));
    await press(" ");
    await wait(10_000);
    await press(" ", document.body);
    await wait(60_000);
    expect(dial()).toBe("1:50");
    expect(page!.button("Resume the clock")).toBeDefined();
    await press(" ", document.body);
    await wait(5_000);
    expect(dial()).toBe("1:45");
    await press("Enter", document.body);
    await press(" ", document.body);
    await wait(5_000);
    expect(dial()).toBe("1:45");
  });

  it("keeps the pointer covered when Space is pressed after the clock is started by its button", async () => {
    await start(questionItems([BM25]));
    await click(page!.button("Start the clock"));
    await wait(10_000);
    // Focus is not on a button, so Space is the run's key and pauses the clock. On "Show the answer pointer" the
    // browser would have pressed that button, and a cold answer would have been spoilt.
    expect(document.activeElement?.matches("button")).toBe(false);
    await press(" ");
    await wait(30_000);
    expect(dial()).toBe("1:50");
    expect(page!.button("Resume the clock")).toBeDefined();
    expect(boxes()).toHaveLength(0);

    // The same after resuming by the button: Space pauses again, and Enter is what shows the pointer.
    await click(page!.button("Resume the clock"));
    expect(document.activeElement).toBe(page!.container.querySelector("h2"));
    await wait(5_000);
    await press(" ");
    await wait(30_000);
    expect(dial()).toBe("1:45");
    expect(boxes()).toHaveLength(0);
    await press("Enter");
    expect(boxes()).toHaveLength(3);
  });

  it("takes a double press of Enter on save as one: the next question's pointer stays covered", async () => {
    await start();
    await press(" ");
    await wait(5_000);
    await press("Enter");
    await wait(1_000);
    await press("1");
    // Enter saves, and a second Enter lands at once on the question that has just come up.
    await press("Enter");
    expect(page!.heading(2)).toBe("Your model has 98% accuracy but the business says it is useless. Why?");
    await wait(120);
    await press("Enter");
    expect(boxes()).toHaveLength(0);
    expect(page!.button("Show the answer pointer")).toBeDefined();
    await wait(200);
    await press("Enter");
    expect(boxes()).toHaveLength(0);

    // Once the question has been up for a moment, Enter shows its pointer as before.
    await wait(200);
    await press("Enter");
    expect(boxes()).toHaveLength(3);
    expect(getStudy().attempts[ACCURACY]).toBeUndefined();
  });

  it("does not show the first question's pointer on a double press of the button that opened the run", async () => {
    await start(questionItems([BM25]));
    await press("Enter");
    expect(boxes()).toHaveLength(0);
    await wait(400);
    await press("Enter");
    expect(boxes()).toHaveLength(3);
  });

  it("leaves typing alone: keys pressed in a text field or the Ask panel do not drive the run", async () => {
    await start(questionItems([BM25]));
    const panel = document.createElement("aside");
    panel.id = "ask-claude";
    const field = document.createElement("textarea");
    panel.append(field);
    document.body.append(panel);
    const elsewhere = document.createElement("button");
    document.body.append(elsewhere);
    try {
      for (const target of [field, panel, elsewhere]) {
        await press(" ", target);
        await press("Enter", target);
      }
      await wait(5_000);
      expect(dial()).toBe("2:00");
      expect(boxes()).toHaveLength(0);

      // Enter on a button is that button's business.
      await press("Enter", page!.button("Close without saving")!);
      expect(boxes()).toHaveLength(0);
    } finally {
      panel.remove();
      elsewhere.remove();
    }
  });

  it("ends early with what was saved so far", async () => {
    await start();
    await click(page!.button("Show the answer pointer"));
    await click(page!.button("Save and go on"));
    await click(page!.button("End the run here"));
    expect(finished!.map((result) => [result.item.key, result.passed])).toEqual([[BM25, false]]);
    expect(Object.keys(getStudy().attempts)).toEqual([BM25]);
  });

  it("asks a behavioral question against the learner's own pointer, or a single STAR tick", async () => {
    await start(questionItems(["behavioral-iq01"], { "behavioral-iq01": "The system\nMy decision\nThe number" }));
    await click(page!.button("Show the answer pointer"));
    expect(text(page!.container.querySelector("legend"))).toContain("Your pointer");
    expect(boxes()).toHaveLength(3);
    await page!.unmount();

    await start(questionItems(["behavioral-iq02"]));
    await click(page!.button("Show the answer pointer"));
    expect(page!.all("fieldset label").map(text)).toEqual([`${STAR_POINT}1`]);
    expect(page!.button("Tick every point")).toBeUndefined();
    expect(page!.link("Write your own three-point pointer")?.getAttribute("href")).toBe("/practice/scoreboard");
    await click(boxes()[0]);
    await click(page!.button("Save and finish"));
    expect(getStudy().attempts["behavioral-iq02"]).toEqual([{ at: Date.now(), passed: true }]);
  });

  it("asks a pattern name against its row, on a shorter clock, and records nothing for it", async () => {
    await start(patternItems([{ sectionId: "module-04", pattern: "Semantic cache", useWhen: "Repeated similar questions", tradeOff: "Big cost saving; stale or wrong-match risk" }]));
    expect(page!.heading(2)).toBe("Semantic cache");
    expect(text(page!.container)).toContain("Say when to use it, and one trade-off.");
    expect(dial()).toBe("1:00");
    await click(page!.button("Show the handbook's row"));
    expect(page!.all("fieldset label").map(text)).toEqual(["Use when: Repeated similar questions1", "Trade-off: Big cost saving; stale or wrong-match risk2"]);
    await click(page!.button("Tick every point"));
    await click(page!.button("Save and finish"));
    expect(finished).toEqual([expect.objectContaining({ passed: true })]);
    expect(getStudy().attempts).toEqual({});
    expect(getProgress().practised).toEqual({});
  });

  it("asks a catalog name on a twenty-second clock, marked on what was said, with the catalog's row beside it", async () => {
    await start(catalogItems([catalogNames.find((entry) => entry.name === "HyDE")!, classicNames[0]!], { [tradeOffKey(classicNames[0]!)]: "Two systems to run for a while" }));
    expect(page!.heading(2)).toBe("HyDE");
    expect(text(page!.container)).toContain("Pattern catalog · Retrieval");
    expect(text(page!.container)).toContain("Say when to use it, and one trade-off.");
    expect(dial()).toBe("0:20");
    // The row is not on the page until the answer is given.
    expect(text(page!.container)).not.toContain("Fix retrieval before blaming the model");

    await click(page!.button("Show the catalog's row"));
    expect(text(page!.container.querySelector("legend"))).toContain("Your answer");
    expect(page!.all("fieldset label").map(text)).toEqual(["I said when to use it1", "I gave one trade-off2"]);
    expect(text(page!.container)).toContain("Retrieval: Fix retrieval before blaming the model");
    await click(boxes()[0]);
    await click(page!.button("Save and go on"));

    // A classic name is marked against the trade-off the learner wrote, and its clock runs out at twenty seconds.
    expect(page!.heading(2)).toBe("Strangler fig");
    await press(" ");
    await wait(21_000);
    expect(text(page!.container.querySelector("[role='alert']"))).toBe("Time is up");
    await click(page!.button("Show the catalog's row"));
    expect(page!.all("fieldset label").map(text)).toEqual(["I said when to use it1", "Your trade-off: Two systems to run for a while2"]);
    await click(page!.button("Tick every point"));
    await click(page!.button("Save and finish"));

    expect(finished!.map((result) => [result.passed, result.timedOut])).toEqual([
      [false, false],
      [false, true],
    ]);
    // Nothing of a catalog name is written to the scoreboard.
    expect(getStudy().attempts).toEqual({});
  });

  it("hands the missed points to Claude", async () => {
    await start(questionItems([BM25]));
    await click(page!.button("Show the answer pointer"));
    await click(boxes()[1]);
    await click(page!.button("Ask Claude about this"));
    expect(vi.mocked(askClaude).mock.calls.at(-1)![0]).toEqual({
      context: { kind: "interview-question", sectionId: "module-04", questionId: BM25 },
      label: "Why add BM25 if you have embeddings?",
      draft: "I missed these points of the answer pointer: Exact terms, product codes, names, acronyms, rare words; Fuse with RRF. Explain them briefly.",
    });
  });
});
