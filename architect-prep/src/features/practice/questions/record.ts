/** Saving a marked answer. The one place an attempt is written from, so the two stores never disagree. */
import { setPractised } from "../../../lib/progress.ts";
import { recordAttempt } from "../../../lib/study.ts";

/**
 * Records a spoken answer marked against its pointer. It also marks the question as practised in the older
 * progress store, which the home page and the quiz still read.
 */
export function saveAttempt(questionId: string, passed: boolean) {
  recordAttempt(questionId, passed);
  setPractised(questionId, true);
}
