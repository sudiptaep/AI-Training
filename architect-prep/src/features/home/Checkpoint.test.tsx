// @vitest-environment jsdom
import { act } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { resetProgress } from "../../lib/progress.ts";
import { getStudy, recordAttempt, recordNarrativeTake, resetStudy, scoredQuestions, setCodeReview, setStartDate } from "../../lib/study.ts";
import { all, mount, text } from "../critique/testing.tsx";
import { HomePage } from "./HomePage.tsx";
import { isoDay } from "./weekModel.ts";

// The checkpoint of a week as live meters, and the week-10 code review, on the critique the app ships with.

const DAY = 24 * 60 * 60 * 1000;
const startForWeek = (week: number) => isoDay(Date.now() - ((week - 1) * 7 + 1) * DAY);

let page: Awaited<ReturnType<typeof mount>>;
afterEach(async () => {
  await page?.unmount();
  await act(async () => {
    resetProgress();
    resetStudy();
  });
});

const tabs = () => all(page.container, "[role='tab']");
const panel = () => page.container.querySelector<HTMLElement>("[role='tabpanel'][data-state='active']")!;
const choose = (tab: HTMLElement) => act(async () => tab.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true, button: 0 })));
const click = (element: Element | null | undefined) => act(async () => (element as HTMLElement).click());
const checkpoint = () => panel().querySelector<HTMLElement>("section[aria-label='Checkpoint']")!;
const lines = () => all(checkpoint(), "ul > li");
const phase = () => checkpoint().querySelector<HTMLElement>("p[data-verdict]");
const questionsOf = (sectionId: string) => scoredQuestions.filter((question) => question.sectionId === sectionId).map((question) => question.id);
const tiles = () => all(page.container.querySelector<HTMLElement>("section.kit-panel")!, "ul > li > a");

describe("the checkpoint of a week", () => {
  it("draws each line as a meter read from the record, or as a box to tick", async () => {
    await act(async () => setStartDate(startForWeek(1)));
    page = await mount(<HomePage />);
    expect(text(checkpoint().querySelector("h3"))).toBe("Checkpoint, 0 of 4 met");
    expect(lines().map(text)).toEqual([
      "Module 1-2 questions passed: 0 of 17, need 14",
      "Module 2 question 1: the transformer in 2 minutes: Not yet",
      "The Module 7 question 1 cost estimate is worked on paper with three levers named",
      "Narrative on the stopwatch: Not timed, aim for 30 s",
    ]);
    expect(lines().map((line) => line.dataset.kind)).toEqual(["meter", "meter", "tick", "meter"]);
    // A measured line goes to the tool that fills it; a ticked line is a real checkbox.
    expect(lines().map((line) => line.querySelector("a")?.getAttribute("href") ?? null)).toEqual(["/practice/scoreboard", "/practice/scoreboard", null, "/practice/stories"]);
    expect(lines()[2]!.querySelector<HTMLInputElement>("input[type='checkbox']")?.checked).toBe(false);
    // A yes-or-no line has no bar; a count has one, with a notch where it is met.
    expect(lines().map((line) => all(line, "[aria-hidden='true'] > span").length)).toEqual([2, 0, 0, 2]);
  });

  it("follows the record as it changes", async () => {
    await act(async () => setStartDate(startForWeek(1)));
    page = await mount(<HomePage />);
    // Thirteen passed: all of Module 1, and five of Module 2 that are not its first question.
    const [transformer, ...rest] = questionsOf("module-02");
    await act(async () => {
      for (const id of [...questionsOf("module-01"), ...rest.slice(0, 5)]) recordAttempt(id, true);
      recordNarrativeTake(41);
    });
    expect(text(lines()[0])).toBe("Module 1-2 questions passed: 13 of 17, need 14");
    expect(text(lines()[3])).toBe("Narrative on the stopwatch: 41 s, aim for 30 s");
    expect(lines().filter((line) => line.hasAttribute("data-met"))).toHaveLength(0);

    // The fourteenth is Module 2 question 1, which is also the transformer line.
    await act(async () => {
      recordAttempt(transformer!, true);
      recordNarrativeTake(29.5);
    });
    expect(lines().map(text)).toEqual([
      "Met: Module 1-2 questions passed: 14 of 17",
      "Met: Module 2 question 1: the transformer in 2 minutes: Passed",
      "The Module 7 question 1 cost estimate is worked on paper with three levers named",
      "Met: Narrative on the stopwatch: 29.5 s",
    ]);
    expect(text(checkpoint().querySelector("h3"))).toBe("Checkpoint, 3 of 4 met");
    const bar = lines()[0]!.querySelector<HTMLElement>("[aria-hidden='true'] > span:first-child")!;
    expect(Number.parseFloat(bar.style.width)).toBeCloseTo((14 / 17) * 100, 2);
  });

  it("saves a ticked line in the record, and takes it off again", async () => {
    await act(async () => setStartDate(startForWeek(1)));
    page = await mount(<HomePage />);
    const box = () => lines()[2]!.querySelector<HTMLInputElement>("input[type='checkbox']")!;
    await click(box());
    expect(getStudy().checks).toEqual({ "checkpoint/week-1/cost-estimate": true });
    expect(box().checked).toBe(true);
    expect(lines()[2]!.hasAttribute("data-met")).toBe(true);
    expect(text(checkpoint().querySelector("h3"))).toBe("Checkpoint, 1 of 4 met");

    // It is in the record, so it is still ticked when the page is opened again.
    await page.unmount();
    page = await mount(<HomePage />);
    expect(box().checked).toBe(true);

    await click(box());
    expect(getStudy().checks).toEqual({});
    expect(box().checked).toBe(false);
  });

  it("adds the pass-or-fail line of the phase, against 80% of each module", async () => {
    await act(async () => setStartDate(startForWeek(1)));
    page = await mount(<HomePage />);
    expect(text(phase())).toBe("Phase line: 0 of 17, 80% of each module to pass");
    expect(phase()!.dataset.verdict).toBe("open");

    // All of Module 2 and half of Module 1: 13 of 17, with Module 1 under the mark.
    await act(async () => {
      for (const id of [...questionsOf("module-02"), ...questionsOf("module-01").slice(0, 4)]) recordAttempt(id, true);
    });
    expect(text(phase())).toBe("Phase line: 13 of 17, 80% of each module to pass");

    // The phase is over in week 2. Below the mark it fails, and its misses go to the re-ask.
    await act(async () => setStartDate(startForWeek(2)));
    await choose(tabs()[0]!);
    expect(text(phase())).toBe("Phase line: 13 of 17, Below 80%Move on: its misses lead the re-ask");
    expect(phase()!.dataset.verdict).toBe("fail");
    expect(phase()!.querySelector("a")?.getAttribute("href")).toBe("/practice/re-ask");

    // 15 of 17 is past 80% of the phase, but Module 1 is at 6 of 8: the line still fails, and says why.
    await act(async () => {
      for (const id of questionsOf("module-01").slice(4, 6)) recordAttempt(id, true);
    });
    expect(text(phase())).toContain("Phase line: 15 of 17, A module is below 80%");
    expect(phase()!.dataset.verdict).toBe("fail");

    await act(async () => recordAttempt(questionsOf("module-01")[6]!, true));
    expect(text(phase())).toBe("Phase line: 16 of 17, Pass");
    expect(phase()!.dataset.verdict).toBe("pass");
  });

  it("has a line for every sentence of every row, and a phase line on the four study rows only", async () => {
    page = await mount(<HomePage />);
    const counts: number[] = [];
    const withPhase: number[] = [];
    for (const [index, tab] of tabs().entries()) {
      await choose(tab);
      counts.push(lines().length);
      if (phase()) withPhase.push(index);
    }
    expect(counts).toEqual([4, 3, 3, 4, 2, 3, 4]);
    expect(withPhase).toEqual([0, 1, 2, 3]);
  });
});

describe("the code review of week 10", () => {
  const review = () => tiles().find((tile) => tile.getAttribute("href") === "/practice/critique-drill#code-review");

  it("has a tile that goes to the review, beside the drill's own", async () => {
    await act(async () => setStartDate(startForWeek(10)));
    page = await mount(<HomePage />);
    expect(tiles().map((tile) => tile.getAttribute("href"))).toEqual([
      "/practice/critique-drill",
      "/practice/critique-drill#code-review",
      "/practice/design-round",
      "/practice/re-ask",
      "/practice/stories",
      "/practice/scoreboard",
    ]);
    expect(text(review())).toBe("Code review30 minutes on your own RAG build: 5 commentsNot started");
    expect(text(tiles()[0])).toBe("Critique drill20 minutes on a design you have not just practisedNo drills yet");
  });

  it("reads its state from the record: comments written, then reviewed", async () => {
    await act(async () => setStartDate(startForWeek(10)));
    page = await mount(<HomePage />);
    await act(async () => setCodeReview({ comments: ["Chunk size is a magic number", "No timeout on the reranker call", "", "", ""] }));
    expect(text(review())).toContain("2 of 5 comments written");
    expect(review()!.hasAttribute("data-done")).toBe(false);
    expect(review()!.querySelector<HTMLElement>("[aria-hidden='true'] > span[style]")?.style.width).toBe("40%");

    await act(async () => setCodeReview({ comments: ["a", "b", "c", "d", "e"], doneAt: Date.now() }));
    expect(text(review())).toContain("Done: Reviewed");
    expect(review()!.hasAttribute("data-done")).toBe(true);
  });

  it("is in no other week", async () => {
    for (const week of [9, 11]) {
      await act(async () => setStartDate(startForWeek(week)));
      page = await mount(<HomePage />);
      expect(review()).toBeUndefined();
      await page.unmount();
    }
    page = await mount(<HomePage />);
  });
});
