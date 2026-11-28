// @vitest-environment jsdom
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resetProgress } from "../../lib/progress.ts";
import { BASELINE_IDS, getStudy, recordBaseline, resetStudy, scoredQuestions, setBuild, setStartDate, setWeekLost, BUILDS } from "../../lib/study.ts";
import { all, mount, text } from "../critique/testing.tsx";
import { HomePage } from "./HomePage.tsx";
import { isoDay } from "./weekModel.ts";

// A lost week on the plan page, with the critique the app ships with: marking a week moves the weeks after it onto
// the flex week, everywhere the page shows a week's work, and a week the flex week cannot take brings up the cuts.

const DAY = 24 * 60 * 60 * 1000;
const startForWeek = (week: number) => isoDay(Date.now() - ((week - 1) * 7 + 1) * DAY);

let page: Awaited<ReturnType<typeof mount>>;
beforeEach(() => {
  Element.prototype.scrollIntoView = vi.fn();
});
afterEach(async () => {
  await page?.unmount();
  await act(async () => {
    resetProgress();
    resetStudy();
  });
});

const click = (element: Element | null | undefined) => act(async () => (element as HTMLElement).click());
const band = () => page.container.querySelector<HTMLElement>("header")!;
const tabs = () => all(page.container, "[role='tab']");
const panel = () => page.container.querySelector<HTMLElement>("[role='tabpanel'][data-state='active']")!;
const lost = () => page.container.querySelector<HTMLElement>("#lost-week")!;
const weekButtons = () => all(lost(), "[role='group'] button");
const weekButton = (week: number) => weekButtons()[week - 1]!;
const stage = (id: string) => lost().querySelector<HTMLElement>(`section[aria-labelledby='${id}']`);
const steps = () => all(stage("lost-week-spent")!, "ol > li").map(text);
const said = () => text(lost().querySelector("[role='status']"));
const thisWeek = () => page.container.querySelector<HTMLElement>("section.kit-panel")!;
const tiles = () => all(thisWeek(), "ul > li > a").map((tile) => tile.getAttribute("href"));
const tile = (href: string) => thisWeek().querySelector<HTMLElement>(`ul > li > a[href='${href}']`);
const button = (name: string) => all(page.container, "button").find((candidate) => text(candidate) === name);

const PLAN_AS_WRITTEN = ["1 / span 1", "2 / span 2", "4 / span 2", "6 / span 3", "9 / span 1", "10 / span 2", "12 / span 1"];

const baselineIds = (moduleId: string) => scoredQuestions.filter((question) => question.sectionId === moduleId && BASELINE_IDS.includes(question.id)).map((question) => question.id);
/** A whole baseline: every question missed, but for the baseline questions of the modules named. */
const baseline = (...strong: string[]) => {
  const hit = new Set(strong.flatMap(baselineIds));
  return Object.fromEntries(BASELINE_IDS.map((id) => [id, hit.has(id)]));
};

describe("marking a week as lost", () => {
  it("offers the twelve weeks to mark once the plan has a start date", async () => {
    page = await mount(<HomePage />);
    expect(weekButtons()).toHaveLength(0);
    expect(text(lost())).toContain("Set a start date to mark a week as lost.");

    await act(async () => setStartDate(startForWeek(6)));
    expect(weekButtons()).toHaveLength(12);
    expect(text(lost())).not.toContain("Set a start date");
    expect(weekButtons().map((week) => week.getAttribute("aria-pressed"))).toEqual(Array.from({ length: 12 }, () => "false"));
    expect(text(weekButton(5))).toBe("5Week 5");
    expect(text(weekButton(6))).toBe("6Week 6, this week");
    expect(text(weekButton(9))).toBe("9Week 9, the flex week");
    expect(lost().querySelector("[role='group']")?.getAttribute("aria-labelledby")).toBe(lost().querySelector("[role='group']")?.previousElementSibling?.id);
    expect(text(lost().querySelector("[role='group']")?.previousElementSibling)).toBe("Mark a week you lost");
  });

  it("strikes the week through on the strip, moves the rows after it a week later and spends the flex week", async () => {
    await act(async () => setStartDate(startForWeek(6)));
    page = await mount(<HomePage />);
    expect(tabs().map((tab) => tab.style.gridColumn)).toEqual(PLAN_AS_WRITTEN);

    await click(weekButton(4));
    expect(getStudy().lostWeeks).toEqual([4]);
    expect(weekButton(4).getAttribute("aria-pressed")).toBe("true");
    expect(said()).toBe("Week 4 is marked lost. The flex week takes it.");

    // Agents now holds weeks 4 to 6, production runs into week 9, and the flex row has no week left to draw.
    expect(tabs().map((tab) => tab.style.gridColumn)).toEqual(["1 / span 1", "2 / span 2", "4 / span 3", "7 / span 3", "10 / span 2", "12 / span 1"]);
    expect(all(page.container, "[role='tablist'] [data-lost]").map(text)).toEqual(["4"]);
    expect(all(page.container, "[role='tablist'] [data-flex-spent]").map(text)).toEqual(["9"]);
    expect(tabs().some((tab) => tab.hasAttribute("data-flex"))).toBe(false);
    expect(text(tabs()[2])).toContain("Weeks 4-6: Agents and customisation: Modules 5-6, this week, week 4 lost");
    expect(text(tabs()[3])).toContain("Weeks 7-9: Production: Modules 7-10, one focus a week, takes the flex week");
    // A lost week has no bar to fill, though it is behind.
    expect(page.container.querySelector("[role='tablist'] [data-lost]")?.getAttribute("data-state")).toBe("done");
    expect(page.container.querySelector("[role='tablist'] [data-lost] span:last-child")?.childElementCount).toBe(0);

    expect(text(weekButton(9))).toBe("9Week 9, the flex week, spent");
    expect(text(stage("lost-week-flex"))).toBe("The flex week is spent9Week 4 landed here. Weeks 5 to 9 each do the week before's work.");
  });

  it("shows the week before's work in every part of the page: headline, milestone, checkpoint and tools", async () => {
    // Week 7 as planned is production's second week: Module 8 and the eval gate.
    await act(async () => setStartDate(startForWeek(7)));
    page = await mount(<HomePage />);
    expect(text(panel().querySelector("h2"))).toBe("Production: Modules 7-10, one focus a week");
    expect(text(panel())).toContain("Week 7: Module 8 and the eval gate");
    expect(tile("/practice/design-round")?.textContent).toContain("Case 3");

    // With week 2 lost, week 7 does week 6's work: Module 7 and the tracing, with the design on Case 5.
    await click(weekButton(2));
    expect(text(page.container.querySelector("h1"))).toBe("Week 7 of 12");
    expect(text(band())).toContain(", on week 6's work");
    expect(text(panel().querySelector("h2"))).toBe("Production: Modules 7-10, one focus a week");
    expect(text(panel())).toContain("Week 6: Module 7, the cost, latency and GPU-memory arithmetic, and tracing on your RAG.");
    expect(text(panel())).not.toContain("Week 7: Module 8");
    expect(text(panel())).toContain("Weeks 7-9");
    expect(text(panel())).toContain("A week late");
    expect(all(panel(), "ul[aria-label='Modules to read'] a[data-now]").map((link) => link.getAttribute("href"))).toEqual(["/handbook/module-07"]);
    expect(text(thisWeek().querySelector("h2"))).toBe("This week Week 7 Week 6's work");
    expect(tile("/practice/design-round")?.textContent).toContain("Case 5");
    expect(tile("/practice/builds")?.textContent).toContain("Tracing and an eval gate on the RAG: stop at 5 hours");

    // A week earlier in the plan, the same calendar week would still be on Agents: milestone and checkpoint with it.
    await act(async () => setStartDate(startForWeek(6)));
    expect(text(band())).toContain(", on week 5's work");
    expect(text(band())).toContain("Agents and customisation: Modules 5-6");
    expect(text(panel().querySelector("h2"))).toBe("Agents and customisation: Modules 5-6");
    expect(text(panel().querySelector("section[aria-label='Deliverable']"))).toContain("An MCP server plus an agent with budgets");
    expect(all(panel(), "section[aria-label='Checkpoint'] li").map(text)[0]).toBe("Scripted agent runs passed: 0 of 3");
    expect(tiles()).toEqual(["/practice/builds", "/practice/design-round", "/practice/re-ask", "/practice/stories", "/practice/scoreboard"]);
    expect(tile("/practice/builds")?.textContent).toContain("MCP server and an agent with budgets: stop at 6 hours");
  });

  it("keeps a mock loop in the week it is booked for, and mock loop 2 in a flex week that is spent", async () => {
    await act(async () => {
      setStartDate(startForWeek(5));
      setWeekLost(4, true);
    });
    page = await mount(<HomePage />);
    // Week 5 holds week 4's work, and the loop booked for it.
    expect(tiles()).toEqual(["/practice/mocks", "/practice/builds", "/practice/design-round", "/practice/re-ask", "/practice/stories", "/practice/scoreboard"]);
    expect(tile("/practice/mocks")?.textContent).toContain("Mock loop 1: four 45-minute rounds");

    await act(async () => setStartDate(startForWeek(9)));
    expect(text(panel().querySelector("h2"))).toBe("Production: Modules 7-10, one focus a week");
    expect(text(panel())).toContain("Week 8: Module 9 and the threat model on paper");
    expect(tile("/practice/mocks")?.textContent).toContain("Mock loop 2: four 45-minute rounds");
    expect(tile("/practice/builds")?.textContent).toContain("Threat model of the agent: stop at 2 hours");
    expect(tile("/practice/design-round")?.textContent).toContain("Inside mock loop 2 this week");
    // From week 10 on nothing has moved.
    await act(async () => setStartDate(startForWeek(10)));
    expect(text(band())).not.toContain("'s work");
    expect(text(panel().querySelector("h2"))).toBe("System design practice: unseen prompts and the catalog");
  });

  it("takes the mark off again, and everything goes back to the plan as written", async () => {
    await act(async () => setStartDate(startForWeek(6)));
    page = await mount(<HomePage />);
    await click(weekButton(4));
    await click(weekButton(4));
    expect(getStudy().lostWeeks).toEqual([]);
    expect(said()).toBe("Week 4 is no longer marked lost.");
    expect(tabs().map((tab) => tab.style.gridColumn)).toEqual(PLAN_AS_WRITTEN);
    expect(all(page.container, "[role='tablist'] [data-lost], [role='tablist'] [data-flex-spent]")).toHaveLength(0);
    expect(text(band())).not.toContain("'s work");
    expect(text(panel().querySelector("h2"))).toBe("Production: Modules 7-10, one focus a week");
    expect(text(stage("lost-week-flex"))).toBe("First, spend the flex week9Week 9 is held free. A week that slips lands there.");
    expect(stage("lost-week-spent")).toBeNull();
  });

  it("marks the current week with one button, and says so where the week is named", async () => {
    await act(async () => setStartDate(startForWeek(6)));
    page = await mount(<HomePage />);
    await click(button("I lost this week"));
    expect(getStudy().lostWeeks).toEqual([6]);
    expect(weekButton(6).getAttribute("aria-pressed")).toBe("true");
    expect(text(band())).toContain(", marked lost");
    expect(text(thisWeek().querySelector("h2"))).toBe("This week Week 6 Marked lost");
    expect(text(panel())).toContain("Week 6 lost");
    // The week's own work is still what it shows: it is next week that does it again.
    expect(text(panel())).toContain("Week 6: Module 7");
    expect(text(tabs()[3])).toContain("Weeks 6-9: Production: Modules 7-10, one focus a week, this week, week 6 lost, takes the flex week");

    await click(button("Take the mark off week 6"));
    expect(getStudy().lostWeeks).toEqual([]);
    expect(button("I lost this week")).toBeDefined();
    expect(text(band())).not.toContain("marked lost");
  });

  it("keeps the marks when the page is opened again", async () => {
    await act(async () => {
      setStartDate(startForWeek(6));
      setWeekLost(3, true);
    });
    page = await mount(<HomePage />);
    expect(weekButtons().filter((week) => week.getAttribute("aria-pressed") === "true").map((week) => text(week))).toEqual(["3Week 3"]);
    expect(all(page.container, "[role='tablist'] [data-lost]").map(text)).toEqual(["3"]);
  });
});

describe("a week the flex week cannot take", () => {
  it("brings up the steps once the flex week is spent, for the next week that goes", async () => {
    await act(async () => setStartDate(startForWeek(6)));
    page = await mount(<HomePage />);
    expect(stage("lost-week-spent")).toBeNull();
    await click(weekButton(4));
    expect(text(stage("lost-week-spent")!.querySelector("h3"))).toBe("Lose another week? Cut in these steps");
    // No baseline yet: the rule is shown as written, with where to find the module.
    expect(steps()).toEqual(["1Stretch items", "2The module with your highest baseline scorebecomes a 30-minute skimTake the baseline to find which", "3That phase's buildbut still answer its questions"]);
    expect(stage("lost-week-spent")!.querySelector("a")?.getAttribute("href")).toBe("/practice/baseline");
  });

  it("names the module to skim from the baseline, and the build of its phase to drop", async () => {
    await act(async () => {
      setStartDate(startForWeek(7));
      // Module 8 is the highest of the modules still ahead; Module 2 scored as high, and is behind.
      recordBaseline(baseline("module-02", "module-08"));
      setWeekLost(3, true);
      setWeekLost(7, true);
    });
    page = await mount(<HomePage />);
    expect(text(stage("lost-week-flex"))).toBe("The flex week is spent9Week 3 landed here. Weeks 4 to 9 each do the week before's work.");
    expect(text(stage("lost-week-spent")!.querySelector("h3"))).toBe("Week 7 cannot land there: cut in these steps");
    expect(steps()).toEqual([
      "1Stretch items",
      "2Module 8becomes a 30-minute skimYour highest baseline: 2 of 2 cold",
      "3Tracing and an eval gate on the RAG; Threat model of the agentbut still answer the questions of Production",
    ]);
    expect(stage("lost-week-spent")!.querySelector("a")?.getAttribute("href")).toBe("/handbook/module-08");
    expect(said()).toBe("");

    // A build already at its finish line has nothing left to drop.
    const ops = BUILDS.find((build) => build.id === "ops")!;
    await act(async () => setBuild("ops", { done: ops.finish.map((line) => line.id) }));
    expect(steps()[2]).toBe("3Threat model of the agentbut still answer the questions of ProductionTracing and an eval gate on the RAG is already at its finish line");
  });

  it("never drops the RAG build, and says which modules scored level", async () => {
    await act(async () => {
      setStartDate(startForWeek(2));
      recordBaseline(baseline("module-03", "module-05", "module-09"));
      setWeekLost(1, true);
      setWeekLost(2, true);
    });
    page = await mount(<HomePage />);
    // Week 2 holds week 1's work, so only nothing is behind yet; Modules 1 and 2 scored nothing.
    expect(steps()).toEqual([
      "1Stretch items",
      "2Module 3becomes a 30-minute skimYour highest baseline: 2 of 2 cold, level with Modules 5 and 9",
      "3No build of Retrieval and context to dropbut still answer the questions of Retrieval and contextHybrid RAG with a reranker is never cut",
    ]);
  });

  it("applies to a week lost from the flex week on, which nothing can take", async () => {
    await act(async () => setStartDate(startForWeek(11)));
    page = await mount(<HomePage />);
    await click(weekButton(10));
    expect(said()).toBe("Week 10 is marked lost. The flex week cannot take it.");
    // Nothing moves: weeks 10 to 12 are never borrowed from.
    expect(tabs().map((tab) => tab.style.gridColumn)).toEqual(PLAN_AS_WRITTEN);
    expect(all(page.container, "[role='tablist'] [data-lost]").map(text)).toEqual(["10"]);
    expect(text(band())).not.toContain("'s work");
    expect(text(stage("lost-week-flex"))).toBe("First, spend the flex week9Week 9 is held free. A week that slips lands there.");
    expect(text(stage("lost-week-spent")!.querySelector("h3"))).toBe("Week 10 cannot land there: cut in these steps");

    await click(weekButton(10));
    await click(weekButton(9));
    expect(said()).toBe("Week 9 is marked lost. The flex week cannot take it.");
    expect(text(stage("lost-week-flex"))).toBe("First, spend the flex week9Week 9 is marked lost itself, so no week can land there.");
    expect(text(stage("lost-week-spent")!.querySelector("h3"))).toBe("Week 9 cannot land there: cut in these steps");
  });

  it("says when every module is already behind, so none is left to skim", async () => {
    await act(async () => {
      setStartDate(startForWeek(11));
      recordBaseline(baseline("module-05"));
      setWeekLost(11, true);
    });
    page = await mount(<HomePage />);
    expect(steps()[1]).toBe("2The module with your highest baseline scorebecomes a 30-minute skimEvery module is already behind you: nothing is left to skim");
  });
});

describe("the check on cutting Agents to two weeks", () => {
  const check = () => lost().querySelector<HTMLElement>("#lost-week-agents");

  it("is not shown until there is a baseline", async () => {
    page = await mount(<HomePage />);
    expect(check()).toBeNull();
  });

  it("keeps Agents at two weeks when the baseline does not score it lower than production", async () => {
    await act(async () => recordBaseline(baseline("module-05", "module-06", "module-07")));
    page = await mount(<HomePage />);
    expect(text(check())).toBe("Agents in two weeks, by your baselineModules 5-6: 100%Modules 7-10: 25%Agents is not lower: keep it at two weeks");
    expect(check()!.hasAttribute("data-give-back")).toBe(false);
  });

  it("gives the week back to Agents when the baseline scores Modules 5-6 lower than Modules 7-10", async () => {
    await act(async () => recordBaseline(baseline("module-07", "module-08", "module-09")));
    page = await mount(<HomePage />);
    expect(text(check())).toBe("Agents in two weeks, by your baselineModules 5-6: 0%Modules 7-10: 75%Agents scored lower: give its week back");
    expect(check()!.hasAttribute("data-give-back")).toBe(true);
  });
});
