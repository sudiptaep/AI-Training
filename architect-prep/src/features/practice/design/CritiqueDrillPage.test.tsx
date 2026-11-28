// @vitest-environment jsdom
/**
 * The critique drill end to end in jsdom, inside StrictMode as the app runs it: pick a design, mark what it is
 * missing and what it risks while the watch-outs stay covered, reveal them, save, and remove; and the one code
 * review of the learner's own build. The cases, layers and anti-patterns are the handbook's own.
 */
import { StrictMode, act } from "react";
import { createRoot } from "react-dom/client";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../../lib/chat.ts", () => ({ useTutorName: () => "Claude", askClaude: vi.fn(), useScreenContext: vi.fn() }));

import { askClaude } from "../../../lib/chat.ts";
import { getStudy, recordDesignRound, recordDrill, resetStudy, setStartDate } from "../../../lib/study.ts";
import { CritiqueDrillPage } from "./CritiqueDrillPage.tsx";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let unmount: (() => Promise<void>) | undefined;

async function mount(at = "/practice/critique-drill") {
  container = document.createElement("div");
  document.body.append(container);
  const root = createRoot(container);
  await act(async () => {
    root.render(
      <StrictMode>
        <MemoryRouter initialEntries={[at]}>
          <CritiqueDrillPage />
        </MemoryRouter>
      </StrictMode>,
    );
  });
  unmount = async () => {
    await act(async () => root.unmount());
    container.remove();
  };
}

const text = (node: Element | null | undefined) => (node?.textContent ?? "").replace(/\s+/g, " ").trim();
const all = <T extends HTMLElement = HTMLElement>(selector: string, within: ParentNode = container) => Array.from(within.querySelectorAll<T>(selector));
const button = (name: string, within: ParentNode = container) => all<HTMLButtonElement>("button", within).find((b) => text(b) === name);
const labelled = (label: RegExp) => all<HTMLButtonElement>("button").find((b) => label.test(b.getAttribute("aria-label") ?? ""));
const dialog = () => document.body.querySelector<HTMLElement>("[role='alertdialog']");
const live = () => text(container.querySelector("p.visually-hidden[role='status']"));
const timer = () => container.querySelector("[role='timer']")?.getAttribute("aria-label");
const picks = () => all("[role='radiogroup'][aria-label='Design to review'] [role='radio']");
const picked = () => picks().find((pick) => pick.getAttribute("aria-checked") === "true");
/** A box of the layer diagram or an anti-pattern chip, by the words it starts with. */
const toggle = (group: string, starts: string) => all<HTMLButtonElement>(`[role='toolbar'][aria-label^='${group}'] button`).find((b) => text(b).startsWith(starts));
const pressed = (element: Element | undefined) => element?.getAttribute("aria-pressed") === "true";

async function click(element: HTMLElement | null | undefined) {
  if (!element) throw new Error("Nothing to click");
  await act(async () => element.click());
}
async function type(element: HTMLInputElement | null | undefined, value: string) {
  if (!element) throw new Error("Nothing to type in");
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(element, value);
    element.dispatchEvent(new Event("input", { bubbles: true }));
  });
}
async function write(element: HTMLTextAreaElement | null | undefined, value: string) {
  if (!element) throw new Error("Nothing to write in");
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(element, value);
    element.dispatchEvent(new Event("input", { bubbles: true }));
  });
}
async function wait(ms: number) {
  await act(async () => {
    vi.advanceTimersByTime(ms);
  });
}
const minutes = (n: number) => n * 60_000;

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-11-27T10:00:00Z"));
  window.scrollTo = () => {};
  resetStudy();
  vi.mocked(askClaude).mockClear();
});

afterEach(async () => {
  await unmount?.();
  unmount = undefined;
  vi.useRealTimers();
});

describe("picking a design", () => {
  it("shows an empty record and suggests Case 2 first, as the critique does", async () => {
    await mount();
    expect(text(container.querySelector("h1"))).toBe("Critique drill");
    expect(text(container.querySelector(".title-block"))).toContain("Drills done0 of 4");
    expect(text(container.querySelector(".title-block"))).toContain("Your own platformNot yet");
    expect(container.querySelector("[role='img'][aria-label='Drills done, one a week: 0 of 4']")).not.toBeNull();
    expect(text(container)).toContain("No drills yet");

    // Five cases and the learner's own platform.
    expect(picks().map((pick) => pick.getAttribute("aria-label"))).toEqual([
      "Case 1: Enterprise knowledge assistant",
      "Case 2: Customer support agent with actions",
      "Case 3: Natural-language-to-PR coding platform",
      "Case 4: Multi-tenant AI SaaS",
      "Case 5: Document processing pipeline",
      "Your own flagship platform",
    ]);
    expect(picked()?.getAttribute("aria-label")).toBe("Case 2: Customer support agent with actions");
    expect(text(picked())).toContain("Suggested: the plan starts here");
    expect(text(picked())).toContain("Design: intent router, then RAG for policy answers");
    // The one-line design is shown; the watch-outs are not.
    expect(text(container)).not.toContain("prompt injection via customer messages");
  });

  it("moves the suggestion on from cases already drilled and from the case just designed", async () => {
    recordDrill({ subject: "Case 2: Customer support agent with actions", missing: "", antiPatterns: [], failureModes: "", firstChange: "" }, Date.parse("2026-11-20T12:00:00Z"));
    recordDesignRound({ prompt: "Case 3: Natural-language-to-PR coding platform", plannedMinutes: 45, usedMinutes: 45, scores: [1, 1, 1, 1, 1, 1, 1, 1], notes: "", ranBy: "self" });
    await mount();
    expect(picked()?.getAttribute("aria-label")).toBe("Case 4: Multi-tenant AI SaaS");
    expect(text(picked())).toContain("Suggested: not drilled yet");
    // The day is written the way the reader's locale writes it.
    expect(text(picks()[1])).toMatch(/Drilled [^0-9]*20(?![0-9])/);
  });
});

describe("a drill", () => {
  it("marks layers, anti-patterns and failure modes, reveals the watch-outs, saves and can be removed", async () => {
    await mount();
    await click(button("Start the 20-minute drill"));

    // The drill: the clock is going, the proposal is drawn, the watch-outs are covered.
    expect(timer()).toBe("Time left in the drill: 20:00 left");
    expect(text(container.querySelector("h2"))).toBe("Case 2: Customer support agent with actions");
    expect(document.activeElement).toBe(container.querySelector("h2"));
    expect(container.querySelector(".title-block")).toBeNull();
    expect(text(container)).toContain("Someone else's proposal");
    expect(all('ol[aria-label="The proposed design, stage by stage"] li').map(text)).toEqual([
      "intent router",
      "RAG for policy answers",
      "tool-calling agent for order lookups",
      "policy engine (code) decides refund eligibility",
      "human approval above a threshold",
      "handoff with summary",
    ]);
    expect(text(container)).toContain("The handbook's watch-outs stay covered until you reveal them.");
    expect(text(container)).not.toContain("prompt injection via customer messages");
    expect(button("Save the drill")).toBeUndefined();

    // (a) The reference architecture: five layers and three cross-cutting concerns, pressed when missing.
    const boxes = all("[role='toolbar'][aria-label^='Press each layer'] button");
    expect(boxes.map((box) => text(box.querySelector("span")))).toEqual([
      "Channels",
      "AI gateway and policy layer",
      "Orchestration",
      "Capabilities",
      "Data foundation",
      "Evaluation",
      "Observability",
      "Governance",
    ]);
    expect(text(container)).toContain("0 marked missing");
    await click(toggle("Press each layer", "Evaluation"));
    await click(toggle("Press each layer", "Observability"));
    await click(toggle("Press each layer", "Channels"));
    await click(toggle("Press each layer", "Channels"));
    expect(pressed(toggle("Press each layer", "Evaluation"))).toBe(true);
    expect(text(toggle("Press each layer", "Evaluation"))).toContain("Missing");
    expect(pressed(toggle("Press each layer", "Channels"))).toBe(false);
    expect(text(toggle("Press each layer", "Channels"))).not.toContain("Missing");
    expect(text(container)).toContain("2 marked missing");

    // (b) The eight anti-patterns as chips.
    expect(all("[role='toolbar'][aria-label^='Press each anti-pattern'] button")).toHaveLength(8);
    await click(toggle("Press each anti-pattern", "No eval set"));
    expect(pressed(toggle("Press each anti-pattern", "No eval set"))).toBe(true);
    expect(text(container)).toContain("1 named");

    // (c) Three failure modes and the first change.
    const fields = all<HTMLInputElement>("input[type='text']");
    expect(fields.map((field) => field.getAttribute("aria-label") ?? text(container.querySelector(`label[for='${field.id}']`)))).toEqual([
      "Failure mode 1",
      "Failure mode 2",
      "Failure mode 3",
      "The first thing you would change",
    ]);
    await type(fields[0], "A refund is issued twice");
    await type(fields[2], " Injection through a customer message ");
    await type(fields[3], "Put an eval gate on the refund path");

    // Revealing stops the clock and takes the reader to the watch-outs.
    await wait(minutes(5));
    expect(timer()).toBe("Time left in the drill: 15:00 left");
    await click(button("Reveal the handbook's watch-outs"));
    expect(all('ul[aria-label="The handbook\'s watch-outs"] li').map(text)).toEqual(["prompt injection via customer messages", "tone", "multilingual support", "cost per resolved ticket"]);
    expect(live()).toBe("The handbook's watch-outs are revealed.");
    expect(text(document.activeElement)).toBe("The handbook's watch-outs");
    expect(button("Reveal the handbook's watch-outs")).toBeUndefined();
    await wait(minutes(1));
    expect(timer()).toBe("Time left in the drill: 15:00 left");
    expect(text(container)).toContain("Clock stopped");

    await click(button("Ask Claude to check my critique"));
    const asked = vi.mocked(askClaude).mock.calls.at(-1)![0];
    expect(asked).toMatchObject({ context: { kind: "section", sectionId: "case-studies" } });
    expect(asked.draft).toContain("Layers I said it is missing: Evaluation, Observability.");
    expect(asked.draft).toContain("Most likely failure modes: A refund is issued twice; Injection through a customer message.");

    await click(button("Save the drill"));

    // Saved in the record's own shape, and back at the start with the drill listed.
    expect(getStudy().drills).toEqual([
      expect.objectContaining({
        subject: "Case 2: Customer support agent with actions",
        missing: "Evaluation, Observability",
        antiPatterns: ['No eval set, judging quality by "looks good in the demo"'],
        failureModes: "A refund is issued twice\nInjection through a customer message",
        firstChange: "Put an eval gate on the refund path",
      }),
    ]);
    expect(live()).toBe("Drill saved.");
    expect(document.activeElement).toBe(container.querySelector("h1 span"));
    expect(text(container.querySelector(".title-block"))).toContain("Drills done1 of 4");
    const rows = all("ol[aria-label='Past drills, newest first'] > li");
    expect(rows).toHaveLength(1);
    expect(text(rows[0])).toContain("Case 2: Customer support agent with actions");
    expect(text(rows[0])).toContain("Missing: Evaluation");
    expect(text(rows[0])).toContain("Missing: Observability");
    expect(text(rows[0])).toContain("1 anti-pattern");
    expect(all("ol[aria-label='Failure modes'] li", rows[0]).map(text)).toEqual(["A refund is issued twice", "Injection through a customer message"]);
    expect(text(rows[0])).toContain("First change: Put an eval gate on the refund path");
    // Case 2 is drilled, so the next suggestion is Case 3.
    expect(picked()?.getAttribute("aria-label")).toBe("Case 3: Natural-language-to-PR coding platform");

    // Removing asks first.
    await click(labelled(/^Remove the drill of .+: Case 2: Customer support agent with actions$/));
    expect(text(dialog())).toContain("Remove this drill?");
    await click(button("Remove the drill", document.body));
    expect(getStudy().drills).toHaveLength(0);
    expect(live()).toBe("Drill removed: Case 2: Customer support agent with actions.");
    expect(text(container)).toContain("No drills yet");
  });

  it("says when time is up and still lets the watch-outs be revealed", async () => {
    await mount();
    await click(button("Start the 20-minute drill"));
    await click(button("Pause"));
    await wait(minutes(3));
    expect(timer()).toBe("Time left in the drill: 20:00 left");
    await click(button("Resume"));
    await wait(minutes(20));
    expect(timer()).toBe("Time left in the drill: 0:00 left");
    expect(live()).toBe("Time is up. Reveal the watch-outs and compare.");
    expect(text(container)).toContain("Time is up");
    expect(button("Resume")).toBeUndefined();
    expect(button("Pause")).toBeUndefined();

    await click(button("Reveal the handbook's watch-outs"));
    expect(text(container)).toContain("prompt injection via customer messages");
  });

  it("keeps keyboard focus in place when time runs out with focus on the clock's button", async () => {
    await mount();
    await click(button("Start the 20-minute drill"));
    const pause = button("Pause")!;
    pause.focus();
    expect(document.activeElement).toBe(pause);
    await wait(minutes(20));
    // The button has gone. Focus is on the line that took its place, not lost to the page.
    expect(button("Pause")).toBeUndefined();
    expect(text(document.activeElement)).toBe("Time is up");
    expect(document.activeElement).not.toBe(document.body);
  });

  it("leaves focus alone at time-up when it was somewhere else", async () => {
    await mount();
    await click(button("Start the 20-minute drill"));
    button("Pause")!.focus();
    const field = all<HTMLInputElement>("input[type='text']")[0]!;
    field.focus();
    await wait(minutes(20));
    expect(document.activeElement).toBe(field);
  });

  it("does not save a drill in which nothing was marked or written", async () => {
    await mount();
    await click(button("Start the 20-minute drill"));
    await click(button("Reveal the handbook's watch-outs"));
    expect(button("Save the drill")?.disabled).toBe(true);
    expect(text(container)).toContain("Mark a layer or an anti-pattern, or write a line, to save.");
    await click(button("Save the drill"));
    expect(getStudy().drills).toHaveLength(0);

    // Spaces are not an answer; a word is.
    await type(all<HTMLInputElement>("input[type='text']")[3], "   ");
    expect(button("Save the drill")?.disabled).toBe(true);
    await type(all<HTMLInputElement>("input[type='text']")[3], "Add an eval gate");
    expect(button("Save the drill")?.disabled).toBe(false);
    expect(text(container)).not.toContain("to save.");
    await click(button("Save the drill"));
    expect(getStudy().drills).toEqual([expect.objectContaining({ firstChange: "Add an eval gate" })]);
  });

  it("runs the drill on your own platform against the case the handbook draws it as", async () => {
    await mount();
    await click(picks().find((pick) => pick.getAttribute("aria-label") === "Your own flagship platform"));
    await click(button("Start the 20-minute drill"));
    expect(text(container.querySelector("h2"))).toBe("Your own flagship platform");
    expect(text(container)).toContain("What failed, and what did you change?");
    expect(text(container)).toContain("Your own platform, as the handbook draws it in Case 3");

    // Nothing marked yet: leaving needs no question.
    await click(button("Leave without saving"));
    expect(dialog()).toBeNull();
    expect(text(container.querySelector("h1"))).toBe("Critique drill");
    expect(live()).toBe("Drill left without saving.");

    // With something marked, leaving asks first.
    await click(button("Start the 20-minute drill"));
    await click(toggle("Press each layer", "Governance"));
    await click(button("Leave without saving"));
    expect(text(dialog())).toContain("Leave this drill?");
    await click(button("Keep going", document.body));
    await click(button("Reveal the handbook's watch-outs"));
    await click(button("Save the drill"));
    expect(getStudy().drills).toEqual([expect.objectContaining({ subject: "Your own flagship platform", missing: "Governance" })]);
    expect(text(container.querySelector(".title-block"))).toContain("Your own platformDrilled");
    // It is the one drill on the learner's own work, not one of the four weekly drills.
    expect(text(container.querySelector(".title-block"))).toContain("Drills done0 of 4");
    expect(container.querySelector("[role='img'][aria-label='Drills done, one a week: 0 of 4']")).not.toBeNull();
  });
});

describe("the count of drills", () => {
  const drill = (subject: string, day: number) => recordDrill({ subject, missing: "Evaluation", antiPatterns: [], failureModes: "", firstChange: "" }, Date.parse(`2026-11-${String(day).padStart(2, "0")}T12:00:00Z`));

  it("counts the weekly drills and leaves the one on your own platform out", async () => {
    drill("Case 2: Customer support agent with actions", 2);
    drill("Your own flagship platform", 3);
    drill("Case 3: Natural-language-to-PR coding platform", 9);
    await mount();
    expect(text(container.querySelector(".title-block"))).toContain("Drills done2 of 4");
    expect(container.querySelector("[role='img'][aria-label='Drills done, one a week: 2 of 4']")).not.toBeNull();
    expect(all("ol[aria-label='Past drills, newest first'] > li")).toHaveLength(3);
  });

  it("counts a fifth weekly drill as 5 with 4 planned, beside a full ring", async () => {
    for (let day = 1; day <= 5; day++) drill(`Case ${day}`, day);
    await mount();
    expect(text(container.querySelector(".title-block"))).toContain("Drills done5 (4 planned)");
    expect(text(container.querySelector(".title-block"))).not.toContain("5 of 4");
    expect(container.querySelector("[role='img'][aria-label='Drills done, one a week: 4 of 4']")).not.toBeNull();
  });
});

describe("the code review of your own build", () => {
  const panel = () => container.querySelector<HTMLElement>("#code-review")!;
  const fields = () => all<HTMLTextAreaElement>("textarea", panel());
  const state = () => text(panel().querySelector(".kit-panel__action"));
  const reviewTimer = () => panel().querySelector("[role='timer']")?.getAttribute("aria-label");
  const filled = () => all("fieldset span[aria-hidden='true']", panel()).map((square) => square.getAttribute("data-filled"));
  const titleCell = () => all(".title-block__cell").map(text).find((cell) => cell.startsWith("Code review"));

  it("shows a 30-minute dial and five numbered comment fields, with nothing written", async () => {
    await mount();
    expect(text(panel().querySelector("h2"))).toBe("Code review of your own build");
    expect(reviewTimer()).toBe("Time left in the review: 30:00 left");
    expect(fields().map((field) => field.getAttribute("aria-label"))).toEqual(["Review comment 1", "Review comment 2", "Review comment 3", "Review comment 4", "Review comment 5"]);
    expect(state()).toBe("0 of 5 written");
    expect(filled()).toEqual(["no", "no", "no", "no", "no"]);
    expect(titleCell()).toBe("Code review, week 10Not yet");
    expect(text(panel())).toContain("Week 10");
    expect(button("Mark the review done", panel())?.disabled).toBe(true);
    expect(text(panel())).toContain("Write all five to mark it done.");
  });

  it("runs the clock for the sitting: start, pause, resume, reset, and time up", async () => {
    await mount();
    expect(button("Reset", panel())?.getAttribute("aria-disabled")).toBe("true");
    const clock = button("Start the 30 minutes", panel())!;
    await click(clock);
    await wait(minutes(12));
    expect(reviewTimer()).toBe("Time left in the review: 18:00 left");
    // The same button pauses and resumes, so focus stays on it.
    expect(text(clock)).toBe("Pause");
    await click(clock);
    await wait(minutes(5));
    expect(reviewTimer()).toBe("Time left in the review: 18:00 left");
    expect(text(clock)).toBe("Resume");
    await click(button("Reset", panel()));
    expect(reviewTimer()).toBe("Time left in the review: 30:00 left");

    await click(clock);
    await wait(minutes(30));
    expect(reviewTimer()).toBe("Time left in the review: 0:00 left");
    expect(text(panel())).toContain("Time is up");
    expect(live()).toBe("The 30 minutes are up.");
    expect(text(clock)).toBe("Start again");
  });

  it("saves each comment as it is typed and counts how many are written", async () => {
    await mount();
    await write(fields()[0], "retrieve() swallows the timeout and returns an empty list.");
    await write(fields()[2], "The chunk size is a magic number in three places.");
    expect(getStudy().codeReview).toEqual({
      comments: ["retrieve() swallows the timeout and returns an empty list.", "", "The chunk size is a magic number in three places.", "", ""],
      doneAt: null,
    });
    expect(state()).toBe("2 of 5 written");
    expect(filled()).toEqual(["yes", "no", "yes", "no", "no"]);
    expect(titleCell()).toBe("Code review, week 102 of 5 comments");
    expect(button("Mark the review done", panel())?.disabled).toBe(true);

    // Spaces are not a comment.
    await write(fields()[1], "   ");
    expect(state()).toBe("2 of 5 written");

    // What was typed is there when the page is opened again.
    await unmount?.();
    await mount();
    expect(fields().map((field) => field.value)[2]).toBe("The chunk size is a magic number in three places.");
    expect(state()).toBe("2 of 5 written");
  });

  it("is marked done once all five are written, and can be reopened", async () => {
    await mount();
    for (let i = 0; i < 5; i++) await write(fields()[i], `Comment ${i + 1}`);
    expect(state()).toBe("5 of 5 written");
    expect(text(panel())).not.toContain("Write all five to mark it done.");
    const mark = button("Mark the review done", panel())!;
    expect(mark.disabled).toBe(false);

    await click(mark);
    expect(getStudy().codeReview.doneAt).toBe(Date.now());
    expect(live()).toBe("Code review marked done.");
    expect(state()).toMatch(/^Done [^0-9]*27(?![0-9])/);
    expect(titleCell()).toBe("Code review, week 10Done");
    // The same button reopens it.
    expect(text(mark)).toBe("Reopen the review");
    await click(mark);
    expect(getStudy().codeReview.doneAt).toBeNull();
    expect(live()).toBe("Code review reopened.");
    expect(state()).toBe("5 of 5 written");
    expect(getStudy().codeReview.comments).toEqual(["Comment 1", "Comment 2", "Comment 3", "Comment 4", "Comment 5"]);
  });

  it("is no longer done when one of its comments is emptied", async () => {
    await mount();
    for (let i = 0; i < 5; i++) await write(fields()[i], `Comment ${i + 1}`);
    await click(button("Mark the review done", panel()));
    // Changing a comment keeps it done; emptying one does not.
    await write(fields()[3], "Comment 4, with the line number");
    expect(getStudy().codeReview.doneAt).not.toBeNull();
    await write(fields()[3], "");
    expect(getStudy().codeReview.doneAt).toBeNull();
    expect(live()).toBe("Code review reopened: a comment is empty.");
    expect(state()).toBe("4 of 5 written");
    expect(button("Mark the review done", panel())?.disabled).toBe(true);
  });

  it("stops the clock when the review is marked done", async () => {
    await mount();
    for (let i = 0; i < 5; i++) await write(fields()[i], `Comment ${i + 1}`);
    await click(button("Start the 30 minutes", panel()));
    await wait(minutes(25));
    await click(button("Mark the review done", panel()));
    await wait(minutes(2));
    expect(reviewTimer()).toBe("Time left in the review: 5:00 left");
  });

  it("opens at the panel when the address ends in #code-review, as the plan's link does", async () => {
    const scrolled: Element[] = [];
    Element.prototype.scrollIntoView = function (this: Element) {
      scrolled.push(this);
    };
    try {
      await mount("/practice/critique-drill#code-review");
      await wait(50);
      expect(scrolled).toEqual([panel()]);
      expect(document.activeElement).toBe(panel());
    } finally {
      delete (Element.prototype as { scrollIntoView?: unknown }).scrollIntoView;
    }
  });

  it("stays at the top of the page when the address has no fragment", async () => {
    const scrolled: Element[] = [];
    Element.prototype.scrollIntoView = function (this: Element) {
      scrolled.push(this);
    };
    try {
      await mount();
      await wait(50);
      expect(scrolled).toEqual([]);
      expect(document.activeElement).not.toBe(panel());
    } finally {
      delete (Element.prototype as { scrollIntoView?: unknown }).scrollIntoView;
    }
  });

  it("says this is the week once the plan is in week 10", async () => {
    // Today is 27 November 2026: a start on 22 September puts it in the middle of week 10, whatever the time zone.
    setStartDate("2026-09-22");
    await mount();
    expect(text(panel())).toContain("This week: week 10");
  });
});
