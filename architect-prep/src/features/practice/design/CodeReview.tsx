import { AlarmClock, Check, FileSearch, Pause, Play, RotateCcw, Undo2 } from "lucide-react";
import { useEffect } from "react";
import { REVIEW_COMMENTS, currentWeek, setCodeReview, type Study } from "../../../lib/study.ts";
import { useCountdown } from "../../../lib/useCountdown.ts";
import { Button, Panel, Tag, TimeDial, cx } from "../../../ui/index.ts";
import { REVIEW_MINUTES, REVIEW_WEEK, commentsWritten, reviewComments, writeComment } from "./drill.ts";
import { dayLabel, shared } from "./parts.tsx";

/** The panel's place on the page: the plan links to /practice/critique-drill#code-review. */
export const REVIEW_ID = "code-review";

/**
 * The one code review the critique asks for (improvement A10): 30 minutes in week 10 reading your own RAG build
 * as if a colleague wrote it, and five review comments. The comments are saved as they are typed; the clock is
 * only for the sitting. The review is done when the learner says so, which needs all five written.
 */
export function CodeReview({ study, onAnnounce }: { study: Pick<Study, "codeReview" | "startDate">; onAnnounce: (message: string) => void }) {
  const review = study.codeReview;
  const comments = reviewComments(review);
  const written = commentsWritten(review);
  const done = review.doneAt !== null;
  const ready = written === REVIEW_COMMENTS;
  const total = REVIEW_MINUTES * 60;
  const clock = useCountdown(total);
  const running = clock.status === "running";
  const idle = clock.status === "idle";
  const over = clock.status === "done";
  const thisWeek = currentWeek(study) === REVIEW_WEEK;

  useEffect(() => {
    if (over) onAnnounce(`The ${REVIEW_MINUTES} minutes are up.`);
  }, [over, onAnnounce]);

  const write = (index: number, text: string) => {
    const next = writeComment(review, index, text);
    setCodeReview(next);
    if (done && next.doneAt === null) onAnnounce("Code review reopened: a comment is empty.");
  };
  const toggleDone = () => {
    if (done) {
      setCodeReview({ doneAt: null });
      onAnnounce("Code review reopened.");
    } else if (ready) {
      // The sitting is over when the review is: the clock stops where it is.
      clock.pause();
      setCodeReview({ doneAt: Date.now() });
      onAnnounce("Code review marked done.");
    }
  };

  return (
    // The wrapper is what the #code-review link lands on: it takes the scroll and, for a moment, the focus.
    // It shows no ring, because it is not a control; the page's own scroll padding keeps it clear of the top bar.
    <div id={REVIEW_ID} tabIndex={-1} className="outline-none">
      <Panel
        title="Code review of your own build"
        icon={FileSearch}
        headingLevel={2}
        tone={done ? "stamp" : undefined}
        action={
          <Tag tone={done ? "stamp" : written > 0 ? "guide" : "neutral"}>
            {done ? (
              <>
                <Check size={16} aria-hidden="true" /> Done {dayLabel(review.doneAt!)}
              </>
            ) : (
              `${written} of ${REVIEW_COMMENTS} written`
            )}
          </Tag>
        }
      >
        {/* The dial beside the five comments; in a narrow sheet, above them. */}
        <div className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-x-8 gap-y-4 @max-[40rem]/sheet:grid-cols-1">
          <div className="grid justify-items-center gap-3">
            <TimeDial seconds={clock.seconds} total={total} label="Time left in the review" size={132} />
            {over ? (
              <p className="inline-flex items-center gap-1.5 text-sm font-bold text-redline">
                <AlarmClock size={16} aria-hidden="true" /> Time is up
              </p>
            ) : null}
            <div className="flex flex-wrap justify-center gap-2">
              {/* One button that changes its job, so keyboard focus stays on it from start to pause. */}
              <Button variant="primary" size="sm" onClick={running ? clock.pause : clock.start}>
                {running ? <Pause size={16} aria-hidden="true" /> : <Play size={16} aria-hidden="true" />}
                {running ? "Pause" : clock.status === "paused" ? "Resume" : over ? "Start again" : `Start the ${REVIEW_MINUTES} minutes`}
              </Button>
              {/* Not "disabled": a button that disables itself while focused strands a keyboard user. */}
              <Button variant="quiet" size="sm" aria-disabled={idle} onClick={idle ? undefined : clock.reset}>
                <RotateCcw size={16} aria-hidden="true" /> Reset
              </Button>
            </div>
          </div>

          <div className="grid min-w-0 gap-3">
            <p className="flex flex-wrap items-center gap-2 leading-snug text-ink">
              <Tag tone={thisWeek ? "guide" : "neutral"}>{thisWeek ? `This week: week ${REVIEW_WEEK}` : `Week ${REVIEW_WEEK}`}</Tag>
              <span>Read your RAG build as if a colleague wrote it.</span>
            </p>
            <fieldset className={shared.lines}>
              <legend className={shared.linesLegend}>Five review comments</legend>
              {comments.map((comment, i) => (
                <div key={i} className={cx(shared.line, "items-start")}>
                  {/* The number fills in when its comment is written: the five squares are the count. */}
                  <span
                    className={cx(shared.lineNumber, "mt-1.5 transition-colors data-[filled=yes]:border-stamp data-[filled=yes]:bg-stamp data-[filled=yes]:text-white")}
                    data-filled={comment.trim() ? "yes" : "no"}
                    aria-hidden="true"
                  >
                    {i + 1}
                  </span>
                  <textarea className={shared.field} rows={2} maxLength={600} value={comment} aria-label={`Review comment ${i + 1}`} onChange={(event) => write(i, event.target.value)} />
                </div>
              ))}
            </fieldset>
          </div>
        </div>

        <div className={shared.go}>
          {/* The same button marks the review done and reopens it, so focus stays on it. It cannot have focus while it is disabled: only typing changes that. */}
          <Button variant={done ? "secondary" : "primary"} onClick={toggleDone} disabled={!done && !ready}>
            {done ? <Undo2 size={16} aria-hidden="true" /> : <Check size={16} aria-hidden="true" />}
            {done ? "Reopen the review" : "Mark the review done"}
          </Button>
          {done || ready ? null : <p className={shared.goNote}>Write all five to mark it done.</p>}
        </div>
      </Panel>
    </div>
  );
}
