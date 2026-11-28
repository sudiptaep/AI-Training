import { Check, CheckCheck, Eye, EyeOff, Mic, X } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { askClaude, useTutorName } from "../../lib/chat.ts";
import type { SectionId } from "../../lib/content.ts";
import { PASS_MARK, questionStatus, useStudy, type Attempt, type QuestionStatus } from "../../lib/study.ts";
import { Button, InlineText, cx, plainText } from "../../ui/index.ts";
import { AttemptDots, StatusChip } from "../practice/questions/parts.tsx";
import { ownPoints } from "../practice/questions/pointer.ts";
import { CorrectedMark } from "./CorrectedMark.tsx";
import { saveAttempt } from "../practice/questions/record.ts";
import { passCount } from "../practice/questions/scores.ts";
import { AnswerTimer } from "./AnswerTimer.tsx";
import { shorten } from "./text.ts";

type InterviewQuestion = { id: string; question: string; pointer: string };

const PRACTISE_DRAFT = "Ask me this question, wait for my answer, then grade it against the answer pointer.";
const PASS_PERCENT = PASS_MARK * 100;

// One step of the method: a small chip with its icon.
const STEP = "inline-flex items-center gap-1.5 rounded-full border border-line bg-mist py-1 pr-3 pl-2 text-xs font-semibold text-ink-2";
const STEP_ICON = "flex-none text-brand";
// The number of a question takes the colour of its latest mark: passed is stamp, missed is redline, untried is neutral.
const NUMBER: Record<QuestionStatus, string> = {
  passed: "border-stamp-line bg-stamp-tint text-stamp",
  missed: "border-redline-line bg-redline-tint text-redline",
  untried: "border-line bg-mist text-ink-2",
};
// A row of buttons under a question. Nothing in it is part of what the learner selects to ask about.
const BUTTON_ROW = "mt-3 flex flex-wrap items-center select-none print:hidden";
// Tabbing back up the list scrolls a control to the top of the page: keep it clear of the bar that rides along there.
const CLEAR_OF_BAR = "scroll-mt-28";
// The two marking buttons, in the colour of the mark they give. The "!" lets these win over the button's own colours.
const HIT = "border-stamp-line! text-stamp! hover:border-stamp! hover:bg-stamp-tint! hover:text-stamp!";
const MISS = "border-redline-line! text-redline! hover:border-redline! hover:bg-redline-tint! hover:text-redline!";
// Inline code inside the serif text.
const CODE = "[&_code]:rounded [&_code]:bg-brand-tint [&_code]:px-[0.35em] [&_code]:py-[0.1em] [&_code]:text-[0.84em]";

/**
 * The interview practice list. The handbook's method: answer each question out loud in under
 * two minutes, and only then look at the answer pointer. So pointers start hidden, a timer rides
 * along with the list, and each answer is marked against its pointer: passed only when every point was hit.
 * Every mark is an attempt on the scoreboard (critique, improvement A4).
 */
export function InterviewQuestions({ sectionId, items }: { sectionId: SectionId; items: InterviewQuestion[] }) {
  const study = useStudy();
  const passed = items.filter((item) => questionStatus(study, item.id) === "passed").length;
  const needed = passCount(items.length);
  const met = passed >= needed;

  return (
    <section className="mt-4 first:mt-0" aria-label="Interview practice">
      {/* The method as three steps, each with its icon: answer, show, mark. */}
      {/* Inside a div, so the only list that is a child of the section is the list of questions. */}
      <div className="print:hidden">
        <ol className="flex flex-wrap gap-2" aria-label="How to practise">
          <li className={STEP}>
            <Mic size={16} aria-hidden="true" className={STEP_ICON} />
            Answer out loud, two minutes
          </li>
          <li className={STEP}>
            <Eye size={16} aria-hidden="true" className={STEP_ICON} />
            Show the answer pointer
          </li>
          <li className={STEP}>
            <CheckCheck size={16} aria-hidden="true" className={STEP_ICON} />
            Mark yourself against it
          </li>
        </ol>
      </div>

      {/* Rides along under the top bar while the list scrolls, so the timer and the tally stay in reach. */}
      <div className="sticky top-13 z-5 mt-3 flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-y border-line bg-paper py-2 select-none print:static">
        <AnswerTimer />
        <div className="grid min-w-40 flex-[0_1_15rem] grid-cols-[auto_auto] items-baseline gap-x-3 gap-y-1">
          <p className="text-sm font-semibold tabular-nums text-ink" role="status">
            {passed} of {items.length} passed
          </p>
          {/* Passed so far, with a line at the pass mark. The sentences beside it already say it, so the bar is for the eye only. */}
          <span className="relative col-span-full row-start-2 block h-1.5 rounded-full bg-line-2" data-met={met ? "true" : "false"} aria-hidden="true">
            <span className={cx("block h-full rounded-full transition-[width] duration-300", met ? "bg-stamp" : "bg-brand")} style={{ width: `${items.length > 0 ? (passed / items.length) * 100 : 0}%` }} />
            <span className="absolute -inset-y-1 w-0.5 bg-ink" style={{ left: `${PASS_PERCENT}%` }} />
          </span>
          <p className="justify-self-end text-xs tabular-nums text-ink-2">
            Pass mark {needed} of {items.length}
            {met ? ": reached" : ""}
          </p>
        </div>
      </div>

      <ol role="list">
        {items.map((item, index) => (
          <QuestionRow
            key={item.id}
            sectionId={sectionId}
            item={item}
            number={index + 1}
            status={questionStatus(study, item.id)}
            attempts={study.attempts[item.id] ?? []}
            ownPointer={ownPoints(study.customPointers?.[item.id])}
          />
        ))}
      </ol>
    </section>
  );
}

function QuestionRow({
  sectionId,
  item,
  number,
  status,
  attempts,
  ownPointer,
}: {
  sectionId: SectionId;
  item: InterviewQuestion;
  number: number;
  status: QuestionStatus;
  attempts: Attempt[];
  /** The learner's own points for a question the handbook gives no pointer for. */
  ownPointer: string[];
}) {
  const [shown, setShown] = useState(false);
  /** The mark given since the pointer was last shown: the buttons give way to it, so one answer is saved once. */
  const [marked, setMarked] = useState<boolean | null>(null);
  const questionId = useId();
  const pointerId = useId();
  const tutor = useTutorName();
  const again = useRef<HTMLButtonElement>(null);
  const hit = useRef<HTMLButtonElement>(null);
  /** Set by a press that takes its own button off the page, so focus follows to what replaced it. */
  const follow = useRef(false);

  const fromHandbook = Boolean(item.pointer);
  const hasPointer = fromHandbook || ownPointer.length > 0;
  const name = fromHandbook ? "answer pointer" : "your pointer";

  const toggle = () => {
    if (!shown) setMarked(null);
    setShown(!shown);
  };
  const mark = (passed: boolean) => {
    saveAttempt(item.id, passed);
    follow.current = true;
    setMarked(passed);
  };
  const another = () => {
    follow.current = true;
    setMarked(null);
  };

  // The pressed button has just left the page. Focus goes to its replacement, not to the top of the document:
  // after a mark, "Mark another answer"; after that, the first of the two marking buttons.
  useEffect(() => {
    if (!follow.current) return;
    follow.current = false;
    (marked === null ? hit.current : again.current)?.focus({ preventScroll: true });
  }, [marked]);

  const marking =
    marked === null ? (
      <div className={cx(BUTTON_ROW, "gap-2")} role="group" aria-label="Mark your answer">
        <Button ref={hit} size="sm" className={cx(HIT, CLEAR_OF_BAR)} aria-describedby={questionId} onClick={() => mark(true)}>
          <Check size={15} strokeWidth={2.6} aria-hidden="true" />I hit every point
        </Button>
        <Button size="sm" className={cx(MISS, CLEAR_OF_BAR)} aria-describedby={questionId} onClick={() => mark(false)}>
          <X size={15} strokeWidth={2.6} aria-hidden="true" />I missed something
        </Button>
      </div>
    ) : (
      <p className={cx(BUTTON_ROW, "gap-x-2 gap-y-1.5 text-sm font-semibold", marked ? "text-stamp" : "text-redline")} data-passed={marked ? "true" : "false"}>
        {marked ? <Check size={15} strokeWidth={2.6} aria-hidden="true" /> : <X size={15} strokeWidth={2.6} aria-hidden="true" />}
        Saved as {marked ? "passed" : "missed"}
        <Button ref={again} size="sm" variant="quiet" aria-describedby={questionId} onClick={another}>
          Mark another answer
        </Button>
      </p>
    );

  return (
    <li className="grid grid-cols-[1.75rem_minmax(0,1fr)] gap-x-3 border-b border-line-2 py-4" data-status={status}>
      {/* The list itself tells screen readers the position, so the printed number is for the eye. */}
      <span className={cx("grid size-7 place-items-center rounded-full border text-xs font-bold tabular-nums select-none", NUMBER[status])} aria-hidden="true">
        {number}
      </span>
      <div className="min-w-0">
        <p id={questionId} className={cx("read leading-normal font-semibold text-ink wrap-anywhere", CODE)}>
          <InlineText text={item.question} />
        </p>

        {/* Where the question stands: its latest mark, and every attempt as a dot. */}
        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-2 select-none">
          <StatusChip status={status} />
          <AttemptDots attempts={attempts} />
        </div>

        <div className={cx(BUTTON_ROW, "gap-x-3 gap-y-2")}>
          {hasPointer ? (
            <Button size="sm" className={CLEAR_OF_BAR} aria-expanded={shown} aria-controls={pointerId} aria-describedby={questionId} onClick={toggle}>
              {shown ? <EyeOff size={15} aria-hidden="true" /> : <Eye size={15} aria-hidden="true" />}
              {shown ? `Hide ${name}` : `Show ${name}`}
            </Button>
          ) : null}
          <Button
            size="sm"
            variant="quiet"
            className={CLEAR_OF_BAR}
            aria-describedby={questionId}
            onClick={() =>
              askClaude({
                context: { kind: "interview-question", sectionId, questionId: item.id },
                label: shorten(plainText(item.question)),
                draft: PRACTISE_DRAFT,
              })
            }
          >
            {tutor === "Claude" ? "Practise with Claude" : "Ask the handbook"}
          </Button>
        </div>

        {hasPointer ? (
          // The answer pointer is the approved answer, so its guide line is stamp green. It eases in when it is shown.
          // "answer-pointer" is a plain name with no styles, for a print rule to find a closed pointer by.
          <div
            id={pointerId}
            className="answer-pointer mt-3 border-l-[3px] border-stamp py-1 pl-4 transition-[opacity,translate] duration-150 ease-out starting:-translate-y-1 starting:opacity-0"
            hidden={!shown}
          >
            <p className="label">{fromHandbook ? "Answer pointer" : "Your pointer"}</p>
            {fromHandbook ? (
              <p className={cx("read mt-0.5 text-ink italic wrap-anywhere [&_strong]:font-bold", CODE)}>
                <InlineText text={item.pointer} />
                <CorrectedMark text={item.pointer} />
              </p>
            ) : (
              <ul className="read mt-0.5 list-disc pl-5 text-ink wrap-anywhere">
                {ownPointer.map((point, i) => (
                  <li key={i}>{point}</li>
                ))}
              </ul>
            )}
            {/* Only while the pointer is open, so a mark is always given against it. */}
            {shown ? marking : null}
          </div>
        ) : (
          // A question the handbook gives no pointer for: the standard to mark against, in one line.
          <div className="mt-3 border-l-[3px] border-brand-line py-1 pl-4">
            <p className="max-w-[68ch] text-sm text-ink-2">
              No pointer in the handbook. Mark a two-minute STAR answer with a number, or <Link to="/practice/scoreboard">write your own pointer</Link>.
            </p>
            {marking}
          </div>
        )}
        {/* Always on the page, so a screen reader hears each mark: the tally above does not change for a miss. */}
        <p className="visually-hidden" role="status">
          {marked === null ? "" : `Question ${number} saved as ${marked ? "passed" : "missed"}.`}
        </p>
      </div>
    </li>
  );
}
