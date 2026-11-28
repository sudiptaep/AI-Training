// @vitest-environment jsdom
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { critique } from "../../../server/testing/fixtures.ts";
import { critiqueToMarkdown } from "../../../shared/render.ts";
import { askClaude, useScreenContext } from "../../lib/chat.ts";
import { recordDesignRound, resetStudy, setStartDate } from "../../lib/study.ts";
import { CritiquePage } from "./CritiquePage.tsx";
import { all, mount, nextFrame, text } from "./testing.tsx";

// The page under test with a fixed critique, whatever content/plan-critique.json holds today.
// The handbook's own study plan stays: its six phases are the "before" of the two calendars.
vi.mock("../../lib/content.ts", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../lib/content.ts")>();
  const fixtures = await import("../../../server/testing/fixtures.ts");
  return { ...actual, critique: fixtures.critique };
});
vi.mock("../../lib/chat.ts", () => ({ useTutorName: () => "Claude", askClaude: vi.fn(), useScreenContext: vi.fn() }));

let page: Awaited<ReturnType<typeof mount>>;

beforeEach(() => {
  // jsdom has no layout, so it does not implement scrolling.
  Element.prototype.scrollIntoView = vi.fn();
});
afterEach(async () => {
  await page?.unmount();
  await act(async () => resetStudy());
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

const button = (name: string, root: ParentNode = page.container) => all(root, "button").find((candidate) => text(candidate) === name);
const click = (element: Element | null | undefined) => act(async () => (element as HTMLElement).click());
const section = (id: string) => page.container.querySelector<HTMLElement>(`section[aria-labelledby='${id}']`)!;
const marksOn = (id: string) => all(page.container, `#${id} a`).map((link) => `${link.dataset.kind}:${link.getAttribute("href")}`);
const ring = () => page.container.querySelector("[role='img'][aria-label^='Improvements you have carried out']")?.getAttribute("aria-label");

describe("CritiquePage", () => {
  it("opens with the verdict and the tallies of the review, each a link to its section", async () => {
    page = await mount(<CritiquePage />, "/critique");
    expect(text(page.container.querySelector("h1"))).toBe("Plan critique");
    expect(text(page.container.querySelector("header"))).toContain(critique.verdict);
    // The fixture's verdict is one short sentence, so there is nothing more to open.
    expect(button("Read the full verdict")).toBeUndefined();
    const tallies = all(page.container, "ul[aria-label='What the review found'] a");
    expect(tallies.map((link) => `${text(link)} -> ${link.getAttribute("href")}`)).toEqual(["3 strengths -> #strengths", "3 gaps -> #gaps", "3 improvements -> #improvements"]);
  });

  it("has the seven sections in order, each with an id for deep links", async () => {
    page = await mount(<CritiquePage />, "/critique");
    const headings = all(page.container, "h2");
    expect(headings.map((heading) => heading.id)).toEqual(["scorecard", "plan", "revised-plan", "gaps", "improvements", "strengths", "compressed-plans"]);
    expect(headings.map(text)).toEqual(["Scorecard", "Before and after", "Revised 12-week plan", "Gaps 3", "Improvements 3", "Strengths 3", "Compressed plans"]);
    expect(headings.every((heading) => heading.tabIndex === -1)).toBe(true);
  });

  it("gives the scorecard as a radar chart with the same scores as a list", async () => {
    page = await mount(<CritiquePage />, "/critique");
    const chart = section("scorecard").querySelector("[role='img']");
    expect(chart?.getAttribute("aria-label")).toBe("Radar chart of the scores, each out of 5: Coverage 4, Practice 2, Feedback 2.");
    const rows = all(section("scorecard"), "li");
    expect(rows).toHaveLength(critique.scorecard.length);
    expect(text(rows[0])).toContain("Coverage");
    expect(text(rows[0])).toContain("4 of 5");
    expect(all(rows[0]!, "[aria-hidden='true'] > span")).toHaveLength(5);
    expect(all(rows[0]!, "[data-filled]")).toHaveLength(4);
  });

  it("opens the reason for the weakest score first, and another when its row is chosen", async () => {
    page = await mount(<CritiquePage />, "/critique");
    const rows = all(section("scorecard"), "li");
    const toggle = (row: HTMLElement) => row.querySelector("button")!;
    expect(rows.map((row) => toggle(row).getAttribute("aria-expanded"))).toEqual(["false", "true", "false"]);
    expect(text(rows[1])).toContain("Mock interviews start in week 11.");
    expect(text(rows[0])).not.toContain("Every module has a slot.");

    await click(toggle(rows[0]!));
    expect(toggle(rows[0]!).getAttribute("aria-expanded")).toBe("true");
    expect(toggle(rows[1]!).getAttribute("aria-expanded")).toBe("false");
    expect(text(rows[0])).toContain("Every module has a slot.");
  });

  it("draws the radar once the chart's box has been measured", async () => {
    vi.stubGlobal(
      "ResizeObserver",
      class {
        constructor(private readonly report: (entries: { contentRect: { width: number } }[]) => void) {}
        observe() {
          this.report([{ contentRect: { width: 320 } }]);
        }
        disconnect() {}
      },
    );
    page = await mount(<CritiquePage />, "/critique");
    const drawing = section("scorecard").querySelector("[role='img'] svg");
    expect(drawing).not.toBeNull();
    expect(drawing?.getAttribute("width")).toBe("320");
    // One spoke per dimension, labelled with its short name; the weakest, which is open in the list, is in heavy type.
    const labels = all(drawing!, "text");
    expect(labels.map(text)).toEqual(["Coverage", "Practice", "Feedback"]);
    expect(labels.map((label) => label.getAttribute("font-weight"))).toEqual(["520", "700", "520"]);
    // The shape itself: one closed outline through the three scores.
    expect(drawing!.querySelectorAll(".recharts-radar-polygon path, path.recharts-polygon").length).toBeGreaterThan(0);
  });

  it("draws the original plan above the revised one, week by week", async () => {
    page = await mount(<CritiquePage />, "/critique");
    const strip = (label: string) => all(section("plan"), `ol[aria-label='${label}'] > li`);
    const original = strip("Original plan, week by week");
    expect(original.map((block) => block.dataset.phase)).toEqual(["1", "2", "3", "4", "5", "6"]);
    expect(original.map((block) => block.style.gridColumn)).toEqual(["1 / span 2", "3 / span 2", "5 / span 3", "8 / span 2", "10 / span 2", "12 / span 1"]);
    expect(text(original[2])).toContain("3 Agents: weeks 5-7");
    // The fixture's four blocks share no words with the handbook's phases, so each is drawn as new.
    const revised = strip("Revised plan, week by week");
    expect(revised.map((block) => block.style.gridColumn)).toEqual(["1 / span 3", "4 / span 3", "7 / span 3", "10 / span 3"]);
    expect(revised.every((block) => block.dataset.phase === "new")).toBe(true);
  });

  it("lists what moved, with the marks pinned to each phase and the rest on the whole plan", async () => {
    page = await mount(<CritiquePage />, "/critique");
    const table = section("plan").querySelector("table")!;
    expect(all(table, "thead th").map(text)).toEqual(["Phase", "Original", "Revised", "What moved", "Marks"]);
    expect(all(table, "tbody tr[id]").map((row) => row.id)).toEqual(["phase-1", "phase-2", "phase-3", "phase-4", "phase-5", "phase-6"]);
    expect(text(table.querySelector("#phase-1 th"))).toBe("Phase 1: Foundations");
    expect(all(table, "#phase-1 td").slice(0, 3).map(text)).toEqual(["OriginalWeeks 1-2", "RevisedDropped", "What movedRemoved"]);
    expect(marksOn("phase-1")).toEqual(["gap:#G3", "improvement:#A3"]);
    expect(marksOn("phase-6")).toEqual(["strength:#S3", "gap:#G2"]);
    expect(text(page.container.querySelector("#phase-3"))).toContain("Nothing marked");
    expect(marksOn("whole-plan")).toEqual(["strength:#S1", "gap:#G1", "improvement:#A1", "improvement:#A2"]);
  });

  it("shows the revised plan a row a line, with the full table behind a disclosure", async () => {
    page = await mount(<CritiquePage />, "/critique");
    const revised = section("revised-plan");
    expect(all(revised, "ol > li").map(text)).toEqual(["Weeks 1-3Block 1Unchanged", "Weeks 4-6Block 2Unchanged", "Weeks 7-9Block 3Unchanged", "Weeks 10-12Block 4Unchanged"]);
    expect(revised.querySelector("a")?.getAttribute("href")).toBe("/");
    expect(revised.querySelector("table")).toBeNull();

    await click(button("Show the focus, deliverable and checkpoint of every row"));
    const table = revised.querySelector("table")!;
    expect(all(table, "thead th").map(text)).toEqual(["Weeks", "Focus", "Deliverable", "Checkpoint", "What changed"]);
    expect(all(table, "thead th").every((cell) => cell.getAttribute("scope") === "col")).toBe(true);
    expect(all(table, "tbody tr")).toHaveLength(critique.revisedPlan.length);
    expect(text(table.querySelector("tbody th[scope='row']"))).toBe("Weeks 1-3");
  });

  it("shows each gap with the improvements that close it, and its reasoning behind a disclosure", async () => {
    page = await mount(<CritiquePage />, "/critique");
    for (const gap of critique.gaps) {
      const card = page.container.querySelector<HTMLElement>(`#${gap.id}`)!;
      expect(card.dataset.kind).toBe("gap");
      expect(text(card.querySelector("h3"))).toBe(`${gap.id} ${gap.title}`);
      expect(text(card)).not.toContain(gap.detail);
    }
    const first = page.container.querySelector<HTMLElement>("#G1")!;
    expect(all(first, "a").map((link) => link.getAttribute("href"))).toEqual(["#A1", "#whole-plan"]);
    expect(text(first)).toContain("Closed by");

    const toggle = first.querySelector("button")!;
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    await click(toggle);
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    expect(text(first)).toContain("Early modules are never revisited.");
    expect(text(first.querySelector("blockquote"))).toBe("Page 3 figure.");
  });

  it("shows each improvement with its impact, effort, timing, place in the app and the learner's standing", async () => {
    page = await mount(<CritiquePage />, "/critique");
    const first = page.container.querySelector<HTMLElement>("#A1")!;
    expect(text(first.querySelector("h3"))).toBe("A1 Weekly review");
    expect(text(first)).toContain("High impact");
    expect(text(first)).toContain("Low effort");
    expect(text(first)).toContain("When: Every week");
    expect(text(first)).toContain("Closes");
    // A1 lives in the timed design round; nothing has been recorded there yet.
    expect(all(first, "a").map((link) => `${text(link)} -> ${link.getAttribute("href")}`)).toEqual(["Gap G1 -> #G1", "Open the tool: Timed design round -> /practice/design-round"]);
    expect(text(first)).toContain("No rounds yet");
    // The action is long text: closed until asked for.
    expect(text(first)).not.toContain("Re-answer five old questions every Friday.");
    await click(first.querySelector("button"));
    expect(text(first)).toContain("Re-answer five old questions every Friday.");

    // A3 is the calendar itself, so its link goes to the plan.
    const third = page.container.querySelector<HTMLElement>("#A3")!;
    expect(text(third)).toContain("Medium impact");
    expect(text(third.querySelector("a[href='/']"))).toBe("See it in the plan: Revised calendar");
    expect(text(third)).toContain("Set your start date");
  });

  it("follows the practice record: the standing on each card and the count of improvements carried out", async () => {
    page = await mount(<CritiquePage />, "/critique");
    expect(ring()).toBe("Improvements you have carried out: 0 of 3");
    await act(async () => {
      recordDesignRound({ prompt: "Case 1", plannedMinutes: 45, usedMinutes: 44, scores: [2, 2, 2, 2, 1, 1, 1, 1], notes: "", ranBy: "self" });
      setStartDate("2026-11-02");
    });
    expect(text(page.container.querySelector("#A1"))).toContain("1 of 13 rounds, 1 at 12 or more");
    expect(text(page.container.querySelector("#A3"))).toContain("Done: Calendar started");
    expect(ring()).toBe("Improvements you have carried out: 1 of 3");
  });

  it("lights up the other end of a link while a gap or an improvement is pointed at", async () => {
    page = await mount(<CritiquePage />, "/critique");
    const card = (id: string) => page.container.querySelector<HTMLElement>(`#${id}`)!;
    await act(async () => {
      card("G2").dispatchEvent(new MouseEvent("mouseover", { bubbles: true }));
    });
    expect(all(page.container, "[data-linked]").map((linked) => linked.id)).toEqual(["A2"]);
    await act(async () => {
      card("G2").dispatchEvent(new MouseEvent("mouseout", { bubbles: true }));
    });
    expect(all(page.container, "[data-linked]")).toHaveLength(0);

    // With the keyboard: following a gap's mark lands on the improvement, which lights up the gap it closes.
    await click(card("G1").querySelector("a[href='#A1']"));
    expect(document.activeElement?.id).toBe("A1");
    expect(all(page.container, "[data-linked]").map((linked) => linked.id)).toEqual(["G1"]);
  });

  it("shows strengths as compact cards with their reasoning behind a disclosure", async () => {
    page = await mount(<CritiquePage />, "/critique");
    const cards = all(section("strengths"), "li[data-kind='strength']");
    expect(cards.map((card) => card.id)).toEqual(["S1", "S2", "S3"]);
    expect(text(cards[1]!.querySelector("h3"))).toBe("S2 RAG gets the most time");
    expect(cards[1]!.querySelector("a")?.getAttribute("href")).toBe("#phase-2");
    expect(text(cards[1])).not.toContain("The highlighted phase matches interview weight.");
    await click(cards[1]!.querySelector("button"));
    expect(text(cards[1])).toContain("The highlighted phase matches interview weight.");
    expect(text(cards[1]!.querySelector("blockquote"))).toBe("Page 3 figure.");
  });

  it("shows the compressed plans as tabs, each a strip of its weeks with what it cuts struck through", async () => {
    page = await mount(<CritiquePage />, "/critique");
    const compressed = section("compressed-plans");
    const tabs = all(compressed, "[role='tab']");
    expect(tabs.map(text)).toEqual(["Four-week plan"]);
    expect(tabs[0]?.getAttribute("aria-selected")).toBe("true");
    expect(text(compressed.querySelector("[role='tabpanel']"))).toContain("Use it when the interview is a month away.");

    // Four of the twelve weeks are used, in two periods; the other eight are drawn as cut.
    const strip = all(compressed, "ol[aria-label='Four-week plan, week by week'] > li");
    expect(strip.map((block) => block.style.gridColumn)).toEqual(["1 / span 1", "2 / span 3", "5 / span 8"]);
    expect(strip.map(text)).toEqual(["1Week 11", "2Weeks 2-4234", "8 weeks cut from the twelve56789101112"]);
    expect(all(strip[2]!, "s").map(text)).toEqual(["5", "6", "7", "8", "9", "10", "11", "12"]);

    // A line per period: what it holds, and what it cuts, struck through.
    const periods = all(compressed, "ol[aria-label='Four-week plan: what each period holds and what it cuts'] > li");
    expect(periods.map(text)).toEqual(["1Week 1Modules 1-4Cut: Optional reading", "2Weeks 2-4Design practiceCut: The capstone build"]);
    expect(all(periods[1]!, "s").map(text)).toEqual(["The capstone build"]);
  });

  it("keeps the full wording of a compressed plan in a table behind a disclosure", async () => {
    page = await mount(<CritiquePage />, "/critique");
    const compressed = section("compressed-plans");
    expect(compressed.querySelector("table")).toBeNull();
    await click(button("Read the plan in full", compressed));
    const table = compressed.querySelector("table")!;
    expect(all(table, "thead th").map(text)).toEqual(["Period", "Focus", "What to cut"]);
    expect(all(table, "tbody tr")).toHaveLength(2);
    expect(all(table, "tbody tr:first-child td").map((cell) => cell.dataset.tone)).toEqual([undefined, "redline"]);
  });

  it("draws no figure and no steps for findings it has no table for", async () => {
    page = await mount(<CritiquePage />, "/critique");
    // The fixture reuses the ids G1 and A1 for findings that say something else.
    expect(all(page.container, "#G1 figure")).toHaveLength(0);
    expect(all(page.container, "#A1 ol")).toHaveLength(0);
  });

  it("moves to a finding and focuses it when its mark is selected", async () => {
    page = await mount(<CritiquePage />, "/critique");
    await click(page.container.querySelector("#phase-6 a[href='#G2']"));
    expect(document.activeElement?.id).toBe("G2");
    expect(Element.prototype.scrollIntoView).toHaveBeenCalled();
  });

  it("leaves this page where it is when a mark is opened in another tab", async () => {
    page = await mount(<CritiquePage />, "/critique");
    const mark = page.container.querySelector<HTMLAnchorElement>("#phase-6 a[href='#G2']")!;
    await act(async () => {
      mark.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, ctrlKey: true }));
    });
    expect(document.activeElement?.id).not.toBe("G2");
    expect(Element.prototype.scrollIntoView).not.toHaveBeenCalled();
  });

  it("goes to the phase named in the address on arrival", async () => {
    page = await mount(<CritiquePage />, "/critique#phase-5");
    await nextFrame();
    expect(document.activeElement?.id).toBe("phase-5");
  });

  it("tells the tutor what is on screen and opens it with a first question", async () => {
    page = await mount(<CritiquePage />, "/critique");
    expect(useScreenContext).toHaveBeenCalledWith({ kind: "plan-critique" }, "Plan critique");
    await click(button("Ask Claude about this"));
    expect(askClaude).toHaveBeenCalledWith({
      context: { kind: "plan-critique" },
      label: "Plan critique",
      draft: "Which improvement should I do first, and why?",
    });
  });

  it("copies and downloads the critique as Markdown", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    const blobs: Blob[] = [];
    URL.createObjectURL = vi.fn((blob: Blob) => (blobs.push(blob), "blob:test"));
    URL.revokeObjectURL = vi.fn();
    let fileName = "";
    const anchorClick = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
      fileName = this.download;
    });

    page = await mount(<CritiquePage />, "/critique");
    await click(button("Copy as Markdown"));
    expect(writeText).toHaveBeenCalledWith(critiqueToMarkdown(critique));
    expect(button("Copied")).toBeDefined();

    await click(button("Download Markdown"));
    expect(fileName).toBe("plan-critique.md");
    expect(blobs[0]?.type).toContain("text/markdown");
    anchorClick.mockRestore();
  });
});
