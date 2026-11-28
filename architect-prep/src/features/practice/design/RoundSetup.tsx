import { AlarmClock, CalendarDays, ClipboardCheck, History, Hourglass, LineChart as LineChartIcon, Play, Timer, User, Users } from "lucide-react";
import { RadioGroup } from "radix-ui";
import { useId, useState, type RefObject } from "react";
import { DESIGN_MAX, DESIGN_PASS, DESIGN_STEPS, currentWeek, type Study } from "../../../lib/study.ts";
import { Button, Panel, Reveal, Ring, TabPanel, Tabs, Tag } from "../../../ui/index.ts";
import { caseLabel, cases, prompts, splitPoints } from "./handbook.ts";
import { ConfirmDialog, Segmented, dayLabel, shared } from "./parts.tsx";
import { ROUNDS_TARGET, subjectRecord, suggestRound, tracked, unscored, usedMinutes, weekNote, type RoundPlan } from "./round.ts";
import type { WaitingRound } from "./roundStore.ts";
import { PastRounds, TotalsChart } from "./RoundRecord.tsx";
import { Scale } from "./RoundTimeline.tsx";

// One of the two choices under the picker: its caption, then the control.
const CHOICE = "grid justify-items-start gap-2";

type Source = "cases" | "prompts" | "own";

/** How a subject stands in the record, as one small tag. */
function Standing({ label, rounds }: { label: string; rounds: Study["designRounds"] }) {
  const { count, best } = subjectRecord(rounds, label);
  if (best === null) return <Tag>Not tried</Tag>;
  return (
    <Tag tone={best >= DESIGN_PASS ? "stamp" : "ochre"}>
      Best {best} of {DESIGN_MAX}
      {count > 1 ? `, ${count} rounds` : ""}
    </Tag>
  );
}

/**
 * A round that is over and not scored yet. The critique marks a round the day after, from its recording, so it
 * waits here: what it was, how long it took and where its steps fell, with the way to score it or to let it go.
 */
function Waiting({ round, onScore, onDiscard, focusAfterDiscard }: { round: WaitingRound; onScore: () => void; onDiscard: () => void; focusAfterDiscard: RefObject<HTMLElement | null> }) {
  const [discarding, setDiscarding] = useState(false);
  const { plan, run, timeUp, endedAt, draft } = round;
  const elapsed = run.finishedAt ?? 0;
  const Who = plan.ranBy === "other" ? Users : User;
  const marked = draft ? DESIGN_STEPS.length - unscored(draft.scores) : 0;
  return (
    <Panel title="A round is waiting to be scored" icon={Hourglass} headingLevel={2} tone="ochre">
      <div className="grid min-w-0 justify-items-start gap-3">
        <p className="text-xl leading-tight font-bold text-ink wrap-anywhere">{plan.label}</p>
        <p className="flex flex-wrap gap-1.5">
          {endedAt === null ? null : <Tag>Ended {dayLabel(endedAt)}</Tag>}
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
          {marked > 0 ? (
            <Tag tone="guide">
              {marked} of {DESIGN_STEPS.length} steps marked
            </Tag>
          ) : null}
        </p>
        {tracked(run) ? <Scale minutes={plan.minutes} elapsed={elapsed} run={run} /> : null}
      </div>
      <div className={shared.go}>
        <Button variant="primary" onClick={onScore}>
          <ClipboardCheck size={16} aria-hidden="true" /> Score it
        </Button>
        <Button variant="quiet" onClick={() => setDiscarding(true)}>
          Discard
        </Button>
      </div>
      <ConfirmDialog open={discarding} onOpenChange={setDiscarding} title="Discard this round?" confirm="Discard the round" cancel="Keep it" focusAfterConfirm={focusAfterDiscard} onConfirm={onDiscard}>
        Nothing from this round is saved, and it does not count towards your {ROUNDS_TARGET}.
      </ConfirmDialog>
    </Panel>
  );
}

/**
 * The record so far, then the three choices a round needs: what, how long, and who runs it.
 * A round that was run away from this screen (marked the next day from a recording, or run by an interviewer)
 * goes straight to scoring with the same three choices.
 *
 * One round is kept at a time. While one is `waiting` to be scored it leads the page, and another cannot be
 * started until it is scored or discarded: starting one would write over it.
 */
export function RoundSetup({
  study,
  waiting,
  onScoreWaiting,
  onDiscardWaiting,
  focusAfterDiscard,
  onStart,
  onScoreOnly,
  onAnnounce,
}: {
  study: Study;
  waiting: WaitingRound | null;
  onScoreWaiting: () => void;
  onDiscardWaiting: () => void;
  /** Where focus goes once the waiting round, and the button that discarded it, have left the page. */
  focusAfterDiscard: RefObject<HTMLElement | null>;
  onStart: (plan: RoundPlan) => void;
  onScoreOnly: (plan: RoundPlan) => void;
  onAnnounce: (message: string) => void;
}) {
  const rounds = study.designRounds;
  const week = currentWeek(study);
  const note = weekNote(week);
  const suggestion = suggestRound(rounds, cases, prompts, week);
  const suggestedCase = suggestion?.subject.kind === "case" ? suggestion.subject.id : null;
  const suggestedPrompt = suggestion?.subject.kind === "prompt" ? suggestion.subject.index : null;

  // The suggestion fills the form once, when the page opens. After that the choices are the learner's.
  const [source, setSource] = useState<Source>(suggestedPrompt !== null ? "prompts" : cases.length > 0 ? "cases" : "own");
  const [caseId, setCaseId] = useState(suggestedCase ?? cases[0]?.id ?? "");
  const [promptIndex, setPromptIndex] = useState(suggestedPrompt ?? 0);
  const [own, setOwn] = useState("");
  const [minutes, setMinutes] = useState<"45" | "60">(suggestion?.minutes === 60 ? "60" : "45");
  const [ranBy, setRanBy] = useState<RoundPlan["ranBy"]>("self");
  const ownId = useId();

  const chosenCase = cases.find((item) => item.id === caseId);
  const label = source === "cases" ? (chosenCase ? caseLabel(chosenCase) : "") : source === "prompts" ? (prompts[promptIndex] ?? "") : own.trim().replace(/\s+/g, " ");
  const plan = (): RoundPlan => ({ label, caseId: source === "cases" ? (chosenCase?.id ?? null) : null, minutes: minutes === "60" ? 60 : 45, ranBy });

  return (
    <Reveal className={shared.stack}>
      {waiting ? <Waiting round={waiting} onScore={onScoreWaiting} onDiscard={onDiscardWaiting} focusAfterDiscard={focusAfterDiscard} /> : null}

      <Panel title="Your record" icon={LineChartIcon} headingLevel={2}>
        <div className={shared.record}>
          <Ring value={Math.min(ROUNDS_TARGET, rounds.length)} max={ROUNDS_TARGET} label="Rounds done before week 12" size={116} tone={rounds.length >= ROUNDS_TARGET ? "stamp" : "guide"} />
          <TotalsChart rounds={rounds} />
        </div>
      </Panel>

      <Panel title="Set up a round" icon={Timer} headingLevel={2}>
        {note ? (
          // What the calendar says about this week, when it is not simply "one round".
          <p className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-2 rounded-lg border border-ochre-line bg-ochre-tint px-3 py-2 text-sm leading-snug text-ink">
            <CalendarDays size={16} className="mt-0.5 text-ochre" aria-hidden="true" />
            {note}
          </p>
        ) : null}
        <Tabs
          value={source}
          onChange={(value) => setSource(value as Source)}
          label="What to design"
          tabs={[
            { value: "cases", label: "Cases", count: cases.length },
            { value: "prompts", label: "Practice prompts", count: prompts.length },
            { value: "own", label: "Your own" },
          ]}
        >
          <TabPanel value="cases">
            <RadioGroup.Root className={shared.picks} value={caseId} onValueChange={setCaseId} aria-label="Case to design">
              {cases.map((item) => (
                <RadioGroup.Item key={item.id} value={item.id} className={shared.pick} aria-label={caseLabel(item)} aria-describedby={`${ownId}-${item.id} ${ownId}-${item.id}-tags`}>
                  <span className={shared.pickHead}>
                    <span className={shared.pickDot} aria-hidden="true" />
                    <span className={shared.pickNumber}>Case {item.number}</span>
                  </span>
                  <span className={shared.pickTitle}>{item.title}</span>
                  {/* A button holds no list, so the requirements are chips in a row, read out as one line. */}
                  <span className="flex flex-wrap gap-1.5" id={`${ownId}-${item.id}`}>
                    <span className="visually-hidden">Requirements: {item.requirements}.</span>
                    {splitPoints(item.requirements).map((point) => (
                      <span key={point} className="rounded-full border border-line bg-paper px-2 py-px text-xs leading-normal text-ink-2" aria-hidden="true">
                        {point}
                      </span>
                    ))}
                  </span>
                  <span className={shared.pickTags} id={`${ownId}-${item.id}-tags`}>
                    {item.id === suggestedCase && suggestion ? <Tag tone="guide">Suggested: {suggestion.reason}</Tag> : null}
                    <Standing label={caseLabel(item)} rounds={rounds} />
                  </span>
                </RadioGroup.Item>
              ))}
            </RadioGroup.Root>
          </TabPanel>

          <TabPanel value="prompts">
            {/* The practice prompts are one line each, so they are rows. */}
            <RadioGroup.Root className="grid gap-2" value={String(promptIndex)} onValueChange={(value) => setPromptIndex(Number(value))} aria-label="Practice prompt to design">
              {prompts.map((prompt, i) => (
                <RadioGroup.Item key={prompt} value={String(i)} className={shared.pickRow}>
                  <span className={shared.pickDot} aria-hidden="true" />
                  <span className="grow basis-56 text-base leading-tight font-semibold text-ink group-data-[state=checked]/pick:text-brand-ink">{prompt}</span>
                  <span className="flex flex-wrap gap-1.5">
                    {i === suggestedPrompt && suggestion ? <Tag tone="guide">Suggested: {suggestion.reason}</Tag> : null}
                    <Standing label={prompt} rounds={rounds} />
                  </span>
                </RadioGroup.Item>
              ))}
            </RadioGroup.Root>
          </TabPanel>

          <TabPanel value="own">
            <div className="grid gap-2">
              <label htmlFor={ownId} className={shared.fieldLabel}>
                Your prompt, as an interviewer would say it
              </label>
              <textarea id={ownId} className={shared.field} rows={2} maxLength={240} value={own} onChange={(event) => setOwn(event.target.value)} />
            </div>
          </TabPanel>
        </Tabs>

        <div className="flex flex-wrap gap-x-8 gap-y-4">
          <div className={CHOICE}>
            <span className={shared.fieldLabel} aria-hidden="true">
              Minutes on the clock
            </span>
            <Segmented
              label="Minutes on the clock"
              value={minutes}
              onChange={setMinutes}
              options={[
                { value: "45", label: "45 minutes" },
                { value: "60", label: "60 minutes" },
              ]}
            />
          </div>
          <div className={CHOICE}>
            <span className={shared.fieldLabel} aria-hidden="true">
              Who runs it
            </span>
            <Segmented
              label="Who runs it"
              value={ranBy}
              onChange={setRanBy}
              options={[
                { value: "self", label: "You", icon: User },
                { value: "other", label: "Another person", icon: Users },
              ]}
            />
          </div>
        </div>

        <div className={shared.go}>
          <Button variant="primary" onClick={() => onStart(plan())} disabled={!label || waiting !== null}>
            <Play size={16} aria-hidden="true" /> Start the {minutes}-minute round
          </Button>
          <Button variant="secondary" onClick={() => onScoreOnly(plan())} disabled={!label || waiting !== null}>
            <ClipboardCheck size={16} aria-hidden="true" /> Score a round you already ran
          </Button>
          <p className={shared.goNote}>
            {waiting ? "Score or discard the waiting round before you start another." : label ? "The clock starts at once. Record yourself, and have paper ready for the layers." : "Type a prompt to start."}
          </p>
        </div>
      </Panel>

      <Panel title="Past rounds" icon={History} headingLevel={2}>
        <PastRounds rounds={rounds} onRemoved={onAnnounce} />
      </Panel>
    </Reveal>
  );
}
