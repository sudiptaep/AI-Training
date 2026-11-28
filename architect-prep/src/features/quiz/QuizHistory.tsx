import { useEffect, useId, useRef, useState } from "react";
import { resetQuizProgress, type Progress } from "../../lib/progress.ts";
import { Button } from "../../ui/index.ts";
import { ConfirmInPlace } from "./ConfirmInPlace.tsx";
import { formatDuration } from "./quizEngine.ts";
import { ScrollTable } from "./ScrollTable.tsx";

const SHOWN = 6;
const whenFormat = new Intl.DateTimeFormat(undefined, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

// A block under the setup form, ruled off from what is above it.
const BLOCK = "grid min-w-0 justify-items-start gap-3 border-t border-line pt-6";
const QUIET = "max-w-[68ch] text-sm text-ink-2";

/** Only what "Reset quiz progress" clears. Practised interview questions are kept by the reset, so they do not count. */
function hasSavedProgress(progress: Progress): boolean {
  return Object.keys(progress.quiz).length > 0 || progress.sessions.length > 0;
}

/** Below the setup form: the sessions already taken, and the way to clear what this browser has saved. */
export function QuizHistory({ progress }: { progress: Progress }) {
  const headingId = useId();
  const [showAll, setShowAll] = useState(false);
  const [resetDone, setResetDone] = useState(false);
  const resetNote = useRef<HTMLParagraphElement>(null);

  // The button is gone once there is nothing left to reset, so focus moves to the line that says it worked.
  useEffect(() => {
    if (resetDone) resetNote.current?.focus();
  }, [resetDone]);

  const sessions = showAll ? progress.sessions : progress.sessions.slice(0, SHOWN);
  const saved = hasSavedProgress(progress);

  return (
    <>
      <section className={BLOCK}>
        <h2 id={headingId} className="text-lg">
          Recent sessions
        </h2>
        {progress.sessions.length === 0 ? (
          <p className={QUIET}>No sessions yet. Each quiz you finish is listed here with its score.</p>
        ) : (
          <>
            <ScrollTable labelledBy={headingId}>
              <thead>
                <tr>
                  <th scope="col">When</th>
                  <th scope="col">Practised</th>
                  <th scope="col" data-num>
                    Score
                  </th>
                  <th scope="col" data-num>
                    Time
                  </th>
                </tr>
              </thead>
              <tbody>
                {sessions.map((session, i) => (
                  <tr key={`${session.at}-${i}`}>
                    <th scope="row" className="whitespace-nowrap">
                      <time dateTime={new Date(session.at).toISOString()}>{whenFormat.format(session.at)}</time>
                    </th>
                    <td>{session.scope}</td>
                    <td data-num>
                      {session.correct} of {session.total}
                    </td>
                    <td data-num>{session.seconds !== undefined ? formatDuration(session.seconds) : "Not timed"}</td>
                  </tr>
                ))}
              </tbody>
            </ScrollTable>
            {progress.sessions.length > SHOWN ? (
              <Button size="sm" variant="quiet" onClick={() => setShowAll(!showAll)} aria-expanded={showAll}>
                {showAll ? `Show the last ${SHOWN} only` : `Show all ${progress.sessions.length} sessions`}
              </Button>
            ) : null}
          </>
        )}
      </section>

      <section className={BLOCK}>
        <h2 className="text-lg">Saved progress</h2>
        <p className={QUIET}>Your answers and sessions are kept in this browser only.</p>
        {saved ? (
          <ConfirmInPlace
            label="Reset quiz progress"
            question="Reset quiz progress?"
            detail="This clears every quiz answer and session saved in this browser. Interview questions you marked as practised stay as they are. It cannot be undone."
            cancelLabel="Keep my progress"
            onConfirm={() => {
              resetQuizProgress();
              setResetDone(true);
            }}
          />
        ) : resetDone ? (
          // The reset went through: an approval mark.
          <p ref={resetNote} tabIndex={-1} role="status" className="max-w-[68ch] rounded-lg border border-stamp-line bg-stamp-tint px-3 py-2 text-sm text-ink">
            Progress cleared. Every question counts as not seen again.
          </p>
        ) : (
          <p className={QUIET}>Nothing is saved yet, so there is nothing to reset.</p>
        )}
      </section>
    </>
  );
}
