/**
 * The four builds (plan critique, improvement A9): hours against each cap, the finish line, the state a build
 * is in, and the hours of each plan week in two columns, build and out loud. The caps and finish lines
 * themselves are BUILDS in src/lib/study.ts. No React here.
 */
import { ALOUD_HOURS_MIN, BUILDS, type BuildId, type BuildRecord, type Study } from "../../../lib/study.ts";

export type Build = (typeof BUILDS)[number];

/** The four caps together: 21 hours. */
export const TOTAL_CAP = BUILDS.reduce((sum, build) => sum + build.capHours, 0);

/** Hours are logged half an hour at a time. */
export const HOUR_STEP = 0.5;
const MOST_HOURS = 99;

/** A short name for places too small for the full title. */
export const SHORT_NAME: Record<BuildId, string> = { rag: "RAG", agent: "Agent", ops: "Tracing and gate", threat: "Threat model" };

/** How the critique keeps each build small. */
export const SCOPE: Record<BuildId, string> = {
  rag: "One document set. Fix the chunk size at one setting.",
  agent: "One server, two tools: your RAG search and one write action.",
  ops: "On the RAG you already have. Break one prompt on purpose.",
  threat: "On paper.",
};

/** The stopping rule, in the critique's words made short. */
export const STOP_RULE = "Cap before the finish line? Stop, score what you have, and list the rest as stretch.";

/* ------------------------------------------------------------------ */
/* Hours                                                                */
/* ------------------------------------------------------------------ */

/** Adds or takes off time, never below zero, always on a half hour. */
export function stepHours(hours: number, delta: number): number {
  const next = Math.round((hours + delta) / HOUR_STEP) * HOUR_STEP;
  return Math.min(MOST_HOURS, Math.max(0, next));
}

/** 3 -> "3", 3.5 -> "3.5" */
export const hoursLabel = (hours: number) => String(Math.round(hours * 10) / 10);

/**
 * Where things sit on the hours bar, as shares of its width. The bar is a quarter longer than the cap, so the
 * cap is a line inside it and time past the cap has somewhere to show.
 */
export function hoursBar(capHours: number, hours: number): { cap: number; within: number; over: number } {
  const full = capHours * 1.25;
  if (full <= 0) return { cap: 1, within: 0, over: 0 };
  const cap = capHours / full;
  return { cap, within: Math.min(hours, capHours) / full, over: Math.min(1 - cap, Math.max(0, hours - capHours) / full) };
}

/* ------------------------------------------------------------------ */
/* Finish line and state                                                */
/* ------------------------------------------------------------------ */

/** Ticks or unticks one line of a finish line. */
export function toggleLine(done: string[], lineId: string): string[] {
  return done.includes(lineId) ? done.filter((id) => id !== lineId) : [...done, lineId];
}

/** Finish lines ticked, counting only lines the build still has. */
export const linesDone = (build: Build, record: BuildRecord) => build.finish.filter((line) => record.done.includes(line.id)).length;

export const atFinishLine = (build: Build, record: BuildRecord) => build.finish.length > 0 && linesDone(build, record) === build.finish.length;

export type BuildState = "not-started" | "in-progress" | "finished" | "over-cap";

/** The finish line wins: a build that got there late is still finished, and its bar shows the overrun. */
export function buildState(build: Build, record: BuildRecord): BuildState {
  if (atFinishLine(build, record)) return "finished";
  if (record.hours > build.capHours) return "over-cap";
  return record.hours > 0 || linesDone(build, record) > 0 ? "in-progress" : "not-started";
}

/** True when the stopping rule applies now: the cap has arrived and the finish line has not. */
export const capReached = (build: Build, record: BuildRecord) => record.hours >= build.capHours && !atFinishLine(build, record);

/** "3.5 of 8 hours" / "9 of 8 hours, 1 over the cap" */
export function hoursReading(build: Build, record: BuildRecord): string {
  const over = record.hours - build.capHours;
  return `${hoursLabel(record.hours)} of ${build.capHours} hours${over > 0 ? `, ${hoursLabel(over)} over the cap` : ""}`;
}

/* ------------------------------------------------------------------ */
/* Hours by week, in two columns                                        */
/* ------------------------------------------------------------------ */

/** "Log your hours each week in two columns, build and out loud, and keep out loud at 3 hours or more." */
export const PLAN_WEEKS = 12;
export const COLUMNS = [
  { id: "build", name: "Build" },
  { id: "aloud", name: "Out loud" },
] as const;
export type Column = (typeof COLUMNS)[number]["id"];

/** The plan week that hours are logged to: the week the calendar is in, when it is one of the twelve. */
export const loggingWeek = (week: number | null) => (week !== null && Number.isInteger(week) && week >= 1 && week <= PLAN_WEEKS ? week : null);

export type WeekRow = { week: number; build: number; aloud: number; current: boolean };

const loggedHours = (value: unknown) => (typeof value === "number" && Number.isFinite(value) && value > 0 ? value : 0);

/** The twelve plan weeks in order, each with the hours logged in its two columns, whatever shape was saved. */
export function weekRows(hoursLog: Study["hoursLog"], currentWeek: number | null): WeekRow[] {
  return Array.from({ length: PLAN_WEEKS }, (_, i) => {
    const week = i + 1;
    const row = hoursLog[String(week)];
    return { week, build: loggedHours(row?.build), aloud: loggedHours(row?.aloud), current: currentWeek === week };
  });
}

/** How far a week's out-loud time is short of the three hours: 0 once it is there. */
export const aloudShort = (aloud: number) => Math.max(0, ALOUD_HOURS_MIN - aloud);

/** 1 -> "1 hour", 2.5 -> "2.5 hours" */
export const hoursWords = (hours: number) => `${hoursLabel(hours)} ${hours === 1 ? "hour" : "hours"}`;

/** "1.5 hours out loud, under 3" / "3.5 hours out loud, at 3 or more" */
export const aloudReading = (aloud: number) => `${hoursWords(aloud)} out loud, ${aloudShort(aloud) > 0 ? `under ${ALOUD_HOURS_MIN}` : `at ${ALOUD_HOURS_MIN} or more`}`;

/** One week in words, for a screen reader: "Week 4, this week: 2 hours build, 1.5 hours out loud". */
export const weekReading = (row: WeekRow) => `Week ${row.week}${row.current ? ", this week" : ""}: ${hoursWords(row.build)} build, ${hoursWords(row.aloud)} out loud`;

/**
 * The top of the chart's scale, in hours: a multiple of three, so the three-hour line sits on a gridline, and
 * never less than six, so that line is not at the very top.
 */
export function hoursScale(rows: WeekRow[]): number {
  const most = Math.max(0, ...rows.flatMap((row) => [row.build, row.aloud]));
  return Math.max(2 * ALOUD_HOURS_MIN, Math.ceil(most / ALOUD_HOURS_MIN) * ALOUD_HOURS_MIN);
}

export type BuildTotals = { hours: number; cap: number; finished: number; over: number; count: number };

export function buildTotals(builds: Study["builds"]): BuildTotals {
  return {
    hours: BUILDS.reduce((sum, build) => sum + builds[build.id].hours, 0),
    cap: TOTAL_CAP,
    finished: BUILDS.filter((build) => atFinishLine(build, builds[build.id])).length,
    over: BUILDS.filter((build) => builds[build.id].hours > build.capHours).length,
    count: BUILDS.length,
  };
}
