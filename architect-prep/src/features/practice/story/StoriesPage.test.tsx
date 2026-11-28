// @vitest-environment jsdom
/**
 * The narrative and stories page in jsdom, inside StrictMode as the app runs it: the state it opens on,
 * writing a story until it is ready, the handbook's wording, the stopwatch and a rehearsal.
 * The stories and the handbook text come from the real content files.
 */
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../../lib/chat.ts", () => ({ useTutorName: () => "Claude", askClaude: vi.fn(), useScreenContext: vi.fn() }));

import { useScreenContext } from "../../../lib/chat.ts";
import { getSection } from "../../../lib/content.ts";
import { STORY_TITLES, getStudy, resetStudy, setNarrative } from "../../../lib/study.ts";
import { StoriesPage } from "./StoriesPage.tsx";
import { handbookNarrative, storyBriefs } from "./storyModel.ts";
import { all, announced, button, click, field, mount, text, type } from "./testing.tsx";

const briefs = storyBriefs(getSection("behavioral"));
const wording = handbookNarrative(getSection("behavioral"));

let page: Awaited<ReturnType<typeof mount>>;
const container = () => page.container;
const cards = () => all(container(), "section[aria-labelledby='stories-heading'] li > section");
const titleBlock = () => all(container(), ".title-block__cell").map(text);
const ring = () => container().querySelector("[role='img'][aria-label^='Stories ready']")?.getAttribute("aria-label");
const askButtons = () => all(container(), "section[aria-label='Where your stories stand'] ul button");
const dialog = () => document.querySelector<HTMLElement>("[role='dialog']");
const story = (id: string) => getStudy().stories.find((entry) => entry.id === id)!;

async function wait(ms: number) {
  await act(async () => {
    vi.advanceTimersByTime(ms);
  });
}

beforeEach(async () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-11-27T10:00:00Z"));
  resetStudy();
  vi.mocked(useScreenContext).mockClear();
  page = await mount(<StoriesPage />);
});

afterEach(async () => {
  await page.unmount();
  await act(async () => resetStudy());
  vi.useRealTimers();
});

describe("the state the page opens on", () => {
  it("shows no story ready and six numbers to ask for", () => {
    expect(text(container().querySelector("h1"))).toBe("Narrative and stories");
    expect(titleBlock()).toEqual(["Stories ready0 of 6", "Numbers missing6", "Narrative, last timeNot timed", "Rehearsed this week0 of 2 stories"]);
    expect(ring()).toBe("Stories ready: 0 of 6");
    expect(askButtons().map(text)).toEqual([...STORY_TITLES]);
    expect(text(container())).toContain("Figures from a workplace can take weeks. Ask today.");
  });

  it("gives a card to each story, each marked as missing its number", () => {
    expect(cards().map((card) => text(card.querySelector("h3")))).toEqual(STORY_TITLES.map((title, i) => `0${i + 1}${title}`));
    for (const card of cards()) {
      expect(text(card)).toContain("Number missing");
      expect(card.querySelector("[role='img']")?.getAttribute("aria-label")).toBe("0 of 5 parts written. Missing: Situation, Task, Action, Result, Number.");
      expect(all(card, "label").map(text)).toEqual(["SSituation", "TTask", "AAction", "RResult", "#Number in the Result"]);
      expect(text(card)).toContain("Not rehearsed yet");
    }
  });

  it("shows what each story answers as chips, and which two to write first", () => {
    expect(all(cards()[0]!, "ul[aria-labelledby='story-1-answers'] li").map(text)).toEqual(briefs[0]!.answers);
    const first = cards().map((card) => text(card).includes("Write this one first."));
    expect(first).toEqual([false, false, true, false, false, true]);
  });

  it("tells the tutor that the behavioral section is on screen", () => {
    expect(vi.mocked(useScreenContext).mock.calls.at(-1)).toEqual([{ kind: "section", sectionId: "behavioral" }, "Narrative and stories"]);
  });

  it("keeps the handbook's note on a story's source out of sight until it is asked for", async () => {
    for (const brief of briefs) expect(text(container())).not.toContain(brief.drawFrom);
    await click(button(cards()[0]!, "What the handbook says to draw from"));
    expect(text(cards()[0])).toContain(briefs[0]!.drawFrom);
    expect(text(cards()[0])).toContain("The handbook, page 31");
    expect(text(cards()[1])).not.toContain(briefs[1]!.drawFrom);
  });
});

describe("writing a story", () => {
  it("saves each line as it is typed and calls the story ready once it has its number", async () => {
    const card = () => cards()[0]!;
    await type(field<HTMLTextAreaElement>(card(), "Situation"), "Two teams shipped late.");
    await type(field<HTMLTextAreaElement>(card(), "Task"), "Cut the review time.");
    await type(field<HTMLTextAreaElement>(card(), "Action"), "Put an eval gate in the pipeline.");
    await type(field<HTMLTextAreaElement>(card(), "Result"), "Reviews got faster.");
    expect(story("story-1")).toMatchObject({ situation: "Two teams shipped late.", task: "Cut the review time.", action: "Put an eval gate in the pipeline.", result: "Reviews got faster.", number: "" });
    expect(card().querySelector("[role='img']")?.getAttribute("aria-label")).toBe("4 of 5 parts written. Missing: Number.");
    expect(text(card())).toContain("Number missing");
    expect(text(card())).toContain("Still blank. Look it up, or ask for it today.");
    expect(ring()).toBe("Stories ready: 0 of 6");

    await type(field(card(), "Number in the Result"), "38% less rework");
    expect(story("story-1").number).toBe("38% less rework");
    expect(text(card())).not.toContain("Number missing");
    expect(text(card().querySelector("header"))).toContain("Ready");
    expect(ring()).toBe("Stories ready: 1 of 6");
    expect(titleBlock().slice(0, 2)).toEqual(["Stories ready1 of 6", "Numbers missing5"]);
    expect(askButtons().map(text)).toEqual(STORY_TITLES.slice(1));
  });

  it("says how much is written when the number is there and a line is not", async () => {
    await type(field(cards()[3]!, "Number in the Result"), "4 teams");
    expect(text(cards()[3]!.querySelector("header"))).toContain("1 of 5 written");
  });

  it("keeps a pasted paragraph on one line", async () => {
    await type(field<HTMLTextAreaElement>(cards()[1]!, "Situation"), "Leadership doubted it.\nTwice.");
    expect(story("story-2").situation).toBe("Leadership doubted it. Twice.");
  });

  it("goes from a number to ask for to that story's number field", async () => {
    await click(askButtons()[2]);
    expect(document.activeElement).toBe(document.getElementById("story-3-number"));
  });
});

describe("the narrative", () => {
  it("starts from the handbook's wording when asked", async () => {
    await click(button(container(), "Start from the handbook's wording"));
    expect(getStudy().narrative.text).toBe(wording);
    expect(field<HTMLTextAreaElement>(container(), "Narrative").value).toBe(wording);
    expect(document.activeElement).toBe(field(container(), "Narrative"));
    expect(text(container())).toContain("60 words. About 24 seconds at a speaking pace.");
  });

  it("asks before replacing the learner's own text", async () => {
    await type(field<HTMLTextAreaElement>(container(), "Narrative"), "My own words.");
    await click(button(container(), "Start from the handbook's wording"));
    expect(text(container())).toContain("Replace your text with the handbook's wording?");
    expect(text(document.activeElement)).toBe("Keep my text");

    await click(button(container(), "Keep my text"));
    expect(getStudy().narrative.text).toBe("My own words.");
    expect(text(document.activeElement)).toBe("Start from the handbook's wording");

    await click(button(container(), "Start from the handbook's wording"));
    await click(button(container(), "Replace my text"));
    expect(getStudy().narrative.text).toBe(wording);
    expect(document.activeElement).toBe(field(container(), "Narrative"));
  });

  it("counts the sentences of why this role against three", async () => {
    const strip = () => container().querySelector("[role='img'][aria-label$='sentences']")?.getAttribute("aria-label");
    expect(strip()).toBe("0 of 3 sentences");
    await type(field<HTMLTextAreaElement>(container(), "Why this role"), "You run agents in production. I have built that. I want the scale.");
    expect(getStudy().narrative.whyRole).toBe("You run agents in production. I have built that. I want the scale.");
    expect(strip()).toBe("3 of 3 sentences");
    await type(field<HTMLTextAreaElement>(container(), "Why this role"), "One. Two. Three. Four.");
    expect(text(container())).toContain("4 sentences. Cut it to three.");
  });

  it("times the narrative aloud and keeps the time", async () => {
    await click(button(container(), "Start the stopwatch"));
    expect(text(container())).toContain("Running. Stop on your last word.");
    await wait(28_400);
    expect(text(container().querySelector("[role='timer']"))).toContain("28.4");
    const stop = button(container(), "Stop and keep the time");
    await click(stop);

    expect(getStudy().narrative).toMatchObject({ bestSeconds: 28.4, takes: [28.4] });
    expect(announced(container())).toBe("Kept 28.4 seconds, on the mark.");
    expect(text(container())).toContain("Last time: 28.4 seconds, on the mark");
    expect(container().querySelector("[role='timer']")?.getAttribute("aria-label")).toBe("Last time kept: 28.4 seconds, on the mark");
    expect(titleBlock()[2]).toBe("Narrative, last time28.4 s");
    // The same button has become the way to go again.
    expect(text(stop)).toBe("Time it again");
    expect(all(container(), "ol li .visually-hidden").map(text).slice(0, 2)).toEqual(["Take 1: 28.4 seconds, on the mark", "Take 2: not timed yet"]);
  });

  it("keeps the last five takes", async () => {
    await act(async () => setNarrative({ bestSeconds: 31, takes: [40, 36, 33, 31.5, 31] }));
    await click(button(container(), "Time it again"));
    await wait(29_000);
    await click(button(container(), "Stop and keep the time"));
    expect(getStudy().narrative).toMatchObject({ bestSeconds: 29, takes: [36, 33, 31.5, 31, 29] });
  });

  it("does not keep a slip of the hand, a discarded take or a watch left running", async () => {
    await click(button(container(), "Start the stopwatch"));
    await wait(300);
    await click(button(container(), "Stop and keep the time"));
    expect(announced(container())).toBe("Stopped at 0.3 seconds. Too short to be a take, so it was not kept.");

    await click(button(container(), "Start the stopwatch"));
    await wait(20_000);
    await click(button(container(), "Discard"));
    expect(announced(container())).toBe("Take discarded.");
    expect(text(document.activeElement)).toBe("Start the stopwatch");

    await click(button(container(), "Start the stopwatch"));
    await wait(91_000);
    expect(announced(container())).toBe("The stopwatch stopped itself at 1 minute 30. That time was not kept.");
    expect(text(container())).toContain("Stopped itself at 1:30. Not kept.");
    expect(getStudy().narrative).toMatchObject({ bestSeconds: null, takes: [] });
  });
});

describe("rehearsing a story", () => {
  it("runs two minutes on a dial and records the rehearsal when the learner says so", async () => {
    await type(field<HTMLTextAreaElement>(cards()[1]!, "Situation"), "Leadership doubted it.");
    await click(button(cards()[1]!, "Rehearse"));
    expect(text(dialog()?.querySelector("h2"))).toBe(STORY_TITLES[1]);
    expect(text(dialog())).toContain("Question 2 of 9");
    expect(text(dialog())).toContain("Describe a time you chose a simpler solution over a more impressive one.");
    expect(all(dialog()!, "ol[aria-label='Your lines'] li").map(text)).toEqual(["SSituationLeadership doubted it.", "TTaskNot written yet", "AActionNot written yet", "RResultNot written yet", "#NumberNumber missing"]);
    expect(button(dialog()!, "Record this rehearsal")?.disabled).toBe(true);

    await click(dialog()!.querySelector<HTMLElement>("button[aria-label='Next question']"));
    expect(text(dialog())).toContain("Question 3 of 9");

    await click(button(dialog()!, "Start the two minutes"));
    await wait(45_000);
    expect(dialog()!.querySelector("[role='timer']")?.getAttribute("aria-label")).toBe("Rehearsal clock: 1:15 left");
    await click(button(dialog()!, "Record this rehearsal"));

    expect(dialog()).toBeNull();
    expect(story("story-2").rehearsals).toHaveLength(1);
    expect(text(cards()[1])).toContain("1 rehearsal, last on");
    expect(announced(container())).toBe(`Rehearsal recorded in 0:45: ${STORY_TITLES[1]}. 1 so far.`);
    expect(titleBlock()[3]).toBe("Rehearsed this week1 of 2 stories");
  });

  it("says when the two minutes are up, and still lets the rehearsal be recorded", async () => {
    await click(button(cards()[0]!, "Rehearse"));
    await click(button(dialog()!, "Start the two minutes"));
    await wait(120_000);
    expect(text(dialog()!.querySelector("[role='alert']"))).toBe("Time is up. A story runs under two minutes: cut a line.");
    await click(button(dialog()!, "Record this rehearsal"));
    expect(story("story-1").rehearsals).toHaveLength(1);
  });

  it("records nothing when the dialog is closed", async () => {
    await click(button(cards()[0]!, "Rehearse"));
    await click(dialog()!.querySelector<HTMLElement>("button[aria-label='Close without recording']"));
    expect(dialog()).toBeNull();
    expect(story("story-1").rehearsals).toHaveLength(0);
  });

  it("puts keyboard focus back on the story's Rehearse button when the dialog goes, closed or recorded", async () => {
    const rehearse = button(cards()[2]!, "Rehearse")!;
    rehearse.focus();
    await click(rehearse);
    // Focus is inside the dialog while it is open.
    await wait(10);
    expect(dialog()!.contains(document.activeElement)).toBe(true);
    await click(dialog()!.querySelector<HTMLElement>("button[aria-label='Close without recording']"));
    await wait(10);
    expect(dialog()).toBeNull();
    expect(document.activeElement).toBe(rehearse);

    await click(rehearse);
    await click(button(dialog()!, "Start the two minutes"));
    await wait(30_000);
    await click(button(dialog()!, "Record this rehearsal"));
    await wait(10);
    expect(story("story-3").rehearsals).toHaveLength(1);
    expect(document.activeElement).toBe(button(cards()[2]!, "Rehearse"));
    expect(document.activeElement).not.toBe(document.body);
  });
});
