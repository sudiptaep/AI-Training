/**
 * The practice tools, and which improvement of the plan critique each one carries out.
 * The hub, the plan page, the critique page and the contents list all read this one list.
 */
import { ClipboardCheck, Hammer, ListChecks, Mic, Repeat, ScanSearch, Target, Timer, Users, type LucideIcon } from "lucide-react";
import {
  BASELINE_IDS,
  BUILDS,
  DESIGN_PASS,
  FLAGSHIP_DRILL,
  currentWeek,
  designTotal,
  flexWeekFree,
  missList,
  planWeekFor,
  overallScore,
  scoredQuestions,
  sectionScore,
  storyReady,
  type Study,
} from "./study.ts";

export type Tool = {
  id: string;
  title: string;
  path: string;
  icon: LucideIcon;
  /** What you do there, in a few words. */
  purpose: string;
  /** The critique improvements it carries out, e.g. ["A4"]. */
  improvements: string[];
};

export const TOOLS: Tool[] = [
  { id: "baseline", title: "Cold baseline", path: "/practice/baseline", icon: Target, purpose: "33 questions before you read anything", improvements: ["A2"] },
  { id: "scoreboard", title: "Scoreboard", path: "/practice/scoreboard", icon: ClipboardCheck, purpose: "Every question, passed or missed, against the 80% mark", improvements: ["A4"] },
  { id: "re-ask", title: "Weekly re-ask", path: "/practice/re-ask", icon: Repeat, purpose: "25 minutes on old misses and random recalls", improvements: ["A7"] },
  { id: "design-round", title: "Timed design round", path: "/practice/design-round", icon: Timer, purpose: "45 or 60 minutes, scored out of 16", improvements: ["A1"] },
  { id: "critique-drill", title: "Critique drill", path: "/practice/critique-drill", icon: ScanSearch, purpose: "20 minutes finding what a design is missing", improvements: ["A10"] },
  { id: "stories", title: "Narrative and stories", path: "/practice/stories", icon: Mic, purpose: "30-second narrative, six STAR stories with numbers", improvements: ["A5"] },
  { id: "mocks", title: "Mock loops", path: "/practice/mocks", icon: Users, purpose: "Three loops in weeks 5, 9 and 12", improvements: ["A6"] },
  { id: "builds", title: "Builds", path: "/practice/builds", icon: Hammer, purpose: "Hour caps and finish lines for the four builds", improvements: ["A9"] },
];

/** Where each improvement of the critique lives in the app. A3 and A8 are the plan itself. */
export const IMPROVEMENT_HOME: Record<string, { label: string; path: string; icon: LucideIcon }> = {
  A1: { label: "Timed design round", path: "/practice/design-round", icon: Timer },
  A2: { label: "Cold baseline", path: "/practice/baseline", icon: Target },
  A3: { label: "Revised calendar", path: "/", icon: ListChecks },
  A4: { label: "Scoreboard", path: "/practice/scoreboard", icon: ClipboardCheck },
  A5: { label: "Narrative and stories", path: "/practice/stories", icon: Mic },
  A6: { label: "Mock loops", path: "/practice/mocks", icon: Users },
  A7: { label: "Weekly re-ask", path: "/practice/re-ask", icon: Repeat },
  A8: { label: "Flex week and cut order", path: "/#lost-week", icon: ListChecks },
  A9: { label: "Builds", path: "/practice/builds", icon: Hammer },
  A10: { label: "Critique drill", path: "/practice/critique-drill", icon: ScanSearch },
};

/** The targets the critique sets: 13 timed designs before week 12, four weekly drills in weeks 8 to 11. */
export const ROUNDS_TARGET = 13;
export const DRILLS_TARGET = 4;
/** The re-ask runs every week from week 2 (improvement A7). */
export const REASK_FIRST_WEEK = 2;

/** "3 of 13" while under the target, "14 (13 planned)" once past it: a count is never shown as more than its whole. */
export const countOf = (count: number, target: number) => (count > target ? `${count} (${target} planned)` : `${count} of ${target}`);

/** How many of the baseline's questions a run has an answer for. */
export const baselineAnswered = (run: { results: Record<string, boolean> } | null) => (run ? BASELINE_IDS.filter((id) => id in run.results).length : 0);

/** The weekly drills, which the learner's own platform is not one of. */
export const weeklyDrills = (study: Pick<Study, "drills">) => study.drills.filter((drill) => drill.subject !== FLAGSHIP_DRILL).length;

/** The sections that have questions to mark, each with whether it is at the pass mark. */
export function sectionsAtPassMark(study: Study): { at: number; of: number } {
  const ids = [...new Set(scoredQuestions.map((question) => question.sectionId))];
  return { at: ids.filter((id) => sectionScore(study, id).meetsPassMark).length, of: ids.length };
}

/** The plan weeks so far in which a re-ask was due, and how many of them had one. The week-11 baseline repeat stands in for that week's. */
export function reaskWeeks(study: Study, now = Date.now()): { due: number; kept: number; thisWeek: boolean | null } {
  const week = currentWeek(study, now);
  if (week === null || week < REASK_FIRST_WEEK) return { due: 0, kept: 0, thisWeek: null };
  const ran = new Set(study.reasks.filter((session) => session.kind === "re-ask").map((session) => session.week));
  if (study.baselineRepeat) ran.add(11);
  let kept = 0;
  const last = Math.min(week, 12);
  for (let w = REASK_FIRST_WEEK; w <= last; w++) if (ran.has(w)) kept++;
  return { due: last - REASK_FIRST_WEEK + 1, kept, thisWeek: week <= 12 ? ran.has(week) : null };
}

/** The study phases of the revised plan: the weeks each runs and the modules it covers. Weeks 9 to 12 study no new module. */
export const PHASES = [
  { id: "foundations", name: "Foundations", weeks: [1, 1], modules: ["module-01", "module-02"] },
  { id: "retrieval", name: "Retrieval and context", weeks: [2, 3], modules: ["module-03", "module-04"] },
  { id: "agents", name: "Agents and customisation", weeks: [4, 5], modules: ["module-05", "module-06"] },
  { id: "production", name: "Production", weeks: [6, 8], modules: ["module-07", "module-08", "module-09", "module-10"] },
] as const;

/** The plan week by the end of which each module has been studied. Production takes one focus a week. */
export const MODULE_DONE_WEEK: Record<string, number> = {
  "module-01": 1,
  "module-02": 1,
  "module-03": 3,
  "module-04": 3,
  "module-05": 5,
  "module-06": 5,
  "module-07": 6,
  "module-08": 7,
  "module-09": 8,
  "module-10": 8,
};

/**
 * The modules the learner has finished studying, which is where the weekly re-ask draws from (improvement A7).
 *
 * A module is finished when every one of its questions has been answered at least once, whenever that was: someone
 * who studies ahead of the plan is not held back by it. Besides that:
 * - with a start date, the modules of the plan weeks already behind are finished (a lost week moves them back by one);
 * - without one, a module counts once a question of it has an answer that the baseline did not ask for. With no
 *   baseline taken at all, any answer counts.
 * The baseline alone never makes a later module finished: it asks two questions of each, cold.
 */
export function finishedModules(study: Study, now = Date.now()): string[] {
  const ids = Object.keys(MODULE_DONE_WEEK);
  const answered = (questionId: string) => (study.attempts[questionId]?.length ?? 0) > 0;
  const questionsOf = (id: string) => scoredQuestions.filter((question) => question.sectionId === id);
  const wholePass = (id: string) => {
    const questions = questionsOf(id);
    return questions.length > 0 && questions.every((question) => answered(question.id));
  };

  const week = currentWeek(study, now);
  if (week !== null) {
    const planWeek = week < 1 ? 0 : planWeekFor(study, week);
    // In a week marked lost, that week's own work is not done either; planWeekFor already keeps it out.
    return ids.filter((id) => MODULE_DONE_WEEK[id]! < planWeek || wholePass(id));
  }
  const inBaseline = new Set(BASELINE_IDS);
  const baselineTaken = baselineAnswered(study.baseline) > 0;
  return ids.filter((id) => {
    if (wholePass(id)) return true;
    return questionsOf(id).some((question) => answered(question.id) && !(baselineTaken && inBaseline.has(question.id)));
  });
}

export type PhaseLine = { id: string; name: string; weeks: readonly [number, number]; passed: number; total: number; percent: number; meets: boolean; state: "ahead" | "running" | "over" };

/**
 * One pass-or-fail line per phase (improvement A4): the share of the phase's module questions passed, against the
 * 80% mark. `state` says whether the phase is still ahead, running now or over, by the plan week.
 */
export function phaseLines(study: Study, now = Date.now()): PhaseLine[] {
  const week = currentWeek(study, now);
  const planWeek = week === null || week < 1 ? 0 : planWeekFor(study, week);
  return PHASES.map((phase) => {
    let passed = 0;
    let total = 0;
    let meets = true;
    for (const id of phase.modules) {
      const score = sectionScore(study, id);
      passed += score.passed;
      total += score.total;
      // The mark is 80% of each module's rows, so one weak module fails the line whatever the phase's total.
      if (!score.meetsPassMark) meets = false;
    }
    const state = planWeek > phase.weeks[1] ? "over" : planWeek >= phase.weeks[0] ? "running" : "ahead";
    return { id: phase.id, name: phase.name, weeks: phase.weeks, passed, total, percent: total ? Math.round((passed / total) * 100) : 0, meets: total > 0 && meets, state };
  });
}

export type Standing = {
  /** A short reading of where the learner stands, e.g. "3 rounds, 1 at 12 or more". */
  label: string;
  /** How far along, as a part of a whole, for a ring or a bar. */
  value: number;
  max: number;
  /** True once there is nothing left to set up or the target is met. */
  done: boolean;
};

/** Where the learner stands on one improvement of the critique, read from the practice record. */
export function standing(study: Study, improvementId: string): Standing {
  switch (improvementId) {
    case "A1": {
      const rounds = study.designRounds.length;
      const passed = study.designRounds.filter((round) => designTotal(round) >= DESIGN_PASS).length;
      return {
        label: rounds === 0 ? "No rounds yet" : `${countOf(rounds, ROUNDS_TARGET)} rounds, ${passed} at ${DESIGN_PASS} or more`,
        value: Math.min(ROUNDS_TARGET, rounds),
        max: ROUNDS_TARGET,
        done: rounds >= ROUNDS_TARGET,
      };
    }
    case "A2": {
      // A run counts as taken only when all 33 questions have an answer: a sitting left part-way is still in progress.
      const all = BASELINE_IDS.length;
      const first = baselineAnswered(study.baseline);
      const repeat = baselineAnswered(study.baselineRepeat);
      const label =
        first === 0
          ? "Not taken yet"
          : first < all
            ? `${first} of ${all} answered`
            : repeat === 0
              ? "Taken. Repeat it in week 11"
              : repeat < all
                ? `Repeat: ${repeat} of ${all} answered`
                : "Taken, and repeated";
      return { label, value: first + repeat, max: all * 2, done: first >= all };
    }
    case "A3":
      return { label: study.startDate ? "Calendar started" : "Set your start date", value: study.startDate ? 1 : 0, max: 1, done: Boolean(study.startDate) };
    case "A8": {
      const lost = study.lostWeeks.length;
      const label = !study.startDate ? "Set your start date" : lost === 0 ? "Flex week free" : flexWeekFree(study) ? "A late week lost: cut by the order" : lost === 1 ? "Flex week spent" : "Flex week spent: cut by the order";
      return { label, value: study.startDate ? 1 : 0, max: 1, done: Boolean(study.startDate) };
    }
    case "A4": {
      // The target is 80% of each module, not 80% of the questions taken together.
      const score = overallScore(study);
      const modules = sectionsAtPassMark(study);
      return { label: `${score.passed} of ${score.total} questions passed`, value: score.passed, max: score.total, done: modules.of > 0 && modules.at === modules.of };
    }
    case "A5": {
      const ready = study.stories.filter(storyReady).length;
      return { label: `${ready} of ${study.stories.length} stories have a number`, value: ready, max: study.stories.length, done: ready === study.stories.length && Boolean(study.narrative.text.trim()) };
    }
    case "A6": {
      const done = study.mocks.filter((mock) => mock.done).length;
      const booked = study.mocks.filter((mock) => mock.date).length;
      return { label: done > 0 ? `${done} of 3 loops done` : `${booked} of 3 loops booked`, value: done, max: 3, done: done === 3 };
    }
    case "A7": {
      // A weekly habit: it is on target when this week's re-ask has been run. The bar is the weeks kept so far.
      const waiting = missList(study).length;
      const weeks = reaskWeeks(study);
      const list = waiting === 0 ? "nothing on the list" : `${waiting} on the list`;
      // Once the twelve weeks are over there is no "this week": the habit was kept if every week due had its re-ask.
      const over = weeks.due > 0 && weeks.thisWeek === null;
      const label =
        weeks.due === 0
          ? waiting === 0
            ? "Starts in week 2"
            : `${waiting} on the re-ask list`
          : over
            ? `${weeks.kept} of ${weeks.due} weeks run, ${list}`
            : weeks.thisWeek
              ? `Run this week, ${list}`
              : `Not run this week, ${list}`;
      return { label, value: weeks.kept, max: Math.max(weeks.due, 1), done: over ? weeks.kept === weeks.due : weeks.thisWeek === true };
    }
    case "A9": {
      const finished = BUILDS.filter((build) => build.finish.every((line) => study.builds[build.id].done.includes(line.id))).length;
      return { label: `${finished} of ${BUILDS.length} builds at their finish line`, value: finished, max: BUILDS.length, done: finished === BUILDS.length };
    }
    case "A10": {
      // One drill a week in weeks 8 to 11, one more on the learner's own platform, and one code review of their own build.
      const weekly = weeklyDrills(study);
      const ownPlatform = study.drills.some((drill) => drill.subject === FLAGSHIP_DRILL);
      const reviewed = study.codeReview.doneAt !== null;
      const left = [ownPlatform ? "" : "own platform", reviewed ? "" : "code review"].filter(Boolean).join(" and ");
      const parts = Math.min(DRILLS_TARGET, weekly) + (ownPlatform ? 1 : 0) + (reviewed ? 1 : 0);
      return {
        label: parts === 0 ? "No drills yet" : `${countOf(weekly, DRILLS_TARGET)} drills${left ? `; ${left} to do` : ""}`,
        value: parts,
        max: DRILLS_TARGET + 2,
        done: weekly >= DRILLS_TARGET && ownPlatform && reviewed,
      };
    }
    default:
      return { label: "", value: 0, max: 1, done: false };
  }
}
