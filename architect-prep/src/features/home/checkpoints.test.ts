import { describe, expect, it } from "vitest";
import critique from "../../../content/plan-critique.json";
import { PHASES } from "../../lib/practice.ts";
import { BASELINE_IDS, BUILDS, restore, scoredQuestions, type DesignRound, type MockLoop, type Study } from "../../lib/study.ts";
import { CATALOG, CHECKPOINTS, CLARIFY_BY_SECONDS, NARRATIVE, checkId, checkpointLines, designMeetsMark, type CheckLine } from "./checkpoints.ts";
import { checklist } from "./weekModel.ts";

// The checkpoint table was read from the critique's checkpoint column. These tests hold it to that wording, and
// check each line against a record.

const row = (weeks: string) => critique.revisedPlan.find((candidate) => candidate.weeks === weeks)!;
const record = (patch: Partial<Study> = {}) => restore({ version: 1, ...patch });
const lines = (weeks: string, study: Study) => checkpointLines(row(weeks), study);
const line = (weeks: string, id: string, study: Study) => lines(weeks, study).find((candidate) => candidate.id === checkId(weeks, id))!;
type Meter = Extract<CheckLine, { kind: "meter" }>;
const meter = (weeks: string, id: string, study: Study) => line(weeks, id, study) as Meter;

const questionsOf = (sectionId: string) => scoredQuestions.filter((question) => question.sectionId === sectionId).map((question) => question.id);
const passed = (ids: string[]) => Object.fromEntries(ids.map((id) => [id, [{ at: 1, passed: true }]]));
const round = (prompt: string, scores: number[], stepSeconds?: (number | null)[]): DesignRound => ({ id: prompt + scores.join(""), at: 1, prompt, plannedMinutes: 45, usedMinutes: 45, scores, notes: "", ranBy: "self", ...(stepSeconds ? { stepSeconds } : {}) });
const mocks = (study: Study, patch: Partial<Record<MockLoop["id"], Partial<MockLoop>>>) => study.mocks.map((mock) => ({ ...mock, ...patch[mock.id] }));

describe("the checkpoint table", () => {
  it("has a line for every sentence of every checkpoint the critique gives, in its words", () => {
    expect(Object.keys(CHECKPOINTS)).toEqual(critique.revisedPlan.map((candidate) => candidate.weeks));
    for (const candidate of critique.revisedPlan) {
      expect(CHECKPOINTS[candidate.weeks]!.map((spec) => spec.source), candidate.weeks).toEqual(checklist(candidate.checkpoint));
    }
  });

  it("gives each line of a row an id of its own", () => {
    for (const [weeks, specs] of Object.entries(CHECKPOINTS)) expect(new Set(specs.map((spec) => spec.id)).size, weeks).toBe(specs.length);
  });

  it("measures all but three lines from the record, and leaves those three to the learner", () => {
    const ticks = Object.entries(CHECKPOINTS).flatMap(([weeks, specs]) => specs.filter((spec) => "tick" in spec).map((spec) => `${weeks}: ${spec.id}`));
    expect(ticks).toEqual(["Week 1: cost-estimate", "Week 12: deep-dive", "Week 12: cheat-sheet"]);
    const blank = record();
    for (const candidate of critique.revisedPlan) {
      const drawn = lines(candidate.weeks, blank);
      expect(drawn.map((entry) => entry.kind), candidate.weeks).toEqual(CHECKPOINTS[candidate.weeks]!.map((spec) => ("tick" in spec ? "tick" : "meter")));
      // Nothing is met, and nothing is ticked, in a record with nothing in it.
      expect(drawn.every((entry) => (entry.kind === "tick" ? !entry.checked : !entry.met)), candidate.weeks).toBe(true);
    }
  });

  it("takes its pass marks from the sentence it measures", () => {
    const need = (weeks: string) => meter(weeks, "questions", record());
    // "At least 14 of the 17 Module 1-2 questions": the 17 is counted from the handbook, the 14 is the table's.
    for (const [weeks, mark, total] of [["Week 1", 14, 17], ["Weeks 2-3", 14, 17], ["Weeks 4-5", 14, 17], ["Weeks 6-8", 22, 27]] as const) {
      expect(need(weeks)).toMatchObject({ mark, max: total, value: 0, figure: `0 of ${total}`, goal: `need ${mark}` });
      expect(CHECKPOINTS[weeks]!.find((spec) => spec.id === "questions")!.source).toContain(`${mark} of the ${total}`);
    }
    expect(CHECKPOINTS["Week 1"]!.find((spec) => spec.id === "narrative")!.source).toContain(`${NARRATIVE.seconds} seconds`);
    expect(CHECKPOINTS["Weeks 10-11"]!.find((spec) => spec.id === "catalog")!.source).toContain(`${CATALOG.clean} of ${CATALOG.names}`);
    expect(CHECKPOINTS["Weeks 10-11"]!.find((spec) => spec.id === "designs")!.source).toContain(`minute ${CLARIFY_BY_SECONDS / 60}`);
    expect(CHECKPOINTS["Weeks 10-11"]!.find((spec) => spec.id === "designs")!.source).toContain("12 of 16");
    expect(CHECKPOINTS["Weeks 10-11"]!.find((spec) => spec.id === "baseline-repeat")!.source).toContain("80%");
  });

  it("measures each row's questions over the modules of its study phase", () => {
    for (const phase of PHASES) {
      const weeks = phase.weeks[0] === phase.weeks[1] ? `Week ${phase.weeks[0]}` : `Weeks ${phase.weeks[0]}-${phase.weeks[1]}`;
      const all = phase.modules.flatMap((id) => questionsOf(id));
      expect(meter(weeks, "questions", record({ attempts: passed(all) }))).toMatchObject({ value: all.length, max: all.length, met: true });
    }
  });

  it("names only finish lines the builds have", () => {
    const study = record();
    for (const [weeks, id, build, count] of [["Weeks 2-3", "rag-build", "rag", 3], ["Weeks 4-5", "agent-runs", "agent", 3], ["Weeks 6-8", "eval-gate", "ops", 1], ["Weeks 6-8", "threat-model", "threat", 2]] as const) {
      const finish = BUILDS.find((candidate) => candidate.id === build)!.finish.map((entry) => entry.id);
      const done = record({ builds: { ...study.builds, [build]: { hours: 1, done: finish, note: "" } } });
      // Every line the table reads is one the build has: with the whole finish line ticked, the line is met in full.
      expect(meter(weeks, id, done)).toMatchObject({ value: count, max: count, met: true });
    }
  });

  it("falls back to a tick box for a sentence it does not know, so nothing is measured by the wrong rule", () => {
    const reworded = { weeks: "Week 1", checkpoint: "At least 15 of the 17 Module 1-2 questions are marked passed. The narrative runs 30 seconds on a stopwatch." };
    const drawn = checkpointLines(reworded, record());
    expect(drawn.map((entry) => entry.kind)).toEqual(["tick", "meter"]);
    expect(drawn[0]).toEqual({ kind: "tick", id: "checkpoint/week-1/1", label: "At least 15 of the 17 Module 1-2 questions are marked passed", checked: false });
    expect(checkpointLines({ weeks: "Weeks 1-3", checkpoint: "Fixture checkpoint" }, record({ checks: { "checkpoint/weeks-1-3/1": true } }))).toEqual([{ kind: "tick", id: "checkpoint/weeks-1-3/1", label: "Fixture checkpoint", checked: true }]);
    expect(checkpointLines({ weeks: "Week 1", checkpoint: "" }, record())).toEqual([]);
  });
});

describe("week 1", () => {
  it("counts the Module 1-2 questions passed against 14 of 17", () => {
    const ids = [...questionsOf("module-01"), ...questionsOf("module-02")];
    expect(ids).toHaveLength(17);
    expect(meter("Week 1", "questions", record({ attempts: passed(ids.slice(0, 13)) }))).toMatchObject({ figure: "13 of 17", met: false, to: "/practice/scoreboard" });
    expect(meter("Week 1", "questions", record({ attempts: passed(ids.slice(0, 14)) }))).toMatchObject({ figure: "14 of 17", met: true });
    // The last answer counts: a question passed and then missed is not passed.
    const slipped = { ...passed(ids.slice(0, 14)), [ids[0]!]: [{ at: 1, passed: true }, { at: 2, passed: false }] };
    expect(meter("Week 1", "questions", record({ attempts: slipped }))).toMatchObject({ figure: "13 of 17", met: false });
  });

  it("reads the transformer explanation from Module 2 question 1", () => {
    const first = questionsOf("module-02")[0]!;
    expect(meter("Week 1", "transformer", record())).toMatchObject({ figure: "Not yet", max: 1, met: false });
    expect(meter("Week 1", "transformer", record({ attempts: passed([first]) }))).toMatchObject({ figure: "Passed", met: true });
    expect(meter("Week 1", "transformer", record({ attempts: passed([questionsOf("module-02")[1]!]) })).met).toBe(false);
  });

  it("reads the narrative from its last stopwatch time, on the mark from 25 to 32 seconds", () => {
    const timed = (bestSeconds: number | null) => meter("Week 1", "narrative", record({ narrative: { text: "", whyRole: "", bestSeconds } }));
    expect(timed(null)).toMatchObject({ figure: "Not timed", value: 0, mark: 30, max: 45, met: false, goal: "aim for 30 s", to: "/practice/stories" });
    expect(timed(29.4)).toMatchObject({ figure: "29.4 s", value: 29.4, met: true });
    expect(timed(38)).toMatchObject({ figure: "38 s", value: 38, met: false });
    expect(timed(18)).toMatchObject({ figure: "18 s", met: false });
    // A long take does not run off the end of the bar.
    expect(timed(70)).toMatchObject({ figure: "70 s", value: 45, met: false });
  });

  it("keeps the cost estimate as a box the learner ticks", () => {
    const id = "checkpoint/week-1/cost-estimate";
    expect(line("Week 1", "cost-estimate", record())).toEqual({ kind: "tick", id, label: "The Module 7 question 1 cost estimate is worked on paper with three levers named", checked: false });
    expect(line("Week 1", "cost-estimate", record({ checks: { [id]: true } }))).toMatchObject({ checked: true });
  });
});

describe("weeks 2 to 9", () => {
  it("reads the RAG runs and the agent runs from the builds' finish lines", () => {
    const study = record();
    const rag = record({ builds: { ...study.builds, rag: { hours: 4, done: ["naive", "note"], note: "" } } });
    expect(meter("Weeks 2-3", "rag-build", rag)).toMatchObject({ figure: "1 of 3", met: false, to: "/practice/builds" });
    const agent = record({ builds: { ...study.builds, agent: { hours: 6, done: ["budget", "approval", "loop"], note: "" } } });
    expect(meter("Weeks 4-5", "agent-runs", agent)).toMatchObject({ figure: "3 of 3", met: true });
    const gate = record({ builds: { ...study.builds, ops: { hours: 2, done: ["gate"], note: "" } } });
    expect(meter("Weeks 6-8", "eval-gate", gate)).toMatchObject({ figure: "Done", max: 1, met: true });
    expect(meter("Weeks 6-8", "threat-model", gate)).toMatchObject({ figure: "0 of 2", met: false });
  });

  it("holds the second Case 1 design against the cold one", () => {
    const cold = round("Case 1: Enterprise knowledge assistant", [1, 1, 1, 1, 1, 1, 1, 1]);
    const again = (scores: number[]) => round("Case 1: Enterprise knowledge assistant", scores);
    expect(meter("Weeks 2-3", "case-1", record())).toMatchObject({ figure: "No cold score yet", mark: null, met: false });
    expect(meter("Weeks 2-3", "case-1", record({ designRounds: [cold] }))).toMatchObject({ figure: "cold 8, no second yet", mark: 9, value: 0, met: false });
    expect(meter("Weeks 2-3", "case-1", record({ designRounds: [cold, again([2, 2, 1, 1, 1, 1, 1, 1])] }))).toMatchObject({ figure: "8, then 10", value: 10, max: 16, met: true });
    expect(meter("Weeks 2-3", "case-1", record({ designRounds: [cold, again([1, 1, 1, 1, 1, 1, 1, 1])] }))).toMatchObject({ figure: "8, then 8", met: false, goal: "to beat 8" });
    // Another case in between does not count, and "Case 10" is not Case 1.
    const other = round("Case 4: Embeddable chat widget", [2, 2, 2, 2, 2, 2, 2, 2]);
    expect(meter("Weeks 2-3", "case-1", record({ designRounds: [cold, other, round("Case 10: something else", [2, 2, 2, 2, 2, 2, 2, 2])] }))).toMatchObject({ figure: "cold 8, no second yet" });
  });

  it("counts what mock loop 1 left in writing", () => {
    const study = record();
    expect(meter("Weeks 4-5", "loop-1", study)).toMatchObject({ figure: "0 of 3", met: false, to: "/practice/mocks" });
    const partly = record({ mocks: mocks(study, { "loop-1": { designScore: 0, weakest: ["Cost numbers", " "] } }) });
    expect(meter("Weeks 4-5", "loop-1", partly)).toMatchObject({ figure: "2 of 3", met: false });
    const whole = record({ mocks: mocks(study, { "loop-1": { designScore: 11, weakest: ["Cost numbers", "Why this role"] } }) });
    expect(meter("Weeks 4-5", "loop-1", whole)).toMatchObject({ figure: "3 of 3", met: true });
  });

  it("counts Module 7 questions 1 to 3, and no other question of the module", () => {
    const ids = questionsOf("module-07");
    expect(meter("Weeks 6-8", "arithmetic", record({ attempts: passed([ids[0]!, ids[2]!, ids[5]!]) }))).toMatchObject({ figure: "2 of 3", met: false });
    expect(meter("Weeks 6-8", "arithmetic", record({ attempts: passed(ids.slice(0, 3)) }))).toMatchObject({ figure: "3 of 3", met: true });
  });

  it("is met in week 9 with every module at 80%, or with every question tried and its misses on the list", () => {
    const modules = PHASES.flatMap((phase) => [...phase.modules]);
    const everything = modules.flatMap((id) => questionsOf(id));
    expect(meter("Week 9", "modules", record())).toMatchObject({ figure: "0 of 10", met: false, note: `${everything.length} questions not tried yet` });
    expect(everything).toHaveLength(78);

    expect(meter("Week 9", "modules", record({ attempts: passed(everything) }))).toEqual(expect.objectContaining({ figure: "10 of 10", met: true }));
    expect(meter("Week 9", "modules", record({ attempts: passed(everything) })).note).toBeUndefined();

    // Module 10 missed whole, everything else passed: nine modules at the mark, and a dated list of five misses.
    const tenth = questionsOf("module-10");
    const attempts = { ...passed(everything), ...Object.fromEntries(tenth.map((id) => [id, [{ at: 5, passed: false }]])) };
    expect(meter("Week 9", "modules", record({ attempts }))).toMatchObject({ figure: "9 of 10", met: true, note: "5 misses on the dated re-ask list" });
    // One question never tried: no list holds it, so the line is not met.
    const { [tenth[0]!]: _untried, ...rest } = attempts;
    expect(meter("Week 9", "modules", record({ attempts: rest }))).toMatchObject({ figure: "9 of 10", met: false, note: "1 question not tried yet" });
  });

  it("holds the design score of mock loop 2 against loop 1", () => {
    const study = record();
    const scores = (first: number | null, second: number | null) => record({ mocks: mocks(study, { "loop-1": { designScore: first }, "loop-2": { designScore: second } }) });
    expect(meter("Week 9", "loop-2", scores(null, null))).toMatchObject({ figure: "No loop 1 score yet", met: false });
    expect(meter("Week 9", "loop-2", scores(10, null))).toMatchObject({ figure: "loop 1 10, no loop 2 yet", mark: 11, met: false });
    expect(meter("Week 9", "loop-2", scores(10, 13))).toMatchObject({ figure: "10, then 13", value: 13, met: true });
    expect(meter("Week 9", "loop-2", scores(10, 10))).toMatchObject({ figure: "10, then 10", met: false });
  });
});

describe("weeks 10 to 12", () => {
  it("reads the catalog check from the best whole check, against 18 of 20", () => {
    const check = (asked: number, clean: number) => ({ at: 1, week: 10, asked, clean, kind: "catalog" as const });
    expect(meter("Weeks 10-11", "catalog", record())).toMatchObject({ figure: "No check yet", mark: 18, max: 20, met: false, to: "/practice/re-ask?mode=catalog" });
    expect(meter("Weeks 10-11", "catalog", record({ reasks: [check(20, 17)] }))).toMatchObject({ figure: "17 of 20", met: false });
    expect(meter("Weeks 10-11", "catalog", record({ reasks: [check(20, 17), check(20, 19), check(20, 16)] }))).toMatchObject({ figure: "19 of 20", met: true });
    // A check left part-way does not pass, however clean, and a weekly re-ask is not a catalog check.
    expect(meter("Weeks 10-11", "catalog", record({ reasks: [check(18, 18)] }))).toMatchObject({ figure: "18 of 18", met: false });
    expect(meter("Weeks 10-11", "catalog", record({ reasks: [{ at: 1, week: 10, asked: 20, clean: 20, kind: "re-ask" }] }))).toMatchObject({ figure: "No check yet" });
  });

  it("asks three things of a design: 12 of 16, Clarify by minute 8 and a number in step 7", () => {
    const good = [2, 2, 2, 2, 1, 1, 2, 1];
    expect(designMeetsMark({ scores: good })).toBe(true);
    expect(designMeetsMark({ scores: good, stepSeconds: [8 * 60, null, null, null, null, null, null, null] })).toBe(true);
    // Clarify ran to minute 9.
    expect(designMeetsMark({ scores: good, stepSeconds: [8 * 60 + 1, null, null, null, null, null, null, null] })).toBe(false);
    // No number in step 7.
    expect(designMeetsMark({ scores: [2, 2, 2, 2, 2, 2, 1, 2] })).toBe(false);
    // Under 12.
    expect(designMeetsMark({ scores: [2, 1, 1, 1, 1, 1, 2, 1] })).toBe(false);
    // Without the clock, step 1 at 2 is what says requirements took 5-8 minutes.
    expect(designMeetsMark({ scores: [1, 2, 2, 2, 2, 2, 2, 2] })).toBe(false);
  });

  it("counts the last three designs only", () => {
    const good = round("Prompt A", [2, 2, 2, 2, 1, 1, 2, 1]);
    const weak = round("Prompt B", [1, 1, 1, 1, 1, 1, 1, 1]);
    expect(meter("Weeks 10-11", "designs", record({ designRounds: [good] }))).toMatchObject({ figure: "1 of 3", met: false, to: "/practice/design-round" });
    expect(meter("Weeks 10-11", "designs", record({ designRounds: [good, good, good, weak] }))).toMatchObject({ figure: "2 of 3", met: false });
    expect(meter("Weeks 10-11", "designs", record({ designRounds: [weak, good, good, good] }))).toMatchObject({ figure: "3 of 3", met: true });
  });

  it("holds the repeat of the baseline to 80% of its 33 questions", () => {
    const repeat = (hits: number, answered = BASELINE_IDS.length) => ({ at: 1, results: Object.fromEntries(BASELINE_IDS.slice(0, answered).map((id, index) => [id, index < hits])) });
    expect(BASELINE_IDS).toHaveLength(33);
    expect(meter("Weeks 10-11", "baseline-repeat", record())).toMatchObject({ figure: "Not repeated yet", mark: 27, max: 33, met: false, goal: "need 80%" });
    expect(meter("Weeks 10-11", "baseline-repeat", record({ baselineRepeat: repeat(26) }))).toMatchObject({ figure: "79%", met: false });
    expect(meter("Weeks 10-11", "baseline-repeat", record({ baselineRepeat: repeat(27) }))).toMatchObject({ figure: "82%", met: true });
    // A repeat left part-way is still in progress, whatever it scores so far.
    expect(meter("Weeks 10-11", "baseline-repeat", record({ baselineRepeat: repeat(30, 30) }))).toMatchObject({ figure: "30 of 33 answered", met: false });
    // The cold baseline is not its repeat.
    expect(meter("Weeks 10-11", "baseline-repeat", record({ baseline: repeat(33) }))).toMatchObject({ figure: "Not repeated yet" });
  });

  it("counts the stories that state a number, and leaves the deep-dive and the cheat sheet to the learner", () => {
    const study = record();
    const stories = study.stories.map((story, index) => (index < 4 ? { ...story, situation: "s", task: "t", action: "a", result: "r", number: "30%" } : story));
    expect(meter("Week 12", "stories", record({ stories }))).toMatchObject({ figure: "4 of 6", met: false, to: "/practice/stories" });
    expect(lines("Week 12", study).filter((entry) => entry.kind === "tick").map((entry) => entry.id)).toEqual(["checkpoint/week-12/deep-dive", "checkpoint/week-12/cheat-sheet"]);
    // The narrative line is the same reading as in week 1, under an id of its own.
    expect(meter("Week 12", "narrative", record({ narrative: { text: "", whyRole: "", bestSeconds: 30 } }))).toMatchObject({ figure: "30 s", met: true });
  });
});
