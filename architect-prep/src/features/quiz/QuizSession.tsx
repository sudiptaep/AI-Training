import { CircleCheck, CircleX } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { useScreenContext } from "../../lib/chat.ts";
import { TutorName } from "../chat/TutorName.tsx";
import { getSection, sectionLabel } from "../../lib/content.ts";
import { recordAnswer } from "../../lib/progress.ts";
import { Button, Meter, Sheet, TONE, Tag, cx, type TitleBlockCell } from "../../ui/index.ts";
import { AnswerExplanation } from "./AnswerExplanation.tsx";
import { askAboutQuestion } from "./askAboutQuestion.ts";
import { ConfirmInPlace } from "./ConfirmInPlace.tsx";
import { QuestionOptions } from "./QuestionOptions.tsx";
import {
  DIFFICULTY_NAMES,
  countWord,
  examSeconds,
  formatClock,
  formatDuration,
  type Answers,
  type QuizRun,
  type SessionEnd,
} from "./quizEngine.ts";
import { questionContextLabel } from "./sectionNames.ts";
import { StalePinGuard } from "./StalePinGuard.tsx";
import { useCountdown } from "./useCountdown.ts";

export type SessionOutcome = { answers: Answers; ended: SessionEnd; seconds: number };

/** Places where a key press is the learner typing, not answering: text fields and the Ask Claude panel. */
const TYPING = "input:not([type='radio']), textarea, select, [contenteditable]:not([contenteditable='false']), #ask-claude";
/** Things that already do something of their own when Enter is pressed on them. An option is not one: Enter there answers. */
const ACTS_ON_ENTER = "a[href], button, input:not([type='radio']), textarea, select, summary, [role='button']";
/** The quiz's top edge is closer to the top of the window than this when it has slid under the top bar. */
const SCROLLED_PAST_PX = 60;
/** A second press this soon after the answer appears is a double press, not a wish to skip the explanation. */
const DOUBLE_PRESS_MS = 400;

/**
 * One run of the quiz, a question at a time.
 * Practice: choose, check, read the explanation, move on. Each answer is saved when it is checked.
 * Timed exam: choose and move on against a countdown; nothing is shown or saved until the exam ends.
 * The run must have at least one question.
 */
export function QuizSession({
  run,
  announce,
  onFinish,
}: {
  run: QuizRun;
  /** Says something through the page's live region. */
  announce: (message: string) => void;
  /** Called once, when the last question is done, the learner ends the quiz, or the time runs out. */
  onFinish: (outcome: SessionOutcome) => void;
}) {
  const exam = run.mode === "exam";
  const total = run.items.length;
  const limit = exam ? examSeconds(total) : null;

  const [startedAt] = useState(() => Date.now());
  const [index, setIndex] = useState(0);
  /** The option picked on the current question. */
  const [choice, setChoice] = useState<number | null>(null);
  const [revealed, setRevealed] = useState(false);
  /** Answers that count: checked ones in practice, passed ones in an exam. */
  const [answers, setAnswers] = useState<Record<string, number>>({});

  const finished = useRef(false);
  const saved = useRef(new Set<string>());
  const revealedAt = useRef(0);
  const root = useRef<HTMLDivElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const verdict = useRef<HTMLHeadingElement>(null);

  const item = run.items[index]!;
  const question = item.question;
  const section = getSection(question.sectionId);
  const isLast = index >= total - 1;
  const done = Object.keys(answers).length;
  const rightSoFar = run.items.filter((entry) => answers[entry.question.id] === entry.correctIndex).length;
  const wasCorrect = revealed && choice === item.correctIndex;

  useScreenContext({ kind: "quiz-question", questionId: question.id, revealed }, questionContextLabel(question));

  /** In an exam, the option picked on the question still on screen counts as its answer. */
  const withCurrentChoice = (): Record<string, number> => (exam && choice !== null ? { ...answers, [question.id]: choice } : answers);

  const finish = (ended: SessionEnd, finalAnswers: Record<string, number>) => {
    if (finished.current) return;
    finished.current = true;
    const elapsed = Math.max(0, Math.round((Date.now() - startedAt) / 1000));
    onFinish({ answers: finalAnswers, ended, seconds: limit === null ? elapsed : Math.min(elapsed, limit) });
  };

  const remaining = useCountdown(startedAt, limit, () => finish("time-up", withCurrentChoice()));
  const lastMinute = remaining !== null && remaining <= 60;
  const announceLastMinute = lastMinute && limit !== null && limit > 60;
  useEffect(() => {
    if (announceLastMinute) announce("One minute left");
  }, [announceLastMinute, announce]);

  const check = () => {
    if (exam || revealed || choice === null) return;
    const correct = choice === item.correctIndex;
    if (!saved.current.has(question.id)) {
      saved.current.add(question.id);
      recordAnswer(question.id, correct);
    }
    revealedAt.current = Date.now();
    setAnswers((current) => ({ ...current, [question.id]: choice }));
    setRevealed(true);
    announce(correct ? "Correct" : "Not quite");
  };

  const next = () => {
    if (!exam && Date.now() - revealedAt.current < DOUBLE_PRESS_MS) return;
    const counted = withCurrentChoice();
    if (isLast) {
      finish("completed", counted);
      return;
    }
    setAnswers(counted);
    setIndex(index + 1);
    setChoice(null);
    setRevealed(false);
    if (!exam) announce("");
  };

  /** What the main button and the Enter key do at this point. */
  const act = () => {
    if (exam) {
      if (choice !== null) next();
    } else if (revealed) next();
    else check();
  };

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    act();
  };

  // An answer shown: focus goes to the result. A new question: its top comes into view and focus goes to its heading.
  useEffect(() => {
    if (revealed) {
      verdict.current?.focus();
      return;
    }
    const here = root.current;
    if (index === 0) window.scrollTo(0, 0);
    else if (here && here.getBoundingClientRect().top < SCROLLED_PAST_PX) here.scrollIntoView?.({ block: "start" });
    heading.current?.focus({ preventScroll: true });
  }, [index, revealed]);

  // Keys 1-4 choose an option; Enter does what the main button does.
  const onKey = useRef<(event: KeyboardEvent) => void>(() => {});
  useEffect(() => {
    onKey.current = (event) => {
      if (event.defaultPrevented || event.repeat || event.isComposing || event.altKey || event.ctrlKey || event.metaKey) return;
      const target = event.target instanceof Element ? event.target : null;
      const here = root.current;
      if (!target || !here) return;
      // Only when focus is inside the quiz or on nothing in particular: never from the contents list or the Ask Claude panel.
      if (!here.contains(target) && !target.contains(here)) return;
      if (target.closest(TYPING)) return;

      if (/^[1-9]$/.test(event.key)) {
        const option = Number(event.key) - 1;
        if (revealed || option >= item.options.length) return;
        event.preventDefault();
        setChoice(option);
        here.querySelector<HTMLInputElement>(`[data-option="${option}"] input`)?.focus();
        return;
      }
      if (event.key === "Enter" && !target.closest(ACTS_ON_ENTER)) {
        event.preventDefault();
        act();
      }
    };
  });
  useEffect(() => {
    const listener = (event: KeyboardEvent) => onKey.current(event);
    window.addEventListener("keydown", listener);
    return () => window.removeEventListener("keydown", listener);
  }, []);

  const cells: TitleBlockCell[] = [
    { label: "Mode", value: exam ? "Timed exam" : "Practice" },
    exam ? { label: "Answered", value: `${done} of ${total}` } : { label: "Right so far", value: `${rightSoFar} of ${done}` },
    // What is being practised can run long. Held to a width, it wraps inside its cell instead of widening the title block.
    { label: "Practising", value: <span className="inline-block max-w-64 wrap-anywhere">{run.scopeLabel}</span>, wide: true },
  ];
  const verdictLook = TONE[wasCorrect ? "stamp" : "redline"];
  const VerdictIcon = wasCorrect ? CircleCheck : CircleX;

  const moveOn = isLast ? "See results" : "Next question";
  const keysHint = exam
    ? `Press 1 to ${item.options.length} to choose an option, then Enter to move on.`
    : revealed
      ? isLast
        ? "Press Enter to see your results."
        : "Press Enter for the next question."
      : `Press 1 to ${item.options.length} to choose an option, then Enter to check your answer.`;

  const countedIfEnded = Object.keys(withCurrentChoice()).length;
  const endDetail =
    countedIfEnded === 0
      ? "You have not answered a question yet, so there will be nothing to score."
      : `You will see results for the ${countWord(countedIfEnded, "question")} you have ${exam ? "answered" : "checked"}. The rest are left out of the score.`;

  return (
    <Sheet title="Practice quiz" titleBlock={cells}>
      <StalePinGuard questionId={question.id} revealed={revealed} />
      {/* A container named "quiz": the question is set larger where this column is wide enough. */}
      <div className="@container/quiz grid min-w-0 gap-6" ref={root}>
        {/* In a timed exam the clock stays in view under the top bar while the question scrolls. */}
        <header className={cx("grid gap-2 bg-paper", exam && "sticky top-13 z-5 -my-3 py-3")}>
          <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
            <h2 className="rounded-lg text-xl tabular-nums" tabIndex={-1} ref={heading}>
              Question {index + 1} of {total}
            </h2>
            {remaining !== null ? (
              <p className={cx("flex items-baseline gap-2", lastMinute ? "text-redline" : "text-ink")} role="timer">
                <span className={cx("text-xs font-semibold", lastMinute ? "text-redline" : "text-ink-2")}>{lastMinute ? "Last minute" : "Time left"}</span>{" "}
                <span className="font-mono text-xl font-bold tabular-nums" aria-hidden="true">
                  {formatClock(remaining)}
                </span>
                <span className="visually-hidden">{formatDuration(remaining)}</span>
              </p>
            ) : (
              <p className="text-sm text-ink-2 tabular-nums">{done > 0 ? `${rightSoFar} of ${done} right so far` : "No answers checked yet"}</p>
            )}
          </div>
          <Meter value={done} max={total} label={`${done} of ${total} questions answered`} />
        </header>

        {/* A long section name wraps inside its tag instead of pushing the sheet wider than a phone. */}
        <ul className="flex flex-wrap gap-2 [&_.tag]:rounded-xl [&_.tag]:whitespace-normal" role="list" aria-label="About this question">
          <li className="max-w-full min-w-0">
            <span className="visually-hidden">Section: </span>
            <Tag tone="guide">{section ? sectionLabel(section) : question.sectionId}</Tag>
          </li>
          <li className="max-w-full min-w-0">
            <span className="visually-hidden">Topic: </span>
            <Tag>{question.topic}</Tag>
          </li>
          <li className="max-w-full min-w-0">
            <span className="visually-hidden">Difficulty: </span>
            <Tag>{DIFFICULTY_NAMES[question.difficulty]}</Tag>
          </li>
        </ul>

        <form className="grid min-w-0 gap-6" onSubmit={onSubmit}>
          <QuestionOptions
            key={question.id}
            stem={question.stem}
            options={item.options}
            chosen={choice}
            onChoose={(option) => {
              if (!revealed) setChoice(option);
            }}
            revealedKey={revealed ? item.correctIndex : null}
          />

          {revealed ? (
            // The result settles into place when it appears: it starts a little lower and clear, and the transition does the rest.
            <div
              className={cx(
                "grid max-w-[44rem] gap-3 rounded-xl border bg-paper p-4 transition-[opacity,translate] duration-200 ease-out starting:translate-y-1.5 starting:opacity-0",
                verdictLook.line,
              )}
            >
              <div className="flex items-center gap-2.5">
                <span className={cx("grid size-8 flex-none place-items-center rounded-full", verdictLook.tint, verdictLook.text)} aria-hidden="true">
                  <VerdictIcon size={18} />
                </span>
                <h3 className={cx("rounded-lg text-2xl tracking-tight", verdictLook.text)} tabIndex={-1} ref={verdict}>
                  {wasCorrect ? "Correct" : "Not quite"}
                </h3>
              </div>
              <AnswerExplanation question={question} />
            </div>
          ) : null}

          <div className="flex flex-wrap gap-x-3 gap-y-2">
            <Button variant="primary" type="submit" disabled={!revealed && choice === null}>
              {exam || revealed ? moveOn : "Check answer"}
            </Button>
            <Button onClick={() => askAboutQuestion(item, choice, revealed)}>
              Ask <TutorName /> {revealed ? "about this question" : "for a hint"}
            </Button>
          </div>
          {/* Keyboard shortcuts are worth saying only where a keyboard is likely. */}
          <p className="-mt-3 hidden text-xs text-ink-2 pointer-fine:block">{keysHint}</p>
        </form>

        <footer className="border-t border-line pt-4">
          <ConfirmInPlace
            label="End quiz"
            question={exam ? "End the exam now?" : "End the quiz now?"}
            detail={endDetail}
            cancelLabel="Keep going"
            onConfirm={() => finish("ended-early", withCurrentChoice())}
          />
        </footer>
      </div>
    </Sheet>
  );
}
