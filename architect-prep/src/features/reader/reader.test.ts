import { describe, expect, it } from "vitest";
import { countWords, currentHeading, nestOutline, readingLine, readingMinutes, splitTitle } from "./outline.ts";
import { MAX_SELECTION, isAskable, placeBeside, selectionDraft, tidySelection } from "./selection.ts";
import { capitalise, leadInStop, shorten } from "./text.ts";
import { formatClock, idleCountdown, secondsLeft, spokenTime, stepCountdown } from "./timer.ts";

describe("text", () => {
  it("shortens at a word boundary and marks the cut", () => {
    expect(shorten("How do you choose chunk size?")).toBe("How do you choose chunk size?");
    const short = shorten("Design a RAG system over 5 million enterprise documents with per-user permissions.", 40);
    expect(short).toBe("Design a RAG system over 5 million…");
    expect(short.length).toBeLessThanOrEqual(40);
  });

  it("capitalises a page label", () => {
    expect(capitalise("pages 9–12")).toBe("Pages 9–12");
  });

  it("puts a full stop after a lead-in only where the handbook has one", () => {
    expect(leadInStop("How to study each module", "Read the key concepts")).toBe(".");
    expect(leadInStop("Numbers to know", "(orders of magnitude)")).toBe("");
    expect(leadInStop("Model selection framework", "— score candidates on")).toBe("");
    expect(leadInStop("Is it ready?", "Check the eval gate")).toBe("");
  });
});

describe("answer timer", () => {
  const total = 120_000;

  it("counts down against the clock, pauses and resumes", () => {
    let timer = stepCountdown(idleCountdown(total), { type: "start", now: 1_000 });
    expect(timer.status).toBe("running");
    timer = stepCountdown(timer, { type: "tick", now: 31_000 });
    expect(secondsLeft(timer)).toBe(90);
    timer = stepCountdown(timer, { type: "pause", now: 41_000 });
    expect(timer).toMatchObject({ status: "paused", remainingMs: 80_000 });
    // Time that passes while paused does not count.
    timer = stepCountdown(timer, { type: "start", now: 500_000 });
    timer = stepCountdown(timer, { type: "tick", now: 510_000 });
    expect(secondsLeft(timer)).toBe(70);
  });

  it("stops at zero, then starts a fresh two minutes", () => {
    let timer = stepCountdown(idleCountdown(total), { type: "start", now: 0 });
    timer = stepCountdown(timer, { type: "tick", now: 999_999 });
    expect(timer).toMatchObject({ status: "done", remainingMs: 0 });
    expect(stepCountdown(timer, { type: "tick", now: 1_000_000 })).toBe(timer);
    timer = stepCountdown(timer, { type: "start", now: 1_000_000 });
    expect(timer).toMatchObject({ status: "running", remainingMs: total });
  });

  it("keeps the same state while the clock shows the same second", () => {
    const running = stepCountdown(idleCountdown(total), { type: "start", now: 0 });
    expect(stepCountdown(running, { type: "tick", now: 200 })).toBe(running);
    expect(stepCountdown(running, { type: "tick", now: 1_200 })).not.toBe(running);
  });

  it("resets to idle", () => {
    const running = stepCountdown(idleCountdown(total), { type: "start", now: 0 });
    expect(stepCountdown(running, { type: "reset" })).toEqual(idleCountdown(total));
  });

  it("formats the time for the eye and for the ear", () => {
    expect(formatClock(120)).toBe("2:00");
    expect(formatClock(5)).toBe("0:05");
    expect(spokenTime(120)).toBe("2 minutes");
    expect(spokenTime(61)).toBe("1 minute 1 second");
    expect(spokenTime(0)).toBe("0 seconds");
  });
});

describe("selection", () => {
  it("tidies spacing and drops blank lines", () => {
    expect(tidySelection("  Hybrid   search \r\n\r\n plus a reranker\t")).toBe("Hybrid search\nplus a reranker");
  });

  it("accepts 3 to 600 characters", () => {
    expect(isAskable("ab")).toBe(false);
    expect(isAskable("RRF")).toBe(true);
    expect(isAskable("x".repeat(MAX_SELECTION))).toBe(true);
    expect(isAskable("x".repeat(MAX_SELECTION + 1))).toBe(false);
  });

  it("quotes every selected line in the draft", () => {
    expect(selectionDraft("Reciprocal Rank Fusion")).toBe("> Reciprocal Rank Fusion\n\nExplain this.");
    expect(selectionDraft("one\ntwo")).toBe("> one\n> two\n\nExplain this.");
  });

  const button = { width: 160, height: 32 };
  const viewport = { width: 400, height: 800 };
  const box = (top: number, left: number, right: number) => ({ top, left, right, bottom: top + 24 });

  it("puts the button under the last line of the selection", () => {
    expect(placeBeside(box(100, 40, 300), box(124, 40, 120), button, viewport)).toEqual({ top: 154, left: 40 });
  });

  it("moves above the selection when there is no room below, and stays in the viewport", () => {
    expect(placeBeside(box(700, 40, 300), box(760, 380, 395), button, viewport)).toEqual({ top: 662, left: 40 });
    const pinned = placeBeside(box(300, 390, 399), box(300, 390, 399), button, viewport);
    expect(pinned.left).toBe(400 - 160 - 8);
  });

  it("never slides under the top bar", () => {
    const tall = placeBeside(box(10, 40, 300), box(790, 40, 300), button, viewport, { minTop: 52 });
    expect(tall.top).toBeGreaterThanOrEqual(60);
    expect(tall.top + button.height).toBeLessThanOrEqual(viewport.height);
  });
});

describe("module example", () => {
  const doc = "# Module 4 — RAG architecture (complete edition)\r\n\r\nIntro text here.\r\n\r\n## Why it matters\r\n\r\n```mermaid\nflowchart TB\n  A --> B\n```\n\n- one item\n1. numbered item\n\n| Item | Detail |\n| --- | --- |\n| Time | 10 hours |\n";

  it("takes the title out of the document", () => {
    const { title, body } = splitTitle(doc);
    expect(title).toBe("Module 4 — RAG architecture (complete edition)");
    expect(body.startsWith("Intro text here.")).toBe(true);
    expect(body).not.toContain("# Module 4");
    expect(body).toContain("## Why it matters");
  });

  it("leaves a document without a title alone, and ignores a # inside a code fence", () => {
    expect(splitTitle("Just text.\n\n## Part")).toEqual({ title: null, body: "Just text.\n\n## Part" });
    expect(splitTitle("```\n# a comment\n```\n").title).toBeNull();
  });

  it("counts the words a person reads", () => {
    // Title 6 (the dash is not a word), intro 3, heading 3, list items 2 + 2, table 2 + 3.
    // The diagram source, the list markers and the table rule are not read.
    expect(countWords(doc)).toBe(21);
    expect(readingMinutes(2200)).toBe(10);
    expect(readingMinutes(10)).toBe(1);
  });

  it("nests level 3 headings under the level 2 heading before them", () => {
    const groups = nestOutline([
      { level: 3, text: "Stray", id: "stray" },
      { level: 2, text: "Steps", id: "steps" },
      { level: 3, text: "Step 1", id: "step-1" },
      { level: 3, text: "Step 2", id: "step-2" },
      { level: 2, text: "Recap", id: "recap" },
    ]);
    expect(groups.map((group) => [group.item.id, group.children.map((child) => child.id)])).toEqual([
      ["stray", []],
      ["steps", ["step-1", "step-2"]],
      ["recap", []],
    ]);
  });

  it("finds the heading the reader is under", () => {
    const headings = [
      { id: "a", top: -400 },
      { id: "b", top: 60 },
      { id: "c", top: 500 },
    ];
    expect(currentHeading(headings, 96)).toBe("b");
    expect(currentHeading([{ id: "a", top: 300 }], 96)).toBeNull();
  });

  it("marks the heading a contents link has just landed, wherever the styles land it", () => {
    const rem = 16;
    // The top bar's scroll padding alone (68px), then with the Markdown headings' own scroll margin on top of it.
    for (const [padding, margin] of [
      [68, 0],
      [68, 68],
      [0, 0],
    ] as const) {
      const landed = padding + margin;
      const headings = [
        { id: "before", top: landed - 400 },
        { id: "clicked", top: landed },
        { id: "after", top: landed + 400 },
      ];
      expect(currentHeading(headings, readingLine(padding, margin, 2 * rem))).toBe("clicked");
    }
    // The old fixed line of six rem sat above a heading landed at 136px, and marked the one before it.
    expect(readingLine(68, 68, 2 * rem)).toBeGreaterThan(136);
  });
});
