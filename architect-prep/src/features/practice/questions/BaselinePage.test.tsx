// @vitest-environment jsdom
/**
 * The cold baseline page in jsdom: the 33 before the run, the run saved as it goes, the result with the
 * critique's two rules, and the repeat with its before-and-after numbers.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../../lib/chat.ts", () => ({ useTutorName: () => "Claude", askClaude: vi.fn(), useScreenContext: vi.fn() }));

import { act } from "react";
import { resetProgress } from "../../../lib/progress.ts";
import { BASELINE_IDS, getStudy, recordBaseline, resetStudy, setStartDate } from "../../../lib/study.ts";
import { BaselinePage } from "./BaselinePage.tsx";
import { answer, click, mount, text, type Mounted } from "./testing.tsx";

let page: Mounted | undefined;
const titleBlock = () => text(page!.container.querySelector(".title-block"));
const cells = () => page!.all("ol[aria-labelledby^='baseline-'] > li");
const bars = () => page!.all(".kit-bars__row").map(text);

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(2026, 10, 27, 10));
  resetStudy();
  resetProgress();
});

afterEach(async () => {
  await page?.unmount();
  page = undefined;
  vi.useRealTimers();
});

describe("BaselinePage", () => {
  it("opens on the 33 questions, grouped by module, and one thing to do", async () => {
    page = await mount(<BaselinePage />);
    expect(page.heading(1)).toBe("Cold baseline");
    expect(titleBlock()).toContain("Questions33");
    expect(titleBlock()).toContain("Pass mark80%");
    expect(page.heading(2)).toBe("33 questions, cold");
    expect(cells()).toHaveLength(33);
    expect(page.all("ul > li > span[id^='baseline-']").map(text)).toEqual(["Module 1", "Module 2", "Module 3", "Module 4", "Module 5", "Module 6", "Module 7", "Module 8", "Module 9", "Module 10"]);
    // Module 4 gives its first and its last question.
    expect(page.all("ol[aria-labelledby='baseline-module-04'] > li").map(text)).toEqual(["1Question 1", "10Question 10"]);
    expect(page.button("Start the baseline")).toBeDefined();
    expect(getStudy().baseline).toBeNull();
  });

  it("runs all 33, saves as it goes, and shows the result with the two rules applied", async () => {
    page = await mount(<BaselinePage />);
    await click(page.button("Start the baseline"));
    expect(page.heading(2)).toBe("When would you NOT use an LLM?");
    expect(text(page.container.querySelector("[role='group']"))).toContain("1 of 33");

    // The first answer opens the saved baseline; every later one adds to it. Each is saved with its points hit.
    await answer(page, true);
    expect(getStudy().baseline).toEqual({ at: Date.now(), results: { [BASELINE_IDS[0]!]: true }, points: { [BASELINE_IDS[0]!]: { hit: 2, of: 2 } } });
    expect(getStudy().attempts[BASELINE_IDS[0]!]).toEqual([{ at: Date.now(), passed: true }]);
    await answer(page, false);
    expect(Object.keys(getStudy().baseline!.results)).toHaveLength(2);
    expect(getStudy().baseline!.points![BASELINE_IDS[1]!]).toEqual({ hit: 0, of: 2 });

    // 14 of the 17 in Modules 1-2 pass (three two-point questions are missed), then both questions of Modules 3 and 4, and nothing after.
    const missedEarly = [1, 10, 11];
    for (let i = 2; i < BASELINE_IDS.length; i++) await answer(page, i < 21 && !missedEarly.includes(i));

    expect(getStudy().baselineRepeat).toBeNull();
    expect(Object.keys(getStudy().baseline!.results)).toEqual(BASELINE_IDS);
    expect(Object.keys(getStudy().baseline!.points!)).toEqual(BASELINE_IDS);
    expect(Object.keys(getStudy().attempts)).toHaveLength(33);

    // 14 + 4 of 33 questions, and 72 of the 136 points of their pointers.
    expect(page.heading(2)).toBe("Your cold result");
    expect(document.activeElement).toBe(page.container.querySelector("h2"));
    expect(titleBlock()).toContain("Cold55%");
    expect(titleBlock()).toContain("RepeatWeek 11");
    expect(text(page.container.querySelector("figure .visually-hidden"))).toBe("55%");
    expect(text(page.container)).toContain("18 of 33 passed");
    expect(text(page.container.querySelector("figure"))).toContain("72 of 136 points, 53%");

    // A bar for each module, counted in pointer points: Module 1 lost the two points of one question.
    expect(bars()).toHaveLength(10);
    expect(bars()[0]).toBe("Module 1: ML and deep learning foundations91% 21 of 23 points");
    expect(bars()[1]).toBe("Module 2: LLM fundamentals and model selection87% 27 of 31 points");
    expect(bars()[3]).toBe("Module 4: RAG architecture100% 12 of 12 points");
    expect(bars()[4]).toBe("Module 5: Agentic and multi-agent systems, MCP and A2A0% 0 of 10 points");
    expect(page.container.querySelectorAll(".kit-bars__mark")).toHaveLength(10);
    expect(text(page.container)).toContain("Each bar is the pointer points you hit.");

    // The critique's two rules, applied to those percentages.
    const rules = text(page.all("section").find((section) => text(section.querySelector("h2")) === "What your cold result changes"));
    expect(rules).toContain("Modules 1-2 at 80% or more");
    expect(rules).toContain("Restudy only your misses");
    expect(rules).toContain("You have 48 of 54 points, 89%.");
    expect(rules).toContain("A later module at 80% or more");
    expect(rules).toContain("Skim Modules 3 and 4, and give the hours to Modules 5 and 6");

    // Every question as a cell with its result, and its points in words.
    expect(cells().map((cell) => cell.dataset.status)).toEqual(BASELINE_IDS.map((_, i) => (missedEarly.includes(i) || i >= 21 ? "missed" : "passed")));
    expect(text(cells()[0])).toBe("Question 1: passed, 2 of 2 points");
    expect(text(cells()[1])).toBe("Question 2: missed, 0 of 2 points");
    // The misses by name, folded away.
    const missed = page.container.querySelector("details")!;
    expect(text(missed.querySelector("summary"))).toBe("15 missed: what to restudy");
    expect(missed.querySelectorAll("li")).toHaveLength(15);
    expect(text(missed.querySelector("li"))).toBe("Module 1, question 2Explain precision vs recall to a business stakeholder, and which matters for a fraud detector vs a content moderation filter.");
    expect(page.link("Your misses are on the scoreboard")?.getAttribute("href")).toBe("/practice/scoreboard");
    expect(page.link("A cold Case 1 design is your baseline for design")?.getAttribute("href")).toBe("/practice/design-round");
    expect(page.button("Repeat the baseline")).toBeDefined();
    expect(text(page.container)).toContain("Meant for week 11.");
  });

  it("can be stopped and finished later", async () => {
    page = await mount(<BaselinePage />);
    await click(page.button("Start the baseline"));
    for (let i = 0; i < 20; i++) await answer(page, true);
    await click(page.button("End the run here"));

    expect(Object.keys(getStudy().baseline!.results)).toHaveLength(20);
    expect(text(page.container)).toContain("20 of 33 answered. It picks up where you stopped.");
    // Part way through there is no score yet, only how far the run has got.
    expect(titleBlock()).toContain("Cold20 of 33 answered");
    expect(text(page.container.querySelector("figure"))).toContain("of 33 answered so far20 passed");
    expect(text(page.container)).toContain("Finish the baseline to see where your hours go.");
    expect(cells().filter((cell) => cell.dataset.status === "todo")).toHaveLength(13);

    // The modules not asked yet are drawn as not tried, never as a red 0%; the one left half way is "so far".
    expect(bars()[2]).toBe("Module 3: Prompt and context engineering100% 12 of 12 points");
    expect(bars()[3]).toBe("Module 4: RAG architecture100% 10 of 10 points so far");
    expect(bars().slice(4)).toEqual([
      "Module 5: Agentic and multi-agent systems, MCP and A2A0% not tried",
      "Module 6: Fine-tuning and model customization0% not tried",
      "Module 7: LLMOps, serving, cost and latency0% not tried",
      "Module 8: Evaluation and observability0% not tried",
      "Module 9: Security, safety, governance and regulation0% not tried",
      "Module 10: Data architecture for AI0% not tried",
    ]);
    // A bar says its tone in the colour of its fill: sky for not tried, red for under the mark.
    expect(page.all(".kit-bars__fill.bg-redline")).toHaveLength(0);
    expect(page.all(".kit-bars__fill.bg-sky")).toHaveLength(6);
    await page.unmount();

    // Another visit: the page opens on what is saved and asks only what is left.
    page = await mount(<BaselinePage />);
    await click(page.button("Finish the baseline: 13 left"));
    expect(text(page.container.querySelector("[role='group']"))).toContain("1 of 13");
    for (let i = 0; i < 13; i++) await answer(page, false);
    expect(Object.keys(getStudy().baseline!.results)).toHaveLength(33);
    expect(getStudy().baselineRepeat).toBeNull();
    expect(page.button("Repeat the baseline")).toBeDefined();
  });

  it("opens on a saved result and saves a repeat beside it, with before-and-after numbers per module", async () => {
    recordBaseline(Object.fromEntries(BASELINE_IDS.map((id, i) => [id, i < 4])), new Date(2026, 8, 7).getTime());
    // Week 11 of a plan that started on 14 September.
    setStartDate("2026-09-14");
    page = await mount(<BaselinePage />);
    expect(page.heading(2)).toBe("Your cold result");
    expect(titleBlock()).toContain("Cold12%");
    expect(text(page.container)).toContain("It is week 11: repeat it now.");

    await click(page.button("Repeat the baseline"));
    await answer(page, true);
    expect(getStudy().baselineRepeat).toEqual({ at: Date.now(), results: { [BASELINE_IDS[0]!]: true }, points: { [BASELINE_IDS[0]!]: { hit: 2, of: 2 } } });
    expect(Object.values(getStudy().baseline!.results).filter(Boolean)).toHaveLength(4);
    for (let i = 1; i < BASELINE_IDS.length; i++) await answer(page, i < 30);

    expect(page.heading(2)).toBe("Cold, then repeated");
    expect(titleBlock()).toContain("Cold12%");
    expect(titleBlock()).toContain("Repeat91%");
    expect(text(page.container)).toContain("Week-11 checkpoint, 80% or more: met");
    // The repeat was saved with its points, so its bars are counted in them.
    expect(bars()[0]).toBe("Module 1: ML and deep learning foundations100% 23 of 23 points");

    // jsdom cannot draw the chart, so the numbers are given as the table that otherwise sits behind it.
    // The cold run here was saved before points were kept, so the two are compared in questions passed.
    const rows = page.all("table tbody tr").map(text);
    expect(rows).toHaveLength(10);
    expect(rows[0]).toBe("Module 150%100%+50");
    expect(rows[9]).toBe("Module 100%0%0");
    expect(text(page.container)).toContain("Both runs are counted in questions passed.");
    expect(page.button("Repeat the baseline again")).toBeDefined();

    // The rules still read the cold run, which has no points: it is counted in questions.
    expect(text(page.container)).toContain("You have 4 of 17, 24%.");
    await act(async () => {});
  });

  it("keeps a finished repeat until a repeat taken again is finished too", async () => {
    const cold = new Date(2026, 8, 7).getTime();
    const repeated = new Date(2026, 10, 20).getTime();
    recordBaseline(Object.fromEntries(BASELINE_IDS.map((id, i) => [id, i < 4])), cold);
    recordBaseline(Object.fromEntries(BASELINE_IDS.map((id) => [id, true])), repeated);
    const saved = getStudy().baselineRepeat;
    expect(Object.keys(saved!.results)).toHaveLength(33);

    page = await mount(<BaselinePage />);
    expect(titleBlock()).toContain("Repeat100%");
    expect(text(page.container)).toContain("It takes the place of your saved repeat once all 33 are answered.");
    await click(page.button("Repeat the baseline again"));

    // The first answers of the new sitting leave the saved repeat exactly as it was.
    await answer(page, false);
    expect(getStudy().baselineRepeat).toBe(saved);
    await answer(page, false);
    await answer(page, true);
    expect(getStudy().baselineRepeat).toBe(saved);
    // Each answer is still an attempt on the scoreboard.
    expect(getStudy().attempts[BASELINE_IDS[0]!]).toEqual([{ at: Date.now(), passed: false }]);

    // Stopped part way: nothing replaces the finished repeat, and the page says so.
    await click(page.button("End the run here"));
    expect(getStudy().baselineRepeat).toBe(saved);
    expect(page.heading(2)).toBe("Cold, then repeated");
    expect(titleBlock()).toContain("Repeat100%");
    expect(text(page.container.querySelector("p[role='status']"))).toBe("Stopped at 3 of 33, so your saved repeat stands.");
    expect(page.button("Repeat the baseline again")).toBeDefined();

    // Taken again and finished: the new repeat is saved once, whole, with its points.
    await click(page.button("Repeat the baseline again"));
    expect(text(page.container.querySelector("[role='group']"))).toContain("1 of 33");
    for (let i = 0; i < BASELINE_IDS.length; i++) {
      expect(getStudy().baselineRepeat).toBe(saved);
      await answer(page, i >= 3);
    }
    const next = getStudy().baselineRepeat!;
    expect(next).not.toBe(saved);
    expect(next.at).toBe(Date.now());
    expect(Object.keys(next.results)).toEqual(BASELINE_IDS);
    expect(Object.values(next.results).filter(Boolean)).toHaveLength(30);
    expect(Object.keys(next.points!)).toEqual(BASELINE_IDS);
    expect(getStudy().baseline!.at).toBe(cold);
    expect(titleBlock()).toContain("Repeat91%");
    expect(text(page.container.querySelector("p[role='status']"))).toBe("");
    await act(async () => {});
  });
});
