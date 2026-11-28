/**
 * The three mock loops (plan critique, improvement A6): where they sit in the twelve weeks, what a loop is,
 * what to ask the interviewer for, how to read the scores, and what follows the loops. No React here.
 */
import { DESIGN_MAX, DESIGN_PASS, DESIGN_STEPS, MOCK_WEEKS, currentWeek, type MockLoop, type Study } from "../../../lib/study.ts";

/* ------------------------------------------------------------------ */
/* What a loop is                                                       */
/* ------------------------------------------------------------------ */

/** "Define a loop as four 45-minute rounds, 3 hours in all." */
export const ROUND_MINUTES = 45;

export const LOOP_ROUNDS = [
  { id: "screen", name: "Screen and story", detail: "Your narrative, why this role, scope you have owned" },
  { id: "fundamentals", name: "Rapid-fire fundamentals", detail: "From the modules you have finished" },
  { id: "design", name: "System design", detail: "One prompt, marked against the 8 steps" },
  { id: "behavioral", name: "Behavioral", detail: "Your stories, a number in every Result" },
] as const;
export type RoundId = (typeof LOOP_ROUNDS)[number]["id"];

/** What the critique says to ask the interviewer to do. */
export const LOOP_ASKS = [
  { id: "prompt", text: "Set their own design prompt" },
  { id: "interrupt", text: "Interrupt with follow-ups" },
  { id: "mark", text: "Mark the design against the 8 steps" },
  { id: "weakest", text: "Name your two weakest answers" },
] as const;
export type AskId = (typeof LOOP_ASKS)[number]["id"];

/** Where in its week the critique puts each loop. */
export const LOOP_WHEN: Record<MockLoop["id"], string> = {
  "loop-1": "End of week 5",
  "loop-2": "Week 9",
  "loop-3": "First half of week 12",
};

export const loopNumber = (id: MockLoop["id"]) => Number(id.slice(-1));
export const loopName = (id: MockLoop["id"]) => `Loop ${loopNumber(id)}`;

/* ------------------------------------------------------------------ */
/* State                                                                */
/* ------------------------------------------------------------------ */

export type LoopState = "not-booked" | "booked" | "done";

/** Done wins: a loop that happened without a date written down still happened. */
export function loopState(mock: Pick<MockLoop, "date" | "done">): LoopState {
  return mock.done ? "done" : mock.date ? "booked" : "not-booked";
}

/** The four rounds as ticked or not, whatever shape the saved record has. */
export function roundsDone(mock: Pick<MockLoop, "rounds">): boolean[] {
  return LOOP_ROUNDS.map((_, i) => Boolean(mock.rounds?.[i]));
}

export function toggleRound(mock: Pick<MockLoop, "rounds">, index: number): boolean[] {
  return roundsDone(mock).map((done, i) => (i === index ? !done : done));
}

/** 90 -> "1 h 30", 180 -> "3 h", 45 -> "45 min" */
export function minutesLabel(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return hours === 0 ? `${rest} min` : rest === 0 ? `${hours} h` : `${hours} h ${rest}`;
}

export type WeekCell = { week: number; current: boolean; loop: MockLoop | null; state: LoopState | null };

/** The twelve weeks in order, with the loop that falls in each and whether it is the week the learner is in. */
export function weekStrip(mocks: MockLoop[], currentWeek: number | null): WeekCell[] {
  return Array.from({ length: 12 }, (_, i) => {
    const week = i + 1;
    const loop = mocks.find((mock) => MOCK_WEEKS[mock.id] === week) ?? null;
    return { week, current: currentWeek === week, loop, state: loop ? loopState(loop) : null };
  });
}

/* ------------------------------------------------------------------ */
/* After the loops                                                      */
/* ------------------------------------------------------------------ */

/** "In week 12, re-run your two weakest rounds a few days after the loop." The loop of week 12 is the third. */
export const RERUN_LOOP: MockLoop["id"] = "loop-3";

export type Rerun = { name: string; named: boolean; done: boolean };

/** The two re-runs, each named by a weakest answer the loop recorded, with whether it has been run again. */
export function reruns(mock: Pick<MockLoop, "weakest">, done: readonly boolean[]): Rerun[] {
  return [0, 1].map((i) => {
    const answer = (mock.weakest[i] ?? "").trim();
    return { name: answer || `Weakest answer ${i + 1}`, named: Boolean(answer), done: done[i] === true };
  });
}

/** "Ask the same people to run one of your timed designs in each of weeks 10 and 11." */
export const OUTSIDE_WEEKS = [10, 11] as const;
export type OutsideWeek = (typeof OUTSIDE_WEEKS)[number];

export type OutsideDesign = {
  week: OutsideWeek;
  done: boolean;
  /** True when the practice record shows it: a timed design saved in that week as run by another person. */
  recorded: boolean;
};

/**
 * Whether a timed design was run by someone else in each of weeks 10 and 11. The record answers when it can:
 * a design round saved in that plan week with another person running it. Otherwise the learner's own tick does.
 */
export function outsideDesigns(study: Pick<Study, "startDate" | "designRounds" | "mockExtras">): OutsideDesign[] {
  return OUTSIDE_WEEKS.map((week) => {
    const recorded = study.designRounds.some((round) => round.ranBy === "other" && currentWeek(study, round.at) === week);
    return { week, recorded, done: recorded || study.mockExtras.outsideDesign[`week${week}`] === true };
  });
}

/* ------------------------------------------------------------------ */
/* Dates                                                                */
/* ------------------------------------------------------------------ */

const DAY_MS = 24 * 60 * 60 * 1000;
const localDate = (iso: string) => new Date(`${iso}T00:00:00`);
const isoDate = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;

/** "2026-12-14" -> "14 Dec" (with the year when `year` is set). "" for no date or a date that is not one. */
export function dateLabel(iso: string, options: { year?: boolean; locale?: string } = {}): string {
  if (!iso) return "";
  const date = localDate(iso);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat(options.locale, { day: "numeric", month: "short", ...(options.year ? { year: "numeric" } : {}) }).format(date);
}

/** The first and last day of a week of the plan, as ISO dates. Null without a start date. */
export function weekDates(startDate: string | null, week: number): [string, string] | null {
  if (!startDate) return null;
  const first = localDate(startDate);
  if (Number.isNaN(first.getTime())) return null;
  first.setDate(first.getDate() + (week - 1) * 7);
  const last = new Date(first);
  last.setDate(last.getDate() + 6);
  return [isoDate(first), isoDate(last)];
}

/** Which week of the plan a date falls in: 1 upward, 0 before the plan starts. Null without both dates. */
export function weekOfDate(startDate: string | null, iso: string): number | null {
  if (!startDate || !iso) return null;
  const start = localDate(startDate).getTime();
  const day = localDate(iso).getTime();
  if (Number.isNaN(start) || Number.isNaN(day)) return null;
  // Rounded to whole days, so a clock change between the two dates does not move the answer.
  const days = Math.round((day - start) / DAY_MS);
  return days < 0 ? 0 : Math.floor(days / 7) + 1;
}

/** "Not booked" / "Booked for 14 Dec" / "Done" / "Done, 13 of 16" */
export function stateLabel(mock: Pick<MockLoop, "date" | "done" | "designScore">, locale?: string): string {
  const state = loopState(mock);
  if (state === "done") return mock.designScore === null ? "Done" : `Done, ${mock.designScore} of ${DESIGN_MAX}`;
  return state === "booked" ? `Booked for ${dateLabel(mock.date, { locale }) || mock.date}` : "Not booked";
}

/** Says when a booked date is not in the week the critique gives the loop. "" when it is, or when it cannot be told. */
export function offWeekNote(startDate: string | null, mock: Pick<MockLoop, "id" | "date">): string {
  const week = weekOfDate(startDate, mock.date);
  const wanted = MOCK_WEEKS[mock.id];
  if (week === null || week === wanted) return "";
  if (week === 0) return `This date is before your plan starts. The loop belongs in week ${wanted}.`;
  if (week > 12) return `This date is after week 12. The loop belongs in week ${wanted}.`;
  return `This date is in week ${week} of your plan. The loop belongs in week ${wanted}.`;
}

/* ------------------------------------------------------------------ */
/* Scores                                                               */
/* ------------------------------------------------------------------ */

/** What was typed in the score box as a whole score from 0 to 16, or null for an empty or unreadable box. */
export function parseScore(raw: string): number | null {
  if (!raw.trim()) return null;
  const value = Number(raw);
  if (!Number.isFinite(value)) return null;
  return Math.min(DESIGN_MAX, Math.max(0, Math.round(value)));
}

export type ScoreRow = { id: MockLoop["id"]; name: string; week: number; score: number | null; passed: boolean | null; reading: string };

/** "13 of 16, at the pass line" / "9 of 16, 3 under the pass line" / "Not scored yet" */
export function scoreReading(score: number | null): string {
  if (score === null) return "Not scored yet";
  const gap = score - DESIGN_PASS;
  return `${score} of ${DESIGN_MAX}, ${gap === 0 ? "at" : gap > 0 ? `${gap} over` : `${-gap} under`} the pass line`;
}

export function scoreRows(mocks: MockLoop[]): ScoreRow[] {
  return mocks.map((mock) => ({
    id: mock.id,
    name: loopName(mock.id),
    week: MOCK_WEEKS[mock.id],
    score: mock.designScore,
    passed: mock.designScore === null ? null : mock.designScore >= DESIGN_PASS,
    reading: scoreReading(mock.designScore),
  }));
}

/**
 * How each scored loop compares with the scored loop before it. The revised plan's week-9 checkpoint is
 * "your design score in mock loop 2 is higher than in mock loop 1".
 */
export function scoreTrend(mocks: MockLoop[]): string[] {
  const scored = mocks.filter((mock) => mock.designScore !== null);
  return scored.slice(1).map((mock, i) => {
    const before = scored[i]!;
    const change = mock.designScore! - before.designScore!;
    const name = loopName(mock.id);
    const earlier = loopName(before.id).toLowerCase();
    return change === 0 ? `${name} matched ${earlier}.` : `${name} is ${Math.abs(change)} ${change > 0 ? "higher" : "lower"} than ${earlier}.`;
  });
}

/* ------------------------------------------------------------------ */
/* Words to send                                                        */
/* ------------------------------------------------------------------ */

/** A message the learner can send to the person they are asking to run a loop. */
export function interviewerMessage(mock: Pick<MockLoop, "date">, locale?: string): string {
  const when = dateLabel(mock.date, { year: true, locale });
  return [
    `Could you run a mock interview loop for me${when ? ` on ${when}` : ""}? It is four ${ROUND_MINUTES}-minute rounds, ${minutesLabel(LOOP_ROUNDS.length * ROUND_MINUTES)} in all:`,
    ...LOOP_ROUNDS.map((round, i) => `${i + 1}. ${round.name}`),
    "",
    "Four things would help me most:",
    "- Set a system design prompt of your own, one I have not seen.",
    "- Interrupt me with follow-up questions.",
    `- Mark the design against these 8 steps, 0 to 2 for each, out of ${DESIGN_MAX}: ${DESIGN_STEPS.map((step) => step.name).join("; ")}.`,
    "- At the end, name my two weakest answers.",
  ].join("\n");
}

const ROUND_BRIEF: Record<RoundId, { what: string; how: string; marking: string }> = {
  screen: {
    what: "the recruiter or hiring-manager screen",
    how: "Ask for my story, why this role and the scope I have owned, one question at a time.",
    marking: "Mark what I said against the handbook's answer pointers and its advice on how to position myself.",
  },
  fundamentals: {
    what: "rapid-fire AI fundamentals",
    how: "Ask ten questions from the handbook's modules, one at a time, and keep the pace quick.",
    marking: "Mark each answer against its answer pointer in the handbook: what I hit and what I missed.",
  },
  design: {
    what: "one 45-minute system design",
    how: "Set a design prompt of your own, not one of the handbook's cases or practice prompts.",
    marking: `Mark the design against the handbook's 8-step framework, 0 to 2 for each step, out of ${DESIGN_MAX}, and against the answer pointers of the modules it touches.`,
  },
  behavioral: {
    what: "the behavioral and leadership round",
    how: "Ask questions from the handbook's behavioral list, one at a time.",
    marking: "Mark each answer against its answer pointer where the handbook gives one, and against its standard: STAR order, about 2 minutes, a number in the Result.",
  },
};

/** The request that opens the Ask panel when nobody is free: one round, with interruptions and marking. */
export function tutorRoundDraft(round: RoundId): string {
  const brief = ROUND_BRIEF[round];
  return `Run one mock interview round with me: ${brief.what}. ${brief.how} Interrupt me with follow-up questions, as a real interviewer would. When the round is over, do the marking. ${brief.marking} Then name my two weakest answers.`;
}
