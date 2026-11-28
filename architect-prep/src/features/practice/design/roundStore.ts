/**
 * The round in hand, kept in this browser under its own key, so that a reload, a closed tab or a followed link
 * does not lose it. Improvement A1 marks a round the day after from its recording: a finished round has to wait.
 *
 * One round at a time. It is either being run (its clock and its steps) or over and waiting to be scored.
 * It leaves the key when it is saved to the practice record or discarded.
 */
import { DESIGN_STEPS } from "../../../lib/study.ts";
import { stepRun, type RoundPlan, type Run, type Score, type ScoreDraft } from "./round.ts";

export const ROUND_KEY = "architect-prep:round:v1";

/** A round on the clock, as of its last second on screen. */
export type RunningRound = {
  stage: "run";
  plan: RoundPlan;
  run: Run;
  /** Seconds on the round's clock when it was last written down. */
  elapsed: number;
};

/** A round that is over and not scored yet. */
export type WaitingRound = {
  stage: "score";
  plan: RoundPlan;
  run: Run;
  timeUp: boolean;
  /** When the round ended. Null for a round run away from this screen, which has no time of its own. */
  endedAt: number | null;
  /** The score sheet as far as it was filled in. */
  draft: ScoreDraft | null;
};

export type SavedRound = RunningRound | WaitingRound;

/* ------------------------------------------------------------------ */
/* Reading what was saved                                               */
/* ------------------------------------------------------------------ */

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
const isTime = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value) && value >= 0;

function readPlan(value: unknown): RoundPlan | null {
  if (!isObject(value)) return null;
  const { label, caseId, minutes, ranBy } = value;
  if (typeof label !== "string" || !label.trim()) return null;
  if (minutes !== 45 && minutes !== 60) return null;
  return { label, caseId: typeof caseId === "string" ? caseId : null, minutes, ranBy: ranBy === "other" ? "other" : "self" };
}

function readRun(value: unknown): Run | null {
  if (!isObject(value) || !Array.isArray(value.ends)) return null;
  const saved = value.ends as unknown[];
  const ends = DESIGN_STEPS.map((_, i) => (isTime(saved[i]) ? saved[i] : null));
  const step = Number.isInteger(value.step) ? Math.min(ends.length - 1, Math.max(0, value.step as number)) : 0;
  return { step, ends, finishedAt: isTime(value.finishedAt) ? value.finishedAt : null };
}

function readDraft(value: unknown): ScoreDraft | null {
  if (!isObject(value) || !Array.isArray(value.scores)) return null;
  const saved = value.scores as unknown[];
  const scores = DESIGN_STEPS.map((_, i) => (saved[i] === 0 || saved[i] === 1 || saved[i] === 2 ? (saved[i] as Score) : null));
  const gaveNumber = value.gaveNumber === "yes" || value.gaveNumber === "no" ? value.gaveNumber : "";
  return { scores, gaveNumber, notes: typeof value.notes === "string" ? value.notes : "" };
}

/** A whole round from whatever was saved, or null when it cannot be one. */
export function restoreRound(saved: unknown): SavedRound | null {
  if (!isObject(saved) || saved.version !== 1) return null;
  const plan = readPlan(saved.plan);
  const run = readRun(saved.run);
  if (!plan || !run) return null;
  const total = plan.minutes * 60;

  if (saved.stage === "run" && run.finishedAt === null) {
    const elapsed = isTime(saved.elapsed) ? Math.floor(saved.elapsed) : 0;
    if (elapsed < total) return { stage: "run", plan, run, elapsed };
    // Left in its very last second: the clock had run out, so it comes back as a round that is over.
    return { stage: "score", plan, run: stepRun(run, { type: "finish", elapsed: total }), timeUp: true, endedAt: isTime(saved.savedAt) ? saved.savedAt : null, draft: null };
  }
  if (saved.stage === "score" && run.finishedAt !== null) {
    return { stage: "score", plan, run, timeUp: saved.timeUp === true, endedAt: isTime(saved.endedAt) ? saved.endedAt : null, draft: readDraft(saved.draft) };
  }
  return null;
}

/* ------------------------------------------------------------------ */
/* The key                                                              */
/* ------------------------------------------------------------------ */

/** The round in hand, read afresh from the browser. */
export function loadRound(): SavedRound | null {
  try {
    const raw = localStorage.getItem(ROUND_KEY);
    return raw ? restoreRound(JSON.parse(raw)) : null;
  } catch {
    return null;
  }
}

export function storeRound(round: SavedRound, now = Date.now()) {
  try {
    localStorage.setItem(ROUND_KEY, JSON.stringify({ version: 1, savedAt: now, ...round }));
  } catch {
    /* storage full or unavailable: the round lasts for this visit only */
  }
}

export function clearRound() {
  try {
    localStorage.removeItem(ROUND_KEY);
  } catch {
    /* nothing to clear */
  }
}
