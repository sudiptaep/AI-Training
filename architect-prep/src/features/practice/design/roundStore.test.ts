import { describe, expect, it } from "vitest";
import { startRun, stepRun } from "./round.ts";
import { restoreRound } from "./roundStore.ts";

const plan = { label: "Case 1: Enterprise knowledge assistant", caseId: "case-1", minutes: 45, ranBy: "self" };
const running = stepRun(startRun(), { type: "next", elapsed: 360 });
const over = stepRun(running, { type: "finish", elapsed: 2400 });

describe("reading the round that was kept", () => {
  it("reads a round on the clock back as it was", () => {
    expect(restoreRound({ version: 1, savedAt: 5, stage: "run", plan, run: running, elapsed: 750 })).toEqual({ stage: "run", plan, run: running, elapsed: 750 });
  });

  it("reads a round that is over back with its score sheet as far as it had got", () => {
    const draft = { scores: [2, null, 1, null, 0, 0, 0, 0], gaveNumber: "no", notes: "Slow start" };
    expect(restoreRound({ version: 1, stage: "score", plan, run: over, timeUp: false, endedAt: 99, draft })).toEqual({ stage: "score", plan, run: over, timeUp: false, endedAt: 99, draft });
    expect(restoreRound({ version: 1, stage: "score", plan, run: over })).toEqual({ stage: "score", plan, run: over, timeUp: false, endedAt: null, draft: null });
  });

  it("treats a round left in its last second as over, with time run out", () => {
    const kept = restoreRound({ version: 1, savedAt: 1234, stage: "run", plan, run: running, elapsed: 2700 });
    expect(kept).toMatchObject({ stage: "score", timeUp: true, endedAt: 1234, draft: null });
    expect(kept?.run).toMatchObject({ finishedAt: 2700, ends: [360, 2700, null, null, null, null, null, null] });
  });

  it("mends the parts of a round that were saved in an odd shape", () => {
    const kept = restoreRound({
      version: 1,
      stage: "score",
      plan: { ...plan, caseId: 7, ranBy: "nobody" },
      run: { step: 40, ends: [360, "soon", -1], finishedAt: 2400 },
      draft: { scores: [2, 3, "1"], gaveNumber: "maybe", notes: 12 },
    });
    expect(kept).toEqual({
      stage: "score",
      plan: { ...plan, caseId: null },
      run: { step: 7, ends: [360, null, null, null, null, null, null, null], finishedAt: 2400 },
      timeUp: false,
      endedAt: null,
      draft: { scores: [2, null, null, null, null, null, null, null], gaveNumber: "", notes: "" },
    });
  });

  it("gives nothing for what cannot be a round", () => {
    for (const saved of [
      null,
      "round",
      [],
      {},
      { version: 2, stage: "run", plan, run: running, elapsed: 10 },
      { version: 1, stage: "run", plan: { ...plan, label: "  " }, run: running, elapsed: 10 },
      { version: 1, stage: "run", plan: { ...plan, minutes: 30 }, run: running, elapsed: 10 },
      { version: 1, stage: "run", plan, run: { step: 0 }, elapsed: 10 },
      // The stage and the run disagree: on the clock but finished, or over but never finished.
      { version: 1, stage: "run", plan, run: over, elapsed: 10 },
      { version: 1, stage: "score", plan, run: running },
      { version: 1, stage: "paused", plan, run: running, elapsed: 10 },
    ]) {
      expect(restoreRound(saved)).toBeNull();
    }
  });
});
