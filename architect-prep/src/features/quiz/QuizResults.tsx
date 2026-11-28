import { useEffect, useId, useRef } from "react";
import { askClaude, clearPinned } from "../../lib/chat.ts";
import { TutorName } from "../chat/TutorName.tsx";
import { Button, EmptyState, Meter, Sheet, Tag, cx, plainText, ui, type TitleBlockCell } from "../../ui/index.ts";
import { AnswerExplanation } from "./AnswerExplanation.tsx";
import { askAboutQuestion } from "./askAboutQuestion.ts";
import { OptionsReview } from "./QuestionOptions.tsx";
import {
  countWord,
  formatDuration,
  missesDraft,
  readResult,
  type QuestionResult,
  type QuizRun,
  type Score,
  type SessionEnd,
} from "./quizEngine.ts";
import { ScrollTable } from "./ScrollTable.tsx";
import { sectionName } from "./sectionNames.ts";
import { StalePinGuard } from "./StalePinGuard.tsx";

const ENDINGS: Record<SessionEnd, string> = {
  completed: "Every question answered",
  "ended-early": "Ended early",
  "time-up": "Time ran out",
};

// A block of the results, ruled off from what is above it.
const BLOCK = "grid min-w-0 gap-3 border-t border-line pt-6";
const QUIET = "max-w-[68ch] text-sm text-ink-2";
// One figure beside the score: its caption, then its value.
const FACT = "grid gap-0.5";
const FACT_VALUE = "text-xl font-bold text-ink tabular-nums";

/** One question looked back at: open if it was missed, closed if it was right. */
function ReviewItem({ result, number }: { result: QuestionResult; number: number }) {
  const { item, chosenIndex, correct } = result;
  const { question } = item;
  const unanswered = chosenIndex === null;
  return (
    <li className="border-b border-line">
      <details open={!correct} className="group/item">
        {/* The summary is a grid, so it loses the browser's own marker; the words Show and Hide stand in for it. */}
        <summary className="grid cursor-pointer list-none grid-cols-[minmax(0,1fr)_auto_auto] items-baseline gap-x-3 gap-y-1 rounded-lg py-3 [&::-webkit-details-marker]:hidden">
          <span className="text-sm font-bold text-ink tabular-nums">Question {number}</span>
          <Tag tone={correct ? "stamp" : "redline"}>{correct ? "Right" : unanswered ? "Not answered" : "Missed"}</Tag>
          <span className="min-w-10 text-right text-xs font-semibold text-brand underline underline-offset-[0.18em]" aria-hidden="true">
            <span className="group-open/item:hidden">Show</span>
            <span className="hidden group-open/item:inline">Hide</span>
          </span>
          <span className="col-span-full max-w-[68ch] text-sm leading-snug text-ink wrap-anywhere group-open/item:font-semibold">{plainText(question.stem)}</span>
        </summary>
        {/* Held to the width of the options, so the explanation under them ends where they do. */}
        <div className="grid max-w-[44rem] justify-items-start gap-4 pb-6 *:w-full">
          <p className="text-xs text-ink-2">
            {sectionName(question.sectionId).full}, {question.topic}
          </p>
          {unanswered ? <p className="text-sm font-semibold text-redline">You did not answer this question.</p> : null}
          <OptionsReview options={item.options} correctIndex={item.correctIndex} chosenIndex={chosenIndex} />
          <AnswerExplanation question={question} />
          <div>
            <Button size="sm" onClick={() => askAboutQuestion(item, chosenIndex, true)}>
              Ask <TutorName /> about this question
            </Button>
          </div>
        </div>
      </details>
    </li>
  );
}

/**
 * How a run went: the score, the time, a plain reading of it, the breakdown by section,
 * and every question with the learner's answer, the correct one and the source.
 */
export function QuizResults({
  run,
  score,
  ended,
  seconds,
  onRetryMissed,
  onNewQuiz,
}: {
  run: QuizRun;
  score: Score;
  ended: SessionEnd;
  seconds: number;
  onRetryMissed: () => void;
  onNewQuiz: () => void;
}) {
  const ids = useId();
  const title = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    window.scrollTo(0, 0);
    title.current?.focus({ preventScroll: true });
  }, []);

  const missed = score.total - score.correct;
  const titleNode = (
    <span ref={title} tabIndex={-1} className="rounded-lg">
      Quiz results
    </span>
  );
  const cells: TitleBlockCell[] = [
    { label: "Mode", value: run.mode === "exam" ? "Timed exam" : "Practice" },
    { label: "How it ended", value: ENDINGS[ended] },
    // What was practised can run long. Held to a width, it wraps inside its cell instead of widening the title block.
    { label: "Practised", value: <span className="inline-block max-w-64 wrap-anywhere">{run.scopeLabel}</span>, wide: true },
  ];

  /** The topics missed go to Claude on their own, without a question pinned by an earlier button. */
  const askAboutMisses = () => {
    clearPinned();
    askClaude({ draft: missesDraft(score, sectionName) });
  };

  if (score.total === 0) {
    return (
      <Sheet title={titleNode} titleBlock={cells}>
        <StalePinGuard questionId={null} revealed />
        <EmptyState
          title="Nothing to score"
          action={
            <Button variant="primary" onClick={onNewQuiz}>
              Start a new quiz
            </Button>
          }
        >
          <p>You ended the quiz before answering a question, so nothing was saved. Start a new quiz when you are ready.</p>
        </EmptyState>
      </Sheet>
    );
  }

  const note =
    ended === "time-up" && score.unanswered > 0
      ? `Time ran out with ${countWord(score.unanswered, "question")} unanswered. ${score.unanswered === 1 ? "It counts" : "They count"} as missed.`
      : ended === "ended-early" && score.leftOut > 0
        ? `You ended the quiz early. The ${countWord(score.leftOut, "question")} you had not answered ${score.leftOut === 1 ? "is" : "are"} left out of this score.`
        : null;

  return (
    <Sheet title={titleNode} lede={readResult(score.correct, score.total)} titleBlock={cells}>
      <StalePinGuard questionId={null} revealed />
      {/* A container named "quiz": the figures and the buttons below are laid out by this column's width. */}
      <div className="@container/quiz grid min-w-0 gap-8">
        {/* The lead block: the score and the figures that go with it. On the tinted band the meter's track is white, so that it shows. */}
        <div className={cx(ui.band, "grid max-w-[46rem] gap-4 p-5 [&_.meter]:bg-paper")}>
          <p className="grid gap-1">
            <span className="label">Score</span>
            <span className={cx(ui.figure, "text-5xl @max-[26rem]/quiz:text-4xl")}>
              {score.correct} of {score.total}
            </span>
          </p>
          <dl className="flex flex-wrap gap-x-8 gap-y-3">
            <div className={FACT}>
              <dt className="label">Share right</dt>
              <dd className={FACT_VALUE}>{score.percent}%</dd>
            </div>
            <div className={FACT}>
              <dt className="label">Time taken</dt>
              <dd className={FACT_VALUE}>{formatDuration(seconds)}</dd>
            </div>
            <div className={FACT}>
              <dt className="label">Missed</dt>
              <dd className={FACT_VALUE}>{missed}</dd>
            </div>
          </dl>
          <Meter value={score.correct} max={score.total} label={`${score.correct} of ${score.total} questions right`} />
          {/* What happened, when the quiz did not run to its end. A caution note, so it is ochre. */}
          {note ? <p className="max-w-[68ch] rounded-lg border border-ochre-line bg-ochre-tint px-3 py-2 text-sm leading-normal text-ink">{note}</p> : null}
        </div>

        {/* In a narrow column the buttons stack, and a long label wraps inside its button. */}
        <div className="flex flex-wrap gap-x-3 gap-y-2 @max-[26rem]/quiz:grid @max-[26rem]/quiz:[&_button]:py-2 @max-[26rem]/quiz:[&_button]:leading-tight @max-[26rem]/quiz:[&_button]:whitespace-normal">
          {missed > 0 ? (
            <Button variant="primary" onClick={onRetryMissed}>
              Retry the questions you missed
            </Button>
          ) : null}
          <Button variant={missed > 0 ? "secondary" : "primary"} onClick={onNewQuiz}>
            Start a new quiz
          </Button>
          {missed > 0 ? (
            <Button onClick={askAboutMisses}>
              Ask <TutorName /> about my misses
            </Button>
          ) : null}
        </div>

        <section className={BLOCK}>
          <h2 id={`${ids}-sections`} className="text-lg">
            By section
          </h2>
          <ScrollTable labelledBy={`${ids}-sections`}>
            <thead>
              <tr>
                <th scope="col">Section</th>
                <th scope="col" data-num>
                  Right
                </th>
                <th scope="col" data-num>
                  Asked
                </th>
                <th scope="col" data-num>
                  Share
                </th>
              </tr>
            </thead>
            <tbody>
              {score.sections.map((row) => (
                <tr key={row.sectionId}>
                  <th scope="row">{sectionName(row.sectionId).full}</th>
                  <td data-num>{row.correct}</td>
                  <td data-num>{row.total}</td>
                  <td data-num>{Math.round((row.correct / row.total) * 100)}%</td>
                </tr>
              ))}
            </tbody>
          </ScrollTable>
        </section>

        <section className={BLOCK}>
          <h2 className="text-lg">Every question</h2>
          <p className={QUIET}>
            {missed > 0
              ? "The ones you missed are open. Select a question to open or close it."
              : "All closed, because you got them all right. Select a question to open it."}
          </p>
          <ol className="border-t border-line" role="list">
            {score.results.map((result, i) => (
              <ReviewItem key={result.item.question.id} result={result} number={i + 1} />
            ))}
          </ol>
        </section>
      </div>
    </Sheet>
  );
}
