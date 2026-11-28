/**
 * The plan page's logic: where the learner is in the twelve weeks, how the week strip is drawn, which practice
 * tools belong to a week, and the rules for a lost week. Pure functions and fixed facts read from the critique.
 */
import type { SectionId } from "../../lib/content.ts";
import { MODULE_DONE_WEEK, PHASES } from "../../lib/practice.ts";
import {
  BASELINE_IDS,
  BUILDS,
  FLEX_WEEK,
  MOCK_WEEKS,
  REVIEW_COMMENTS,
  daysSince,
  flexWeekFree,
  planWeekFor,
  scoredQuestions,
  sectionScore,
  weekRange,
  type BuildId,
  type Study,
} from "../../lib/study.ts";
import { PLAN_WEEKS, type PlanBlock } from "../critique/planDiff.ts";
import { sentences, withoutFullStop } from "../critique/text.ts";

/** The timed designs the critique asks for before week 12 (improvement A1): one a week in weeks 1-4 and 6-8, three a week in weeks 10-11. */
export const DESIGNS_ASKED_FOR = 13;

/* ------------------------------------------------------------------ */
/* Where the learner is                                                 */
/* ------------------------------------------------------------------ */

export type PlanPosition =
  /** No start date yet. The page shows week 1, the week the plan starts with. */
  | { kind: "unset"; week: number }
  | { kind: "before"; week: number; daysToStart: number }
  | { kind: "running"; week: number; day: number }
  | { kind: "over"; week: number };

/**
 * `week` is what currentWeek() in the practice record gives: null without a start date, 0 before it, 1 to 12 during
 * the plan, 13 after it. The position names the week the page should show, which is always one of the twelve.
 * The day of the week and the days to the start are counted in calendar days, as the week is, so the two never
 * disagree around a daylight-saving change. A start date that cannot be read counts as none.
 */
export function planPosition(week: number | null, startDate: string | null, now: number): PlanPosition {
  const days = startDate ? daysSince(startDate, now) : null;
  if (week === null || days === null) return { kind: "unset", week: 1 };
  if (week <= 0) return { kind: "before", week: 1, daysToStart: Math.max(1, -days) };
  if (week > PLAN_WEEKS) return { kind: "over", week: PLAN_WEEKS };
  return { kind: "running", week, day: (((days % 7) + 7) % 7) + 1 };
}

/** Milliseconds from now to the next local midnight, when the day and perhaps the week of the plan turn over. */
export function msToMidnight(now: number): number {
  const date = new Date(now);
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + 1).getTime() - now;
}

/** Today as the value of a date field: yyyy-mm-dd in local time, which is how the practice record reads a start date. */
export function isoDay(at: number): string {
  const date = new Date(at);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

/** A start date as it is shown: "27 Nov 2026". An unreadable date is shown as written. */
export function formatDay(day: string, locale?: string): string {
  const date = new Date(`${day}T00:00:00`);
  return Number.isNaN(date.getTime()) ? day : new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", year: "numeric" }).format(date);
}

/* ------------------------------------------------------------------ */
/* The week strip                                                       */
/* ------------------------------------------------------------------ */

export type WeekState = "done" | "now" | "ahead";

export function weekState(week: number, position: PlanPosition): WeekState {
  if (position.kind === "over") return "done";
  if (position.kind !== "running") return "ahead";
  return week < position.week ? "done" : week === position.week ? "now" : "ahead";
}

/** One calendar week on the strip. */
export type StripCell = {
  /** The calendar week, 1 to 12. */
  week: number;
  /** The plan week whose work it holds: the same, until a week is lost (improvement A8). */
  planWeek: number;
  state: WeekState;
  /** Marked as lost by the learner. */
  lost: boolean;
  /** The flex week, once a lost week has landed on it. */
  flexSpent: boolean;
};

/** One row of the revised plan on the strip: the calendar weeks that hold its work, each done, now or ahead. */
export type StripGroup = {
  block: PlanBlock;
  cells: StripCell[];
  /** "now" when it holds the current week, "done" when all its weeks are behind, otherwise "ahead". */
  state: WeekState;
  /** The week held free for whatever slipped. */
  flex: boolean;
};

/**
 * The rows of the revised plan laid on the twelve calendar weeks. With no week lost a row sits where the plan puts
 * it. Once a week before the flex week is lost, the rows after it each start a week later: the lost week stays with
 * the row whose work it should have held, the last study row runs into week 9, and the flex row, with no week left
 * to it, is not drawn.
 */
export function stripGroups(blocks: readonly PlanBlock[], position: PlanPosition, lostWeeks: readonly number[] = []): StripGroup[] {
  const record = { lostWeeks: [...lostWeeks] };
  const spent = !flexWeekFree(record);
  return blocks.flatMap((block) => {
    const cells: StripCell[] = [];
    for (let week = 1; week <= PLAN_WEEKS; week++) {
      const planWeek = planWeekFor(record, week);
      if (planWeek < block.first || planWeek > block.last) continue;
      cells.push({ week, planWeek, state: weekState(week, position), lost: lostWeeks.includes(week), flexSpent: spent && week === FLEX_WEEK });
    }
    if (cells.length === 0) return [];
    const state: WeekState = cells.some((cell) => cell.state === "now") ? "now" : cells.every((cell) => cell.state === "done") ? "done" : "ahead";
    return [{ block, cells, state, flex: /\bflex\b/i.test(block.title) }];
  });
}

/** The short name under a group on the strip: one word for a single week, two for a longer row, so that it fits. */
export function stripLabel(group: Pick<StripGroup, "block" | "cells" | "flex">): string {
  if (group.flex) return "Flex";
  return group.block.name
    .split(/\s+/)
    .slice(0, group.cells.length === 1 ? 1 : 2)
    .join(" ");
}

/** The calendar weeks a group covers, as the plan writes them: "Weeks 6-8", or "Weeks 7-9" once a week is lost. */
export function groupWeeks(group: Pick<StripGroup, "block" | "cells">): string {
  const first = group.cells[0]?.week ?? group.block.first;
  const last = group.cells.at(-1)?.week ?? group.block.last;
  if (first === group.block.first && last === group.block.last) return group.block.weeks;
  return first === last ? `Week ${first}` : `Weeks ${first}-${last}`;
}

/** The row that holds a calendar week; the first row when no row does. */
export function groupForWeek(groups: readonly StripGroup[], week: number): StripGroup | undefined {
  return groups.find((group) => group.cells.some((cell) => cell.week === week)) ?? groups[0];
}

/**
 * The week a row's detail is about: today's, when today falls in the row; otherwise the first week of the row
 * that was not lost.
 */
export function weekInView(group: Pick<StripGroup, "block" | "cells">, position: PlanPosition): { week: number; planWeek: number; lost: boolean } {
  const cell = group.cells.find((candidate) => candidate.week === position.week) ?? group.cells.find((candidate) => !candidate.lost) ?? group.cells[0];
  return cell ? { week: cell.week, planWeek: cell.planWeek, lost: cell.lost } : { week: group.block.first, planWeek: group.block.first, lost: false };
}

/**
 * The line of a row's focus to lead with. A row that gives each of its weeks a sentence of its own ("Week 6: ...
 * Week 7: ...") leads with the sentence of the week being looked at; any other row leads with its first sentence.
 */
export function focusForWeek(focus: string, planWeek: number): string {
  const lines = sentences(focus);
  const first = lines[0] ?? "";
  if (!/^Week \d+:/.test(first)) return first;
  return lines.find((line) => line.startsWith(`Week ${planWeek}:`)) ?? first;
}

/**
 * The handbook modules a row of the revised plan studies, as the study phases have them. `thisWeek` marks the
 * modules of one plan week in a row that takes one focus a week (production); a row studied as a whole marks none.
 */
export function rowModules(block: Pick<PlanBlock, "first" | "last">, planWeek: number): { id: string; number: number; thisWeek: boolean }[] {
  const phase = PHASES.find((candidate) => candidate.weeks[0] === block.first && candidate.weeks[1] === block.last);
  if (!phase) return [];
  const oneFocusAWeek = new Set(phase.modules.map((id) => MODULE_DONE_WEEK[id])).size > 1;
  return phase.modules.map((id) => ({ id, number: Number(id.slice(-2)), thisWeek: oneFocusAWeek && MODULE_DONE_WEEK[id] === planWeek }));
}

/** A checkpoint written as prose, as a checklist: one line per sentence. */
export function checklist(checkpoint: string): string[] {
  return sentences(checkpoint).map(withoutFullStop);
}

/** "Build: hybrid RAG ..." is a build; "Milestone: a baseline ..." is a milestone. The label is taken off the text. */
export function deliverableParts(deliverable: string): { kind: "Build" | "Milestone" | null; text: string } {
  const match = /^(Build|Milestone):\s*/.exec(deliverable);
  if (!match) return { kind: null, text: deliverable.trim() };
  const rest = deliverable.slice(match[0].length).trim();
  return { kind: match[1] as "Build" | "Milestone", text: rest.charAt(0).toUpperCase() + rest.slice(1) };
}

/* ------------------------------------------------------------------ */
/* The practice tools of a week                                         */
/* ------------------------------------------------------------------ */

/**
 * The "when" of each improvement the schedule below was read from. A test compares these with the critique, so a
 * change to the critique's timing shows up as a failing test and not as a plan page that has quietly gone stale.
 */
export const SCHEDULE_SOURCE: Record<string, string> = {
  A1: "Every week from week 1; three a week in weeks 10-11",
  A2: "Week 1, first session; repeat in week 11",
  A4: "Set up in week 1; update every session; review weekly",
  A5: "Week 1 (about 2 hours), then 20 minutes a week",
  A6: "Book this week; loops at the end of week 5, in week 9 and early in week 12",
  A7: "Every week from week 2",
  A9: "Before each build, weeks 2-8",
  A10: "Weekly, weeks 8-11",
};

export type WeekTool = {
  /** The id of a tool in TOOLS (src/lib/practice.ts). */
  toolId: string;
  /** "weekly" is the core that comes round every week; "this-week" is here because of what this week is for. */
  cadence: "this-week" | "weekly";
  /** What to do with it this week, in a few words. */
  note: string;
  /** A part of the tool that has a tile, a place on the tool's page and a state of its own. */
  part?: { id: "code-review"; title: string; path: string };
};

/** Where the one code review of improvement A10 is written: a part of the critique drill's page. */
export const CODE_REVIEW_PATH = "/practice/critique-drill#code-review";

const inRange = (week: number, first: number, last: number) => week >= first && week <= last;

const mockLoopIn = (week: number) => (Object.keys(MOCK_WEEKS) as (keyof typeof MOCK_WEEKS)[]).find((id) => MOCK_WEEKS[id] === week);
const loopNumber = (id: string) => id.replace("loop-", "");

/** The case each weekly timed design uses in weeks 1 to 8 (improvement A1). Weeks with a mock loop are not in it. */
const DESIGN_CASE: Record<number, string> = {
  1: "Case 1, cold: your design baseline",
  2: "Case 4",
  3: "Case 1 again, to beat your cold score",
  4: "Case 2",
  6: "Case 5",
  7: "Case 3",
  8: "Your lowest-scoring case",
};

/** The one code review of improvement A10: when it falls and how long it takes. A test checks both against the critique. */
export const CODE_REVIEW = { week: 10, minutes: 30, phrases: ["one 30-minute session in week 10", "write five review comments"] } as const;

/**
 * `week` is the plan week whose work the tile is for. `calendarWeek` is the week it is shown in, which differs
 * once a week is lost. Only the mock loops read it: they are booked with another person for a date, so they stay
 * in weeks 5, 9 and 12 of the calendar, as the mock loops tool has them, while the study work moves.
 */
type Rule = { toolId: string; cadence: WeekTool["cadence"]; part?: WeekTool["part"]; note: (week: number, calendarWeek: number) => string | null };

/** In the order the tiles are shown: what this week adds first, then the weekly core. */
const RULES: Rule[] = [
  // A2: the baseline in the first session, repeated in week 11.
  { toolId: "baseline", cadence: "this-week", note: (week) => (week === 1 ? "33 questions cold, before you read anything" : week === 11 ? "Repeat the same 33 questions" : null) },
  // A6: book in week 1; the loops fall in weeks 5, 9 and 12.
  {
    toolId: "mocks",
    cadence: "this-week",
    note: (week, calendarWeek) => {
      const loop = mockLoopIn(calendarWeek);
      if (loop) return `Mock loop ${loopNumber(loop)}: four 45-minute rounds`;
      return week === 1 ? "Book two interviewers and three dates" : null;
    },
  },
  // A9: a cap and a finish line before each build; week 9 closes whatever is still open.
  {
    toolId: "builds",
    cadence: "this-week",
    note: (week) => {
      const build = BUILDS.find((candidate) => {
        const range = weekRange(candidate.weeks);
        return range ? inRange(week, range[0], range[1]) : false;
      });
      if (build) return `${build.title}: stop at ${build.capHours} hours`;
      return week === 9 ? "Close every build, or stop it at its cap" : null;
    },
  },
  // A10: one drill a week in weeks 8 to 11, and one code review in week 10, which has a tile of its own.
  { toolId: "critique-drill", cadence: "this-week", note: (week) => (inRange(week, 8, 11) ? "20 minutes on a design you have not just practised" : null) },
  {
    toolId: "critique-drill",
    cadence: "this-week",
    part: { id: "code-review", title: "Code review", path: CODE_REVIEW_PATH },
    note: (week) => (week === CODE_REVIEW.week ? `${CODE_REVIEW.minutes} minutes on your own RAG build: ${REVIEW_COMMENTS} comments` : null),
  },
  // A1: one timed design a week; a mock loop's design round takes its place; three a week in weeks 10-11.
  {
    toolId: "design-round",
    cadence: "weekly",
    note: (week, calendarWeek) => {
      const loop = mockLoopIn(calendarWeek);
      // The two extra designs are for a flex week with nothing behind; a week that holds slipped work has none.
      if (loop) return week === FLEX_WEEK ? "Inside mock loop 2. Two extra if nothing is behind" : `Inside mock loop ${loopNumber(loop)} this week`;
      if (inRange(week, 10, 11)) return "Three this week, on prompts you have not seen";
      return DESIGN_CASE[week] ?? "One timed design, 45 minutes";
    },
  },
  // A7: from week 2; rapid-fire from week 8; 15 questions in weeks 10-12; the baseline repeat replaces it in week 11.
  {
    toolId: "re-ask",
    cadence: "weekly",
    note: (week) => {
      if (week === 1) return "Starts next week, with this week's misses";
      if (week === 11) return "The baseline repeat takes its place this week";
      if (week >= 10) return "15 questions, Modules 1-2 every time";
      if (week >= 8) return "25 minutes, the last 10 rapid-fire";
      return "25 minutes on old misses and random recalls";
    },
  },
  // A5: narrative and skeletons in week 1, then two stories a week; all six in week 12.
  {
    toolId: "stories",
    cadence: "weekly",
    note: (week) => (week === 1 ? "Time the narrative, write six story skeletons" : week === PLAN_WEEKS ? "All six stories, the narrative and the deep-dive" : "Rehearse two stories, 2 minutes each"),
  },
  // A4: set up in week 1, then read once a week.
  { toolId: "scoreboard", cadence: "weekly", note: (week) => (week === 1 ? "Set it up and fix the pass marks" : "Read it once, move time to your lowest module") },
];

const insidePlan = (week: number) => Math.max(1, Math.min(PLAN_WEEKS, Math.round(week)));

/**
 * The practice tools that belong to a week of the revised plan, with what each is for that week. `week` is the plan
 * week whose work is being done; `calendarWeek` is the week it is done in, when a lost week has moved the two apart.
 */
export function toolsForWeek(week: number, calendarWeek: number = week): WeekTool[] {
  const inPlan = insidePlan(week);
  const onCalendar = insidePlan(calendarWeek);
  return RULES.flatMap((rule) => {
    const note = rule.note(inPlan, onCalendar);
    return note ? [{ toolId: rule.toolId, cadence: rule.cadence, note, ...(rule.part ? { part: rule.part } : {}) }] : [];
  });
}

/** Where the learner stands on the code review, in the shape of a standing: its comments written, or done. */
export function codeReviewStanding(review: Study["codeReview"]): { label: string; value: number; max: number; done: boolean } {
  const written = review.comments.filter((comment) => comment.trim()).length;
  const done = review.doneAt !== null;
  return { label: done ? "Reviewed" : written === 0 ? "Not started" : `${written} of ${REVIEW_COMMENTS} comments written`, value: done ? REVIEW_COMMENTS : written, max: REVIEW_COMMENTS, done };
}

/* ------------------------------------------------------------------ */
/* If you lose a week (improvement A8)                                  */
/* ------------------------------------------------------------------ */

/**
 * Improvement A8's rules, as the critique states them, cut down to labels: where a lost week goes, what to do once
 * the flex week is spent, and what to cut, in order, when there is less time. `phrases` are the words of the
 * critique each part was read from; a test checks they are still there.
 */
export const LOST_WEEK = {
  improvement: "A8",
  flexWeek: FLEX_WEEK,
  /** How long the module with the highest baseline score is skimmed for, once the flex week is spent. */
  skimMinutes: 30,
  /** What to cut for a shorter runway, in order, and what is left of each. */
  cutOrder: [
    { cut: "Module 10", keep: "its five questions" },
    { cut: "The agent build", keep: "your flagship platform as the agent story" },
    { cut: "Module 1", keep: "its eight questions" },
    { cut: "The written threat model", keep: "a spoken walk through the OWASP list" },
  ],
  neverCut: ["The RAG build and its golden set", "The weekly timed design", "Weeks 10-12"],
  phrases: [
    "Lost week: use week 9",
    "If it is already spent, drop stretch items, then cut the module with your highest baseline score to a 30-minute skim, then drop that phase's build but still answer its questions",
    "Never borrow from weeks 10-12",
    "Give the week back to Agents only if your baseline scores Modules 5-6 lower than Modules 7-10",
    "first, Module 10 down to its five questions",
    "second, the agent build",
    "third, Module 1 down to its eight questions",
    "fourth, the written threat model, replaced by a spoken walk through the OWASP list",
    "Never cut the RAG build and its golden set, the weekly timed design or weeks 10-12",
  ],
} as const;

/** Where the lost weeks leave the flex week. */
export type LostWeeks = {
  lost: number[];
  /** The lost week the flex week takes: the first one before it. Null when there is none. */
  absorbed: number | null;
  /** Lost weeks the flex week cannot take: a second one, or one from week 9 on. For these the cuts apply. */
  uncovered: number[];
};

export function lostWeeks(study: Pick<Study, "lostWeeks">): LostWeeks {
  const absorbed = study.lostWeeks.find((week) => week < FLEX_WEEK) ?? null;
  return { lost: study.lostWeeks, absorbed, uncovered: study.lostWeeks.filter((week) => week !== absorbed) };
}

/** "4", "4 and 9", "4, 9 and 11" */
export function listOf(items: readonly (string | number)[]): string {
  if (items.length <= 1) return items.join("");
  return `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`;
}

export type Hits = { hit: number; asked: number; percent: number };

const hitsIn = (results: Record<string, boolean>, ids: readonly string[]): Hits => {
  const asked = ids.filter((id) => id in results);
  const hit = asked.filter((id) => results[id] === true).length;
  return { hit, asked: asked.length, percent: asked.length ? Math.round((hit / asked.length) * 100) : 0 };
};

const baselineIdsOf = (moduleIds: readonly string[]) => scoredQuestions.filter((question) => moduleIds.includes(question.sectionId) && BASELINE_IDS.includes(question.id)).map((question) => question.id);

export type ModuleBaseline = Hits & { id: string; number: number };

/** The cold baseline module by module, for the modules it has an answer for. */
export function baselineByModule(study: Pick<Study, "baseline">): ModuleBaseline[] {
  const results = study.baseline?.results ?? {};
  return Object.keys(MODULE_DONE_WEEK)
    .map((id) => ({ id, number: Number(id.slice(-2)), ...hitsIn(results, baselineIdsOf([id])) }))
    .filter((entry) => entry.asked > 0);
}

export type SkimPick =
  /** No baseline to read a score from. */
  | { kind: "no-baseline" }
  /** Every module the baseline scored is already behind the learner, so there is none left to skim. */
  | { kind: "none-left" }
  /** The module to cut to a skim, with the other modules still ahead that scored the same. */
  | { kind: "module"; module: ModuleBaseline; tied: number[] };

/**
 * The second step of the rule for a week the flex week cannot take: the module with the highest baseline score is
 * cut to a 30-minute skim. Only a module still ahead can be cut (`finished` holds the ids of those behind). Two
 * baseline questions a module leave many ties, so a tie goes to the module further along on the scoreboard, then to
 * the earlier one in the plan.
 */
export function skimPick(study: Study, finished: readonly string[]): SkimPick {
  const baseline = baselineByModule(study);
  if (baseline.length === 0) return { kind: "no-baseline" };
  const ahead = baseline.filter((entry) => !finished.includes(entry.id));
  if (ahead.length === 0) return { kind: "none-left" };
  const top = Math.max(...ahead.map((entry) => entry.percent));
  const best = ahead.filter((entry) => entry.percent === top);
  const scored = (entry: ModuleBaseline) => sectionScore(study, entry.id as SectionId).percent;
  const pick = best.reduce((chosen, entry) => (scored(entry) > scored(chosen) ? entry : chosen));
  return { kind: "module", module: pick, tied: best.filter((entry) => entry.id !== pick.id).map((entry) => entry.number) };
}

/** "Never cut the RAG build and its golden set." */
const NEVER_CUT_BUILD: BuildId = "rag";

export type BuildCut = { phase: string; builds: { id: BuildId; title: string; state: "drop" | "finished" | "never-cut" }[] };

/**
 * The third step: "drop that phase's build but still answer its questions". The phase is read as the one the
 * skimmed module belongs to. A build already at its finish line has nothing left to drop, and the RAG build is
 * never cut. Null for a module no study phase holds.
 */
export function buildCut(study: Pick<Study, "builds">, moduleId: string): BuildCut | null {
  const phase = PHASES.find((candidate) => (candidate.modules as readonly string[]).includes(moduleId));
  if (!phase) return null;
  const builds = BUILDS.filter((build) => {
    const range = weekRange(build.weeks);
    return range ? range[0] >= phase.weeks[0] && range[1] <= phase.weeks[1] : false;
  }).map((build) => {
    const finished = build.finish.every((line) => study.builds[build.id].done.includes(line.id));
    return { id: build.id, title: build.title, state: build.id === NEVER_CUT_BUILD ? ("never-cut" as const) : finished ? ("finished" as const) : ("drop" as const) };
  });
  return { phase: phase.name, builds };
}

export type AgentsCheck = { agents: Hits; production: Hits; giveBack: boolean };

/**
 * A8's check on its own cut: "Give the week back to Agents only if your baseline scores Modules 5-6 lower than
 * Modules 7-10". Null until the baseline has an answer in both groups.
 */
export function agentsCheck(study: Pick<Study, "baseline">): AgentsCheck | null {
  const results = study.baseline?.results;
  if (!results) return null;
  const group = (id: string) => hitsIn(results, baselineIdsOf(PHASES.find((phase) => phase.id === id)?.modules ?? []));
  const agents = group("agents");
  const production = group("production");
  if (agents.asked === 0 || production.asked === 0) return null;
  return { agents, production, giveBack: agents.percent < production.percent };
}
