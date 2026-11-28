/**
 * Pure helpers for the original plan's route (PhaseRoute): quiz links and how a score is worded.
 * No React and no content imports, so it can be tested directly. The revised plan's logic is in weekModel.ts.
 */

/** Stated in the handbook's guidance for the plan (page 3). */
export const WEIGHT_NOTE = "This phase carries the most weight in the interview loop.";

/** Address of a quiz limited to these handbook sections; the whole bank when none are given. */
export function quizLink(sectionIds: readonly string[]): string {
  return sectionIds.length > 0 ? `/quiz?sections=${sectionIds.join(",")}` : "/quiz";
}

/** "7 of 10 right" */
export function scoreLabel(correct: number, total: number): string {
  return `${correct} of ${total} right`;
}
