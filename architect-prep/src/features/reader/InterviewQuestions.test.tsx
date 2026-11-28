// @vitest-environment jsdom
/**
 * Marking an answer on a module page, for someone who works by keyboard or by ear: the button that was pressed
 * leaves the page, so focus has to follow to what replaced it, and every mark has to be said, a miss too.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../lib/chat.ts", () => ({ useTutorName: () => "Claude", askClaude: vi.fn(), useScreenContext: vi.fn() }));

import { act } from "react";
import { getSection, interviewQuestions } from "../../lib/content.ts";
import { resetProgress } from "../../lib/progress.ts";
import { getStudy, resetStudy } from "../../lib/study.ts";
import { mount, text, type Mounted } from "../practice/questions/testing.tsx";
import { InterviewQuestions } from "./InterviewQuestions.tsx";

let page: Mounted | undefined;

const rows = () => page!.all("section[aria-label='Interview practice'] > ol > li");
const inRow = (row: Element, name: string) => Array.from(row.querySelectorAll("button")).find((button) => text(button) === name);
const said = (row: Element) => row.querySelector("p[role='status']");
const tally = () => text(page!.container.querySelector("section[aria-label='Interview practice'] p[role='status']"));

/** Presses a button the way a person does: it has focus when it is pressed. */
async function pressButton(button: HTMLButtonElement | undefined) {
  if (!button) throw new Error("No such button");
  await act(async () => {
    button.focus();
    button.click();
  });
}

async function open(sectionId: string) {
  const section = getSection(sectionId)!;
  const items = interviewQuestions(section);
  page = await mount(<InterviewQuestions sectionId={section.id} items={items} />);
  return items;
}

beforeEach(() => {
  resetStudy();
  resetProgress();
});

afterEach(async () => {
  await page?.unmount();
  page = undefined;
});

describe("marking an answer on a module page", () => {
  it("keeps focus in the row: on \"Mark another answer\" after a mark, and on the marking buttons after that", async () => {
    const items = await open("module-04");
    const row = rows()[1]!;
    await pressButton(inRow(row, "Show answer pointer"));

    await pressButton(inRow(row, "I missed something"));
    // The pressed button is gone. Focus is on what took its place, not on the top of the document.
    expect(inRow(row, "I missed something")).toBeUndefined();
    expect(document.activeElement).toBe(inRow(row, "Mark another answer"));
    expect(document.activeElement).not.toBe(document.body);

    await pressButton(inRow(row, "Mark another answer"));
    expect(inRow(row, "Mark another answer")).toBeUndefined();
    expect(document.activeElement).toBe(inRow(row, "I hit every point"));

    await pressButton(inRow(row, "I hit every point"));
    expect(document.activeElement).toBe(inRow(row, "Mark another answer"));
    expect(getStudy().attempts[items[1]!.id]!.map((attempt) => attempt.passed)).toEqual([false, true]);

    // Showing the pointer does not pull focus anywhere: only a press that removes its own button does.
    const other = rows()[2]!;
    await pressButton(inRow(other, "Show answer pointer"));
    expect(document.activeElement).toBe(inRow(other, "Hide answer pointer"));
  });

  it("says each mark in a status line that stays on the page, a miss as well as a pass", async () => {
    const items = await open("module-04");
    const row = rows()[1]!;
    const line = said(row)!;
    expect(line).not.toBeNull();
    expect(text(line)).toBe("");
    expect(tally()).toBe(`0 of ${items.length} passed`);

    await pressButton(inRow(row, "Show answer pointer"));
    await pressButton(inRow(row, "I missed something"));
    // The tally reads the same as before a miss, so it tells a listener nothing. The row's own line does.
    expect(tally()).toBe(`0 of ${items.length} passed`);
    expect(said(row)).toBe(line);
    expect(text(line)).toBe("Question 2 saved as missed.");

    // A second miss is said again: the line empties in between.
    await pressButton(inRow(row, "Mark another answer"));
    expect(text(line)).toBe("");
    await pressButton(inRow(row, "I missed something"));
    expect(text(line)).toBe("Question 2 saved as missed.");

    await pressButton(inRow(row, "Mark another answer"));
    await pressButton(inRow(row, "I hit every point"));
    expect(said(row)).toBe(line);
    expect(text(line)).toBe("Question 2 saved as passed.");
    expect(tally()).toBe(`1 of ${items.length} passed`);
    // Other rows say nothing.
    expect(text(said(rows()[0]!))).toBe("");
  });

  it("does the same for a question with no pointer, which is marked straight away", async () => {
    const items = await open("behavioral");
    const index = items.findIndex((item) => !item.pointer);
    const row = rows()[index]!;
    expect(inRow(row, "I hit every point")).toBeDefined();

    await pressButton(inRow(row, "I hit every point"));
    expect(document.activeElement).toBe(inRow(row, "Mark another answer"));
    expect(text(said(row))).toBe(`Question ${index + 1} saved as passed.`);
    expect(getStudy().attempts[items[index]!.id]).toEqual([{ at: expect.any(Number), passed: true }]);
  });
});
