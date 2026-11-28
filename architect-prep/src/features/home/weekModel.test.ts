import { afterEach, describe, expect, it } from "vitest";
import critique from "../../../content/plan-critique.json";
import studyPlan from "../../../content/study-plan.json";
import { TOOLS } from "../../lib/practice.ts";
import { BASELINE_IDS, BUILDS, REVIEW_COMMENTS, currentWeek, restore, scoredQuestions, type Study } from "../../lib/study.ts";
import { revisedCalendar } from "../critique/planDiff.ts";
import {
  CODE_REVIEW,
  CODE_REVIEW_PATH,
  DESIGNS_ASKED_FOR,
  LOST_WEEK,
  SCHEDULE_SOURCE,
  agentsCheck,
  baselineByModule,
  buildCut,
  checklist,
  codeReviewStanding,
  deliverableParts,
  focusForWeek,
  formatDay,
  groupForWeek,
  groupWeeks,
  isoDay,
  listOf,
  lostWeeks,
  msToMidnight,
  planPosition,
  rowModules,
  skimPick,
  stripGroups,
  stripLabel,
  toolsForWeek,
  weekInView,
  weekState,
} from "./weekModel.ts";

const DAY = 24 * 60 * 60 * 1000;
const START = "2026-11-02";
const startTime = new Date(`${START}T00:00:00`).getTime();

// The plan the app runs on: the critique's seven rows.
const revised = revisedCalendar(critique.revisedPlan, studyPlan.phases);
const toolIds = (week: number) => toolsForWeek(week).map((entry) => entry.toolId);

describe("planPosition", () => {
  it("shows week 1 until a start date is set", () => {
    expect(planPosition(null, null, startTime)).toEqual({ kind: "unset", week: 1 });
    expect(planPosition(3, null, startTime)).toEqual({ kind: "unset", week: 1 });
  });

  it("counts the days down before the start", () => {
    expect(planPosition(0, START, startTime - 5 * DAY)).toEqual({ kind: "before", week: 1, daysToStart: 5 });
    expect(planPosition(0, START, startTime - 60 * 1000)).toEqual({ kind: "before", week: 1, daysToStart: 1 });
  });

  it("gives the week and the day of that week while the plan runs", () => {
    expect(planPosition(1, START, startTime)).toEqual({ kind: "running", week: 1, day: 1 });
    expect(planPosition(3, START, startTime + 15 * DAY + 3600 * 1000)).toEqual({ kind: "running", week: 3, day: 2 });
    expect(planPosition(12, START, startTime + 83 * DAY)).toEqual({ kind: "running", week: 12, day: 7 });
  });

  it("stays on week 12 once the twelve weeks are over", () => {
    expect(planPosition(13, START, startTime + 200 * DAY)).toEqual({ kind: "over", week: 12 });
  });

  it("shows week 1 for a start date that cannot be read", () => {
    expect(planPosition(null, "20261-11-27", startTime)).toEqual({ kind: "unset", week: 1 });
    expect(planPosition(3, "soon", startTime)).toEqual({ kind: "unset", week: 1 });
  });
});

describe("planPosition around a daylight-saving change", () => {
  const zone = process.env.TZ;
  afterEach(() => {
    if (zone === undefined) delete process.env.TZ;
    else process.env.TZ = zone;
  });
  const at = (year: number, month: number, day: number, hour = 0, minute = 0) => new Date(year, month - 1, day, hour, minute).getTime();
  const position = (start: string, now: number) => planPosition(currentWeek({ startDate: start }, now), start, now);

  it("runs in a zone that has one", () => {
    process.env.TZ = "America/New_York";
    // The clocks go forward on 8 March 2026 and back on 1 November 2026: a 23-hour day and a 25-hour day.
    expect((at(2026, 3, 9) - at(2026, 3, 8)) / 3600000).toBe(23);
    expect((at(2026, 11, 2) - at(2026, 11, 1)) / 3600000).toBe(25);
  });

  it("turns the day of the week over at midnight after the short day, in step with the week", () => {
    process.env.TZ = "America/New_York";
    // Seven calendar days after the start, half an hour past midnight: 167.5 hours have gone by, not 168.
    expect(position("2026-03-02", at(2026, 3, 9, 0, 30))).toEqual({ kind: "running", week: 2, day: 1 });
    expect(position("2026-03-02", at(2026, 3, 8, 23, 30))).toEqual({ kind: "running", week: 1, day: 7 });
    expect(position("2026-03-02", at(2026, 3, 15, 23, 59))).toEqual({ kind: "running", week: 2, day: 7 });
  });

  it("does not run a day behind in the last hour of the day after the long day", () => {
    process.env.TZ = "America/New_York";
    // Start on 26 October. On 2 November at 00:30 a 25-hour day lies behind: 168.5 hours and seven calendar days.
    expect(position("2026-10-26", at(2026, 11, 1, 23, 30))).toEqual({ kind: "running", week: 1, day: 7 });
    expect(position("2026-10-26", at(2026, 11, 2, 0, 30))).toEqual({ kind: "running", week: 2, day: 1 });
  });

  it("counts whole calendar days to the start across the change", () => {
    process.env.TZ = "America/New_York";
    // The start is the day after the long day. At its first minute, 25 hours remain, and it is still one day away.
    expect(position("2026-11-02", at(2026, 11, 1, 0, 0))).toEqual({ kind: "before", week: 1, daysToStart: 1 });
    expect(position("2026-11-02", at(2026, 10, 31, 23, 59))).toEqual({ kind: "before", week: 1, daysToStart: 2 });
    // The start is the day after the short day: 23 hours before it is the day before, not the same day.
    expect(position("2026-03-09", at(2026, 3, 8, 1, 0))).toEqual({ kind: "before", week: 1, daysToStart: 1 });
  });
});

describe("msToMidnight", () => {
  const zone = process.env.TZ;
  afterEach(() => {
    if (zone === undefined) delete process.env.TZ;
    else process.env.TZ = zone;
  });

  it("is the time left of the local day", () => {
    expect(msToMidnight(new Date(2026, 10, 27, 23, 59, 30).getTime())).toBe(30 * 1000);
    expect(msToMidnight(new Date(2026, 10, 27, 0, 0, 0).getTime())).toBe(DAY);
    expect(msToMidnight(new Date(2026, 11, 31, 12, 0, 0).getTime())).toBe(DAY / 2);
  });

  it("is an hour short on the day the clocks go forward", () => {
    process.env.TZ = "America/New_York";
    expect(msToMidnight(new Date(2026, 2, 8, 0, 0, 0).getTime())).toBe(23 * 3600 * 1000);
  });
});

describe("isoDay and formatDay", () => {
  it("writes a day the way the practice record reads a start date", () => {
    expect(isoDay(new Date(2026, 10, 2, 9, 30).getTime())).toBe("2026-11-02");
    expect(isoDay(new Date(2026, 0, 5, 23, 59).getTime())).toBe("2026-01-05");
  });

  it("shows a start date in words, and an unreadable one as written", () => {
    expect(formatDay("2026-11-02", "en-GB")).toBe("2 Nov 2026");
    expect(formatDay("soon")).toBe("soon");
  });
});

describe("the week strip", () => {
  it("has twelve cells in the seven rows of the revised plan", () => {
    const groups = stripGroups(revised, { kind: "unset", week: 1 });
    expect(groups.map((group) => group.cells.map((cell) => cell.week))).toEqual([[1], [2, 3], [4, 5], [6, 7, 8], [9], [10, 11], [12]]);
    expect(groups.flatMap((group) => group.cells)).toHaveLength(12);
  });

  it("marks the weeks behind as done and the current week as now", () => {
    const position = planPosition(5, START, startTime + 30 * DAY);
    const groups = stripGroups(revised, position);
    expect(groups.flatMap((group) => group.cells.map((cell) => cell.state))).toEqual(["done", "done", "done", "done", "now", "ahead", "ahead", "ahead", "ahead", "ahead", "ahead", "ahead"]);
    expect(groups.map((group) => group.state)).toEqual(["done", "done", "now", "ahead", "ahead", "ahead", "ahead"]);
    expect(groupForWeek(groups, position.week)?.block.title).toBe("Agents and customisation: Modules 5-6");
  });

  it("leaves every week ahead before the start, and fills every week once the plan is over", () => {
    expect(weekState(1, { kind: "unset", week: 1 })).toBe("ahead");
    expect(weekState(1, { kind: "before", week: 1, daysToStart: 3 })).toBe("ahead");
    expect(stripGroups(revised, { kind: "over", week: 12 }).every((group) => group.state === "done")).toBe(true);
  });

  it("flags the flex week, and only that one", () => {
    const flex = stripGroups(revised, { kind: "unset", week: 1 }).filter((group) => group.flex);
    expect(flex.map((group) => group.block.weeks)).toEqual(["Week 9"]);
    expect(flex[0]?.block.first).toBe(LOST_WEEK.flexWeek);
  });

  it("labels each row with a name short enough for its width", () => {
    const groups = stripGroups(revised, { kind: "unset", week: 1 });
    expect(groups.map(stripLabel)).toEqual(["Foundations", "Retrieval", "Agents", "Production", "Flex", "System design", "Mock"]);
  });

  it("falls back to the first row for a week no row covers", () => {
    const groups = stripGroups(revised.slice(0, 2), { kind: "unset", week: 1 });
    expect(groupForWeek(groups, 11)?.block.weeks).toBe("Week 1");
    expect(groupForWeek([], 1)).toBeUndefined();
  });
});

describe("the week strip once a week is lost", () => {
  const running = (week: number) => ({ kind: "running", week, day: 2 }) as const;
  const weeksOf = (groups: ReturnType<typeof stripGroups>) => groups.map((group) => `${stripLabel(group)}: ${group.cells.map((cell) => (cell.lost ? `(${cell.week})` : cell.week)).join(" ")}`);

  it("moves the rows after the lost week a week later, onto the flex week", () => {
    const groups = stripGroups(revised, running(6), [4]);
    // Week 4 is struck through and stays with Agents, whose two weeks of work are now weeks 5 and 6.
    expect(weeksOf(groups)).toEqual(["Foundations: 1", "Retrieval: 2 3", "Agents: (4) 5 6", "Production: 7 8 9", "System design: 10 11", "Mock: 12"]);
    expect(groups.flatMap((group) => group.cells.map((cell) => cell.planWeek))).toEqual([1, 2, 3, 4, 4, 5, 6, 7, 8, 10, 11, 12]);
    // The flex row has no week left, so it is not drawn; its week is marked as spent where it now sits.
    expect(groups.some((group) => group.flex)).toBe(false);
    expect(groups.flatMap((group) => group.cells.filter((cell) => cell.flexSpent).map((cell) => cell.week))).toEqual([9]);
    expect(groups.map((group) => groupWeeks(group))).toEqual(["Week 1", "Weeks 2-3", "Weeks 4-6", "Weeks 7-9", "Weeks 10-11", "Week 12"]);
  });

  it("finds today's row by the calendar week, and the work in view by the plan week", () => {
    const position = running(6);
    const groups = stripGroups(revised, position, [4]);
    const today = groupForWeek(groups, 6)!;
    expect(today.block.title).toBe("Agents and customisation: Modules 5-6");
    expect(today.state).toBe("now");
    expect(weekInView(today, position)).toEqual({ week: 6, planWeek: 5, lost: false });
    // A row that is not today's is looked at from its first week that was not lost.
    expect(weekInView(groupForWeek(groups, 8)!, position)).toEqual({ week: 7, planWeek: 6, lost: false });
    expect(weekInView(today, running(4))).toEqual({ week: 4, planWeek: 4, lost: true });
    expect(weekInView(today, running(11))).toEqual({ week: 5, planWeek: 4, lost: false });
  });

  it("moves nothing for a week lost from the flex week on, and only strikes it through", () => {
    for (const lost of [9, 11]) {
      const groups = stripGroups(revised, running(12), [lost]);
      expect(groups.flatMap((group) => group.cells.map((cell) => cell.planWeek))).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
      expect(groups.flatMap((group) => group.cells.filter((cell) => cell.lost).map((cell) => cell.week))).toEqual([lost]);
      expect(groups.some((group) => group.cells.some((cell) => cell.flexSpent))).toBe(false);
      expect(groups.filter((group) => group.flex)).toHaveLength(1);
    }
  });

  it("lets the flex week take one week only: a second lost week is struck through where it is", () => {
    const groups = stripGroups(revised, running(8), [3, 7]);
    expect(weeksOf(groups)).toEqual(["Foundations: 1", "Retrieval: 2 (3) 4", "Agents: 5 6", "Production: (7) 8 9", "System design: 10 11", "Mock: 12"]);
    expect(lostWeeks({ lostWeeks: [3, 7] })).toEqual({ lost: [3, 7], absorbed: 3, uncovered: [7] });
  });

  it("is the plan as written with no week lost", () => {
    const position = running(5);
    expect(stripGroups(revised, position, [])).toEqual(stripGroups(revised, position));
    expect(stripGroups(revised, position).map(groupWeeks)).toEqual(revised.map((block) => block.weeks));
    expect(stripGroups(revised, position).every((group) => group.cells.every((cell) => cell.planWeek === cell.week && !cell.lost && !cell.flexSpent))).toBe(true);
  });
});

describe("focusForWeek", () => {
  const production = critique.revisedPlan.find((row) => row.weeks === "Weeks 6-8")!.focus;
  const agents = critique.revisedPlan.find((row) => row.weeks === "Weeks 4-5")!.focus;

  it("leads the production row with the sentence of the week being looked at", () => {
    expect(focusForWeek(production, 6)).toBe("Week 6: Module 7, the cost, latency and GPU-memory arithmetic, and tracing on your RAG.");
    expect(focusForWeek(production, 7)).toBe("Week 7: Module 8 and the eval gate (5 hours with the tracing).");
    expect(focusForWeek(production, 8)).toBe("Week 8: Module 9 and the threat model on paper (2 hours), plus Module 10's five questions.");
  });

  it("keeps the first sentence of a row that does not open with a week of its own", () => {
    for (const week of [4, 5]) expect(focusForWeek(agents, week)).toBe("Modules 5-6 and the agent build, capped at 6 hours: one MCP server with two tools (your RAG search and one write action), one agent, a step and cost budget, one approval gate.");
    expect(focusForWeek("Fixture focus", 3)).toBe("Fixture focus");
    expect(focusForWeek("", 3)).toBe("");
  });

  it("falls back to the first sentence for a week the row has no sentence for", () => {
    expect(focusForWeek(production, 9)).toBe(focusForWeek(production, 6));
    // "Week 1" must not be found inside "Week 10".
    expect(focusForWeek("Week 10: prompts. Week 11: the repeat.", 1)).toBe("Week 10: prompts.");
  });
});

describe("rowModules", () => {
  const block = (weeks: string) => revised.find((candidate) => candidate.weeks === weeks)!;
  const ids = (weeks: string, planWeek: number) => rowModules(block(weeks), planWeek).map((module) => `${module.id}${module.thisWeek ? "*" : ""}`);

  it("gives each study row its modules", () => {
    expect(ids("Week 1", 1)).toEqual(["module-01", "module-02"]);
    expect(ids("Weeks 2-3", 3)).toEqual(["module-03", "module-04"]);
    expect(ids("Weeks 4-5", 4)).toEqual(["module-05", "module-06"]);
    expect(rowModules(block("Weeks 6-8"), 6).map((module) => module.number)).toEqual([7, 8, 9, 10]);
  });

  it("marks the module of the week in the row that takes one focus a week", () => {
    expect(ids("Weeks 6-8", 6)).toEqual(["module-07*", "module-08", "module-09", "module-10"]);
    expect(ids("Weeks 6-8", 7)).toEqual(["module-07", "module-08*", "module-09", "module-10"]);
    expect(ids("Weeks 6-8", 8)).toEqual(["module-07", "module-08", "module-09*", "module-10*"]);
  });

  it("agrees with the focus the critique gives each production week", () => {
    const production = critique.revisedPlan.find((row) => row.weeks === "Weeks 6-8")!.focus;
    for (const week of [6, 7, 8]) {
      for (const module of rowModules(block("Weeks 6-8"), week).filter((candidate) => candidate.thisWeek)) expect(focusForWeek(production, week)).toContain(`Module ${module.number}`);
    }
  });

  it("gives none to a row that studies no new module, or that is not a study phase", () => {
    for (const weeks of ["Week 9", "Weeks 10-11", "Week 12"]) expect(ids(weeks, block(weeks).first)).toEqual([]);
    expect(rowModules({ first: 1, last: 3 }, 1)).toEqual([]);
  });
});

describe("checklist and deliverableParts", () => {
  it("turns a checkpoint into one line per sentence", () => {
    const checks = checklist(critique.revisedPlan[0]!.checkpoint);
    expect(checks).toHaveLength(4);
    expect(checks[0]).toBe("At least 14 of the 17 Module 1-2 questions are marked passed");
    expect(checks[3]).toBe("The narrative runs 30 seconds on a stopwatch");
    expect(checklist("")).toEqual([]);
  });

  it("separates the kind of a deliverable from what it is", () => {
    expect(deliverableParts("Build: hybrid RAG + reranker on your own docs.")).toEqual({ kind: "Build", text: "Hybrid RAG + reranker on your own docs." });
    expect(deliverableParts("Milestone: every build closed.")).toEqual({ kind: "Milestone", text: "Every build closed." });
    expect(deliverableParts("Fixture deliverable")).toEqual({ kind: null, text: "Fixture deliverable" });
  });
});

describe("toolsForWeek", () => {
  it("starts week 1 with the baseline, the booking of the mock loops and the weekly core", () => {
    expect(toolIds(1)).toEqual(["baseline", "mocks", "design-round", "re-ask", "stories", "scoreboard"]);
    expect(toolsForWeek(1).find((entry) => entry.toolId === "design-round")?.note).toContain("Case 1");
  });

  it("shows the weekly core every week", () => {
    for (let week = 1; week <= 12; week++) {
      const weekly = toolsForWeek(week).filter((entry) => entry.cadence === "weekly").map((entry) => entry.toolId);
      expect(weekly).toEqual(["design-round", "re-ask", "stories", "scoreboard"]);
    }
  });

  it("puts each tool that is not weekly in the weeks the critique gives it", () => {
    const weeksOf = (toolId: string) => Array.from({ length: 12 }, (_, index) => index + 1).filter((week) => toolIds(week).includes(toolId));
    expect(weeksOf("baseline")).toEqual([1, 11]);
    expect(weeksOf("mocks")).toEqual([1, 5, 9, 12]);
    expect(weeksOf("builds")).toEqual([2, 3, 4, 5, 6, 7, 8, 9]);
    expect(weeksOf("critique-drill")).toEqual([8, 9, 10, 11]);
  });

  it("says what each tool is for in that week", () => {
    const note = (week: number, toolId: string) => toolsForWeek(week).find((entry) => entry.toolId === toolId)?.note;
    expect(note(5, "mocks")).toBe("Mock loop 1: four 45-minute rounds");
    expect(note(5, "design-round")).toBe("Inside mock loop 1 this week");
    expect(note(3, "builds")).toBe("Hybrid RAG with a reranker: stop at 8 hours");
    expect(note(8, "builds")).toBe("Threat model of the agent: stop at 2 hours");
    expect(note(10, "design-round")).toBe("Three this week, on prompts you have not seen");
    expect(note(11, "re-ask")).toBe("The baseline repeat takes its place this week");
    expect(note(1, "re-ask")).toBe("Starts next week, with this week's misses");
  });

  it("names only tools that exist, and keeps a week outside the plan inside it", () => {
    const known = new Set(TOOLS.map((tool) => tool.id));
    for (let week = 1; week <= 12; week++) expect(toolIds(week).every((id) => known.has(id))).toBe(true);
    expect(toolIds(0)).toEqual(toolIds(1));
    expect(toolIds(13)).toEqual(toolIds(12));
  });

  it("was read from the timing the critique still gives", () => {
    for (const [id, when] of Object.entries(SCHEDULE_SOURCE)) {
      expect(critique.improvements.find((improvement) => improvement.id === id)?.when, id).toBe(when);
    }
    // Every tool on the schedule carries out one of those improvements.
    const scheduled = new Set(Array.from({ length: 12 }, (_, index) => toolIds(index + 1)).flat());
    for (const tool of TOOLS.filter((candidate) => scheduled.has(candidate.id))) expect(Object.keys(SCHEDULE_SOURCE)).toContain(tool.improvements[0]);
    expect(scheduled.size).toBe(TOOLS.length);
  });
});

describe("the code review of week 10", () => {
  const blank = restore({}).codeReview;

  it("has a tile of its own in week 10 only, which goes to the review on the critique drill's page", () => {
    const parts = (week: number) => toolsForWeek(week).filter((entry) => entry.part);
    expect(Array.from({ length: 12 }, (_, index) => index + 1).filter((week) => parts(week).length > 0)).toEqual([10]);
    expect(parts(10)).toEqual([
      { toolId: "critique-drill", cadence: "this-week", note: "30 minutes on your own RAG build: 5 comments", part: { id: "code-review", title: "Code review", path: "/practice/critique-drill#code-review" } },
    ]);
    expect(CODE_REVIEW_PATH).toBe("/practice/critique-drill#code-review");
    // The drill keeps its own tile that week, and no longer promises the review inside it.
    expect(toolsForWeek(10).filter((entry) => entry.toolId === "critique-drill" && !entry.part).map((entry) => entry.note)).toEqual(["20 minutes on a design you have not just practised"]);
  });

  it("is what improvement A10 asks for", () => {
    const action = critique.improvements.find((improvement) => improvement.id === "A10")?.action ?? "";
    for (const phrase of CODE_REVIEW.phrases) expect(action).toContain(phrase);
    expect(CODE_REVIEW.phrases[0]).toContain(`${CODE_REVIEW.minutes}-minute`);
    expect(CODE_REVIEW.phrases[0]).toContain(`week ${CODE_REVIEW.week}`);
    expect(REVIEW_COMMENTS).toBe(5);
  });

  it("reads its state from the record: not started, comments written, reviewed", () => {
    expect(codeReviewStanding(blank)).toEqual({ label: "Not started", value: 0, max: 5, done: false });
    expect(codeReviewStanding({ comments: ["Name the chunk size", " ", "No timeout on the reranker", "", ""], doneAt: null })).toEqual({ label: "2 of 5 comments written", value: 2, max: 5, done: false });
    expect(codeReviewStanding({ comments: ["a", "b", "c", "d", "e"], doneAt: 1 })).toEqual({ label: "Reviewed", value: 5, max: 5, done: true });
  });
});

describe("toolsForWeek once a week is lost", () => {
  const ids = (planWeek: number, calendarWeek: number) => toolsForWeek(planWeek, calendarWeek).map((entry) => entry.toolId);
  const note = (planWeek: number, calendarWeek: number, toolId: string) => toolsForWeek(planWeek, calendarWeek).find((entry) => entry.toolId === toolId)?.note;

  it("shows the week before's work in the week after a lost one", () => {
    // Week 4 lost: week 5 does week 4's work, and so on up to week 9.
    expect(note(6, 7, "builds")).toBe(note(6, 6, "builds"));
    expect(note(8, 9, "builds")).toBe("Threat model of the agent: stop at 2 hours");
    expect(note(7, 8, "design-round")).toBe("Case 3");
    expect(note(7, 8, "re-ask")).toBe("25 minutes on old misses and random recalls");
    expect(ids(8, 9)).toContain("critique-drill");
  });

  it("keeps a mock loop in the week it is booked for, as the mock loops tool has it", () => {
    // Week 5 holds week 4's work, and mock loop 1 with it: the loop stands in for that week's timed design.
    expect(ids(4, 5)).toEqual(["mocks", "builds", "design-round", "re-ask", "stories", "scoreboard"]);
    expect(note(4, 5, "mocks")).toBe("Mock loop 1: four 45-minute rounds");
    expect(note(4, 5, "design-round")).toBe("Inside mock loop 1 this week");
    // Week 6 holds week 5's work without the loop, which is behind it, and has a timed design of its own.
    expect(ids(5, 6)).toEqual(["builds", "design-round", "re-ask", "stories", "scoreboard"]);
    expect(note(5, 6, "design-round")).toBe("One timed design, 45 minutes");
  });

  it("keeps mock loop 2 in week 9 when the flex week is spent, without the two extra designs", () => {
    expect(note(8, 9, "mocks")).toBe("Mock loop 2: four 45-minute rounds");
    expect(note(8, 9, "design-round")).toBe("Inside mock loop 2 this week");
    expect(note(9, 9, "design-round")).toBe("Inside mock loop 2. Two extra if nothing is behind");
  });

  it("is the plan week's tools when the two weeks are the same", () => {
    for (let week = 1; week <= 12; week++) expect(toolsForWeek(week, week)).toEqual(toolsForWeek(week));
  });
});

describe("the lost-week rules", () => {
  it("has the flex week, four cuts in order and three things never to cut", () => {
    expect(LOST_WEEK.flexWeek).toBe(9);
    expect(LOST_WEEK.cutOrder.map((item) => item.cut)).toEqual(["Module 10", "The agent build", "Module 1", "The written threat model"]);
    expect(LOST_WEEK.neverCut).toHaveLength(3);
  });

  it("still says what improvement A8 says", () => {
    const rule = critique.improvements.find((improvement) => improvement.id === LOST_WEEK.improvement)?.action ?? "";
    for (const phrase of LOST_WEEK.phrases) expect(rule).toContain(phrase);
  });

  it("asks for the thirteen timed designs of improvement A1", () => {
    expect(DESIGNS_ASKED_FOR).toBe(13);
    expect(critique.improvements.find((improvement) => improvement.id === "A1")?.action).toContain("13 timed designs");
  });

  it("skims for the 30 minutes the rule gives", () => {
    expect(LOST_WEEK.phrases.some((phrase) => phrase.includes(`${LOST_WEEK.skimMinutes}-minute skim`))).toBe(true);
  });
});

describe("where the lost weeks leave the flex week", () => {
  it("lets the flex week take the first week lost before it", () => {
    expect(lostWeeks({ lostWeeks: [] })).toEqual({ lost: [], absorbed: null, uncovered: [] });
    expect(lostWeeks({ lostWeeks: [4] })).toEqual({ lost: [4], absorbed: 4, uncovered: [] });
    expect(lostWeeks({ lostWeeks: [4, 6, 11] })).toEqual({ lost: [4, 6, 11], absorbed: 4, uncovered: [6, 11] });
  });

  it("cannot take the flex week itself, or a week after it", () => {
    expect(lostWeeks({ lostWeeks: [9] })).toEqual({ lost: [9], absorbed: null, uncovered: [9] });
    expect(lostWeeks({ lostWeeks: [10, 12] })).toEqual({ lost: [10, 12], absorbed: null, uncovered: [10, 12] });
  });

  it("lists weeks in words", () => {
    expect([listOf([]), listOf([4]), listOf([4, 9]), listOf([4, 9, 11])]).toEqual(["", "4", "4 and 9", "4, 9 and 11"]);
  });
});

describe("the cuts for a week the flex week cannot take, worked out from the record", () => {
  const moduleIds = (id: string) => scoredQuestions.filter((question) => question.sectionId === id && BASELINE_IDS.includes(question.id)).map((question) => question.id);
  /** A baseline in which each module named has this many of its baseline questions hit, and every other question missed. */
  const baseline = (hits: Record<string, number>) => {
    const results: Record<string, boolean> = Object.fromEntries(BASELINE_IDS.map((id) => [id, false]));
    for (const [id, count] of Object.entries(hits)) for (const question of moduleIds(id).slice(0, count)) results[question] = true;
    return { at: 0, results };
  };
  const record = (patch: Partial<Study>) => restore({ version: 1, ...patch });

  it("reads the baseline module by module", () => {
    const scores = baselineByModule(record({ baseline: baseline({ "module-01": 4, "module-05": 2, "module-07": 1 }) }));
    expect(scores).toHaveLength(10);
    expect(scores.find((entry) => entry.id === "module-01")).toEqual({ id: "module-01", number: 1, hit: 4, asked: 8, percent: 50 });
    expect(scores.find((entry) => entry.id === "module-05")).toEqual({ id: "module-05", number: 5, hit: 2, asked: 2, percent: 100 });
    expect(scores.find((entry) => entry.id === "module-07")?.percent).toBe(50);
    expect(baselineByModule(record({}))).toEqual([]);
  });

  it("leaves out a module the baseline has no answer for yet", () => {
    const partial = { at: 0, results: Object.fromEntries(moduleIds("module-03").map((id) => [id, true])) };
    expect(baselineByModule(record({ baseline: partial })).map((entry) => entry.id)).toEqual(["module-03"]);
  });

  it("cuts the module with the highest baseline score to a skim, among those still ahead", () => {
    const study = record({ baseline: baseline({ "module-01": 8, "module-02": 9, "module-05": 2, "module-08": 1 }) });
    // Nothing is behind yet: Modules 1 and 2 scored 100% too, and the tie goes to the earlier module.
    expect(skimPick(study, [])).toMatchObject({ kind: "module", module: { id: "module-01", percent: 100 }, tied: [2, 5] });
    // In week 4 the first four modules are behind, so the highest still ahead is Module 5.
    expect(skimPick(study, ["module-01", "module-02", "module-03", "module-04"])).toEqual({ kind: "module", module: { id: "module-05", number: 5, hit: 2, asked: 2, percent: 100 }, tied: [] });
    // With Modules 5 and 6 behind as well, it is Module 8 at 50%.
    expect(skimPick(study, ["module-01", "module-02", "module-03", "module-04", "module-05", "module-06"])).toMatchObject({ kind: "module", module: { id: "module-08", percent: 50 }, tied: [] });
  });

  it("breaks a tie on the baseline by the scoreboard: the module further along is the one to skim", () => {
    const attempts = Object.fromEntries(scoredQuestions.filter((question) => question.sectionId === "module-09").map((question) => [question.id, [{ at: 1, passed: true }]]));
    const study = record({ baseline: baseline({ "module-07": 2, "module-09": 2 }), attempts });
    expect(skimPick(study, [])).toMatchObject({ kind: "module", module: { id: "module-09" }, tied: [7] });
  });

  it("says when there is no baseline to read, and when no module is left to skim", () => {
    expect(skimPick(record({}), [])).toEqual({ kind: "no-baseline" });
    const study = record({ baseline: baseline({ "module-05": 2 }) });
    expect(skimPick(study, baselineByModule(study).map((entry) => entry.id))).toEqual({ kind: "none-left" });
  });

  it("drops the build of the skimmed module's phase, unless it is finished or never cut", () => {
    const study = record({});
    expect(buildCut(study, "module-05")).toEqual({ phase: "Agents and customisation", builds: [{ id: "agent", title: "MCP server and an agent with budgets", state: "drop" }] });
    expect(buildCut(study, "module-09")?.builds.map((build) => [build.id, build.state])).toEqual([
      ["ops", "drop"],
      ["threat", "drop"],
    ]);
    // The RAG build is never cut, and Foundations has no build.
    expect(buildCut(study, "module-04")).toEqual({ phase: "Retrieval and context", builds: [{ id: "rag", title: "Hybrid RAG with a reranker", state: "never-cut" }] });
    expect(buildCut(study, "module-01")).toEqual({ phase: "Foundations", builds: [] });
    expect(buildCut(study, "behavioral")).toBeNull();

    const ops = BUILDS.find((build) => build.id === "ops")!;
    const finished = record({ builds: { ...study.builds, ops: { hours: 5, done: ops.finish.map((line) => line.id), note: "" } } });
    expect(buildCut(finished, "module-07")?.builds.map((build) => [build.id, build.state])).toEqual([
      ["ops", "finished"],
      ["threat", "drop"],
    ]);
  });

  it("names the RAG build as the one the rule never cuts", () => {
    expect(LOST_WEEK.neverCut[0]).toBe("The RAG build and its golden set");
    expect(BUILDS.find((build) => build.id === "rag")?.title).toContain("RAG");
  });

  it("gives the week back to Agents only when the baseline scores Modules 5-6 lower than Modules 7-10", () => {
    expect(agentsCheck(record({}))).toBeNull();
    // Modules 5-6: 1 of 4. Modules 7-10: 6 of 8.
    const lower = agentsCheck(record({ baseline: baseline({ "module-05": 1, "module-07": 2, "module-08": 2, "module-09": 2 }) }));
    expect(lower).toEqual({ agents: { hit: 1, asked: 4, percent: 25 }, production: { hit: 6, asked: 8, percent: 75 }, giveBack: true });
    // Level is not lower: Agents stays at two weeks.
    const level = agentsCheck(record({ baseline: baseline({ "module-05": 2, "module-07": 2, "module-08": 2 }) }));
    expect(level).toMatchObject({ agents: { percent: 50 }, production: { percent: 50 }, giveBack: false });
    const higher = agentsCheck(record({ baseline: baseline({ "module-05": 2, "module-06": 2, "module-07": 1 }) }));
    expect(higher).toMatchObject({ agents: { percent: 100 }, giveBack: false });
  });

  it("waits for the baseline to reach both groups before it says anything", () => {
    const onlyAgents = { at: 0, results: Object.fromEntries(moduleIds("module-05").map((id) => [id, true])) };
    expect(agentsCheck(record({ baseline: onlyAgents }))).toBeNull();
  });
});
