import { Button } from "../../ui/index.ts";
import { ANSWER_SECONDS, formatClock, spokenTime } from "./timer.ts";
import { useCountdown } from "./useCountdown.ts";

/**
 * The two-minute countdown for answering an interview question out loud.
 * One timer serves the whole question list: start it, answer, reset it for the next question.
 */
export function AnswerTimer({ seconds = ANSWER_SECONDS }: { seconds?: number }) {
  const timer = useCountdown(seconds);
  const running = timer.status === "running";
  const idle = timer.status === "idle";

  return (
    <div className="group/timer flex flex-wrap items-center gap-x-2 gap-y-1" role="group" aria-label="Answer timer" data-status={timer.status}>
      {/* role="timer" is not read out every second; the status and alert below are the spoken updates. */}
      {/* Waiting, the clock is quiet. Running over is a review mark, so it is drawn in redline. */}
      <span
        className="min-w-[2.9em] font-mono text-xl font-bold leading-none tabular-nums text-ink-2 group-data-[status=done]/timer:text-redline group-data-[status=paused]/timer:text-ink group-data-[status=running]/timer:text-ink"
        role="timer"
        aria-label={`${spokenTime(timer.seconds)} left`}
      >
        {formatClock(timer.seconds)}
      </span>
      <Button size="sm" onClick={running ? timer.pause : timer.start}>
        {running ? "Pause timer" : timer.status === "paused" ? "Resume timer" : "Start timer"}
      </Button>
      {/* aria-disabled, not disabled: the button keeps keyboard focus after it resets the clock. */}
      <Button size="sm" variant="quiet" aria-disabled={idle} onClick={idle ? undefined : timer.reset}>
        Reset timer
      </Button>
      {/* Last in the row, so nothing the learner is about to press moves when it appears. */}
      {timer.status === "done" ? (
        <strong className="text-sm font-bold text-redline" role="alert">
          Time is up
        </strong>
      ) : null}
      <span className="visually-hidden" role="status">
        {running && timer.seconds === 30 ? "30 seconds left" : ""}
      </span>
    </div>
  );
}
