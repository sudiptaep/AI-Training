// @vitest-environment jsdom
/**
 * The scoreboard in jsdom: the record as rings, bars and a cell for each question; a chosen question with its
 * pointer and attempts; practising it beside the grid; and writing a pointer for a behavioral question.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../../lib/chat.ts", () => ({ useTutorName: () => "Claude", askClaude: vi.fn(), useScreenContext: vi.fn() }));

import { resetProgress } from "../../../lib/progress.ts";
import { BASELINE_IDS, getStudy, recordAttempt, recordBaseline, recordDesignRound, resetStudy, scoredQuestions, setStartDate } from "../../../lib/study.ts";
import { ScoreboardPage } from "./ScoreboardPage.tsx";
import { answer, click, mount, text, type, type Mounted } from "./testing.tsx";

const DAY = 24 * 60 * 60 * 1000;
const idsOf = (sectionId: string) => scoredQuestions.filter((q) => q.sectionId === sectionId).map((q) => q.id);

let page: Mounted | undefined;
const titleBlock = () => text(page!.container.querySelector(".title-block"));
const cell = (id: string) => page!.container.querySelector<HTMLButtonElement>(`button[data-question='${id}']`)!;
const side = () => page!.container.querySelector("[role='region'][aria-label='The question you chose']")!;
const rings = () => page!.all("[role='img'][aria-label*=' of ']").map((ring) => ring.getAttribute("aria-label"));

/** Module 7: one of eight passed. Module 10: four of five. Module 4: a miss and a pass after it. */
function seed() {
  const now = Date.now();
  const seven = idsOf("module-07");
  const ten = idsOf("module-10");
  recordAttempt(seven[0]!, true, now - 3 * DAY);
  recordAttempt(seven[1]!, false, now - 3 * DAY);
  for (const id of ten.slice(0, 4)) recordAttempt(id, true, now - 2 * DAY);
  recordAttempt("module-04-iq04", false, now - 5 * DAY);
  recordAttempt("module-04-iq04", true, now - 1 * DAY);
}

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

describe("ScoreboardPage", () => {
  it("shows an empty record as 87 untried cells and says where to start", async () => {
    page = await mount(<ScoreboardPage />);
    expect(page.heading(1)).toBe("Scoreboard");
    expect(titleBlock()).toContain("Passed0 of 87");
    expect(titleBlock()).toContain("At 80%0 of 10 modules");
    expect(rings()).toEqual(expect.arrayContaining(["Questions passed: 0 of 87", "Modules at 80%: 0 of 10"]));
    expect(page.all("button[role='radio']")).toHaveLength(87);
    expect(page.all("button[role='radio']").every((button) => button.dataset.status === "untried")).toBe(true);
    // A row for each module and one for the behavioral round; each row is one radio group for the arrow keys.
    expect(page.all("[role='radiogroup'][aria-labelledby^='board-']")).toHaveLength(11);
    expect(text(page.container)).toContain("Nothing tried yet");
    expect(page.link("Start with the cold baseline")?.getAttribute("href")).toBe("/practice/baseline");
    expect(text(page.container)).toContain("7 behavioral questions have no pointer yet.");
    expect(text(page.container)).toContain("No design round scored yet. A design passes at 12 of 16.");
    expect(page.link("See your design scores")?.getAttribute("href")).toBe("/practice/design-round");
    expect(text(side())).toContain("Choose a cell");
  });

  it("draws the record: rings, a bar a module with the pass mark, marked cells and the lowest module", async () => {
    seed();
    recordDesignRound({ prompt: "Case 1", plannedMinutes: 45, usedMinutes: 44, scores: [2, 2, 1, 2, 1, 2, 2, 1], notes: "", ranBy: "self" });
    page = await mount(<ScoreboardPage />);
    expect(titleBlock()).toContain("Passed6 of 87");
    expect(titleBlock()).toContain("At 80%1 of 10 modules");
    expect(titleBlock()).toContain("Re-ask list2");
    expect(rings()).toEqual(expect.arrayContaining(["Questions passed: 6 of 87", "Modules at 80%: 1 of 10"]));

    const bars = page.all(".kit-bars__row").map(text);
    expect(bars).toHaveLength(11);
    expect(bars[6]).toBe("Module 7: LLMOps, serving, cost and latency13% 1 of 8");
    expect(bars[9]).toBe("Module 10: Data architecture for AI80% 4 of 5");
    expect(bars[0]).toBe("Module 1: ML and deep learning foundations0% not tried");
    expect(page.container.querySelectorAll(".kit-bars__mark")).toHaveLength(11);

    // Module 4 is at 10% but Module 7... both are under the mark; the lower of those tried is called out.
    expect(text(page.container)).toContain("Lowest so far");
    expect(text(page.container)).toContain("Module 4: 10%");
    expect(page.button("Practise Module 4")).toBeDefined();
    expect(page.link("Open its questions")?.getAttribute("href")).toBe("/handbook/module-04?view=questions");

    const seven = idsOf("module-07");
    expect(cell(seven[0]!).dataset.status).toBe("passed");
    expect(cell(seven[0]!).getAttribute("aria-label")).toBe("Module 7, question 1: passed");
    expect(cell(seven[1]!).dataset.status).toBe("missed");
    expect(cell(seven[1]!).getAttribute("aria-label")).toBe("Module 7, question 2: missed, on the re-ask list");
    expect(cell("module-04-iq04").getAttribute("aria-label")).toBe("Module 4, question 4: passed, on the re-ask list");
    expect(cell("behavioral-iq01").getAttribute("aria-label")).toBe("Behavioral, question 1: not tried, needs your pointer");
    expect(text(page.container)).toContain("1 design round scored, best 13 of 16.");
  });

  it("does not call a module the lowest when only its two baseline questions are known", async () => {
    // A cold baseline: 12 of the 17 in Modules 1 and 2 passed, and both questions of every later module missed.
    const at = Date.now() - 3 * DAY;
    recordBaseline(Object.fromEntries(BASELINE_IDS.map((id, i) => [id, i < 12])), at);
    BASELINE_IDS.forEach((id, i) => recordAttempt(id, i < 12, at));
    page = await mount(<ScoreboardPage />);
    // Modules 3 to 10 stand at 0% from two questions each. The lowest is the lower of the two that were asked whole.
    expect(text(page.container)).toContain("Lowest so far");
    expect(text(page.container)).toContain("Module 2: 44%");
    expect(page.button("Practise Module 2")).toBeDefined();
    expect(page.button("Practise Module 3")).toBeUndefined();
    await page.unmount();

    // By the plan's weeks it is the same in week 2, and Module 3 is ranked once weeks 2-3 are behind.
    setStartDate("2026-11-16");
    page = await mount(<ScoreboardPage />);
    expect(text(page.container)).toContain("Module 2: 44%");
    await page.unmount();
    setStartDate("2026-11-02");
    page = await mount(<ScoreboardPage />);
    expect(text(page.container)).toContain("Module 3: 0%");
    await page.unmount();

    // A baseline left part way, and nothing else: no module is finished, so none is called the lowest.
    resetStudy();
    recordBaseline({ [BASELINE_IDS[0]!]: false }, at);
    recordAttempt(BASELINE_IDS[0]!, false, at);
    page = await mount(<ScoreboardPage />);
    expect(text(page.container)).not.toContain("Lowest so far");
    expect(text(page.container)).toContain("No module finished yet");
    expect(page.link("Open the cold baseline")?.getAttribute("href")).toBe("/practice/baseline");
  });

  it("draws one pass-or-fail line per phase: a meter against 80%, stamped once the phase is over", async () => {
    const phases = () => page!.all<HTMLLIElement>("ol > li[data-stamp]");
    const stamps = () => phases().map((phase) => phase.dataset.stamp);
    const meter = (phase: Element) => phase.querySelector("[role='img']")?.getAttribute("aria-label");

    // No start date: nothing can be over or running yet.
    page = await mount(<ScoreboardPage />);
    expect(phases().map((phase) => text(phase.querySelector("h3")))).toEqual(["Foundations", "Retrieval and context", "Agents and customisation", "Production"]);
    expect(stamps()).toEqual(["ahead", "ahead", "ahead", "ahead"]);
    expect(page.link("Set your start date")?.getAttribute("href")).toBe("/");
    await page.unmount();

    // Week 4 of a plan that started on Monday 2 November: foundations and retrieval are over, agents is running.
    setStartDate("2026-11-02");
    for (const id of [...idsOf("module-01"), ...idsOf("module-02"), ...idsOf("module-03"), ...idsOf("module-04").slice(0, 7)]) recordAttempt(id, true);
    recordAttempt(idsOf("module-05")[0]!, true);
    page = await mount(<ScoreboardPage />);
    expect(stamps()).toEqual(["pass", "fail", "running", "ahead"]);
    expect(page.link("Set your start date")).toBeUndefined();

    const [foundations, retrieval, agents, production] = phases();
    expect(text(foundations)).toBe("Week 1PassFoundations100% 17 of 17M1 100%, at the pass markM2 100%, at the pass mark");
    expect(meter(foundations!)).toBe("Foundations: 17 of 17 questions passed, 100%");
    // 14 of the phase's 17 questions is over 80%, but Module 4 is at 70%: the mark is 80% of each module.
    expect(text(retrieval)).toBe("Weeks 2-3FailRetrieval and context82% 14 of 17M3 100%, at the pass markM4 70%, under the pass mark");
    expect(meter(retrieval!)).toBe("Retrieval and context: 14 of 17 questions passed, 82%");
    expect(text(agents)).toContain("Weeks 4-5Running");
    expect(text(agents)).toContain("6% 1 of 17");
    expect(text(production)).toContain("Weeks 6-8Ahead");
    expect(text(production)).toContain("0% 0 of 27");
    expect(Array.from(production!.querySelectorAll("ul > li")).map((chip) => text(chip).split(",")[0])).toEqual(["M7 0%", "M8 0%", "M9 0%", "M10 0%"]);
    // Each meter carries the line of the pass mark.
    expect(phases().every((phase) => phase.querySelector<HTMLElement>("[role='img'] > span:last-child")?.style.left === "80%")).toBe(true);
    await page.unmount();

    // The last three questions of Module 4 passed: the line turns to pass.
    for (const id of idsOf("module-04").slice(7)) recordAttempt(id, true);
    page = await mount(<ScoreboardPage />);
    expect(stamps()).toEqual(["pass", "pass", "running", "ahead"]);
  });

  it("opens a chosen question beside the grid, and practises it there: the cell turns to passed", async () => {
    seed();
    page = await mount(<ScoreboardPage />);
    const id = idsOf("module-07")[1]!;
    await click(cell(id));
    expect(cell(id).getAttribute("aria-checked")).toBe("true");
    expect(text(side().querySelector("h2"))).toBe("Module 7, question 2");
    expect(text(side())).toContain("p95 latency is 9 s and the SLO is 3 s. Where do you look?");
    expect(text(side())).toContain("Missed");
    expect(text(side())).toContain("On the re-ask list until two clean answers a week apart.");
    expect(page.all("ol[aria-label='1 attempt, oldest first'] > li").map((dot) => dot.dataset.passed)).toEqual(["false"]);

    // The pointer stays covered until it is asked for.
    const toggle = page.button("Show the answer pointer")!;
    const pointer = document.getElementById(toggle.getAttribute("aria-controls")!)!;
    expect(pointer.hidden).toBe(true);
    await click(toggle);
    expect(pointer.hidden).toBe(false);
    expect(Array.from(pointer.querySelectorAll("li")).map(text)).toEqual([
      "Break down by stage with traces",
      "Output length, sequential tool calls, retrieval, cold starts, queueing",
      "Stream, parallelise, smaller model, cache",
    ]);

    await click(page.button("Practise now"));
    expect(text(side().querySelector("h2"))).toBe("p95 latency is 9 s and the SLO is 3 s. Where do you look?");
    // The grid waits while the run is on.
    expect(cell(id).disabled).toBe(true);
    await answer(page, true);

    expect(getStudy().attempts[id]!.map((attempt) => attempt.passed)).toEqual([false, true]);
    expect(cell(id).dataset.status).toBe("passed");
    expect(cell(id).disabled).toBe(false);
    expect(text(side().querySelector("h2"))).toBe("Module 7, question 2");
    expect(text(side())).toContain("Passed");
    expect(text(side().querySelector("p.visually-hidden[role='status']"))).toBe("Saved as passed.");
    expect(document.activeElement).toBe(side());
    expect(page.all("ol[aria-label='2 attempts, oldest first'] > li").map((dot) => dot.dataset.passed)).toEqual(["false", "true"]);
    expect(titleBlock()).toContain("Passed7 of 87");
  });

  it("practises the lowest module from its call-out, and sums the run up", async () => {
    seed();
    page = await mount(<ScoreboardPage />);
    await click(page.button("Practise Module 4"));
    // Nine questions of Module 4 are still open: the one already passed is left out.
    expect(text(side().querySelector("[role='group']"))).toContain("1 of 9");
    expect(cell("module-04-iq01").getAttribute("aria-checked")).toBe("true");
    await answer(page, true);
    expect(cell("module-04-iq01").dataset.status).toBe("passed");
    expect(cell("module-04-iq02").getAttribute("aria-checked")).toBe("true");
    await answer(page, false);
    await click(page.button("End the run here"));

    expect(text(side().querySelector("h2"))).toBe("Practise Module 4");
    expect(text(side())).toContain("1 of 2 passed, 50%.");
    expect(text(side())).toContain("Under the 80% pass mark");
    expect(text(side())).toContain("Missed: 1");
    expect(text(side())).toContain("Your RAG answers are wrong. How do you debug?");
    await click(page.button("Back to the scoreboard"));
    // The panel goes back to the question the run had reached.
    expect(text(side().querySelector("h2"))).toBe("Module 4, question 3");
  });

  it("takes a three-point pointer for a behavioral question the handbook gives none for", async () => {
    page = await mount(<ScoreboardPage />);
    await click(page.button("Write the next one"));
    expect(text(side().querySelector("h2"))).toBe("Behavioral, question 1");
    expect(text(side())).toContain("Tell me about the most complex AI system you have designed.");
    expect(text(side().querySelector("legend"))).toBe("Write your pointer");
    const fields = page.all<HTMLInputElement>("form input[type='text']");
    expect(fields).toHaveLength(3);
    expect(page.button("Save your pointer")?.disabled).toBe(true);

    await type(fields[0], "The platform and its scale");
    await type(fields[1], "Why I chose a workflow over an agent");
    await type(fields[2], "Rework down by 30%");
    await click(page.button("Save your pointer"));

    expect(getStudy().customPointers).toEqual({ "behavioral-iq01": "The platform and its scale\nWhy I chose a workflow over an agent\nRework down by 30%" });
    expect(text(side())).toContain("Your pointer is saved.");
    expect(cell("behavioral-iq01").getAttribute("aria-label")).toBe("Behavioral, question 1: not tried");
    expect(text(page.container)).toContain("6 behavioral questions have no pointer yet.");

    // It now sits behind "Show", like the handbook's pointers, and a practice run marks against it.
    await click(page.button("Show the answer pointer"));
    expect(text(side())).toContain("Why I chose a workflow over an agent");
    expect(page.button("Edit your pointer")).toBeDefined();
    await click(page.button("Practise now"));
    await click(page.button("Show the answer pointer"));
    expect(page.all("fieldset label").map(text)).toEqual(["The platform and its scale1", "Why I chose a workflow over an agent2", "Rework down by 30%3"]);
  });

  it("starts a run named in the address, so other pages can link to practising a module", async () => {
    page = await mount(<ScoreboardPage />, "/practice/scoreboard?practise=module-10");
    expect(text(side().querySelector("[role='group']"))).toContain("1 of 5");
    expect(text(side().querySelector("h2"))).toBe("Design the ingestion pipeline for 10 years of mixed PDFs, emails and spreadsheets.");
  });
});
