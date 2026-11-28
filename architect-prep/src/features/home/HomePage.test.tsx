// @vitest-environment jsdom
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { recordAnswer, resetProgress, setLastSection } from "../../lib/progress.ts";
import { getStudy, markTopicOpened, recordDesignRound, resetStudy, setStartDate } from "../../lib/study.ts";
import { allTopics } from "../../lib/content.ts";
import { all, mount, nextFrame, text } from "../critique/testing.tsx";
import { HomePage } from "./HomePage.tsx";
import { WEIGHT_NOTE } from "./homeModel.ts";
import { formatDay, isoDay } from "./weekModel.ts";

// The real handbook and study plan, with a fixed critique (four rows of three weeks each) and a two-question quiz
// bank (both in Module 4), so the page is tested the same way whatever content has been generated so far.
vi.mock("../../lib/content.ts", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../lib/content.ts")>();
  const fixtures = await import("../../../server/testing/fixtures.ts");
  const bank = [fixtures.hybridSearchQuestion, { ...fixtures.hybridSearchQuestion, id: "module-04-q02" }];
  return {
    ...actual,
    critique: fixtures.critique,
    questions: bank,
    questionsFor: (id: string) => bank.filter((question) => question.sectionId === id),
    getQuestion: (id: string) => bank.find((question) => question.id === id),
  };
});

const DAY = 24 * 60 * 60 * 1000;
/** A start date that puts today in the given week of the plan, on its second day. */
const startForWeek = (week: number) => isoDay(Date.now() - ((week - 1) * 7 + 1) * DAY);

let page: Awaited<ReturnType<typeof mount>>;
beforeEach(() => {
  // jsdom has no layout, so it does not implement scrolling.
  Element.prototype.scrollIntoView = vi.fn();
});
afterEach(async () => {
  await page?.unmount();
  await act(async () => {
    resetProgress();
    resetStudy();
  });
});

const button = (name: string) => all(page.container, "button").find((candidate) => text(candidate) === name);
const click = (element: Element | null | undefined) => act(async () => (element as HTMLElement).click());
const hrefs = (root: ParentNode) => all(root, "a").map((link) => link.getAttribute("href"));
/** The Prussian band at the top of the page. Panels further down have headers of their own. */
const band = () => page.container.querySelector<HTMLElement>("header")!;
const tabs = () => all(page.container, "[role='tab']");
// Radix keeps an empty, hidden panel in the page for every row that is not on show.
const panel = () => page.container.querySelector<HTMLElement>("[role='tabpanel'][data-state='active']")!;
/** Radix tabs are chosen on mouse down, not on click. */
const choose = (tab: HTMLElement) => act(async () => tab.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true, button: 0 })));
const cells = (state: string) => all(page.container, `[role='tablist'] [data-state='${state}']`).map(text);
const rings = () => all(page.container, "[role='group'][aria-label='Your progress'] [role='img']").map((ring) => ring.getAttribute("aria-label"));
const tiles = () => all(page.container, "section ul > li > a[href^='/practice/']");
const stations = () => all(page.container, "ol[role='list'] > li");

describe("HomePage before the plan has a start date", () => {
  it("asks for the first day of week 1 and shows where the plan starts", async () => {
    page = await mount(<HomePage />);
    expect(text(page.container.querySelector("h1"))).toBe("12 weeks from the day you choose");
    expect(text(page.container.querySelector("header"))).toContain("Week 1: Block 1");
    const date = page.container.querySelector<HTMLInputElement>("input[type='date']")!;
    expect(text(page.container.querySelector(`label[for='${date.id}']`))).toBe("First day of week 1");
    expect(date.value).toBe(isoDay(Date.now()));
    expect(button("Start the plan")).toBeDefined();
    expect(button("Change the start date")).toBeUndefined();
  });

  it("draws the twelve weeks in the rows of the revised plan, none of them filled yet", async () => {
    page = await mount(<HomePage />);
    expect(tabs().map(text)).toEqual(["123Block 1Weeks 1-3: Block 1", "456Block 2Weeks 4-6: Block 2", "789Block 3Weeks 7-9: Block 3", "101112Block 4Weeks 10-12: Block 4"]);
    expect(tabs().map((tab) => tab.style.gridColumn)).toEqual(["1 / span 3", "4 / span 3", "7 / span 3", "10 / span 3"]);
    expect(cells("ahead")).toHaveLength(12);
    expect(cells("done")).toHaveLength(0);
    // The first row is on show, because that is where the plan starts.
    expect(tabs().map((tab) => tab.getAttribute("aria-selected"))).toEqual(["true", "false", "false", "false"]);
    expect(text(panel().querySelector("h2"))).toBe("Block 1");
  });

  it("shows week 1's practice tools", async () => {
    page = await mount(<HomePage />);
    expect(tiles().map((tile) => tile.getAttribute("href"))).toEqual([
      "/practice/baseline",
      "/practice/mocks",
      "/practice/design-round",
      "/practice/re-ask",
      "/practice/stories",
      "/practice/scoreboard",
    ]);
    const heading = all(page.container, "h2").find((candidate) => text(candidate).startsWith("Week 1"));
    expect(text(heading)).toBe("Week 1 Where you start");
    expect(text(tiles()[0])).toBe("Cold baseline33 questions cold, before you read anythingNot taken yet");
    expect(text(tiles()[2])).toContain("Every week");
    expect(page.container.querySelector("a[href='/practice']")).not.toBeNull();
  });

  it("starts the plan from the date field, says so, and keeps focus on the page", async () => {
    page = await mount(<HomePage />);
    const date = page.container.querySelector<HTMLInputElement>("input[type='date']")!;
    const chosen = startForWeek(2);
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(date, chosen);
      date.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await act(async () => {
      date.form!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    });
    expect(getStudy().startDate).toBe(chosen);
    expect(text(page.container.querySelector("h1"))).toBe("Week 2 of 12");
    expect(text(page.container.querySelector("[role='status']"))).toBe(`The plan starts on ${formatDay(chosen)}.`);
    expect(page.container.querySelector("input[type='date']")).toBeNull();
    expect(document.activeElement).toBe(button("Change the start date"));
  });
});

describe("HomePage while the plan runs", () => {
  it("says which week it is, with the title of that week's row", async () => {
    await act(async () => setStartDate(startForWeek(5)));
    page = await mount(<HomePage />);
    expect(text(page.container.querySelector("h1"))).toBe("Week 5 of 12");
    const band = text(page.container.querySelector("header"));
    expect(band).toContain("Block 2");
    expect(band).toContain(`Started ${formatDay(startForWeek(5))}, day `);
    expect(band).toMatch(/, day [1-7] of 7 this week/);
  });

  it("fills the weeks behind, marks the current week, and shows that week's row", async () => {
    await act(async () => setStartDate(startForWeek(5)));
    page = await mount(<HomePage />);
    expect(cells("done")).toEqual(["1", "2", "3", "4"]);
    expect(cells("now")).toEqual(["5"]);
    expect(cells("ahead")).toHaveLength(7);
    expect(tabs().map((tab) => tab.dataset.progress)).toEqual(["done", "now", "ahead", "ahead"]);
    expect(text(tabs()[0])).toContain("Weeks 1-3: Block 1, done");
    expect(text(tabs()[1])).toContain("Weeks 4-6: Block 2, this week");
    expect(tabs()[1]?.getAttribute("aria-selected")).toBe("true");
    expect(text(panel())).toContain("This week");
  });

  it("shows a chosen row's focus, deliverable and checkpoint", async () => {
    await act(async () => setStartDate(startForWeek(5)));
    page = await mount(<HomePage />);
    await choose(tabs()[2]!);
    expect(tabs().map((tab) => tab.getAttribute("aria-selected"))).toEqual(["false", "false", "true", "false"]);
    expect(text(panel().querySelector("h2"))).toBe("Block 3");
    expect(text(panel())).toContain("Weeks 7-9");
    expect(text(panel())).toContain("Ahead");
    expect(text(panel())).toContain("Fixture focus");
    expect(text(panel().querySelector("section[aria-label='Deliverable']"))).toBe("DeliverableFixture deliverable");
    expect(all(panel(), "section[aria-label='Checkpoint'] li").map(text)).toEqual(["Fixture checkpoint"]);
    // The fixture's rows are unchanged from the original, so there is no redline note.
    expect(panel().querySelector("section[aria-label='What changed from the original plan']")).toBeNull();
    // The hero still says where today is.
    expect(text(page.container.querySelector("h1"))).toBe("Week 5 of 12");
  });

  it("shows this week's practice tools with the learner's standing on each", async () => {
    await act(async () => setStartDate(startForWeek(5)));
    page = await mount(<HomePage />);
    expect(text(all(page.container, "h2").find((candidate) => text(candidate).startsWith("This week")))).toBe("This week Week 5");
    expect(tiles().map((tile) => tile.getAttribute("href"))).toEqual([
      "/practice/mocks",
      "/practice/builds",
      "/practice/design-round",
      "/practice/re-ask",
      "/practice/stories",
      "/practice/scoreboard",
    ]);
    const design = tiles()[2]!;
    expect(text(design)).toContain("No rounds yet");
    await act(async () => {
      recordDesignRound({ prompt: "Case 1", plannedMinutes: 45, usedMinutes: 45, scores: [2, 2, 2, 2, 1, 1, 1, 1], notes: "", ranBy: "self" });
    });
    expect(text(design)).toContain("1 of 13 rounds, 1 at 12 or more");
  });

  it("lets the start date be changed, or kept", async () => {
    await act(async () => setStartDate(startForWeek(5)));
    page = await mount(<HomePage />);
    await click(button("Change the start date"));
    const date = page.container.querySelector<HTMLInputElement>("input[type='date']")!;
    expect(date.value).toBe(startForWeek(5));
    expect(button("Save the start date")).toBeDefined();
    await click(button(`Keep ${formatDay(startForWeek(5))}`));
    expect(page.container.querySelector("input[type='date']")).toBeNull();
    expect(getStudy().startDate).toBe(startForWeek(5));
    expect(document.activeElement).toBe(button("Change the start date"));
  });

  it("counts the days before the start, and stays on week 12 after the end", async () => {
    await act(async () => setStartDate(isoDay(Date.now() + 5 * DAY)));
    page = await mount(<HomePage />);
    expect(text(page.container.querySelector("h1"))).toBe("Starts in 5 days");
    expect(cells("ahead")).toHaveLength(12);

    await act(async () => setStartDate(startForWeek(20)));
    expect(text(page.container.querySelector("h1"))).toBe("12 weeks done");
    expect(cells("done")).toHaveLength(12);
    expect(tabs()[3]?.getAttribute("aria-selected")).toBe("true");
  });
});

describe("HomePage: a tab left open over midnight", () => {
  const headline = () => text(page.container.querySelector("h1"));

  afterEach(() => {
    vi.useRealTimers();
  });

  it("turns over to the new day, and to the new week, without a reload", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
    // 23:59:30 on the seventh day of week 1.
    vi.setSystemTime(new Date(2026, 10, 29, 23, 59, 30));
    await act(async () => setStartDate("2026-11-23"));
    page = await mount(<HomePage />);
    expect(headline()).toBe("Week 1 of 12");
    expect(text(band())).toContain(", day 7 of 7 this week");
    expect(cells("now")).toEqual(["1"]);

    // Not yet midnight: nothing moves.
    await act(async () => vi.advanceTimersByTime(29 * 1000));
    expect(headline()).toBe("Week 1 of 12");

    await act(async () => vi.advanceTimersByTime(1000));
    expect(headline()).toBe("Week 2 of 12");
    expect(text(band())).toContain(", day 1 of 7 this week");
    expect(cells("done")).toEqual(["1"]);
    expect(cells("now")).toEqual(["2"]);
    expect(text(all(page.container, "h2").find((candidate) => text(candidate).startsWith("This week")))).toBe("This week Week 2");

    // And again at the midnight after that: the timer is set afresh each day.
    await act(async () => vi.advanceTimersByTime(24 * 60 * 60 * 1000));
    expect(headline()).toBe("Week 2 of 12");
    expect(text(band())).toContain(", day 2 of 7 this week");
  });

  it("counts down to the start across midnight", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
    vi.setSystemTime(new Date(2026, 10, 27, 23, 59, 59));
    await act(async () => setStartDate("2026-11-29"));
    page = await mount(<HomePage />);
    expect(headline()).toBe("Starts in 2 days");
    await act(async () => vi.advanceTimersByTime(1000));
    expect(headline()).toBe("Starts Tomorrow");
    await act(async () => vi.advanceTimersByTime(24 * 60 * 60 * 1000));
    expect(headline()).toBe("Week 1 of 12");
  });

  it("stops waiting for midnight when the page is left", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
    vi.setSystemTime(new Date(2026, 10, 29, 12, 0, 0));
    const set = vi.spyOn(globalThis, "setTimeout");
    const cleared = vi.spyOn(globalThis, "clearTimeout");
    page = await mount(<HomePage />);
    // The page's own timer is the one set for the twelve hours left of the day.
    const midnight = set.mock.results[set.mock.calls.findIndex((call) => call[1] === 12 * 60 * 60 * 1000)]?.value;
    expect(midnight).toBeDefined();
    await page.unmount();
    expect(cleared.mock.calls.some((call) => call[0] === midnight)).toBe(true);
    page = await mount(<HomePage />);
    set.mockRestore();
    cleared.mockRestore();
  });
});

describe("HomePage: a start date that cannot be read", () => {
  const field = () => page.container.querySelector<HTMLInputElement>("input[type='date']")!;
  const problem = () => page.container.querySelector<HTMLElement>("[role='alert']");
  const type = (value: string) =>
    act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(field(), value);
      field().dispatchEvent(new Event("input", { bubbles: true }));
    });
  const submit = () => act(async () => void field().form!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })));

  it("limits the field to a year of four digits", async () => {
    page = await mount(<HomePage />);
    expect(field().max).toBe("9999-12-31");
    expect(field().required).toBe(true);
    expect(problem()).toBeNull();
  });

  it("does not save a year of five digits, and says why beside the field", async () => {
    page = await mount(<HomePage />);
    await type("20261-11-27");
    expect(field().value).toBe("20261-11-27");
    await submit();
    expect(getStudy().startDate).toBeNull();
    expect(text(problem())).toBe("That date cannot be read. Choose a day in a year of four digits.");
    expect(field().getAttribute("aria-invalid")).toBe("true");
    expect(field().getAttribute("aria-describedby")).toBe(problem()!.id);
    expect(problem()!.closest("form")).toBe(field().form);
    // The page still says it has not started, with the form on show.
    expect(text(page.container.querySelector("h1"))).toBe("12 weeks from the day you choose");
    expect(text(band())).not.toContain("Started");

    // Choosing a date it can read clears the message, and saves.
    const chosen = startForWeek(3);
    await type(chosen);
    expect(problem()).toBeNull();
    expect(field().hasAttribute("aria-invalid")).toBe(false);
    await submit();
    expect(getStudy().startDate).toBe(chosen);
    expect(text(page.container.querySelector("h1"))).toBe("Week 3 of 12");
  });

  it("refuses it when the start date is being changed, and keeps the one that was saved", async () => {
    await act(async () => setStartDate(startForWeek(5)));
    page = await mount(<HomePage />);
    await click(button("Change the start date"));
    await type("20261-11-27");
    await submit();
    expect(getStudy().startDate).toBe(startForWeek(5));
    expect(text(problem())).toBe("That date cannot be read. Choose a day in a year of four digits.");
    await click(button(`Keep ${formatDay(startForWeek(5))}`));
    expect(problem()).toBeNull();
    expect(text(page.container.querySelector("h1"))).toBe("Week 5 of 12");
    // The message does not come back with the form.
    await click(button("Change the start date"));
    expect(problem()).toBeNull();
  });

  it("asks again for a date that was saved and cannot be read, in place of showing it as the start", async () => {
    await act(async () => setStartDate("20261-11-27"));
    page = await mount(<HomePage />);
    expect(text(page.container.querySelector("h1"))).toBe("12 weeks from the day you choose");
    expect(text(band())).not.toContain("Started");
    expect(text(band())).not.toContain("20261");
    expect(field().value).toBe(isoDay(Date.now()));
    expect(button("Start the plan")).toBeDefined();
    expect(button("Change the start date")).toBeUndefined();
    expect(text(problem())).toBe("The start date that was saved cannot be read. Choose it again.");

    await submit();
    expect(getStudy().startDate).toBe(isoDay(Date.now()));
    expect(problem()).toBeNull();
    expect(text(page.container.querySelector("h1"))).toBe("Week 1 of 12");
  });
});

describe("HomePage: the rings, reading and the rules", () => {
  it("shows four rings of progress, read from the practice record and the quiz", async () => {
    page = await mount(<HomePage />);
    expect(rings()).toEqual([
      expect.stringMatching(/^Interview questions passed: 0 of \d+$/),
      "Quiz questions right: 0 of 2",
      "Design rounds at 12 or more: 0 of 13",
      `Topics opened: 0 of ${allTopics.length}`,
    ]);
    await act(async () => {
      recordAnswer("module-04-q01", true);
      recordDesignRound({ prompt: "Case 1", plannedMinutes: 45, usedMinutes: 45, scores: [2, 2, 2, 2, 2, 1, 1, 0], notes: "", ranBy: "self" });
      recordDesignRound({ prompt: "Case 4", plannedMinutes: 45, usedMinutes: 45, scores: [1, 1, 1, 1, 1, 1, 1, 1], notes: "", ranBy: "self" });
      if (allTopics[0]) markTopicOpened(allTopics[0].topic.id);
    });
    expect(rings().slice(1)).toEqual(["Quiz questions right: 1 of 2", "Design rounds at 12 or more: 1 of 13", `Topics opened: ${allTopics.length > 0 ? 1 : 0} of ${allTopics.length}`]);
  });

  it("starts reading at the first module, then continues from the last section opened", async () => {
    page = await mount(<HomePage />);
    const actions = () => all(band(), "a").map((link) => `${text(link)} -> ${link.getAttribute("href")}`);
    expect(actions()).toEqual(["Continue reading -> /handbook/module-01", "Start a quiz -> /quiz", "See the critique -> /critique"]);
    expect(text(page.container.querySelector("header"))).toContain("Reading starts at Module 1");

    await act(async () => setLastSection("case-studies"));
    expect(actions()[0]).toBe("Continue reading -> /handbook/case-studies");
    expect(text(page.container.querySelector("header"))).toContain("You last opened System design case studies.");
  });

  it("draws the rules for a lost week: the flex week, four cuts in order, three things never cut", async () => {
    page = await mount(<HomePage />);
    const lost = page.container.querySelector<HTMLElement>("#lost-week")!;
    expect(text(lost.querySelector("h2"))).toBe("If you lose a week");
    const stage = (id: string) => lost.querySelector<HTMLElement>(`section[aria-labelledby='${id}']`)!;
    expect(text(stage("lost-week-flex"))).toBe("First, spend the flex week9Week 9 is held free. A week that slips lands there.");
    expect(all(stage("lost-week-cuts"), "ol > li").map(text)).toEqual([
      "1Module 10becomes its five questions",
      "2The agent buildbecomes your flagship platform as the agent story",
      "3Module 1becomes its eight questions",
      "4The written threat modelbecomes a spoken walk through the OWASP list",
    ]);
    expect(all(stage("lost-week-never"), "ul > li").map(text)).toEqual(["The RAG build and its golden set", "The weekly timed design", "Weeks 10-12"]);
  });

  it("lands on the lost-week rules when the address asks for them", async () => {
    page = await mount(<HomePage />, "/#lost-week");
    await nextFrame();
    expect(document.activeElement?.id).toBe("lost-week");
    expect(Element.prototype.scrollIntoView).toHaveBeenCalled();
  });
});

describe("HomePage: the original plan, on request", () => {
  const open = async () => {
    page = await mount(<HomePage />);
    expect(stations()).toHaveLength(0);
    const toggle = button("Compare with the handbook's original plan")!;
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    await click(toggle);
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
  };

  it("draws the two calendars one above the other and says what moved", async () => {
    await open();
    const strip = (label: string) => all(page.container, `ol[aria-label='${label}'] > li`);
    expect(strip("Original plan, week by week").map((block) => block.style.gridColumn)).toEqual(["1 / span 2", "3 / span 2", "5 / span 3", "8 / span 2", "10 / span 2", "12 / span 1"]);
    expect(strip("Revised plan, week by week")).toHaveLength(4);
    expect(text(strip("Revised plan, week by week")[0]?.closest("figure")?.querySelector("figcaption"))).toContain("What moved:");
  });

  it("draws the six original phases in order, each with its weeks, title, topics and output", async () => {
    await open();
    expect(stations().map((station) => text(station.querySelector("h3")))).toEqual([
      "Foundations: Modules 1-2",
      "Retrieval and context: Modules 3-4",
      "Agents and customisation: Modules 5-6",
      "Production: Modules 7-10",
      "System design practice: 5 case studies + patterns catalog",
      "Mock interviews and polish",
    ]);
    const second = text(stations()[1]);
    expect(second).toContain("Phase 2, Weeks 3-4");
    expect(second).toContain("Context engineering, chunking, embeddings, hybrid search, reranking, RAG evals");
    expect(second).toContain("hybrid RAG + reranker on your own docs, scored on a 50-question golden set");
    const highlighted = stations().filter((station) => station.hasAttribute("data-highlighted"));
    expect(highlighted.map((station) => text(station.querySelector("h3")))).toEqual(["System design practice: 5 case studies + patterns catalog"]);
    expect(text(highlighted[0])).toContain(WEIGHT_NOTE);
  });

  it("links each phase to its handbook sections, a quiz of the phase and its marks in the critique", async () => {
    await open();
    expect(hrefs(stations()[1]!)).toEqual(["/handbook/module-03", "/handbook/module-04", "/quiz?sections=module-03,module-04"]);
    // Phase 1 has no questions in this bank, and one gap and one improvement in the critique.
    const first = stations()[0]!;
    expect(text(first)).toContain("No quiz questions for this phase yet.");
    expect(hrefs(first)).toEqual(["/handbook/module-01", "/handbook/module-02", "/critique#phase-1"]);
    expect(text(first.querySelector("a[href='/critique#phase-1']"))).toBe("1 gap and 1 improvement in the plan critique");
    // Phase 2 has only a strength pinned to it: nothing to flag.
    expect(stations()[1]!.querySelector("a[href^='/critique']")).toBeNull();
  });
});
