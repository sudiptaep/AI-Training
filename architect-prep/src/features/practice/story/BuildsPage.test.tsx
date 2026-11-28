// @vitest-environment jsdom
/**
 * The builds page in jsdom, inside StrictMode as the app runs it: logging hours against a cap, ticking a
 * finish line, the stopping rule when the cap arrives first, and the totals.
 */
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../../lib/chat.ts", () => ({ useTutorName: () => "Claude", askClaude: vi.fn(), useScreenContext: vi.fn() }));

import { BUILDS, getStudy, logHours, resetStudy, setBuild, setStartDate } from "../../../lib/study.ts";
import { STOP_RULE } from "./buildModel.ts";
import { BuildsPage } from "./BuildsPage.tsx";
import { all, announced, button, click, field, mount, text, type } from "./testing.tsx";

let page: Awaited<ReturnType<typeof mount>>;
const container = () => page.container;
const cards = () => all(container(), "ul > li > section.kit-panel");
/** The card of a build, by its place in BUILDS: rag, agent, ops, threat. */
const card = (id: "rag" | "agent" | "ops" | "threat") => cards()[BUILDS.findIndex((build) => build.id === id)]!;
const chip = (element: HTMLElement) => text(element.querySelector(".kit-panel__action"));
const titleBlock = () => all(container(), ".title-block__cell").map(text);
const ringLabels = () => all(container(), ".kit-ring__dial").map((dial) => dial.getAttribute("aria-label"));
const boxes = (element: HTMLElement) => all<HTMLInputElement>(element, "input[type='checkbox']");
const figure = (element: HTMLElement) => text(element.querySelector("p > strong")?.parentElement);
const stopLine = (element: HTMLElement) => all(element, "p").find((line) => text(line).endsWith(STOP_RULE))!;

beforeEach(async () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-11-27T10:00:00Z"));
  resetStudy();
  page = await mount(<BuildsPage />);
});

afterEach(async () => {
  await page.unmount();
  await act(async () => resetStudy());
  vi.useRealTimers();
});

describe("the state the page opens on", () => {
  it("shows four builds, none started, and no hours against the 21 the caps allow", () => {
    expect(text(container().querySelector("h1"))).toBe("Builds");
    expect(titleBlock()).toEqual(["Hours logged0 of 21", "At the finish line0 of 4", "Over the cap0", "Build this weekNo start date"]);
    expect(ringLabels()).toEqual(["Hours logged: 0 of 21", "Builds at the finish line: 0 of 4"]);
    expect(cards().map((element) => text(element.querySelector("h2")))).toEqual(BUILDS.map((build) => build.title));
    expect(cards().map(chip)).toEqual(["Not started", "Not started", "Not started", "Not started"]);
    expect(all(container(), "section[aria-label='Hours and finish lines across the four builds'] li").map(text)).toEqual([
      "RAG0 of 8 h, not started",
      "Agent0 of 6 h, not started",
      "Tracing and gate0 of 5 h, not started",
      "Threat model0 of 2 h, not started",
    ]);
  });

  it("gives every build its cap, its finish line as a checklist and the stopping rule", () => {
    expect(cards().map(figure)).toEqual(["0of 8 hours", "0of 6 hours", "0of 5 hours", "0of 2 hours"]);
    expect(cards().map((element) => element.querySelector("[role='img'][aria-label$='logged']")?.getAttribute("aria-label"))).toEqual([
      "0 of 8 hours logged",
      "0 of 6 hours logged",
      "0 of 5 hours logged",
      "0 of 2 hours logged",
    ]);
    expect(cards().map((element) => boxes(element).map((box) => text(box.closest("label"))))).toEqual(BUILDS.map((build) => build.finish.map((line) => line.text)));
    for (const element of cards()) {
      expect(text(stopLine(element))).toBe(STOP_RULE);
      expect(text(element)).toContain("cap ");
    }
  });
});

describe("logging hours", () => {
  it("adds and takes off half an hour at a time", async () => {
    for (let i = 0; i < 3; i++) await click(button(card("rag"), "Add 30 min"));
    expect(getStudy().builds.rag.hours).toBe(1.5);
    expect(figure(card("rag"))).toBe("1.5of 8 hours");
    expect(chip(card("rag"))).toBe("In progress");
    expect(announced(container())).toBe("Hybrid RAG with a reranker: 1.5 of 8 hours.");

    await click(button(card("rag"), "Take 30 min off"));
    expect(getStudy().builds.rag.hours).toBe(1);
    expect(card("rag").querySelector("[role='img'][aria-label$='logged']")?.getAttribute("aria-label")).toBe("1 of 8 hours logged");
    expect(titleBlock()[0]).toBe("Hours logged1 of 21");
    expect(ringLabels()[0]).toBe("Hours logged: 1 of 21");
  });

  it("does not go below zero", async () => {
    const minus = button(card("agent"), "Take 30 min off")!;
    expect(minus.getAttribute("aria-disabled")).toBe("true");
    await click(minus);
    expect(getStudy().builds.agent.hours).toBe(0);
    expect(chip(card("agent"))).toBe("Not started");
  });

  it("names each hours button by its build", () => {
    expect(text(button(card("threat"), "Add 30 min"))).toBe("Add 30 min to Threat model of the agent");
    expect(text(button(card("threat"), "Take 30 min off"))).toBe("Take 30 min off Threat model of the agent");
  });
});

describe("the cap and the stopping rule", () => {
  it("says to stop when the cap arrives before the finish line", async () => {
    await act(async () => setBuild("ops", { hours: 4.5 }));
    expect(text(stopLine(card("ops")))).toBe(STOP_RULE);

    await click(button(card("ops"), "Add 30 min"));
    expect(chip(card("ops"))).toBe("In progress");
    expect(text(stopLine(card("ops")))).toBe(`The cap is here. ${STOP_RULE}`);
    expect(announced(container())).toBe("Tracing and an eval gate on the RAG: 5 of 5 hours. Stop here, score what you have, and list the rest as stretch.");
  });

  it("marks a build over the cap in words as well as in red", async () => {
    await act(async () => setBuild("ops", { hours: 5 }));
    await click(button(card("ops"), "Add 30 min"));
    expect(getStudy().builds.ops.hours).toBe(5.5);
    expect(chip(card("ops"))).toBe("Over the cap");
    expect(figure(card("ops"))).toBe("5.5of 5 hours, 0.5 over");
    expect(text(stopLine(card("ops")))).toBe(`You are past the cap. ${STOP_RULE}`);
    expect(card("ops").querySelector("[role='img'][aria-label$='logged']")?.getAttribute("aria-label")).toBe("5.5 of 5 hours, 0.5 over the cap logged");
    expect(titleBlock()[2]).toBe("Over the cap1");
    expect(text(container().querySelector("section[aria-label='Hours and finish lines across the four builds']"))).toContain("Tracing and gate5.5 of 5 h, over the cap");
  });
});

describe("the finish line", () => {
  it("ticks lines one by one and puts the build at its finish line with the last", async () => {
    await click(boxes(card("threat"))[0]);
    expect(getStudy().builds.threat.done).toEqual(["rows"]);
    expect(chip(card("threat"))).toBe("In progress");
    expect(text(card("threat"))).toContain("1 of 2");
    expect(announced(container())).toBe("Threat model of the agent: 1 of 2 finish lines ticked.");

    await click(boxes(card("threat"))[1]);
    expect(getStudy().builds.threat.done).toEqual(["rows", "mitigations"]);
    expect(chip(card("threat"))).toBe("At the finish line");
    expect(announced(container())).toBe("Threat model of the agent: 2 of 2 finish lines ticked. At the finish line.");
    expect(titleBlock()[1]).toBe("At the finish line1 of 4");
    expect(ringLabels()[1]).toBe("Builds at the finish line: 1 of 4");

    await click(boxes(card("threat"))[0]);
    expect(getStudy().builds.threat.done).toEqual(["mitigations"]);
    expect(chip(card("threat"))).toBe("In progress");
  });

  it("lets a build that ran over still finish, and drops the call to stop", async () => {
    await act(async () => setBuild("ops", { hours: 6 }));
    expect(chip(card("ops"))).toBe("Over the cap");
    for (const box of boxes(card("ops"))) await click(box);
    expect(chip(card("ops"))).toBe("At the finish line");
    expect(text(stopLine(card("ops")))).toBe(STOP_RULE);
    expect(figure(card("ops"))).toBe("6of 5 hours, 1 over");
  });
});

describe("notes and the calendar", () => {
  it("saves the build note as it is typed", async () => {
    await type(field<HTMLTextAreaElement>(card("rag"), "Build note"), "Chose BM25 plus dense. Rejected a second reranker.");
    expect(getStudy().builds.rag.note).toBe("Chose BM25 plus dense. Rejected a second reranker.");
  });

  it("points at the build of the week once the plan has a start date", async () => {
    await act(async () => setStartDate("2026-11-16"));
    expect(titleBlock()[3]).toBe("Build this weekRAG");
    expect(cards().map((element) => text(element).includes("This week"))).toEqual([true, false, false, false]);
  });
});

describe("hours by week, in two columns", () => {
  const panel = () => all(container(), "section.kit-panel").find((element) => text(element.querySelector("h2")) === "Hours by week")!;
  const weeks = () => all<HTMLInputElement>(panel(), "input[type='radio']");
  const weekNames = () => weeks().map((radio) => text(radio.closest("label")?.querySelector("span.visually-hidden")));
  const picked = () => weeks().find((radio) => radio.checked)?.value;
  const state = () => text(panel().querySelector(".kit-panel__action"));
  const log = () => panel().querySelector<HTMLElement>("[role='group']")!;
  /** The heights of one week's two bars, build then out loud, as the chart draws them. */
  const bars = (week: number) => all(weeks()[week - 1]!.closest("label")!, "span[data-column]").map((bar) => bar.style.height);
  const gridLines = () => all(panel(), "figure div[aria-hidden='true'] > span").map(text);
  const hours = (week: number) => getStudy().hoursLog[String(week)];
  // Today is 27 November 2026: a start on 16 November puts it in week 2.
  const inWeekTwo = () => act(async () => setStartDate("2026-11-16"));

  it("shows the twelve plan weeks, empty, with the three-hour line", () => {
    expect(weeks()).toHaveLength(12);
    expect(weekNames()[0]).toBe("Week 1: 0 hours build, 0 hours out loud");
    expect(weekNames()[11]).toBe("Week 12: 0 hours build, 0 hours out loud");
    expect(gridLines()).toEqual(["0", "3 h", "6"]);
    expect(text(panel().querySelector("figcaption"))).toBe("Build Out loud 3 hours out loud, the least a week");
    for (let week = 1; week <= 12; week++) expect(bars(week)).toEqual(["0%", "0%"]);
  });

  it("logs to a week picked by hand while the plan has no start date", async () => {
    expect(picked()).toBe("1");
    expect(state()).toBe("");
    expect(text(log())).toContain("Week 1");
    expect(text(log())).toContain("No start date yet. Set it on the plan and this follows the calendar.");
    expect(log().querySelector("a")?.getAttribute("href")).toBe("/");
    expect(text(panel())).not.toContain("Out loud is under 3 hours this week.");

    await click(weeks()[4]);
    expect(picked()).toBe("5");
    await click(button(log(), "Add 30 min to build in week 5"));
    expect(hours(5)).toEqual({ build: 0.5, aloud: 0 });
    expect(hours(1)).toBeUndefined();
    expect(announced(container())).toBe("Week 5 build time: 0.5 hours.");
  });

  it("steps each column half an hour at a time and says where out loud stands against three hours", async () => {
    const aloudUp = () => click(button(log(), "Add 30 min to out loud in week 1"));
    expect(button(log(), "Take 30 min off out loud in week 1")?.getAttribute("aria-disabled")).toBe("true");
    await click(button(log(), "Take 30 min off out loud in week 1"));
    expect(hours(1)).toBeUndefined();

    for (let i = 0; i < 3; i++) await aloudUp();
    expect(hours(1)).toEqual({ build: 0, aloud: 1.5 });
    expect(announced(container())).toBe("Week 1: 1.5 hours out loud, under 3.");
    expect(text(log())).toContain("Under 3 hours");
    expect(text(log())).toContain("Out loud1.5hours");
    // A quarter of the way up a scale that runs to six hours.
    expect(bars(1)).toEqual(["0%", "25%"]);
    expect(weekNames()[0]).toBe("Week 1: 0 hours build, 1.5 hours out loud");

    for (let i = 0; i < 3; i++) await aloudUp();
    expect(hours(1)).toEqual({ build: 0, aloud: 3 });
    expect(announced(container())).toBe("Week 1: 3 hours out loud, at 3 or more.");
    expect(text(log())).toContain("At 3 or more");
    expect(text(log())).not.toContain("Under 3 hours");

    await click(button(log(), "Take 30 min off out loud in week 1"));
    await click(button(log(), "Add 30 min to build in week 1"));
    await click(button(log(), "Add 30 min to build in week 1"));
    expect(hours(1)).toEqual({ build: 1, aloud: 2.5 });
    expect(text(log())).toContain("Build1hour");
    expect(announced(container())).toBe("Week 1 build time: 1 hour.");
  });

  it("follows the calendar once the plan has a start date, and says plainly when out loud is under three hours", async () => {
    await inWeekTwo();
    expect(picked()).toBe("2");
    expect(weekNames()[1]).toBe("Week 2, this week: 0 hours build, 0 hours out loud");
    expect(text(log())).toContain("Week 2This week");
    expect(text(log())).not.toContain("No start date yet");
    expect(state()).toBe("Week 2: 0 of 3 h out loud");
    expect(text(panel())).toContain("Out loud is under 3 hours this week. 0 logged so far.");
    expect(text(panel().querySelector("figcaption"))).toContain("This week");

    for (let i = 0; i < 5; i++) await click(button(log(), "Add 30 min to out loud in week 2"));
    expect(state()).toBe("Week 2: 2.5 of 3 h out loud");
    expect(text(panel())).toContain("Out loud is under 3 hours this week. 2.5 logged so far.");

    await click(button(log(), "Add 30 min to out loud in week 2"));
    expect(hours(2)).toEqual({ build: 0, aloud: 3 });
    expect(state()).toBe("Week 2: 3 h out loud");
    expect(text(panel())).not.toContain("Out loud is under 3 hours this week.");

    // Another week can still be looked at and logged; the line above stays about this week.
    await click(weeks()[0]);
    expect(text(log())).toContain("Week 1");
    expect(text(log())).not.toContain("This week");
    await click(button(log(), "Add 30 min to out loud in week 1"));
    expect(hours(1)).toEqual({ build: 0, aloud: 0.5 });
    expect(state()).toBe("Week 2: 3 h out loud");
  });

  it("puts time logged on a build into this week's build column as well", async () => {
    await inWeekTwo();
    await click(button(card("rag"), "Add 30 min"));
    await click(button(card("rag"), "Add 30 min"));
    await click(button(card("agent"), "Add 30 min"));
    expect(getStudy().builds.rag.hours).toBe(1);
    expect(hours(2)).toEqual({ build: 1.5, aloud: 0 });
    expect(announced(container())).toBe("MCP server and an agent with budgets: 0.5 of 6 hours. Week 2 build time: 1.5 hours.");
    expect(text(log())).toContain("Build1.5hours");
    expect(bars(2)).toEqual(["25%", "0%"]);

    await click(button(card("rag"), "Take 30 min off"));
    expect(getStudy().builds.rag.hours).toBe(0.5);
    expect(hours(2)).toEqual({ build: 1, aloud: 0 });
    expect(announced(container())).toBe("Hybrid RAG with a reranker: 0.5 of 8 hours. Week 2 build time: 1 hour.");
  });

  it("leaves this week alone when time comes off a build that was logged in an earlier week", async () => {
    await act(async () => {
      setBuild("ops", { hours: 2 });
      logHours(1, "build", 2);
    });
    await inWeekTwo();
    await click(button(card("ops"), "Take 30 min off"));
    expect(getStudy().builds.ops.hours).toBe(1.5);
    expect(hours(2)).toEqual({ build: 0, aloud: 0 });
    expect(hours(1)).toEqual({ build: 2, aloud: 0 });
    expect(announced(container())).toBe("Tracing and an eval gate on the RAG: 1.5 of 5 hours.");
  });

  it("logs a build's time to no week before the plan starts, after it ends or without a start date", async () => {
    await click(button(card("rag"), "Add 30 min"));
    // Before week 1, and long after week 12.
    await act(async () => setStartDate("2026-12-07"));
    await click(button(card("rag"), "Add 30 min"));
    await act(async () => setStartDate("2026-01-05"));
    await click(button(card("rag"), "Add 30 min"));
    expect(getStudy().builds.rag.hours).toBe(1.5);
    expect(getStudy().hoursLog).toEqual({});
    expect(state()).toBe("");
    expect(text(log())).not.toContain("No start date yet");
  });

  it("stretches the scale in threes when a week holds more than six hours", async () => {
    await act(async () => {
      logHours(3, "build", 9);
      logHours(3, "aloud", 4.5);
    });
    expect(gridLines()).toEqual(["0", "3 h", "6", "9"]);
    expect(bars(3)).toEqual(["100%", "50%"]);
    await act(async () => logHours(3, "build", 9.5));
    expect(gridLines()).toEqual(["0", "3 h", "6", "9", "12"]);
  });
});
