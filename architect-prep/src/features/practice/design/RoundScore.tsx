import { AlarmClock, BookOpen, ChevronDown, ClipboardCheck, Hourglass, MessageSquare, Save, Stamp, User, Users } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { RadioGroup } from "radix-ui";
import { useEffect, useId, useRef, useState } from "react";
import { askClaude, useTutorName } from "../../../lib/chat.ts";
import { DESIGN_MAX, DESIGN_PASS, DESIGN_STEPS, recordDesignRound } from "../../../lib/study.ts";
import { formatClock } from "../../../lib/timer.ts";
import { Button, Panel, Ring, Tag, cx, ui } from "../../../ui/index.ts";
import { cases } from "./handbook.ts";
import { ConfirmDialog, Flow, Points, Segmented, shared } from "./parts.tsx";
import {
  NUMBER_STEP,
  REQUIREMENTS_STEP,
  SCORE_LABEL,
  pickScore,
  requirementsVerdict,
  scoreForNumber,
  scoredTotal,
  suggestScores,
  tracked,
  unscored,
  usedMinutes,
  type NumberAnswer,
  type RoundPlan,
  type Run,
  type Score,
  type ScoreDraft,
  type Scores,
} from "./round.ts";
import { SCORE_CELL, SCORE_LOOK } from "./RoundRecord.tsx";
import { Scale } from "./RoundTimeline.tsx";

const SCORES: Score[] = [0, 1, 2];

/*
 * One of the three scores of a step, as a square button. A score the step cannot have (step 7 without a number
 * cannot take 2) is dashed and struck through, so it is not colour alone. A contrast theme removes fills, so there
 * the chosen score is outlined as well.
 */
const SCORE_OPTION =
  "relative size-10 rounded-lg border-[1.5px] border-line bg-paper text-base font-bold tabular-nums text-ink enabled:data-[state=unchecked]:hover:border-brand-line enabled:data-[state=unchecked]:hover:bg-brand-tint data-[state=checked]:text-white disabled:border-dashed disabled:bg-mist disabled:text-ink-3 disabled:line-through forced-colors:data-[state=checked]:outline-3 forced-colors:data-[state=checked]:-outline-offset-3 forced-colors:data-[state=checked]:outline-[color:Highlight]";
// The colour a chosen score takes: its edge, and the mark that slides under its digit.
const SCORE_EDGE: Record<Score, string> = { 0: "data-[state=checked]:border-redline", 1: "data-[state=checked]:border-ochre", 2: "data-[state=checked]:border-stamp" };
const SCORE_MARK: Record<Score, string> = { 0: "bg-redline", 1: "bg-ochre", 2: "bg-stamp" };
// A small line under a step's standard: what its time suggests, when it ended.
const HINT = "text-xs text-ink-2";
// A heading in the handbook's key: the name of one of its lines.
const KEY_TERM = cx(ui.label, "mt-2 first:mt-0");
// The mark on a finished score sheet: an approval stamp, or a redline.
const VERDICT = {
  pass: "border-stamp bg-stamp-tint text-stamp outline outline-offset-2 outline-stamp",
  below: "border-dashed border-redline bg-redline-tint text-redline",
} as const;

/** 0, 1 or 2 for one step. The chosen mark slides between the three. `most` is the highest score the step can have. */
function ScoreControl({ index, name, value, most = 2, onChange }: { index: number; name: string; value: Score | null; most?: Score; onChange: (score: Score) => void }) {
  const id = useId();
  const calm = useReducedMotion();
  return (
    // Beside the step; in a narrow sheet, under it, with the word next to the buttons.
    <div className="grid min-w-33 justify-items-center gap-1.5 @max-[36rem]/sheet:col-start-2 @max-[36rem]/sheet:grid-cols-[auto_auto] @max-[36rem]/sheet:items-center @max-[36rem]/sheet:justify-start @max-[36rem]/sheet:gap-3">
      <RadioGroup.Root
        className="inline-flex gap-1"
        value={value === null ? "" : String(value)}
        onValueChange={(next) => onChange(Number(next) as Score)}
        aria-label={`Score for step ${index + 1}: ${name}`}
        orientation="horizontal"
      >
        {SCORES.map((score) => (
          <RadioGroup.Item key={score} value={String(score)} className={cx(SCORE_OPTION, SCORE_EDGE[score])} data-score={score} disabled={score > most} aria-label={`${score}, ${SCORE_LABEL[score]}`}>
            {score === value ? <motion.span layoutId={`${id}-mark`} className={cx("absolute -inset-[1.5px] rounded-lg", SCORE_MARK[score])} transition={{ duration: calm ? 0 : 0.18 }} aria-hidden="true" /> : null}
            <span className="relative">{score}</span>
          </RadioGroup.Item>
        ))}
      </RadioGroup.Root>
      <span className="min-h-[1.2em] text-xs font-semibold text-ink-2" aria-hidden="true">
        {value === null ? "Not scored" : SCORE_LABEL[value]}
      </span>
    </div>
  );
}

/**
 * The round marked out of 16: 0, 1 or 2 for each of the eight steps against its standard. Step 1 is suggested
 * from the recorded time and step 7 from whether a number was given; every score stays the learner's to change,
 * except that step 7 cannot have 2 without a number.
 *
 * The sheet can be left and picked up again: `draft` is how far it had got, and `onDraft` is told of every change.
 */
export function RoundScore({
  plan,
  run,
  timeUp,
  endedAt = null,
  draft = null,
  onDraft,
  onSaved,
  onDiscard,
  onLater,
  onAnnounce,
}: {
  plan: RoundPlan;
  run: Run;
  timeUp: boolean;
  /** When the round ended, which is the date it is saved under. Null for a round run away from this screen. */
  endedAt?: number | null;
  draft?: ScoreDraft | null;
  onDraft?: (draft: ScoreDraft) => void;
  onSaved: (total: number) => void;
  onDiscard: () => void;
  /** Leaves the sheet as it is, to be finished another day. */
  onLater?: () => void;
  onAnnounce: (message: string) => void;
}) {
  const elapsed = run.finishedAt ?? 0;
  const [scores, setScores] = useState<Scores>(() => draft?.scores ?? suggestScores(run));
  const [gaveNumber, setGaveNumber] = useState<NumberAnswer>(draft?.gaveNumber ?? "");
  const [notes, setNotes] = useState(draft?.notes ?? "");
  const [comparing, setComparing] = useState(false);
  const [discarding, setDiscarding] = useState(false);
  const heading = useRef<HTMLSpanElement>(null);
  const calm = useReducedMotion();
  const tutor = useTutorName();
  const ids = useId();

  const total = scoredTotal(scores);
  const left = unscored(scores);
  const complete = left === 0;
  const passed = total >= DESIGN_PASS;
  const chosenCase = cases.find((item) => item.id === plan.caseId);
  const Who = plan.ranBy === "other" ? Users : User;

  useEffect(() => heading.current?.focus(), []);

  // Each change of the total is said once, with what it means.
  const said = useRef(`${total}/${left}`);
  useEffect(() => {
    const key = `${total}/${left}`;
    if (said.current === key) return;
    said.current = key;
    onAnnounce(
      complete
        ? `All eight steps scored: ${total} of ${DESIGN_MAX}. ${passed ? "That is a pass." : `${DESIGN_PASS - total} short of the pass mark.`}`
        : `Total ${total} of ${DESIGN_MAX}, ${left} ${left === 1 ? "step" : "steps"} left to score.`,
    );
  }, [total, left, complete, passed, onAnnounce]);

  // The sheet is written down as it is filled in, so a round left half-marked is still there tomorrow.
  useEffect(() => {
    onDraft?.({ scores, gaveNumber, notes });
    // The page's own handler changes with every render; the marks are what matter.
  }, [scores, gaveNumber, notes]);

  const setScore = (index: number, score: Score) => {
    // Step 7 takes a 2 only with a number: "no" holds it at 1, and a 2 picked before the question is answered answers it.
    const picked = pickScore(index, score, gaveNumber);
    setGaveNumber(picked.gaveNumber);
    setScores((current) => current.map((old, i) => (i === index ? picked.score : old)));
  };
  const answerNumber = (answer: "yes" | "no") => {
    setGaveNumber(answer);
    setScores((current) => current.map((old, i) => (i === NUMBER_STEP ? scoreForNumber(old, answer === "yes") : old)));
  };

  const save = () => {
    if (!complete) return;
    recordDesignRound(
      {
        prompt: plan.label,
        plannedMinutes: plan.minutes,
        usedMinutes: usedMinutes(elapsed),
        scores: scores.map((score) => score ?? 0),
        notes: notes.trim(),
        ranBy: plan.ranBy,
        // The step times stay with the round, so its timeline can be drawn again from the record.
        ...(tracked(run) ? { stepSeconds: run.ends } : {}),
      },
      // A round marked the day after still belongs to the day it was run.
      endedAt ?? undefined,
    );
    onSaved(total);
  };

  const askAboutWeakSteps = () => {
    const lowest = Math.min(...scores.map((score) => score ?? 0));
    const weak = DESIGN_STEPS.filter((_, i) => (scores[i] ?? 0) === lowest).map((step) => step.name);
    askClaude({
      draft:
        lowest === 2
          ? `I just did a ${plan.minutes}-minute design round on "${plan.label}" and gave myself ${total} of ${DESIGN_MAX}. Ask me two follow-up questions an interviewer would use to test whether that score holds.`
          : `I just did a ${plan.minutes}-minute design round on "${plan.label}" and scored ${total} of ${DESIGN_MAX}. My weakest steps were: ${weak.join("; ")}. What would a strong answer have covered in those steps?`,
      context: { kind: "section", sectionId: "case-studies" },
      label: "System design case studies",
    });
  };

  return (
    <div className={shared.stack}>
      <Panel
        title={
          <span ref={heading} tabIndex={-1} className="rounded-lg">
            Score the round
          </span>
        }
        icon={ClipboardCheck}
        headingLevel={2}
        tone={complete ? (passed ? "stamp" : "redline") : undefined}
      >
        <div className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-6 gap-y-4 @max-[30rem]/sheet:grid-cols-1 @max-[30rem]/sheet:justify-items-start">
          <Ring value={total} max={DESIGN_MAX} label={`Pass mark ${DESIGN_PASS} of ${DESIGN_MAX}`} size={132} tone={complete ? (passed ? "stamp" : "redline") : "guide"} />
          <div className="grid min-w-0 justify-items-start gap-2">
            <p className="text-xl leading-tight font-bold text-ink wrap-anywhere">{plan.label}</p>
            <p className="flex flex-wrap gap-1.5">
              <Tag>
                {usedMinutes(elapsed)} of {plan.minutes} min used
              </Tag>
              <Tag>
                <Who size={16} aria-hidden="true" /> {plan.ranBy === "other" ? "Run by another person" : "Run by you"}
              </Tag>
              {timeUp ? (
                <Tag tone="ochre">
                  <AlarmClock size={16} aria-hidden="true" /> Time ran out
                </Tag>
              ) : null}
            </p>
            {complete ? (
              <motion.p
                key={passed ? "pass" : "below"}
                className={cx("mt-1 ml-1 inline-flex origin-left items-center gap-2 rounded border-2 px-3 py-1 font-bold", passed ? VERDICT.pass : VERDICT.below)}
                data-kind={passed ? "pass" : "below"}
                initial={calm ? false : { opacity: 0, scale: 1.25, rotate: passed ? -9 : 0 }}
                animate={{ opacity: 1, scale: 1, rotate: passed ? -3 : 0 }}
                transition={{ duration: 0.28, ease: [0.2, 0.7, 0.2, 1] }}
              >
                {passed ? <Stamp size={18} aria-hidden="true" /> : null}
                {passed ? `Passed: ${total} of ${DESIGN_MAX}` : `${DESIGN_PASS - total} short of the pass mark`}
              </motion.p>
            ) : (
              <p className="text-sm font-semibold text-ink-2">
                {left} {left === 1 ? "step" : "steps"} left to score
              </p>
            )}
          </div>
        </div>
        {tracked(run) ? <Scale minutes={plan.minutes} elapsed={elapsed} run={run} /> : <p className={shared.caption}>This round has no step times: the steps were not moved through on screen.</p>}
      </Panel>

      <Panel title="Mark each step against its standard" headingLevel={2}>
        <p className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-2" aria-hidden="true">
          {SCORES.map((score) => (
            <span key={score} className="inline-flex items-center gap-1.5">
              <b className={cx(SCORE_CELL, SCORE_LOOK[score])} data-score={score}>{score}</b> {SCORE_LABEL[score]}
            </span>
          ))}
        </p>
        <ol className="grid">
          {DESIGN_STEPS.map((step, i) => {
            const end = run.ends[i] ?? null;
            const given = scores[i] ?? null;
            return (
              <li key={step.name} className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-x-4 gap-y-3 border-t border-line-2 py-3 @max-[36rem]/sheet:grid-cols-[auto_minmax(0,1fr)]" data-score={given ?? "none"}>
                {/* The step's number takes the colour of the score it was given. */}
                <span className={cx("grid size-7 place-items-center rounded-md border-[1.5px] text-sm font-bold tabular-nums transition-colors", given === null ? "border-ink-3 bg-paper text-ink" : SCORE_LOOK[given])} aria-hidden="true">
                  {i + 1}
                </span>
                <div className="grid min-w-0 gap-1.5">
                  <h3 className="text-base">{step.name}</h3>
                  <p className="max-w-[60ch] text-sm leading-normal text-ink">{step.standard}</p>
                  {i === REQUIREMENTS_STEP ? (
                    <p className={HINT}>{requirementsVerdict(run)}</p>
                  ) : tracked(run) ? (
                    <p className={HINT}>{end === null ? "Not reached in this round: 0 suggested." : `Ended at ${formatClock(end)}.`}</p>
                  ) : null}
                  {i === NUMBER_STEP ? (
                    <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-2">
                      <span className="text-sm font-semibold text-ink" aria-hidden="true">
                        Did you give a number?
                      </span>
                      <Segmented
                        size="sm"
                        label="Did you give a number?"
                        value={gaveNumber}
                        onChange={answerNumber}
                        options={[
                          { value: "yes", label: "Yes" },
                          { value: "no", label: "No" },
                        ]}
                      />
                      <span className={HINT}>{gaveNumber === "no" ? "No number: 2 is out of reach." : "2 only with a number."}</span>
                    </div>
                  ) : null}
                </div>
                <ScoreControl index={i} name={step.name} value={scores[i] ?? null} most={i === NUMBER_STEP && gaveNumber === "no" ? 1 : 2} onChange={(score) => setScore(i, score)} />
              </li>
            );
          })}
        </ol>
      </Panel>

      {chosenCase ? (
        <div className="grid min-w-0 justify-items-start gap-3">
          <Button variant="secondary" aria-expanded={comparing} aria-controls={comparing ? `${ids}-key` : undefined} onClick={() => setComparing((open) => !open)}>
            <BookOpen size={16} aria-hidden="true" /> Compare with the handbook's design
            <ChevronDown size={16} className="transition-transform duration-200 data-[open=yes]:rotate-180" data-open={comparing ? "yes" : "no"} aria-hidden="true" />
          </Button>
          <AnimatePresence initial={false}>
            {comparing ? (
              <motion.div
                id={`${ids}-key`}
                className="w-full overflow-hidden"
                initial={calm ? false : { height: 0, opacity: 0 }}
                animate={{ height: "auto", opacity: 1 }}
                exit={calm ? undefined : { height: 0, opacity: 0 }}
                transition={{ duration: 0.32, ease: [0.2, 0.7, 0.2, 1] }}
              >
                <dl className={cx(ui.card, "grid gap-2 p-4")}>
                  <dt className={KEY_TERM}>Design</dt>
                  <dd>
                    <Flow design={chosenCase.design} label="The handbook's design, stage by stage" />
                  </dd>
                  <dt className={KEY_TERM}>Key trade-offs</dt>
                  <dd>
                    <Points text={chosenCase.tradeOffs} label="Key trade-offs" tone="guide" />
                  </dd>
                  <dt className={KEY_TERM}>Watch-outs</dt>
                  <dd>
                    <Points text={chosenCase.watchOuts} label="Watch-outs" tone="redline" />
                  </dd>
                </dl>
              </motion.div>
            ) : null}
          </AnimatePresence>
        </div>
      ) : null}

      <div className="grid gap-2">
        <label htmlFor={`${ids}-notes`} className={shared.fieldLabel}>
          Notes: what to fix next time
        </label>
        <textarea id={`${ids}-notes`} className={shared.field} rows={3} maxLength={2000} value={notes} onChange={(event) => setNotes(event.target.value)} />
      </div>

      <div className={shared.go}>
        <Button variant="primary" onClick={save} disabled={!complete}>
          <Save size={16} aria-hidden="true" /> Save the round
        </Button>
        {/* Only Claude can judge an answer; the handbook on its own has nothing to say about this round. */}
        {complete && tutor === "Claude" ? (
          <Button variant="secondary" onClick={askAboutWeakSteps}>
            <MessageSquare size={16} aria-hidden="true" /> Ask Claude about this round
          </Button>
        ) : null}
        {onLater ? (
          <Button variant="secondary" onClick={onLater}>
            <Hourglass size={16} aria-hidden="true" /> Score it later
          </Button>
        ) : null}
        <Button variant="quiet" onClick={() => setDiscarding(true)}>
          Discard this round
        </Button>
        <p className={shared.goNote}>{complete ? "Kept in this browser until you save or discard it." : `Score the ${left} ${left === 1 ? "step" : "steps"} left to save. The round is kept until you do.`}</p>
      </div>

      <ConfirmDialog open={discarding} onOpenChange={setDiscarding} title="Discard this round?" confirm="Discard the round" cancel="Keep scoring" onConfirm={onDiscard}>
        Nothing from this round is saved, and it does not count towards your 13.
      </ConfirmDialog>
    </div>
  );
}
