import { useState } from "react";
import { useLocation } from "react-router-dom";
import { questions } from "../../lib/content.ts";
import { recordAnswer, recordSession } from "../../lib/progress.ts";
import { buildSession, missedQuestions, scopeFromSearch, scoreSession, type QuizRun, type Score, type SessionEnd } from "./quizEngine.ts";
import { QuizResults } from "./QuizResults.tsx";
import { QuizSession, type SessionOutcome } from "./QuizSession.tsx";
import { QuizSetup, type QuizRequest, type SetupChoices } from "./QuizSetup.tsx";

type Stage =
  | { name: "setup"; returning: boolean }
  | { name: "session"; run: QuizRun }
  | { name: "results"; run: QuizRun; score: Score; ended: SessionEnd; seconds: number };

/** A fresh seed for each run. The engine itself never reads the clock or Math.random. */
const newSeed = () => (Date.now() ^ Math.floor(Math.random() * 0x1_0000_0000)) >>> 0;

/**
 * The practice quiz at /quiz. The address can preselect the setup form:
 * /quiz?sections=module-04,module-05, /quiz?mode=missed, /quiz?mode=unseen.
 */
export function QuizPage() {
  const { search } = useLocation();
  // A different selection in the address starts the page over with that selection.
  return <Quiz key={search} search={search} />;
}

/**
 * Three stages held in state: setup, session, results. Leaving the page unmounts this component,
 * which is all it takes to abandon a session.
 */
function Quiz({ search }: { search: string }) {
  const [stage, setStage] = useState<Stage>({ name: "setup", returning: false });
  /** Spoken by screen readers: "Correct", "One minute left", "Time is up". The region outlives each stage. */
  const [announcement, setAnnouncement] = useState("");
  /**
   * What the setup form last started a quiz with, so "Start a new quiz" brings the form back as it was left.
   * Only the form sets this: a retry of missed questions leaves it alone.
   */
  const [choices, setChoices] = useState<SetupChoices>();

  const start = (request: QuizRequest) => {
    const items = buildSession(request.pool, request.count, newSeed());
    if (items.length === 0) return;
    setAnnouncement("");
    setStage({ name: "session", run: { items, mode: request.mode, scopeLabel: request.scopeLabel } });
  };

  /** Runs once per session (the session guarantees it), from a click, a key press or the exam clock. */
  const finish = (run: QuizRun, outcome: SessionOutcome) => {
    // Out of time, unanswered questions count as missed. Ended by choice, they are left out.
    const score = scoreSession(run.items, outcome.answers, { countUnanswered: outcome.ended === "time-up" });
    if (run.mode === "exam") {
      // Practice answers were saved as each was checked; exam answers are saved now.
      for (const result of score.results) {
        if (result.chosenIndex !== null) recordAnswer(result.item.question.id, result.correct);
      }
    }
    if (score.total > 0) {
      recordSession({
        scope: run.scopeLabel,
        total: score.total,
        correct: score.correct,
        ...(run.mode === "exam" ? { seconds: outcome.seconds } : {}),
      });
    }
    setAnnouncement(
      score.total === 0
        ? "Quiz ended. Nothing to score."
        : `${outcome.ended === "time-up" ? "Time is up. " : ""}Results: ${score.correct} of ${score.total} right.`,
    );
    setStage({ name: "results", run, score, ended: outcome.ended, seconds: outcome.seconds });
  };

  return (
    <>
      {stage.name === "setup" ? (
        <QuizSetup
          bank={questions}
          initialScope={scopeFromSearch(search)}
          initial={choices}
          focusTitle={stage.returning}
          onStart={(request, made) => {
            setChoices(made);
            start(request);
          }}
        />
      ) : stage.name === "session" ? (
        <QuizSession run={stage.run} announce={setAnnouncement} onFinish={(outcome) => finish(stage.run, outcome)} />
      ) : (
        <QuizResults
          run={stage.run}
          score={stage.score}
          ended={stage.ended}
          seconds={stage.seconds}
          onRetryMissed={() => {
            const pool = missedQuestions(stage.score);
            start({ pool, count: pool.length, mode: stage.run.mode, scopeLabel: "Questions missed in the last quiz" });
          }}
          onNewQuiz={() => {
            setAnnouncement("");
            setStage({ name: "setup", returning: true });
          }}
        />
      )}
      <p className="visually-hidden" role="status" aria-live="polite">
        {announcement}
      </p>
    </>
  );
}
