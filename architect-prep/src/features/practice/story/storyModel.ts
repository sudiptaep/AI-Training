/**
 * The narrative and the six STAR stories (plan critique, improvement A5): what the handbook's behavioral
 * section supplies for them, and how complete each one is. No React here.
 */
import type { Section } from "../../../lib/content.ts";
import { storyReady, type Story } from "../../../lib/study.ts";

/* ------------------------------------------------------------------ */
/* What the handbook gives                                              */
/* ------------------------------------------------------------------ */

/** One row of the handbook's story table. */
export type StoryBrief = {
  title: string;
  /** The handbook's own note on where the story comes from. Shown only as a quotation, when the learner asks. */
  drawFrom: string;
  /** The kinds of question the story answers, one per chip. */
  answers: string[];
};

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
const sentenceCase = (text: string) => (text ? text[0]!.toUpperCase() + text.slice(1) : text);

/** The story table, found by its column names so that a reordered table still reads correctly. */
export function storyBriefs(section: Section | undefined): StoryBrief[] {
  for (const block of section?.blocks ?? []) {
    if (block.type !== "table") continue;
    const column = (name: RegExp) => block.columns.findIndex((heading) => name.test(heading));
    const story = column(/^story$/i);
    const from = column(/draw from/i);
    const answers = column(/answers/i);
    if (story === -1 || from === -1 || answers === -1) continue;
    return block.rows
      .filter((row) => (row[story] ?? "").trim())
      .map((row) => ({
        title: row[story]!.trim(),
        drawFrom: (row[from] ?? "").trim(),
        answers: (row[answers] ?? "")
          .split(",")
          .map((part) => sentenceCase(part.trim()))
          .filter(Boolean),
      }));
  }
  return [];
}

/** The table row for a story of the record: by title, or by position when the titles have drifted apart. */
export function briefFor(briefs: StoryBrief[], story: Pick<Story, "title">, index: number): StoryBrief | undefined {
  return briefs.find((brief) => same(brief.title, story.title)) ?? briefs[index];
}

/** The handbook's 30-second transition narrative, without the quotation marks it is printed in. */
export function handbookNarrative(section: Section | undefined): string {
  const callout = section?.blocks.find((block) => block.type === "callout" && /narrative/i.test(block.label));
  if (!callout || callout.type !== "callout") return "";
  return callout.text.trim().replace(/^["“”]+|["“”]+$/g, "");
}

/** The behavioral questions to rehearse, in handbook order. */
export function behavioralQuestions(section: Section | undefined): { id: string; question: string }[] {
  return (section?.blocks ?? []).flatMap((block) => (block.type === "questions" ? block.items.map(({ id, question }) => ({ id, question })) : []));
}

/** The list under "Questions to ask the interviewer". */
export function questionsToAsk(section: Section | undefined): string[] {
  const blocks = section?.blocks ?? [];
  const heading = blocks.findIndex((block) => block.type === "heading" && /questions to ask/i.test(block.text));
  if (heading === -1) return [];
  const list = blocks.slice(heading + 1).find((block) => block.type === "list" || block.type === "heading");
  return list?.type === "list" ? list.items : [];
}

/* ------------------------------------------------------------------ */
/* How complete a story is                                              */
/* ------------------------------------------------------------------ */

/** The five things a story needs: its four STAR lines and the number in the Result. */
export const STORY_PARTS = [
  { key: "situation", letter: "S", label: "Situation" },
  { key: "task", letter: "T", label: "Task" },
  { key: "action", letter: "A", label: "Action" },
  { key: "result", letter: "R", label: "Result" },
  { key: "number", letter: "#", label: "Number" },
] as const;
export type StoryPartKey = (typeof STORY_PARTS)[number]["key"];

/**
 * The critique says to write these two first: the handbook names no event for them, so they take the longest
 * to find. ("Take first the two with no named source yet: the design that failed and the time you said no.")
 */
export const WRITE_FIRST = ["story-3", "story-6"];

export type StoryState = "ready" | "number-missing" | "parts-missing";

export type StoryCheck = {
  /** One flag per entry of STORY_PARTS, in the same order. */
  filled: boolean[];
  count: number;
  total: number;
  numberMissing: boolean;
  state: StoryState;
  /** For a screen reader: "3 of 5 parts written. Missing: Result, Number." */
  summary: string;
};

export function checkStory(story: Story): StoryCheck {
  const filled = STORY_PARTS.map((part) => Boolean(story[part.key].trim()));
  const count = filled.filter(Boolean).length;
  const numberMissing = !story.number.trim();
  const missing = STORY_PARTS.filter((_, i) => !filled[i]).map((part) => part.label);
  return {
    filled,
    count,
    total: STORY_PARTS.length,
    numberMissing,
    // A story without its number is unfinished however much of the rest is written.
    state: storyReady(story) ? "ready" : numberMissing ? "number-missing" : "parts-missing",
    summary: `${count} of ${STORY_PARTS.length} parts written.${missing.length ? ` Missing: ${missing.join(", ")}.` : ""}`,
  };
}

/** The stories whose Result still has no number: the ones to ask for now, because workplace figures take weeks. */
export const numbersToAskFor = (stories: Story[]) => stories.filter((story) => !story.number.trim());

export const readyCount = (stories: Story[]) => stories.filter(storyReady).length;

/** A story line is one line: a pasted paragraph or the Enter key becomes spaces. */
export const oneLine = (text: string) => text.replace(/\s*[\r\n]+\s*/g, " ");

/* ------------------------------------------------------------------ */
/* Rehearsals                                                           */
/* ------------------------------------------------------------------ */

/** "From week 2, rehearse two stories a week at 2 minutes each." */
export const REHEARSALS_A_WEEK = 2;
export const REHEARSAL_SECONDS = 120;

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

/** How many different stories were rehearsed in the seven days up to now. */
export function rehearsedThisWeek(stories: Story[], now = Date.now()): number {
  return stories.filter((story) => story.rehearsals.some((at) => at <= now && now - at < WEEK_MS)).length;
}

export const rehearsalTotal = (stories: Story[]) => stories.reduce((sum, story) => sum + story.rehearsals.length, 0);

/* ------------------------------------------------------------------ */
/* The narrative                                                        */
/* ------------------------------------------------------------------ */

export const NARRATIVE_SECONDS = 30;
/** The critique asks for the narrative aloud five times, timed. */
export const NARRATIVE_TAKES = 5;
/** A take counts as on the mark from 25 seconds to 32: the hand on the button is worth a second or two. */
const ON_MARK_FROM = 25;
const ON_MARK_TO = 32;
/** A stop this soon after the start is a slip of the hand, not a take. */
export const SHORTEST_TAKE_SECONDS = 5;

export type Pace = "short" | "on-mark" | "over";

export function narrativePace(seconds: number): Pace {
  return seconds > ON_MARK_TO ? "over" : seconds < ON_MARK_FROM ? "short" : "on-mark";
}

/** "28.4 seconds, on the mark" / "36 seconds, 6 over the mark" / "18 seconds, 12 under the mark" */
export function paceLabel(seconds: number): string {
  const pace = narrativePace(seconds);
  const gap = Math.round(Math.abs(seconds - NARRATIVE_SECONDS));
  const time = `${formatSeconds(seconds)} seconds`;
  return pace === "on-mark" ? `${time}, on the mark` : `${time}, ${gap} ${pace === "over" ? "over" : "under"} the mark`;
}

/** 28.4 -> "28.4", 30 -> "30" */
export const formatSeconds = (seconds: number) => (Math.round(seconds * 10) / 10).toFixed(1).replace(/\.0$/, "");

export const wordCount = (text: string) => (text.trim() ? text.trim().split(/\s+/).length : 0);

/** A steady speaking pace. The stopwatch is the real measure; this only says whether a draft is in range. */
export const WORDS_A_MINUTE = 150;
export const speakingSeconds = (text: string) => Math.round((wordCount(text) / WORDS_A_MINUTE) * 60);

/** Sentences in a draft: runs of text that end in a full stop, a question mark or an exclamation mark, or at the end. */
export function sentenceCount(text: string): number {
  return text
    .split(/[.!?]+(?:\s+|$)/)
    .map((part) => part.trim())
    .filter(Boolean).length;
}

/** "Write three sentences answering why this role." */
export const WHY_ROLE_SENTENCES = 3;
