// @vitest-environment jsdom
import { act } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { critique } from "../../lib/content.ts";
import { resetProgress } from "../../lib/progress.ts";
import { resetStudy, setStartDate } from "../../lib/study.ts";
import { all, mount, text } from "../critique/testing.tsx";
import { HomePage } from "./HomePage.tsx";
import { isoDay } from "./weekModel.ts";

// The plan page on the content the app ships with: the handbook's plan and the critique's revised plan.
// The other page tests use a fixed critique; this one checks that the real one draws as the page promises.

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
// Radix keeps an empty, hidden panel in the page for every row that is not on show.
const panel = () => page.container.querySelector<HTMLElement>("[role='tabpanel'][data-state='active']")!;
const choose = (tab: HTMLElement) => act(async () => tab.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true, button: 0 })));
const click = (element: Element | null | undefined) => act(async () => (element as HTMLElement).click());
const button = (name: string) => all(page.container, "button").find((candidate) => text(candidate) === name);

describe("HomePage with the handbook's own critique", () => {
  it("has a critique to draw", () => {
    expect(critique?.revisedPlan).toHaveLength(7);
  });

  it("groups the twelve weeks into the seven rows of the revised plan, with week 9 as the flex week", async () => {
    page = await mount(<HomePage />);
    expect(tabs().map((tab) => tab.style.gridColumn)).toEqual(["1 / span 1", "2 / span 2", "4 / span 2", "6 / span 3", "9 / span 1", "10 / span 2", "12 / span 1"]);
    expect(tabs().filter((tab) => tab.hasAttribute("data-flex")).map((tab) => text(tab))).toEqual(["9FlexWeek 9: Flex week and mock loop 2"]);
    expect(text(page.container.querySelector("header"))).toContain("Week 1: Baseline, foundations and your story");
  });

  it("names the row of the current week in the hero", async () => {
    await act(async () => setStartDate(startForWeek(7)));
    page = await mount(<HomePage />);
    expect(text(page.container.querySelector("h1"))).toBe("Week 7 of 12");
    expect(text(page.container.querySelector("header"))).toContain("Production: Modules 7-10, one focus a week");
    expect(text(panel().querySelector("h2"))).toBe("Production: Modules 7-10, one focus a week");
  });

  it("shows a row at a glance: one line of focus, the build, the checkpoint as a checklist, the changes as redlines", async () => {
    page = await mount(<HomePage />);
    await choose(tabs()[1]!);
    const row = critique!.revisedPlan[1]!;
    expect(text(panel().querySelector("h2"))).toBe("Retrieval and context: Modules 3-4");
    // The focus is four sentences long: one is shown, the rest wait behind a disclosure.
    expect(text(panel())).toContain("Modules 3-4 and the RAG build, capped at 8 hours");
    expect(text(panel())).not.toContain("Write three-point pointers");
    expect(text(panel().querySelector("section[aria-label='Deliverable'] h3"))).toBe("Build");
    expect(all(panel(), "section[aria-label='Checkpoint'] li")).toHaveLength(3);
    expect(all(panel(), "section[aria-label='What changed from the original plan'] li").map(text)).toEqual([
      "Starts a week earlier",
      "The build gains an 8-hour cap, a naive run to beat and a written story",
      "The weekly timed design, the re-ask and the story rehearsal are new",
    ]);

    await click(button("Read the full focus"));
    expect(text(panel())).toContain(row.focus);
  });

  it("keeps every visible paragraph of a row to two sentences or fewer", async () => {
    page = await mount(<HomePage />);
    for (const tab of tabs()) {
      await choose(tab);
      for (const paragraph of all(panel(), "p")) {
        const stops = text(paragraph).match(/[.!?](\s|$)/g) ?? [];
        expect(stops.length, text(paragraph)).toBeLessThanOrEqual(2);
      }
    }
  });

  it("keeps the critique's own wording of the lost-week rule behind a disclosure, with a link to it", async () => {
    page = await mount(<HomePage />);
    const lost = page.container.querySelector<HTMLElement>("#lost-week")!;
    expect(lost.querySelector("a")?.getAttribute("href")).toBe("/critique#A8");
    expect(text(lost)).not.toContain("Cut the Agents phase from three weeks to two");
    await click(button("Read the rule as the critique wrote it"));
    expect(text(lost)).toContain("Cut the Agents phase from three weeks to two");
  });

  it("leads the production row with the sentence of the week it is, and links the modules it studies", async () => {
    const lead: Record<number, string> = {
      6: "Week 6: Module 7, the cost, latency and GPU-memory arithmetic, and tracing on your RAG.",
      7: "Week 7: Module 8 and the eval gate (5 hours with the tracing).",
      8: "Week 8: Module 9 and the threat model on paper (2 hours), plus Module 10's five questions.",
    };
    const reading: Record<number, string[]> = { 6: ["Module 7"], 7: ["Module 8"], 8: ["Module 9", "Module 10"] };
    page = await mount(<HomePage />);
    for (const week of [6, 7, 8]) {
      await act(async () => setStartDate(startForWeek(week)));
      expect(text(page.container.querySelector("h1"))).toBe(`Week ${week} of 12`);
      expect(text(panel().querySelector("header > p:nth-of-type(2)")), `week ${week}`).toBe(lead[week]);
      for (const other of [6, 7, 8].filter((candidate) => candidate !== week)) expect(text(panel())).not.toContain(`Week ${other}:`);
      const modules = all(panel(), "ul[aria-label='Modules to read'] a");
      expect(modules.map((link) => link.getAttribute("href"))).toEqual(["/handbook/module-07", "/handbook/module-08", "/handbook/module-09", "/handbook/module-10"]);
      expect(modules.filter((link) => link.hasAttribute("data-now")).map((link) => text(link).replace(", this week's", ""))).toEqual(reading[week]);
    }
  });

  it("links every study row to its modules, and gives none to the rows that study no new one", async () => {
    page = await mount(<HomePage />);
    const links = async (tab: HTMLElement) => {
      await choose(tab);
      return all(panel(), "ul[aria-label='Modules to read'] a").map((link) => link.getAttribute("href"));
    };
    expect(await links(tabs()[0]!)).toEqual(["/handbook/module-01", "/handbook/module-02"]);
    expect(await links(tabs()[1]!)).toEqual(["/handbook/module-03", "/handbook/module-04"]);
    expect(await links(tabs()[2]!)).toEqual(["/handbook/module-05", "/handbook/module-06"]);
    for (const tab of tabs().slice(4)) expect(await links(tab)).toEqual([]);
    // A row studied as a whole marks no module as this week's.
    await choose(tabs()[1]!);
    expect(all(panel(), "ul[aria-label='Modules to read'] a[data-now]")).toHaveLength(0);
  });

  it("shows what moved from the original plan when the two are compared", async () => {
    page = await mount(<HomePage />);
    await click(button("Compare with the handbook's original plan"));
    expect(all(page.container, "ol[aria-label='Revised plan, week by week'] > li").map((block) => block.dataset.phase)).toEqual(["1", "2", "3", "4", "new", "5", "6"]);
    expect(all(page.container, "figure > figcaption li").map(text)).toEqual([
      "Foundations 1 week shorter",
      "Retrieval starts 1 week earlier",
      "Agents 1 week shorter, starts 1 week earlier",
      "Production 1 week longer, starts 2 weeks earlier",
      "Flex week new",
    ]);
    expect(all(page.container, "ol[role='list'] > li")).toHaveLength(6);
  });
});
