// @vitest-environment jsdom
/**
 * The weekly re-ask in jsdom: nothing to ask at first, then this week's set of misses, random questions and
 * pattern names drawn from the modules already studied, the run through all of them and its place on the record,
 * the rapid-fire switch from week 8, the weeks as a strip, and the catalog check as the page's second mode.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../../lib/chat.ts", () => ({ useTutorName: () => "Claude", askClaude: vi.fn(), useScreenContext: vi.fn() }));

import { act } from "react";
import { resetProgress } from "../../../lib/progress.ts";
import { BASELINE_IDS, getStudy, missList, recordAttempt, recordBaseline, recordReask, resetStudy, scoredQuestions, setStartDate } from "../../../lib/study.ts";
import { classicNames, tradeOffKey } from "./catalog.ts";
import { ReaskPage } from "./ReaskPage.tsx";
import { answer, click, mount, text, type, type Mounted } from "./testing.tsx";

const DAY = 24 * 60 * 60 * 1000;
const idsOf = (sectionId: string) => scoredQuestions.filter((q) => q.sectionId === sectionId).map((q) => q.id);

let page: Mounted | undefined;
const titleBlock = () => text(page!.container.querySelector(".title-block"));
const lanes = () => page!.all("ol[aria-label=\"This week's set\"] > li");
const tiles = (lane: number) => Array.from(lanes()[lane]!.querySelectorAll("ul > li")).map((tile) => text(tile.querySelector(".visually-hidden")));
const dial = () => text(page!.container.querySelector("[role='timer']"));
const weeks = () => page!.all("ol[aria-label='The re-ask, weeks 2 to 12'] > li");
const weekWords = () => weeks().map((cell) => text(cell.querySelector(".visually-hidden")));
const tab = (name: string) => page!.all<HTMLButtonElement>("[role='tab']").find((candidate) => text(candidate).startsWith(name));
const choose = (target: HTMLElement | undefined) =>
  act(async () => {
    if (!target) throw new Error("No such tab");
    target.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true, button: 0 }));
  });

/**
 * Modules 3 and 4 studied (each has an answer outside the baseline's two questions), and seven misses of
 * different ages in Module 4: the first question is the oldest miss.
 */
function seed() {
  const now = Date.now();
  recordAttempt(idsOf("module-03")[1]!, true, now - 20 * DAY);
  idsOf("module-04")
    .slice(0, 7)
    .forEach((id, i) => recordAttempt(id, false, now - (10 - i) * DAY));
}

/** A finished cold baseline with every question missed: two misses in each later module, none of them studied. */
function coldBaseline() {
  const at = Date.now() - 12 * DAY;
  recordBaseline(Object.fromEntries(BASELINE_IDS.map((id) => [id, false])), at);
  BASELINE_IDS.forEach((id, i) => recordAttempt(id, false, at + i * 60_000));
}

beforeEach(() => {
  vi.useFakeTimers();
  // A Friday in calendar week 48.
  vi.setSystemTime(new Date(2026, 10, 27, 10));
  resetStudy();
  resetProgress();
});

afterEach(async () => {
  await page?.unmount();
  page = undefined;
  vi.useRealTimers();
});

describe("ReaskPage", () => {
  it("says what to do first when there is nothing to re-ask", async () => {
    page = await mount(<ReaskPage />);
    expect(page.heading(1)).toBe("Weekly re-ask");
    expect(page.heading(2)).toBe("Nothing to re-ask yet");
    expect(titleBlock()).toContain("Re-ask list0");
    // The set draws on finished modules, and those are known from the plan's weeks: the start date comes first.
    expect(page.link("Set your start date")?.getAttribute("href")).toBe("/");
    expect(page.link("Take the cold baseline")?.getAttribute("href")).toBe("/practice/baseline");
    expect(text(page.container)).toContain("Two clean answers, at least a week apart, take a question off the list.");
    expect(page.button("Start the re-ask")).toBeUndefined();
    // The weeks are drawn all the same, all still to come.
    expect(weeks()).toHaveLength(11);
    expect(weeks().every((cell) => cell.dataset.state === "ahead")).toBe(true);
    await page.unmount();

    // Week 1 of a plan: nothing is finished yet, and the re-ask starts in week 2.
    setStartDate("2026-11-23");
    page = await mount(<ReaskPage />);
    expect(page.heading(2)).toBe("Nothing to re-ask yet");
    expect(titleBlock()).toContain("Plan weekWeek 1");
    expect(page.link("Set your start date")).toBeUndefined();
    expect(page.link("Take the cold baseline")?.getAttribute("href")).toBe("/practice/baseline");
    expect(page.link("Answer Module 1's questions")?.getAttribute("href")).toBe("/handbook/module-01?view=questions");
    expect(text(page.container)).toContain("Starts in week 2");
  });

  it("lays out this week's set: five oldest misses, five random questions, five pattern names", async () => {
    seed();
    page = await mount(<ReaskPage />);
    expect(titleBlock()).toContain("Re-ask list7");
    expect(titleBlock()).toContain("This week's set15 items");
    expect(titleBlock()).toContain("TimeAbout 25 minutes");
    expect(titleBlock()).toContain("Plan weekNot set");
    expect(page.heading(2)).toBe("25 minutes on old material");

    expect(lanes().map((lane) => text(lane.querySelector("span")))).toEqual(["5 oldest misses", "5 random questions", "5 pattern names"]);
    expect(tiles(0)).toEqual(["Module 4, question 1", "Module 4, question 2", "Module 4, question 3", "Module 4, question 4", "Module 4, question 5"]);
    expect(tiles(1)).toHaveLength(5);
    expect(tiles(1).every((words) => /^Module [34], question \d+$/.test(words))).toBe(true);
    expect(tiles(2).every((words) => /^A pattern from Module [34]$/.test(words))).toBe(true);

    // The list it draws from, and the rule that takes a question off it.
    expect(text(page.container)).toContain("7 questions waiting");
    expect(text(page.container)).toContain("Two clean answers, at least a week apart, take a question off the list.");
    expect(page.all("ul > li").filter((item) => text(item).includes("0 of 2 clean"))).toHaveLength(6);
    expect(text(page.container)).toContain("And 1 more.");

    // The same set all week; another on request, with the misses unchanged.
    const before = [tiles(0), tiles(1), tiles(2)];
    await page.unmount();
    page = await mount(<ReaskPage />);
    expect([tiles(0), tiles(1), tiles(2)]).toEqual(before);
    await click(page.button("Draw a different set"));
    expect(tiles(0)).toEqual(before[0]);
    expect([tiles(1), tiles(2)]).not.toEqual([before[1], before[2]]);
    expect(text(page.container.querySelector("p.visually-hidden[role='status']"))).toBe("A different set is drawn: number 2 this week.");

    // Rapid-fire is not offered before week 8.
    expect(page.container.querySelector("[role='switch']")).toBeNull();
    expect(text(page.container)).toContain("Rapid-fire opens in week 8.");
    expect(page.link("Set your start date")?.getAttribute("href")).toBe("/");
  });

  it("keeps the cold baseline out of week 2: the set draws on Modules 1 and 2, and later misses wait for their module", async () => {
    coldBaseline();
    // Monday 16 November is the first day of week 1, so 27 November falls in week 2.
    setStartDate("2026-11-16");
    page = await mount(<ReaskPage />);
    expect(titleBlock()).toContain("Plan weekWeek 2");
    expect(titleBlock()).toContain("Re-ask list33");

    // The baseline answered two questions of every module. None of Modules 3 to 10 is in the set for that.
    expect(tiles(0)).toEqual(["Module 1, question 1", "Module 1, question 2", "Module 1, question 3", "Module 1, question 4", "Module 1, question 5"]);
    for (let draw = 0; draw < 4; draw++) {
      expect(tiles(1)).toHaveLength(5);
      expect(tiles(1).every((words) => /^Module [12], question \d+$/.test(words))).toBe(true);
      expect(tiles(2)).toHaveLength(5);
      expect(tiles(2).every((words) => /^A pattern from Module [12]$/.test(words))).toBe(true);
      await click(page.button("Draw a different set"));
    }

    // The 16 misses in later modules stay on the list, marked as waiting.
    expect(text(page.container)).toContain("33 questions waiting");
    expect(text(page.container)).toContain("16 for their module");
    await page.unmount();

    // With few misses due, a waiting one shows in the list with its mark and without the two slots.
    resetStudy();
    setStartDate("2026-11-16");
    recordAttempt(idsOf("module-01")[0]!, false, Date.now() - 2 * DAY);
    recordAttempt(idsOf("module-05")[0]!, false, Date.now() - 5 * DAY);
    page = await mount(<ReaskPage />);
    expect(tiles(0)).toEqual(["Module 1, question 1"]);
    const rows = page.all("ul > li").filter((item) => /^Module \d+, question \d+/.test(text(item)));
    expect(rows.map((row) => text(row).slice(0, 20))).toEqual(["Module 1, question 1", "Module 5, question 1"]);
    expect(text(rows[0])).toContain("0 of 2 clean");
    expect(text(rows[1])).toContain("After its module");
    expect(text(rows[1])).not.toContain("of 2 clean");
    expect(text(page.container)).toContain("1 for its module");
  });

  it("runs the set: questions are recorded, pattern names count towards the session only", async () => {
    seed();
    page = await mount(<ReaskPage />);
    const four = idsOf("module-04");
    await click(page.button("Start the re-ask"));
    expect(text(page.container.querySelector("[role='group']"))).toContain("1 of 15");
    expect(text(page.container)).toContain("Module 4, question 1 · Oldest misses");
    expect(dial()).toBe("2:00");

    // The five misses are answered clean, the five random questions missed, the pattern names got right.
    for (let i = 0; i < 5; i++) await answer(page, true);
    expect(text(page.container)).toContain("Random questions");
    const attemptsBefore = Object.keys(getStudy().attempts).length;
    for (let i = 0; i < 5; i++) await answer(page, false);

    expect(text(page.container)).toContain("Pattern names");
    expect(text(page.container)).toContain("Say when to use it, and one trade-off.");
    expect(dial()).toBe("1:00");
    const recorded = JSON.stringify(getStudy().attempts);
    // Nothing is on the record of sessions until the run is over.
    expect(getStudy().reasks).toEqual([]);
    for (let i = 0; i < 5; i++) await answer(page, true);
    expect(JSON.stringify(getStudy().attempts)).toBe(recorded);

    // Ten questions were recorded; the session's score counts all fifteen.
    expect(getStudy().attempts[four[0]!]!.map((attempt) => attempt.passed)).toEqual([false, true]);
    expect(Object.values(getStudy().attempts).reduce((sum, attempts) => sum + attempts.length, 0)).toBe(8 + 10);
    expect(Object.keys(getStudy().attempts).length).toBeGreaterThanOrEqual(attemptsBefore);
    expect(page.heading(2)).toBe("This session");
    expect(text(page.container)).toContain("10 of 15 passed, 67%.");
    expect(text(page.container)).toContain("Under the 80% pass mark");
    expect(text(page.container)).toContain("Missed: 5");
    expect(page.all(".kit-bars__mark").length).toBeGreaterThan(0);
    // The session itself is on the record, pattern names counted: fifteen asked, ten clean. No start date, so no week.
    expect(getStudy().reasks).toEqual([{ at: Date.now(), week: null, asked: 15, clean: 10, kind: "re-ask" }]);
    expect(text(page.container)).toContain("1 session run with no start date");
    // One clean answer is not enough to leave the list: the five are still on it, with the five just missed.
    expect(missList(getStudy()).length).toBeGreaterThanOrEqual(7);

    await click(page.button("Back to this week's set"));
    expect(page.heading(2)).toBe("25 minutes on old material");
    // The second clean answer counts from the sixth calendar day on: 3 December, from its first minute.
    expect(page.all("ul > li").filter((item) => /1 of 2 clean: the second counts from (3 Dec|Dec 3)/.test(text(item))).length).toBeGreaterThan(0);
  });

  it("puts each session on the record, ended early or not, and draws the weeks 2 to 12 as a strip", async () => {
    // Monday 9 November is the first day of week 1, so 27 November falls in week 3. Modules 1 and 2 are behind.
    setStartDate("2026-11-09");
    idsOf("module-01")
      .slice(0, 3)
      .forEach((id, i) => recordAttempt(id, false, Date.now() - (9 - i) * DAY));
    page = await mount(<ReaskPage />);
    expect(titleBlock()).toContain("Plan weekWeek 3");

    // Week 2 went by without a re-ask; this week's is still to run.
    expect(weeks().map((cell) => cell.dataset.state)).toEqual(["missed", "due", "ahead", "ahead", "ahead", "ahead", "ahead", "ahead", "ahead", "ahead", "ahead"]);
    expect(weekWords().slice(0, 3)).toEqual(["Week 2: no re-ask", "Week 3: this week, not run yet", "Week 4: to come"]);
    expect(text(page.container)).toContain("0 of 2 weeks run");
    expect(page.all("ul[aria-label='What a session holds'] > li").map(text)).toEqual(["Weeks 2 to 7: 5 misses, 5 random, 5 names", "Weeks 8 to 9: Rapid-fire opens", "Weeks 10 to 12: 15 questions"]);

    // Two answers, then the run is ended: it counts as this week's session, with what was asked.
    await click(page.button("Start the re-ask"));
    await answer(page, true);
    await answer(page, false);
    expect(getStudy().reasks).toEqual([]);
    await click(page.button("End the run here"));
    expect(getStudy().reasks).toEqual([{ at: Date.now(), week: 3, asked: 2, clean: 1, kind: "re-ask" }]);

    // The strip under the summary has this week filled in.
    expect(page.heading(2)).toBe("This session");
    expect(weeks().map((cell) => cell.dataset.state).slice(0, 3)).toEqual(["missed", "kept", "ahead"]);
    expect(weekWords()[1]).toBe("Week 3: run, 1 of 2 clean");
    expect(text(weeks()[1])).toContain("1/2");
    expect(text(page.container)).toContain("1 of 2 weeks run");

    // A run ended before any answer is not a session.
    await click(page.button("Back to this week's set"));
    await click(page.button("Start the re-ask"));
    await click(page.button("End the run here"));
    expect(text(page.container)).toContain("Nothing was answered, so nothing was saved.");
    expect(getStudy().reasks).toHaveLength(1);
  });

  it("offers rapid-fire from week 8: misses keep two minutes, the rest get 45 seconds", async () => {
    seed();
    // Monday 5 October 2026 is the first day of week 1, so 27 November falls in week 8.
    setStartDate("2026-10-05");
    page = await mount(<ReaskPage />);
    expect(titleBlock()).toContain("Plan weekWeek 8");
    const rapid = page.container.querySelector<HTMLButtonElement>("[role='switch']")!;
    expect(rapid.getAttribute("aria-checked")).toBe("false");
    expect(text(rapid.closest("label"))).toBe("Rapid-fire: 45 seconds an answer");

    await click(rapid);
    expect(rapid.getAttribute("aria-checked")).toBe("true");
    // 5 x 2:00 + 10 x 0:45 is 17.5 minutes.
    expect(page.heading(2)).toBe("18 minutes on old material");

    await click(page.button("Start the re-ask"));
    expect(dial()).toBe("2:00");
    for (let i = 0; i < 5; i++) await answer(page, true);
    expect(dial()).toBe("0:45");
    for (let i = 0; i < 5; i++) await answer(page, true);
    expect(text(page.container)).toContain("Pattern names");
    expect(dial()).toBe("0:45");
  });

  it("raises the set to fifteen questions in weeks 10 to 12, and points to the baseline repeat in week 11", async () => {
    seed();
    // Week 10 began on 23 November.
    setStartDate("2026-09-21");
    page = await mount(<ReaskPage />);
    expect(titleBlock()).toContain("Plan weekWeek 10");
    expect(lanes().map((lane) => text(lane.querySelector("span")))).toEqual(["5 oldest misses", "10 random questions", "5 pattern names"]);
    expect(tiles(1).filter((words) => words.startsWith("Module 1,")).length).toBeGreaterThanOrEqual(2);
    expect(tiles(1).filter((words) => words.startsWith("Module 2,")).length).toBeGreaterThanOrEqual(2);
    expect(text(page.container)).toContain("Weeks 10 to 12: fifteen questions, with Modules 1 and 2 every time.");
    await page.unmount();

    setStartDate("2026-09-14");
    page = await mount(<ReaskPage />);
    expect(titleBlock()).toContain("Plan weekWeek 11");
    expect(text(page.container)).toContain("Week 11: repeat the 33 baseline questions in place of this re-ask.");
    expect(page.link("Open the baseline")?.getAttribute("href")).toBe("/practice/baseline");
  });

  it("still asks fifteen questions in weeks 10 to 12 when no miss is waiting", async () => {
    setStartDate("2026-09-21");
    page = await mount(<ReaskPage />);
    expect(titleBlock()).toContain("Plan weekWeek 10");
    expect(titleBlock()).toContain("Re-ask list0");
    expect(lanes().map((lane) => text(lane.querySelector("span")))).toEqual(["0 oldest misses", "15 random questions", "5 pattern names"]);
    expect(tiles(1)).toHaveLength(15);
    expect(new Set(tiles(1)).size).toBe(15);
    expect(titleBlock()).toContain("This week's set20 items");
  });
});

describe("the catalog check", () => {
  it("is the page's second mode: twenty names, twenty seconds each, passing at 18 of 20", async () => {
    page = await mount(<ReaskPage />);
    expect(tab("This week's set")?.getAttribute("aria-selected")).toBe("true");
    await choose(tab("Catalog check"));
    expect(tab("Catalog check")?.getAttribute("aria-selected")).toBe("true");
    expect(page.heading(2)).toBe("20 names, 20 seconds each");
    expect(text(page.container)).toContain("Pass at 18 of 20");
    expect(text(page.container)).toContain("About 7 minutes");
    expect(text(page.container)).toContain("Weeks 10 and 11");
    // The set is shown by the catalog rows it comes from: twenty in all, and no name.
    const spread = page.all("ul[aria-label='This set, by catalog row'] > li");
    expect(spread.reduce((sum, chip) => sum + Number(text(chip.querySelector("strong"))), 0)).toBe(20);
    expect(text(page.container)).toContain("No check run yet.");
    expect(page.button("Start the catalog check")).toBeDefined();
    await page.unmount();

    // Another page can link straight to it.
    page = await mount(<ReaskPage />, "/practice/re-ask?mode=catalog");
    expect(page.heading(2)).toBe("20 names, 20 seconds each");
  });

  it("runs a check, puts it on the record as a catalog check and marks it against 18 of 20", async () => {
    // Week 10 began on 23 November.
    setStartDate("2026-09-21");
    page = await mount(<ReaskPage />, "/practice/re-ask?mode=catalog");
    await click(page.button("Start the catalog check"));
    expect(text(page.container.querySelector("[role='group']"))).toContain("1 of 20");
    expect(page.container.querySelector("[role='group']")?.getAttribute("aria-label")).toBe("Catalog check");
    expect(text(page.container)).toContain("Pattern catalog");
    expect(text(page.container)).toContain("Say when to use it, and one trade-off.");
    expect(dial()).toBe("0:20");
    const first = page.heading(2);

    for (let i = 0; i < 20; i++) await answer(page, i >= 2);

    expect(page.heading(2)).toBe("This check");
    expect(text(page.container)).toContain("18 of 20 passed, 90%.");
    expect(text(page.container)).toContain("At the pass mark of 18 of 20");
    expect(text(page.container)).toContain("Missed: 2");
    // No bars by module: a catalog name belongs to none.
    expect(page.all(".kit-bars__row")).toHaveLength(0);
    // On the record as a catalog check, in its week. A catalog name is never an attempt on the scoreboard.
    expect(getStudy().reasks).toEqual([{ at: Date.now(), week: 10, asked: 20, clean: 18, kind: "catalog" }]);
    expect(getStudy().attempts).toEqual({});
    // It is badged on week 10, and is not that week's re-ask.
    expect(weekWords()[8]).toBe("Week 10: this week, not run yet, catalog check run");

    await click(page.button("Back to the catalog check"));
    expect(page.heading(2)).toBe("20 names, 20 seconds each");
    // The check as a bar against the mark: 18 of 20.
    expect(page.all(".kit-bars__row").map(text)).toEqual([expect.stringMatching(/^Check 1, (27 Nov|Nov 27)18 of 20$/)]);
    // A bar says its tone in the colour of its fill: green at the mark, red under it.
    expect(page.all(".kit-bars__fill.bg-stamp")).toHaveLength(1);
    expect(page.container.querySelector("[role='img'][aria-label^='Best check']")?.getAttribute("aria-label")).toBe("Best check: 18 of 20");
    expect(text(page.container)).toContain("Checkpoint met");

    // The next check draws other names: a check that was run moves the draw on.
    await click(page.button("Start the catalog check"));
    expect(page.heading(2)).not.toBe(first);
  });

  it("is under the mark at 17 of 20, and a check ended early does not meet it however clean", async () => {
    recordReask({ asked: 20, clean: 17, kind: "catalog" });
    page = await mount(<ReaskPage />, "/practice/re-ask?mode=catalog");
    expect(text(page.container)).toContain("18 of 20 to pass");
    expect(page.all(".kit-bars__fill.bg-redline")).toHaveLength(1);

    await click(page.button("Start the catalog check"));
    for (let i = 0; i < 3; i++) await answer(page, true);
    await click(page.button("End the run here"));
    expect(text(page.container)).toContain("3 of 3 passed, 100%.");
    expect(text(page.container)).toContain("Under the pass mark of 18 of 20");
    expect(getStudy().reasks.map((session) => [session.kind, session.asked, session.clean])).toEqual([
      ["catalog", 20, 17],
      ["catalog", 3, 3],
    ]);
    await click(page.button("Back to the catalog check"));
    expect(text(page.all(".kit-bars__row")[1])).toContain("3 of 3 asked");
    // The best check is still the whole one.
    expect(page.container.querySelector("[role='img'][aria-label^='Best check']")?.getAttribute("aria-label")).toBe("Best check: 17 of 20");
  });

  it("takes the learner's own trade-off for the six classic-architecture names, and marks those names against it", async () => {
    page = await mount(<ReaskPage />, "/practice/re-ask?mode=catalog");
    const panel = () => page!.all("section").find((section) => text(section.querySelector("h2")) === "Classic architecture: your trade-offs")!;
    const fields = () => Array.from(panel().querySelectorAll<HTMLInputElement>("input[type='text']"));
    expect(Array.from(panel().querySelectorAll("label")).map(text)).toEqual(["Strangler fig", "Anti-corruption layer", "CQRS", "Saga for multi-step actions", "Circuit breaker", "Bulkhead"]);
    expect(fields()).toHaveLength(6);
    expect(text(panel())).toContain("0 of 6 written");
    expect(page.button("Save your trade-offs")?.disabled).toBe(true);

    await type(fields()[0], "Two systems to run until the old one is retired");
    await type(fields()[2], "  Two models to keep in step  ");
    expect(page.button("Save your trade-offs")?.disabled).toBe(false);
    await click(page.button("Save your trade-offs"));

    expect(getStudy().customPointers).toEqual({
      [tradeOffKey(classicNames[0]!)]: "Two systems to run until the old one is retired",
      [tradeOffKey(classicNames[2]!)]: "Two models to keep in step",
    });
    expect(text(panel())).toContain("2 of 6 written");
    expect(text(panel().querySelector("p[role='status']"))).toBe("Your trade-offs are saved.");
    expect(page.button("Save your trade-offs")?.disabled).toBe(true);
    await page.unmount();

    // They are there on the next visit, and clearing one removes it.
    page = await mount(<ReaskPage />, "/practice/re-ask?mode=catalog");
    expect(fields().map((field) => field.value)).toEqual(["Two systems to run until the old one is retired", "", "Two models to keep in step", "", "", ""]);
    await type(fields()[2], "");
    await click(page.button("Save your trade-offs"));
    expect(Object.keys(getStudy().customPointers)).toEqual([tradeOffKey(classicNames[0]!)]);
    expect(text(panel())).toContain("1 of 6 written");
  });
});
