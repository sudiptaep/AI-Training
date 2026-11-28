// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import { countOf, reaskWeeks, standing } from "./practice.ts";
import {
  BASELINE_IDS,
  FLAGSHIP_DRILL,
  getStudy,
  recordAttempt,
  recordBaseline,
  recordDesignRound,
  recordDrill,
  recordReask,
  resetStudy,
  scoredQuestions,
  setCodeReview,
  setStartDate,
  setWeekLost,
} from "./study.ts";

const DAY = 24 * 60 * 60 * 1000;
const iso = (time: number) => {
  const date = new Date(time);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
};
const drill = (subject: string) => recordDrill({ subject, missing: "", antiPatterns: [], failureModes: "", firstChange: "" });
const all = (passed: boolean) => Object.fromEntries(BASELINE_IDS.map((id) => [id, passed]));

beforeEach(() => {
  localStorage.clear();
  resetStudy();
});

describe("where the learner stands on the baseline (A2)", () => {
  it("does not call a sitting left part-way a baseline taken", () => {
    recordBaseline({ [BASELINE_IDS[0]!]: true });
    const at = standing(getStudy(), "A2");
    expect(at.label).toBe(`1 of ${BASELINE_IDS.length} answered`);
    expect(at.done).toBe(false);
    expect(at.value / at.max).toBeLessThan(0.05);
  });

  it("says taken when all of it is answered, and says how far a repeat has got", () => {
    recordBaseline(all(false));
    expect(standing(getStudy(), "A2")).toMatchObject({ label: "Taken. Repeat it in week 11", done: true });
    recordBaseline({ [BASELINE_IDS[0]!]: true });
    expect(standing(getStudy(), "A2").label).toBe(`Repeat: 1 of ${BASELINE_IDS.length} answered`);
  });
});

describe("where the learner stands on the scoreboard (A4)", () => {
  it("is on target only when every module is at its pass mark, not when the total is", () => {
    // Everything passed except one whole module: over 80% of all questions, but that module is at 0%.
    const left = "module-10";
    for (const question of scoredQuestions) if (question.sectionId !== left) recordAttempt(question.id, true);
    const at = standing(getStudy(), "A4");
    expect(at.value / at.max).toBeGreaterThan(0.8);
    expect(at.done).toBe(false);

    for (const question of scoredQuestions) if (question.sectionId === left) recordAttempt(question.id, true);
    expect(standing(getStudy(), "A4").done).toBe(true);
  });
});

describe("where the learner stands on the weekly re-ask (A7)", () => {
  it("has nothing due before week 2", () => {
    setStartDate(iso(Date.now()));
    expect(reaskWeeks(getStudy())).toEqual({ due: 0, kept: 0, thisWeek: null });
    expect(standing(getStudy(), "A7")).toMatchObject({ label: "Starts in week 2", done: false });
  });

  it("is on target once this week's re-ask has been run, and the bar is the weeks kept", () => {
    setStartDate(iso(Date.now() - 15 * DAY)); // week 3: weeks 2 and 3 are due
    expect(standing(getStudy(), "A7")).toMatchObject({ value: 0, max: 2, done: false, label: "Not run this week, nothing on the list" });

    recordReask({ asked: 15, clean: 12, kind: "re-ask" });
    expect(standing(getStudy(), "A7")).toMatchObject({ value: 1, max: 2, done: true, label: "Run this week, nothing on the list" });
  });

  it("does not count a catalog check as the week's re-ask", () => {
    setStartDate(iso(Date.now() - 15 * DAY));
    recordReask({ asked: 20, clean: 18, kind: "catalog" });
    expect(standing(getStudy(), "A7").done).toBe(false);
  });
});

describe("where the learner stands on the critique drill (A10)", () => {
  it("wants four weekly drills, the learner's own platform once, and the code review", () => {
    for (const subject of ["Case 2", "Case 1", "Case 4"]) drill(subject);
    drill(FLAGSHIP_DRILL);
    // Three weekly drills and the platform are four drills in the list, but not the four weekly ones.
    expect(standing(getStudy(), "A10")).toMatchObject({ label: "3 of 4 drills; code review to do", value: 4, max: 6, done: false });

    drill("Case 5");
    expect(standing(getStudy(), "A10").done).toBe(false);
    setCodeReview({ doneAt: Date.now() });
    expect(standing(getStudy(), "A10")).toMatchObject({ label: "4 of 4 drills", value: 6, done: true });
  });
});

describe("counts past their target", () => {
  it("are never shown as more than the whole", () => {
    expect(countOf(3, 13)).toBe("3 of 13");
    expect(countOf(14, 13)).toBe("14 (13 planned)");
    for (let i = 0; i < 14; i++) recordDesignRound({ prompt: "Case 1", plannedMinutes: 45, usedMinutes: 45, scores: [2, 2, 2, 2, 2, 2, 0, 0], notes: "", ranBy: "self" });
    const at = standing(getStudy(), "A1");
    expect(at.label).toBe("14 (13 planned) rounds, 14 at 12 or more");
    expect(at.value).toBe(13);
  });
});

describe("where the learner stands on the flex week (A8)", () => {
  it("says whether the flex week is still free", () => {
    expect(standing(getStudy(), "A8").label).toBe("Set your start date");
    setStartDate(iso(Date.now()));
    expect(standing(getStudy(), "A8").label).toBe("Flex week free");
    setWeekLost(4, true);
    expect(standing(getStudy(), "A8").label).toBe("Flex week spent");
  });
});

describe("the phases of the revised plan", () => {
  it("agree with the plan the critique gives", async () => {
    const { critique } = await import("./content.ts");
    const { PHASES, MODULE_DONE_WEEK } = await import("./practice.ts");
    const rows = critique!.revisedPlan;
    for (const phase of PHASES) {
      const label = phase.weeks[0] === phase.weeks[1] ? `Week ${phase.weeks[0]}` : `Weeks ${phase.weeks[0]}-${phase.weeks[1]}`;
      const row = rows.find((entry) => entry.weeks === label);
      expect(row, label).toBeDefined();
      // Each module of the phase is named in the row, alone or inside a range such as "Modules 7-10".
      const numbers = new Set<number>();
      for (const match of `${row!.title} ${row!.focus}`.matchAll(/Modules? (\d+)(?:-(\d+))?/g)) {
        for (let n = Number(match[1]); n <= Number(match[2] ?? match[1]); n++) numbers.add(n);
      }
      for (const id of phase.modules) {
        expect(numbers.has(Number(id.slice(-2))), `${id} in ${label}`).toBe(true);
        expect(MODULE_DONE_WEEK[id]).toBeGreaterThanOrEqual(phase.weeks[0]);
        expect(MODULE_DONE_WEEK[id]).toBeLessThanOrEqual(phase.weeks[1]);
      }
    }
  });
});

describe("finished modules", () => {
  it("are those of the weeks behind, so the baseline does not make a later module finished", async () => {
    const { finishedModules } = await import("./practice.ts");
    recordBaseline(all(false));
    setStartDate(iso(Date.now() - 8 * DAY)); // week 2
    expect(finishedModules(getStudy())).toEqual(["module-01", "module-02"]);
    setStartDate(iso(Date.now() - 36 * DAY)); // week 6: Modules 1-6 are behind, Module 7 is this week's
    expect(finishedModules(getStudy())).toEqual(["module-01", "module-02", "module-03", "module-04", "module-05", "module-06"]);
  });

  it("move back by one once a week is lost", async () => {
    const { finishedModules } = await import("./practice.ts");
    setStartDate(iso(Date.now() - 36 * DAY)); // week 6
    setWeekLost(5, true); // week 6 now does week 5's work, so Modules 5-6 are not finished yet
    expect(finishedModules(getStudy())).toEqual(["module-01", "module-02", "module-03", "module-04"]);
  });

  it("with no start date, need an answer outside the baseline's questions", async () => {
    const { finishedModules } = await import("./practice.ts");
    recordBaseline(all(true));
    for (const id of BASELINE_IDS) recordAttempt(id, true);
    expect(finishedModules(getStudy())).toEqual(["module-01", "module-02"]);
    const beyond = scoredQuestions.find((question) => question.sectionId === "module-04" && !BASELINE_IDS.includes(question.id))!;
    recordAttempt(beyond.id, false);
    expect(finishedModules(getStudy())).toEqual(["module-01", "module-02", "module-04"]);
  });
});

describe("the pass-or-fail line of a phase", () => {
  it("fails while one of its modules is under 80%, whatever the phase's total", async () => {
    const { phaseLines } = await import("./practice.ts");
    setStartDate(iso(Date.now() - 22 * DAY)); // week 4
    for (const question of scoredQuestions) if (question.sectionId === "module-03") recordAttempt(question.id, true);
    const retrieval = phaseLines(getStudy()).find((line) => line.id === "retrieval")!;
    expect(retrieval).toMatchObject({ meets: false, state: "over" });
    expect(retrieval.passed).toBeGreaterThan(0);

    for (const question of scoredQuestions) if (question.sectionId === "module-04") recordAttempt(question.id, true);
    expect(phaseLines(getStudy()).find((line) => line.id === "retrieval")).toMatchObject({ meets: true, percent: 100 });
    expect(phaseLines(getStudy()).map((line) => line.state)).toEqual(["over", "over", "running", "ahead"]);
  });
});

describe("a module studied outside the plan", () => {
  it("is finished once every question of it has an answer, even ahead of its week", async () => {
    const { finishedModules } = await import("./practice.ts");
    setStartDate(iso(Date.now() - 8 * DAY)); // week 2: the plan is on Modules 3-4
    for (const question of scoredQuestions) if (question.sectionId === "module-07") recordAttempt(question.id, false);
    expect(finishedModules(getStudy())).toEqual(["module-01", "module-02", "module-07"]);
  });

  it("counts from its first answer when there is no start date and no baseline", async () => {
    const { finishedModules } = await import("./practice.ts");
    const first = scoredQuestions.find((question) => question.sectionId === "module-01")!;
    recordAttempt(first.id, false);
    expect(finishedModules(getStudy())).toEqual(["module-01"]);
  });
});

describe("the weekly re-ask once the plan is over", () => {
  it("is on target only if every week due had its re-ask", () => {
    setStartDate(iso(Date.now() - 100 * DAY)); // past week 12
    expect(standing(getStudy(), "A7")).toMatchObject({ value: 0, max: 11, done: false, label: "0 of 11 weeks run, nothing on the list" });
    for (let week = 2; week <= 12; week++) recordReask({ asked: 15, clean: 15, kind: "re-ask" }, Date.now() - 100 * DAY + ((week - 1) * 7 + 1) * DAY);
    expect(standing(getStudy(), "A7")).toMatchObject({ value: 11, max: 11, done: true });
  });
});
