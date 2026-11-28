import { describe, expect, it } from "vitest";
import { cases, prompts, caseLabel } from "./handbook.ts";
import {
  LAYERS_DEADLINE,
  REQUIREMENTS_WINDOW,
  layersTarget,
  lowestCase,
  nudges,
  pickScore,
  reached,
  recordedRun,
  requirementsTarget,
  requirementsVerdict,
  scoreForNumber,
  scoredTotal,
  startRun,
  stepRun,
  subjectRecord,
  suggestRound,
  weekNote,
  suggestScores,
  tracked,
  unscored,
  usedMinutes,
  type Run,
} from "./round.ts";

const min = (minutes: number, seconds = 0) => minutes * 60 + seconds;

/** A run in which each given time ends one step, in order. */
function runWith(...ends: number[]): Run {
  return ends.reduce((run, elapsed) => stepRun(run, { type: "next", elapsed }), startRun());
}

describe("the run", () => {
  it("starts on the first step with eight open steps", () => {
    expect(startRun()).toEqual({ step: 0, ends: [null, null, null, null, null, null, null, null], finishedAt: null });
  });

  it("closes the current step at the moment given and opens the next", () => {
    const run = runWith(min(6), min(7, 30));
    expect(run.step).toBe(2);
    expect(run.ends.slice(0, 3)).toEqual([360, 450, null]);
  });

  it("does not move past the last step: that one ends with the round", () => {
    const atLast = runWith(1, 2, 3, 4, 5, 6, 7);
    expect(atLast.step).toBe(7);
    expect(stepRun(atLast, { type: "next", elapsed: 99 })).toBe(atLast);
  });

  it("goes back to the step before without touching the time it was first closed at", () => {
    const run = stepRun(runWith(min(2), min(3)), { type: "back" });
    expect(run.step).toBe(1);
    expect(run.ends.slice(0, 3)).toEqual([120, 180, null]);
    // Forward again, minutes later: the first close stands.
    const again = stepRun(run, { type: "next", elapsed: min(9) });
    expect(again.step).toBe(2);
    expect(again.ends.slice(0, 3)).toEqual([120, 180, null]);
    const first = startRun();
    expect(stepRun(first, { type: "back" })).toBe(first);
  });

  it("keeps a time target that was met when the step is gone back to and left again", () => {
    // Requirements closed at 6:00 and the layers at 9:30, both on time. At 20:00 the learner steps back to step 1 and forward again.
    let run = runWith(min(6), min(7), min(9, 30));
    for (let i = 0; i < 3; i++) run = stepRun(run, { type: "back" });
    expect(run.step).toBe(0);
    expect(requirementsTarget(run, min(20))).toBe("met");
    expect(layersTarget(run, min(20))).toBe("met");
    expect(nudges(run, min(20))).toEqual([]);
    for (let i = 0; i < 3; i++) run = stepRun(run, { type: "next", elapsed: min(20) });
    expect(run.ends.slice(0, 4)).toEqual([360, 420, 570, null]);
    const done = stepRun(run, { type: "finish", elapsed: min(40) });
    expect(requirementsTarget(done, min(40))).toBe("met");
    expect(suggestScores(done)[0]).toBe(2);
    expect(requirementsVerdict(done)).toBe("Requirements took 6:00, inside 5-8 minutes: 2 suggested.");
  });

  it("knows the furthest step that was opened, wherever the learner is looking now", () => {
    expect(reached(startRun())).toBe(0);
    expect(reached(runWith(60, 120))).toBe(2);
    expect(reached(stepRun(stepRun(runWith(60, 120), { type: "back" }), { type: "back" }))).toBe(2);
    expect(reached(runWith(1, 2, 3, 4, 5, 6, 7))).toBe(7);
    expect(reached(stepRun(runWith(60, 120), { type: "finish", elapsed: 300 }))).toBe(2);
    expect(reached(stepRun(startRun(), { type: "finish", elapsed: 300 }))).toBe(0);
  });

  it("closes every opened step when the round ends from a step gone back to", () => {
    // Step 3 was opened and never closed; the round ends while step 1 is on screen.
    const back = stepRun(stepRun(runWith(60, 120), { type: "back" }), { type: "back" });
    const done = stepRun(back, { type: "finish", elapsed: 900 });
    expect(done.ends).toEqual([60, 120, 900, null, null, null, null, null]);
    expect(suggestScores(done)).toEqual([1, null, null, 0, 0, 0, 0, 0]);
  });

  it("closes the open step when the round ends, and then ignores everything", () => {
    const done = stepRun(runWith(min(6)), { type: "finish", elapsed: min(40) });
    expect(done).toMatchObject({ step: 1, finishedAt: 2400 });
    expect(done.ends.slice(0, 3)).toEqual([360, 2400, null]);
    expect(stepRun(done, { type: "next", elapsed: 2500 })).toBe(done);
    expect(stepRun(done, { type: "back" })).toBe(done);
    expect(stepRun(done, { type: "finish", elapsed: 2600 })).toBe(done);
  });

  it("counts as tracked only once the learner has moved past step 1", () => {
    expect(tracked(startRun())).toBe(false);
    expect(tracked(runWith(60))).toBe(true);
    // Going back to step 1 does not undo that: its time is on record.
    expect(tracked(stepRun(runWith(60), { type: "back" }))).toBe(true);
    expect(tracked(stepRun(startRun(), { type: "finish", elapsed: 60 }))).toBe(false);
  });

  it("rounds the time used to whole minutes, never to none", () => {
    expect(usedMinutes(0)).toBe(1);
    expect(usedMinutes(20)).toBe(1);
    expect(usedMinutes(min(44, 20))).toBe(44);
    expect(usedMinutes(min(44, 40))).toBe(45);
  });
});

describe("requirements in 5-8 minutes", () => {
  it("waits, comes due, then runs late while step 1 is open", () => {
    const open = startRun();
    expect(requirementsTarget(open, min(4, 59))).toBe("waiting");
    expect(requirementsTarget(open, REQUIREMENTS_WINDOW.from)).toBe("due");
    expect(requirementsTarget(open, REQUIREMENTS_WINDOW.to)).toBe("due");
    expect(requirementsTarget(open, min(8, 1))).toBe("late");
  });

  it("judges a closed step 1 by when it ended, whatever the clock says now", () => {
    expect(requirementsTarget(runWith(min(3)), min(30))).toBe("early");
    expect(requirementsTarget(runWith(min(5)), min(30))).toBe("met");
    expect(requirementsTarget(runWith(min(8)), min(30))).toBe("met");
    expect(requirementsTarget(runWith(min(8, 1)), min(30))).toBe("late");
  });
});

describe("the layers drawn in the first 10 minutes", () => {
  it("waits until 10:00, then is late while step 3 is open", () => {
    expect(layersTarget(runWith(min(6)), LAYERS_DEADLINE)).toBe("waiting");
    expect(layersTarget(runWith(min(6)), min(10, 1))).toBe("late");
  });

  it("is met when step 3 ended by 10:00", () => {
    expect(layersTarget(runWith(min(6), min(7), min(10)), min(20))).toBe("met");
    expect(layersTarget(runWith(min(6), min(7), min(10, 1)), min(20))).toBe("late");
  });
});

describe("nudges", () => {
  it("says nothing while both targets are still reachable", () => {
    expect(nudges(startRun(), min(8))).toEqual([]);
  });

  it("nudges about requirements once step 1 is open past 8:00, and about the layers past 10:00", () => {
    expect(nudges(startRun(), min(8, 1))).toEqual([{ target: "requirements", text: "Requirements have passed 8:00. Move on." }]);
    expect(nudges(startRun(), min(11)).map((nudge) => nudge.target)).toEqual(["requirements", "layers"]);
    expect(nudges(runWith(min(6)), min(11))).toEqual([{ target: "layers", text: "10:00 gone and the layers are not drawn. Draw them now." }]);
  });

  it("stops once the step is closed or the round is over", () => {
    expect(nudges(runWith(min(9), min(10), min(12)), min(13))).toEqual([]);
    expect(nudges(stepRun(startRun(), { type: "finish", elapsed: min(20) }), min(20))).toEqual([]);
  });
});

describe("suggested scores", () => {
  it("gives step 1 a 2 only when requirements took 5-8 minutes", () => {
    const end = (run: Run) => stepRun(run, { type: "finish", elapsed: min(45) });
    expect(suggestScores(end(runWith(min(6, 40))))[0]).toBe(2);
    expect(suggestScores(end(runWith(min(4))))[0]).toBe(1);
    expect(suggestScores(end(runWith(min(9))))[0]).toBe(1);
  });

  it("gives 0 to steps the round never reached and leaves the rest to the learner", () => {
    const run = stepRun(runWith(min(6), min(7), min(10)), { type: "finish", elapsed: min(30) });
    expect(suggestScores(run)).toEqual([2, null, null, null, 0, 0, 0, 0]);
  });

  it("suggests nothing when the step tracker was not used", () => {
    const run = stepRun(startRun(), { type: "finish", elapsed: min(45) });
    expect(suggestScores(run)).toEqual([null, null, null, null, null, null, null, null]);
    expect(requirementsVerdict(run)).toContain("No step times were recorded");
  });

  it("explains the suggestion for step 1", () => {
    const end = (run: Run) => stepRun(run, { type: "finish", elapsed: min(45) });
    expect(requirementsVerdict(end(runWith(min(6, 40))))).toBe("Requirements took 6:40, inside 5-8 minutes: 2 suggested.");
    expect(requirementsVerdict(end(runWith(min(3))))).toBe("Requirements took 3:00, under 5 minutes: 1 suggested, because 2 needs 5-8 minutes.");
    expect(requirementsVerdict(end(runWith(min(9, 5))))).toBe("Requirements took 9:05, over 8 minutes: 1 suggested, because 2 needs 5-8 minutes.");
  });

  it("gives step 7 a 2 only when a number was given", () => {
    expect(scoreForNumber(null, true)).toBe(2);
    expect(scoreForNumber(0, true)).toBe(2);
    expect(scoreForNumber(null, false)).toBe(1);
    expect(scoreForNumber(2, false)).toBe(1);
    expect(scoreForNumber(0, false)).toBe(0);
  });

  it("holds step 7 at 1 when no number was given, whatever is picked", () => {
    expect(pickScore(6, 2, "no")).toEqual({ score: 1, gaveNumber: "no" });
    expect(pickScore(6, 1, "no")).toEqual({ score: 1, gaveNumber: "no" });
    expect(pickScore(6, 0, "no")).toEqual({ score: 0, gaveNumber: "no" });
    // A 2 picked before the question is answered answers it.
    expect(pickScore(6, 2, "")).toEqual({ score: 2, gaveNumber: "yes" });
    expect(pickScore(6, 2, "yes")).toEqual({ score: 2, gaveNumber: "yes" });
    expect(pickScore(6, 1, "")).toEqual({ score: 1, gaveNumber: "" });
    // The rule belongs to step 7 alone.
    expect(pickScore(2, 2, "no")).toEqual({ score: 2, gaveNumber: "no" });
  });

  it("totals what is scored and counts what is not", () => {
    expect(scoredTotal([2, 1, null, 0, 2, null, 2, 1])).toBe(8);
    expect(unscored([2, 1, null, 0, 2, null, 2, 1])).toBe(2);
  });
});

describe("a round's step times in the record", () => {
  it("reads a saved round back as a finished run", () => {
    const done = stepRun(runWith(min(6), min(9)), { type: "finish", elapsed: min(40) });
    expect(recordedRun({ stepSeconds: done.ends })).toEqual({ step: 2, ends: [360, 540, 2400, null, null, null, null, null], finishedAt: 2400 });
  });

  it("has nothing to draw for a round saved without step times, or with only its length", () => {
    expect(recordedRun({})).toBeNull();
    expect(recordedRun({ stepSeconds: [2700, null, null, null, null, null, null, null] })).toBeNull();
    expect(recordedRun({ stepSeconds: "6:00" as unknown as number[] })).toBeNull();
  });
});

describe("what to design next", () => {
  const label = (number: number) => caseLabel(cases.find((item) => item.number === number)!);
  const round = (prompt: string, total = 8) => ({ prompt, scores: [total, 0, 0, 0, 0, 0, 0, 0] });
  const subjectOf = (rounds: ReturnType<typeof round>[], week: number | null) => {
    const suggestion = suggestRound(rounds, cases, prompts, week);
    if (!suggestion) return null;
    return suggestion.subject.kind === "case" ? cases.find((item) => item.id === (suggestion.subject as { id: string }).id)!.number : `prompt ${suggestion.subject.index + 1}`;
  };

  it("follows the critique's order when there is no start date: cases 1, 4, 1, 2, 5, 3, then the lowest", () => {
    const done: ReturnType<typeof round>[] = [];
    const order: (number | string | null)[] = [];
    for (const number of [1, 4, 1, 2, 5, 3]) {
      order.push(subjectOf(done, null));
      done.push(round(label(number), number === 5 ? 3 : 9));
    }
    expect(order).toEqual([1, 4, 1, 2, 5, 3]);
    expect(suggestRound([], cases, prompts, null)?.reason).toBe("start here, cold");
    // Round 7: the case with the lowest latest score, here Case 5.
    expect(subjectOf(done, null)).toBe(5);
    done.push(round(label(5)));
    expect(subjectOf(done, null)).toBe("prompt 1");
  });

  it("follows the week when the calendar is set", () => {
    expect(subjectOf([], 2)).toBe(4);
    expect(subjectOf([], 3)).toBe(1);
    expect(subjectOf([], 4)).toBe(2);
    expect(subjectOf([], 6)).toBe(5);
    expect(subjectOf([], 7)).toBe(3);
    expect(subjectOf([round(label(1), 11), round(label(4), 6), round(label(4), 12), round(label(2), 9)], 8)).toBe(2);
    expect(suggestRound([], cases, prompts, 2)?.reason).toBe("week 2 of the plan");
  });

  it("falls back to the order of rounds in a week with a mock loop or none", () => {
    expect(subjectOf([round(label(1))], 5)).toBe(4);
    expect(subjectOf([], 0)).toBe(1);
    expect(subjectOf([], 13)).toBe(1);
  });

  it("gives an unseen prompt in weeks 10-11, the third of each three at 60 minutes", () => {
    expect(suggestRound([], cases, prompts, 10)).toEqual({ subject: { kind: "prompt", index: 0 }, minutes: 45, reason: "week 10, a prompt you have not seen" });
    const two = [round(prompts[0]!), round(prompts[1]!)];
    expect(suggestRound(two, cases, prompts, 10)).toMatchObject({ subject: { kind: "prompt", index: 2 }, minutes: 60 });
    const five = prompts.slice(0, 5).map((prompt) => round(prompt));
    expect(suggestRound(five, cases, prompts, 11)).toMatchObject({ subject: { kind: "prompt", index: 5 }, minutes: 60 });
  });

  it("goes back to the lowest-scoring case when every prompt is done", () => {
    const all = [round(label(2), 4), ...prompts.map((prompt) => round(prompt))];
    expect(subjectOf(all, 11)).toBe(2);
    expect(subjectOf(all, null)).toBe(2);
  });

  it("finds the lowest case by its latest round, and the first case when none is tried", () => {
    expect(lowestCase([], cases)?.number).toBe(1);
    expect(lowestCase([round(label(4), 5), round(label(1), 9), round(label(4), 14)], cases)?.number).toBe(1);
  });

  it("says what the calendar holds in the weeks that are not simply one round", () => {
    expect(weekNote(5)).toContain("mock loop 1");
    expect(weekNote(9)).toContain("mock loop 2");
    expect(weekNote(10)).toBe("Week 10: three rounds on the prompts, one at 60 minutes and one run by another person.");
    expect(weekNote(11)).toContain("Week 11");
    for (const week of [null, 0, 1, 4, 6, 8, 12, 13]) expect(weekNote(week)).toBeNull();
  });

  it("has nothing to suggest without content", () => {
    expect(suggestRound([], [], [], null)).toBeNull();
  });

  it("reads a subject's count and best total from the record", () => {
    const rounds = [round(label(1), 7), round(label(1), 12), round(label(2), 9)];
    expect(subjectRecord(rounds, label(1))).toEqual({ count: 2, best: 12 });
    expect(subjectRecord(rounds, "Something else")).toEqual({ count: 0, best: null });
  });
});
