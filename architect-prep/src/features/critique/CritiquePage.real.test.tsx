// @vitest-environment jsdom
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { critique } from "../../lib/content.ts";
import { recordBaseline, recordReask, resetStudy, setStartDate, BASELINE_IDS } from "../../lib/study.ts";
import { CritiquePage } from "./CritiquePage.tsx";
import { all, mount, text } from "./testing.tsx";

// The critique page on the critique the app ships with. The other page tests use a fixed critique; this one checks
// that the real one draws its figures, steps and compressed plans as the page promises.
vi.mock("../../lib/chat.ts", () => ({ useTutorName: () => "Claude", askClaude: vi.fn(), useScreenContext: vi.fn() }));

const DAY = 24 * 60 * 60 * 1000;
const isoDay = (at: number) => {
  const date = new Date(at);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
};

let page: Awaited<ReturnType<typeof mount>>;
beforeEach(() => {
  Element.prototype.scrollIntoView = vi.fn();
});
afterEach(async () => {
  await page?.unmount();
  await act(async () => resetStudy());
});

const card = (id: string) => page.container.querySelector<HTMLElement>(`#${id}`)!;
const section = (id: string) => page.container.querySelector<HTMLElement>(`section[aria-labelledby='${id}']`)!;
const click = (element: Element | null | undefined) => act(async () => (element as HTMLElement).click());
const button = (name: string, root: ParentNode) => all(root, "button").find((candidate) => text(candidate) === name);
const ring = () => page.container.querySelector("[role='img'][aria-label^='Improvements you have carried out']")?.getAttribute("aria-label");

describe("CritiquePage with the handbook's own critique", () => {
  it("has a critique to draw", () => {
    expect(critique?.gaps).toHaveLength(8);
    expect(critique?.improvements).toHaveLength(10);
  });

  it("draws the numbers of every gap as a figure on its card, read out in words", async () => {
    page = await mount(<CritiquePage />, "/critique");
    const figures = critique!.gaps.map((gap) => card(gap.id).querySelector("figure"));
    expect(figures.every(Boolean)).toBe(true);
    expect(figures.map((figure) => figure!.dataset.kind)).toEqual(["weeks", "bars", "units", "bars", "weeks", "bars", "split", "units"]);

    // 13.5 questions a week against 5.7.
    const load = card("G2").querySelector("figure")!;
    expect(text(load.querySelector("figcaption"))).toBe("Questions a week");
    expect(load.querySelector("[role='img']")?.getAttribute("aria-label")).toBe("Questions a week: Weeks 8-9, 13.5; Weeks 5-7, 5.7.");
    expect(text(load)).toContain("Weeks 8-913.5");
    expect(text(load)).toContain("Weeks 5-75.7");
    // The longer bar is the 13.5: the 5.7 is drawn to the same scale.
    const fills = all(load, "[role='img'] > span > span > span:last-child > span").map((fill) => Number.parseFloat(fill.style.width));
    expect(fills).toHaveLength(2);
    expect(fills[0]).toBe(100);
    expect(fills[1]).toBeCloseTo((5.7 / 13.5) * 100, 2);

    // A 12-week strip with designs only in weeks 10 to 12: two dots, two dots, three dots.
    const designs = card("G1").querySelector("figure")!;
    const weeks = all(designs, "[role='img'] > span > span");
    expect(weeks).toHaveLength(12);
    expect(weeks.map((week) => week.firstElementChild!.childElementCount)).toEqual([0, 0, 0, 0, 0, 0, 0, 0, 0, 2, 2, 3]);
    expect(weeks.filter((week) => week.hasAttribute("data-empty"))).toHaveLength(9);
  });

  it("keeps the reasoning of a gap behind its disclosure, under the figure", async () => {
    page = await mount(<CritiquePage />, "/critique");
    const gap = critique!.gaps[1]!;
    expect(text(card("G2"))).not.toContain(gap.detail);
    await click(card("G2").querySelector("button"));
    expect(text(card("G2"))).toContain(gap.detail);
  });

  it("shows the action of every improvement as numbered steps, above the link to its tool", async () => {
    page = await mount(<CritiquePage />, "/critique");
    for (const improvement of critique!.improvements) {
      const steps = all(card(improvement.id), "ol > li");
      expect(steps.length, improvement.id).toBeGreaterThanOrEqual(3);
      expect(text(steps[0]).startsWith("1"), improvement.id).toBe(true);
      // The full wording is not on the card until it is asked for.
      expect(text(card(improvement.id)), improvement.id).not.toContain(improvement.action);
    }
    const first = card("A1");
    expect(all(first, "ol > li").map(text)).toEqual([
      "1Case 1 on a 45-minute timer, recorded",
      "2One timed design every week through week 8",
      "3Three a week in weeks 10-11, two at 60 minutes",
      "4Mark each against the 8 steps the day after",
    ]);
    expect(first.querySelector("ol")?.getAttribute("aria-label")).toBe("What to do: A1");
    const tool = first.querySelector<HTMLAnchorElement>("a[href='/practice/design-round']")!;
    expect(first.querySelector("ol")!.compareDocumentPosition(tool) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    // The flex week and the cut order live on the plan page.
    expect(card("A8").querySelector("a[href='/#lost-week']")).not.toBeNull();

    await click(button("Read the action in full: A1", first));
    expect(text(first)).toContain(critique!.improvements[0]!.action);
  });

  it("draws each compressed plan as a strip of its weeks, with the weeks it gives up struck through", async () => {
    page = await mount(<CritiquePage />, "/critique");
    const compressed = section("compressed-plans");
    expect(all(compressed, "[role='tab']").map(text)).toEqual(["Eight-week plan", "Four-week plan", "Two-week plan"]);
    const strip = all(compressed, "ol[aria-label='Eight-week plan, week by week'] > li");
    expect(strip.map((block) => block.style.gridColumn)).toEqual(["1 / span 2", "3 / span 1", "4 / span 2", "6 / span 2", "8 / span 1", "9 / span 4"]);
    expect(text(strip.at(-1))).toContain("4 weeks cut");

    const periods = all(compressed, "ol[aria-label='Eight-week plan: what each period holds and what it cuts'] > li");
    expect(periods).toHaveLength(5);
    expect(all(periods[1]!, "s").map(text)).toEqual(["The MCP server and agent build"]);
    expect(text(periods[1])).toBe("2Week 3Modules 5-6Timed designs on Case 2 and Case 3Your flagship platform as the agent storyCut: The MCP server and agent build");
    // The last period cuts nothing more, and nothing in it is struck through.
    expect(all(periods[4]!, "s")).toHaveLength(0);
    expect(text(periods[4])).toContain("Nothing more: this is week 12 of the revised plan");

    // The prose is one disclosure away, whole.
    const row = critique!.compressedPlans[0]!.rows[0]!;
    expect(compressed.querySelector("table")).toBeNull();
    await click(button("Read the plan in full", compressed));
    expect(all(compressed, "table tbody tr")).toHaveLength(5);
    for (const sentence of [row.focus.split(". ")[0]!, row.cut.replace(/\.$/, "")]) expect(text(compressed.querySelector("table"))).toContain(sentence);
  });

  it("counts the improvements carried out, and draws the weekly re-ask as weeks kept out of weeks due", async () => {
    page = await mount(<CritiquePage />, "/critique");
    expect(ring()).toBe("Improvements you have carried out: 0 of 10");
    // Until a re-ask is due there is no share to draw.
    expect(card("A7").querySelector("a[href='/practice/re-ask']")?.parentElement?.querySelector("[aria-hidden='true'] > span[style]")).toBeNull();

    await act(async () => {
      // Week 6: the calendar is started (A3, and the flex week of A8), the baseline is taken (A2), and the re-ask
      // was run in three of the five weeks it was due, this week among them (A7).
      setStartDate(isoDay(Date.now() - 36 * DAY));
      recordBaseline(Object.fromEntries(BASELINE_IDS.map((id) => [id, true])));
      for (const week of [2, 3, 6]) recordReask({ asked: 15, clean: 12, kind: "re-ask" }, Date.now() - (6 - week) * 7 * DAY);
    });
    expect(ring()).toBe("Improvements you have carried out: 4 of 10");
    const reask = card("A7");
    expect(text(reask)).toContain("Done: Run this week, nothing on the list");
    const bars = all(reask, "span[aria-hidden='true'] > span[style]").map((fill) => fill.style.width);
    expect(bars).toEqual(["60%"]);
    // The flex week reads as free until a week is lost.
    expect(text(card("A8"))).toContain("Done: Flex week free");
  });
});
