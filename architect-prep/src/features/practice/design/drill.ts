/**
 * The critique drill (critique, improvement A10) as pure logic: which design to review next, and how one drill
 * is written into the practice record.
 */
import { DRILLS_TARGET as TARGET } from "../../../lib/practice.ts";
import { FLAGSHIP_DRILL, REVIEW_COMMENTS, type Drill, type Study } from "../../../lib/study.ts";
import { caseLabel, type DesignCase } from "./handbook.ts";

/** One drill a week in weeks 8 to 11. */
export const DRILLS_TARGET = TARGET;
export const DRILL_WEEKS = { from: 8, to: 11 } as const;
export const DRILL_MINUTES = 20;
/** The drill done once on the learner's own platform, answering "what failed and what you changed". */
export const FLAGSHIP_SUBJECT = FLAGSHIP_DRILL;
export const FAILURE_MODES = 3;

type PastDrill = Pick<Drill, "subject" | "at">;

/**
 * The case to drill next: one not drilled yet, starting with Case 2 as the critique does, and never the case of
 * the latest timed design while another is free ("a case study you have not just practised"). Once every case has
 * been drilled, the one drilled longest ago.
 */
export function suggestDrill(drills: PastDrill[], cases: DesignCase[], justDesigned?: string): DesignCase | undefined {
  if (cases.length === 0) return undefined;
  const start = Math.max(
    0,
    cases.findIndex((item) => item.number === 2),
  );
  const order = [...cases.slice(start), ...cases.slice(0, start)];
  // A case never drilled sorts ahead of every timestamp.
  const lastDrilled = (item: DesignCase) => drills.findLast((drill) => drill.subject === caseLabel(item))?.at ?? -1;
  // Oldest first. The sort is stable, so cases never drilled keep the order above.
  const ranked = [...order].sort((a, b) => lastDrilled(a) - lastDrilled(b));
  return ranked.find((item) => caseLabel(item) !== justDesigned) ?? ranked[0];
}

export type DrillAnswers = {
  subject: string;
  /** Names of the layers and cross-cutting concerns the design is missing. */
  missing: string[];
  antiPatterns: string[];
  /** The most likely failure modes, most likely first; blanks are dropped. */
  failureModes: string[];
  firstChange: string;
};

/** The drill in the shape the practice record keeps: missing layers comma-separated, failure modes one a line. */
export function toDrillRecord(answers: DrillAnswers): Omit<Drill, "id" | "at"> {
  return {
    subject: answers.subject,
    missing: answers.missing.join(", "),
    antiPatterns: answers.antiPatterns,
    failureModes: answers.failureModes
      .map((mode) => mode.trim())
      .filter(Boolean)
      .join("\n"),
    firstChange: answers.firstChange.trim(),
  };
}

/** The parts of a saved drill that were stored as one string, as lists again. */
export const missingOf = (drill: Pick<Drill, "missing">) =>
  drill.missing
    .split(",")
    .map((name) => name.trim())
    .filter(Boolean);
export const failureModesOf = (drill: Pick<Drill, "failureModes">) =>
  drill.failureModes
    .split("\n")
    .map((mode) => mode.trim())
    .filter(Boolean);

/** Something has been said about the design: enough for the drill to be worth saving. */
export const hasAnswers = (answers: DrillAnswers) =>
  answers.missing.length > 0 || answers.antiPatterns.length > 0 || answers.failureModes.some((mode) => mode.trim()) || Boolean(answers.firstChange.trim());

/* ------------------------------------------------------------------ */
/* The code review (critique, improvement A10)                          */
/* ------------------------------------------------------------------ */

/** "Spend one 30-minute session in week 10 reading your own RAG build as if a colleague wrote it and write five review comments." */
export const REVIEW_MINUTES = 30;
export const REVIEW_WEEK = 10;

type Review = Study["codeReview"];

/** The review's comment fields: always five, whatever was saved. */
export const reviewComments = (review: Pick<Review, "comments">) => Array.from({ length: REVIEW_COMMENTS }, (_, i) => review.comments[i] ?? "");

/** How many of the five comments have something written in them. */
export const commentsWritten = (review: Pick<Review, "comments">) => reviewComments(review).filter((comment) => comment.trim()).length;

/**
 * The review after one comment is typed. A review is done with five comments, so emptying one of a review that
 * was marked done reopens it.
 */
export function writeComment(review: Review, index: number, text: string): Review {
  const comments = reviewComments(review).map((old, i) => (i === index ? text : old));
  return { comments, doneAt: commentsWritten({ comments }) === REVIEW_COMMENTS ? review.doneAt : null };
}

/** Where the review stands, in a few words for the page's title block. */
export function reviewStanding(review: Review): string {
  if (review.doneAt !== null) return "Done";
  const written = commentsWritten(review);
  return written === 0 ? "Not yet" : `${written} of ${REVIEW_COMMENTS} comments`;
}
