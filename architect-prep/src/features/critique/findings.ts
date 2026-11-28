/**
 * What a finding card draws in place of its prose: the numbers a gap gives as a small figure, and the action of
 * an improvement as a few numbered steps.
 *
 * Both are fixed tables read from the critique. Each entry names the `phrases` of the critique it was read from,
 * and it is used only while every one of those is still in the finding's own text: a test checks that against
 * content/plan-critique.json, and on the page a finding whose wording has changed (or another critique that
 * reuses an id) simply shows no figure and no steps. Every number shown is in the phrases, in figures or in words.
 */
import type { Finding, Improvement } from "../../../shared/schema.ts";

/* ------------------------------------------------------------------ */
/* Gaps: the numbers as a figure                                        */
/* ------------------------------------------------------------------ */

type Sourced = { phrases: string[] };

export type GapFigure = Sourced &
  (
    | {
        /** A count for each of the twelve weeks, to show where in the calendar something falls. */
        kind: "weeks";
        caption: string;
        /** What is counted, for the reading: "timed designs". */
        unit: string;
        perWeek: number[];
      }
    | {
        /** A few amounts on one scale. `emphasis` is the one the gap is about; `band` is a range they are held against. */
        kind: "bars";
        caption: string;
        unit: string;
        rows: { label: string; value: number; shown?: string; emphasis?: boolean }[];
        band?: { from: number; to: number; label: string };
      }
    | {
        /** Counts of things, drawn one square each: `count` filled out of `of`. */
        kind: "units";
        caption: string;
        rows: { label: string; count: number; of: number; shown: string; missing?: boolean }[];
      }
    | {
        /** One whole split into parts, with what is left over. */
        kind: "split";
        caption: string;
        unit: string;
        parts: number[];
        whole: number;
      }
  );

export const GAP_FIGURES: Record<string, GapFigure> = {
  G1: {
    kind: "weeks",
    caption: "Timed designs, week by week",
    unit: "timed designs",
    perWeek: [0, 0, 0, 0, 0, 0, 0, 0, 0, 2, 2, 3],
    phrases: [
      "no timed design is scheduled in weeks 1-9",
      "Weeks 10-11 schedule four 45-minute attempts",
      "Two timed 45-minute designs a week",
      "The three mock loops in week 12 add at least three more design rounds",
      "about seven",
    ],
  },
  G2: {
    kind: "bars",
    caption: "Questions a week",
    unit: "questions a week",
    rows: [
      { label: "Weeks 8-9", value: 13.5, emphasis: true },
      { label: "Weeks 5-7", value: 5.7 },
    ],
    phrases: ["the four production modules then share weeks 8-9", "13.5 questions a week against 5.7 in weeks 5-7"],
  },
  G3: {
    kind: "units",
    caption: "Nothing to be marked against",
    rows: [
      { label: "Phase outputs with no pass mark", count: 6, of: 6, shown: "6 of 6", missing: true },
      { label: "Behavioral questions with no pointer", count: 7, of: 9, shown: "7 of 9", missing: true },
    ],
    phrases: ["The six phase outputs state no pass mark", "seven of the nine behavioral questions have no pointer"],
  },
  G4: {
    kind: "bars",
    caption: "Hours of mock loops in week 12",
    unit: "hours",
    rows: [
      { label: "Three 4-round loops", value: 9 },
      { label: "Three 6-round loops", value: 13.5, emphasis: true },
    ],
    band: { from: 8, to: 10, label: "the week has 8-10 hours" },
    phrases: ["Week 12 schedules three full mock loops", "in 8-10 hours", "three 4-round loops take 9 hours", "three 6-round loops take 13.5 hours"],
  },
  G5: {
    kind: "weeks",
    caption: "Narrative and story work, week by week",
    unit: "weeks of story work",
    perWeek: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1],
    phrases: ["The 30-second narrative and the six STAR stories are scheduled only in week 12"],
  },
  G6: {
    kind: "bars",
    caption: "Hours said aloud in weeks 1-9",
    unit: "hours",
    rows: [
      { label: "One pass of all 78 questions", value: 2.6, emphasis: true },
      { label: "Out-loud time", value: 28.8, shown: "28.8-36" },
    ],
    phrases: ["One pass of all 78 questions at 2 minutes each is 2.6 hours", "the 28.8-36 hours of out-loud time in weeks 1-9"],
  },
  G7: {
    kind: "split",
    caption: "Twelve weeks, six phases",
    unit: "weeks",
    parts: [2, 2, 3, 2, 2, 1],
    whole: 12,
    phrases: ["The six phases add up to exactly 12 weeks (2+2+3+2+2+1) with none held back"],
  },
  G8: {
    kind: "units",
    caption: "Designs to work on",
    rows: [
      { label: "Model answers to reproduce", count: 5, of: 5, shown: "5" },
      { label: "Whole designs to critique", count: 0, of: 1, shown: "0", missing: true },
      { label: "Code to review", count: 0, of: 1, shown: "0", missing: true },
    ],
    phrases: ["no exercise that hands you a whole design", "The five case studies are model answers to reproduce", "There is no code-review exercise either"],
  },
};

const within = (text: string, phrases: readonly string[]) => phrases.every((phrase) => text.includes(phrase));

/** The figure for a gap, while the gap still says what the figure was read from. */
export function gapFigure(gap: Pick<Finding, "id" | "detail" | "evidence">): GapFigure | null {
  const figure = Object.hasOwn(GAP_FIGURES, gap.id) ? GAP_FIGURES[gap.id]! : null;
  return figure && within(`${gap.detail} ${gap.evidence}`, figure.phrases) ? figure : null;
}

/** "none in weeks 1-9, 2 in weeks 10-11, 3 in week 12": a count for each week, with equal neighbours run together. */
export function weeksReading(perWeek: readonly number[]): string {
  const runs: { value: number; first: number; last: number }[] = [];
  perWeek.forEach((value, index) => {
    const run = runs.at(-1);
    if (run && run.value === value) run.last = index + 1;
    else runs.push({ value, first: index + 1, last: index + 1 });
  });
  return runs.map((run) => `${run.value === 0 ? "none" : run.value} in week${run.first === run.last ? ` ${run.first}` : `s ${run.first}-${run.last}`}`).join(", ");
}

/** What a figure says, in words, for a screen reader and for a test. */
export function figureReading(figure: GapFigure): string {
  switch (figure.kind) {
    case "weeks":
      return `${figure.caption}: ${weeksReading(figure.perWeek)}.`;
    case "bars":
      return `${figure.caption}: ${figure.rows.map((row) => `${row.label}, ${row.shown ?? row.value}`).join("; ")}${figure.band ? `; ${figure.band.label}` : ""}.`;
    case "units":
      return `${figure.caption}: ${figure.rows.map((row) => `${row.label}, ${row.shown}`).join("; ")}.`;
    case "split": {
      const used = figure.parts.reduce((sum, part) => sum + part, 0);
      return `${figure.caption}: ${figure.parts.join(", ")} ${figure.unit}, ${figure.whole - used} spare.`;
    }
  }
}

/* ------------------------------------------------------------------ */
/* Improvements: the action as steps                                    */
/* ------------------------------------------------------------------ */

export type ActionStep = Sourced & { text: string };

const step = (text: string, ...phrases: string[]): ActionStep => ({ text, phrases });

export const ACTION_STEPS: Record<string, ActionStep[]> = {
  A1: [
    step("Case 1 on a 45-minute timer, recorded", "set a 45-minute timer and answer Case 1", "Record it"),
    step("One timed design every week through week 8", "run one timed design every week through week 8"),
    step("Three a week in weeks 10-11, two at 60 minutes", "In weeks 10-11 do three a week", "stretch two of them to 60 minutes"),
    step("Mark each against the 8 steps the day after", "The day after each one", "mark it against the 8 steps"),
  ],
  A2: [
    step("33 questions cold, 2 minutes each", "answer 33 questions cold at 2 minutes each"),
    step("A percentage per module", "write a percentage per module"),
    step("At 80% or more, restudy only the misses", "If Modules 1-2 are at 80% or more, restudy only what you missed"),
    step("Repeat the same 33 in week 11", "Repeat the same 33 questions in week 11"),
  ],
  A3: [
    step("Modules 1-2 in week 1", "Week 1 is Modules 1-2"),
    step("Every later phase a week early", "Every later phase starts a week early"),
    step("Production runs three weeks, one focus each", "runs three weeks with one focus each"),
    step("Its load: 13.5 questions a week down to 9", "Production's load falls from 13.5 questions and 15 pattern rows a week to 9 and 10"),
  ],
  A4: [
    step("One row per question: 78 module, 9 behavioral", "one row per question: 78 module questions and 9 behavioral"),
    step("Pass a row only with every point hit inside 2 minutes", "mark a module row passed only when you hit every point of its pointer inside 2 minutes"),
    step("Score every timed design out of 16", "Score every timed design out of 16"),
    step("Pass marks: 80% of a module, 12 of 16 for a design", "80% of a module's rows, 12 of 16 for a design"),
    step("Once a week, move time to the lowest module", "Once a week, read the sheet and move the next week's out-loud time to the lowest-scoring module"),
  ],
  A5: [
    step("The 30-second narrative aloud five times, timed", "say the 30-second narrative on page 32 aloud five times and time it"),
    step("Six stories as four lines each", "Write each of the six STAR stories on page 31 as four lines"),
    step("Ask for the missing numbers now", "request them now"),
    step("From week 2, rehearse two stories a week", "From week 2, rehearse two stories a week"),
    step("A half-page note the day each build finishes", "On the day each build finishes, spend 30 minutes on a half-page note"),
  ],
  A6: [
    step("Ask two people, book three dates", "ask two people who interview engineers or architects", "book three dates"),
    step("A loop is four 45-minute rounds", "Define a loop as four 45-minute rounds"),
    step("End of week 5, week 9, first half of week 12", "the end of week 5, week 9 and the first half of week 12"),
    step("The next week goes to your two weakest answers", "name your two weakest answers", "Spend the following week's out-loud time on those two"),
  ],
  A7: [
    step("From week 2, one session a week opens on old questions", "From week 2, start one session a week with questions from finished modules"),
    step("Five oldest misses, five random questions, five pattern names", "your five oldest misses on the scoreboard, then five questions picked at random, then five random pattern names"),
    step("Off the list after two clean answers a week apart", "A question leaves the miss list after two clean answers at least a week apart"),
    step("15 questions in weeks 10-12", "In weeks 10-12 raise it to 15 questions"),
  ],
  A8: [
    step("Agents in two weeks: weeks 4-5", "Cut the Agents phase from three weeks to two (weeks 4-5 of the revised calendar)"),
    step("Week 9 held free, apart from a mock loop", "leave week 9 unassigned apart from a mock loop"),
    step("A lost week lands on week 9", "Lost week: use week 9"),
    step("Write the cut order; never cut weeks 10-12", "Cut order for a shorter runway", "Never cut the RAG build and its golden set, the weekly timed design or weeks 10-12"),
  ],
  A9: [
    step("RAG build: 8 hours", "RAG build: 8 hours on one document set"),
    step("MCP server and agent: 6 hours", "MCP server and agent: 6 hours"),
    step("Tracing and eval gate: 5 hours", "Tracing and eval gate: 5 hours"),
    step("Threat model: 2 hours, on paper", "Threat model: 2 hours, on paper"),
    step("At the cap, stop and list the rest as stretch", "If a cap arrives before the finish line", "list the rest as stretch"),
  ],
  A10: [
    step("20 minutes a week on a design as someone else's proposal", "treat it as someone else's proposal", "In 20 minutes, out loud"),
    step("What is missing, and which anti-patterns it risks", "say what is missing", "name which of the eight anti-patterns on page 30 it risks"),
    step("Three failure modes, and the first change", "give the three most likely failure modes and the first thing you would change"),
    step("Once on your own flagship platform", "Do the same once for your own flagship platform"),
    step("One 30-minute code review in week 10", "spend one 30-minute session in week 10"),
  ],
};

/** The steps of an improvement's action, while the action still says what they were read from. */
export function actionSteps(improvement: Pick<Improvement, "id" | "action">): ActionStep[] {
  const steps = Object.hasOwn(ACTION_STEPS, improvement.id) ? ACTION_STEPS[improvement.id]! : [];
  return steps.every((entry) => within(improvement.action, entry.phrases)) ? steps : [];
}
