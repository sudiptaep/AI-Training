import {
  CalendarCheck,
  CalendarX,
  Check,
  CircleAlert,
  CircleCheck,
  CircleDashed,
  ClipboardCheck,
  Flag,
  ListChecks,
  MessageCircleQuestion,
  MessagesSquare,
  Mic,
  PenTool,
  Repeat2,
  Shuffle,
  TriangleAlert,
  Undo2,
  Zap,
  type LucideIcon,
} from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import { DESIGN_MAX, DESIGN_PASS, MOCK_WEEKS, setMock, setMockExtras, type MockLoop } from "../../../lib/study.ts";
import { Button, CopyButton, Panel, cx } from "../../../ui/index.ts";
import {
  LOOP_ASKS,
  LOOP_ROUNDS,
  LOOP_WHEN,
  ROUND_MINUTES,
  dateLabel,
  interviewerMessage,
  loopName,
  loopState,
  minutesLabel,
  offWeekNote,
  parseScore,
  reruns,
  roundsDone,
  scoreReading,
  stateLabel,
  toggleRound,
  weekDates,
  type AskId,
  type LoopState,
  type RoundId,
} from "./loopModel.ts";
import { Disclosure, FOCUS_WITHIN, StateChip, TextBox, TextInput, type Tone } from "./shared.tsx";

export const ROUND_ICON: Record<RoundId, LucideIcon> = { screen: Mic, fundamentals: Zap, design: PenTool, behavioral: MessagesSquare };
const ASK_ICON: Record<AskId, LucideIcon> = { prompt: Shuffle, interrupt: MessageCircleQuestion, mark: ListChecks, weakest: Flag };

export const STATE_LOOK: Record<LoopState, { tone: Tone; icon: LucideIcon }> = {
  "not-booked": { tone: "redline", icon: CalendarX },
  booked: { tone: "guide", icon: CalendarCheck },
  done: { tone: "stamp", icon: CircleCheck },
};

// The caption over a block of the card, with a count at its end; and two fields side by side that stack when the card is narrow.
const BLOCK_LABEL = "flex flex-wrap justify-between gap-x-3 text-xs font-semibold text-ink-2";
const PAIR = "grid grid-cols-[repeat(auto-fit,minmax(min(100%,10.5rem),1fr))] items-start gap-3";

// A round as a tile that is a tick box. The list numbers its tiles in their corners; a ticked tile is green.
const ROUND_LIST = "grid grid-cols-[repeat(auto-fit,minmax(6.75rem,1fr))] gap-2 [counter-reset:round]";
const ROUND = cx(
  "group/round relative grid cursor-pointer content-start gap-1 rounded-lg border p-2.5 transition-colors",
  "after:absolute after:top-2 after:right-2.5 after:text-xs after:font-bold after:tabular-nums after:text-ink-3 after:content-[counter(round)]",
  FOCUS_WITHIN,
);
const ROUND_LOOK = {
  open: { tile: "border-line bg-paper hover:border-brand-line hover:bg-brand-tint", icon: "bg-brand-tint text-brand-ink group-hover/round:bg-paper" },
  ticked: { tile: "border-stamp-line bg-stamp-tint", icon: "scale-110 bg-stamp text-white" },
};

function RoundTile({ checked, onChange, icon: Icon, name, note }: { checked: boolean; onChange: () => void; icon: LucideIcon; name: string; note: string }) {
  const look = checked ? ROUND_LOOK.ticked : ROUND_LOOK.open;
  return (
    <label className={cx(ROUND, look.tile)}>
      <input type="checkbox" className="visually-hidden" checked={checked} onChange={onChange} />
      <span className={cx("grid size-8 place-items-center rounded-full transition duration-200", look.icon)} aria-hidden="true">
        <Icon size={18} />
      </span>
      <span className="text-sm font-semibold leading-tight text-ink">{name}</span>
      <span className="text-xs text-ink-2">{note}</span>
    </label>
  );
}

/** The design score as sixteen cells, with the pass line drawn after the twelfth. */
function ScoreMeter({ score }: { score: number | null }) {
  const passed = score === null ? null : score >= DESIGN_PASS;
  const Icon = passed === null ? CircleDashed : passed ? CircleCheck : CircleAlert;
  return (
    // The space above lines the cells up with the field beside them, and leaves room for the pass line's number.
    <div className="grid min-w-0 gap-1.5 pt-7" data-passed={passed === null ? "none" : passed ? "yes" : "no"}>
      <div className="grid h-4.5 grid-cols-16 gap-0.5" aria-hidden="true">
        {Array.from({ length: DESIGN_MAX }, (_, i) => (
          <span
            key={i}
            className={cx(
              "relative rounded-xs transition-colors duration-200",
              score !== null && i < score ? (passed ? "bg-stamp" : "bg-redline") : "bg-line-2",
              // The pass line: an ink rule after the twelfth cell, with its number above it.
              i === DESIGN_PASS - 1 &&
                "before:absolute before:-right-2 before:bottom-full before:mb-1.5 before:text-xs before:font-bold before:leading-none before:text-ink before:content-['12'] after:absolute after:-top-1 after:-right-0.5 after:-bottom-1 after:w-0.5 after:bg-ink after:content-['']",
            )}
            data-on={score !== null && i < score ? "yes" : "no"}
            data-pass={i === DESIGN_PASS - 1 ? "yes" : undefined}
            style={{ transitionDelay: `${i * 16}ms` }}
          />
        ))}
      </div>
      <p className={cx("flex items-center gap-1 text-xs font-semibold", passed === null ? "text-ink-2" : passed ? "text-stamp" : "text-redline")}>
        <Icon size={15} aria-hidden="true" className="flex-none" />
        {scoreReading(score)}
      </p>
    </div>
  );
}

/**
 * One loop: when and with whom, its four rounds, what to ask the interviewer for, and what came back.
 * `rerun` is given to the loop of week 12 only: its two weakest rounds are run again a few days after it, and
 * each is ticked here when it has been.
 */
export function LoopCard({ mock, startDate, rerun, announce }: { mock: MockLoop; startDate: string | null; rerun?: readonly [boolean, boolean]; announce: (text: string) => void }) {
  const state = loopState(mock);
  const look = STATE_LOOK[state];
  const name = loopName(mock.id);
  const week = MOCK_WEEKS[mock.id];
  const rounds = roundsDone(mock);
  const finished = rounds.filter(Boolean).length;
  // The result opens by itself once there is something in it, or once all four rounds are ticked.
  const [resultOpen, setResultOpen] = useState(() => mock.done || mock.designScore !== null || mock.weakest.some((answer) => answer.trim()) || Boolean(mock.notes.trim()));

  const dates = weekDates(startDate, week);
  const offWeek = offWeekNote(startDate, mock);
  const dateHint = offWeek ? (
    <span className="inline-flex items-start gap-1 font-semibold text-ochre">
      <TriangleAlert size={14} aria-hidden="true" className="mt-0.5 flex-none" /> {offWeek}
    </span>
  ) : dates ? (
    `Week ${week} runs ${dateLabel(dates[0])} to ${dateLabel(dates[1])}.`
  ) : (
    <>
      Week {week}. Set your start date on <Link to="/">the plan</Link> to see its dates.
    </>
  );

  const tick = (index: number) => {
    const next = toggleRound(mock, index);
    const count = next.filter(Boolean).length;
    setMock(mock.id, { rounds: next });
    if (count === LOOP_ROUNDS.length) setResultOpen(true);
    announce(`${name}: ${LOOP_ROUNDS[index]!.name} ${next[index] ? "finished" : "not finished"}. ${count} of ${LOOP_ROUNDS.length} rounds.${count === LOOP_ROUNDS.length && !mock.done ? " Record the result." : ""}`);
  };
  const setWeakest = (index: 0 | 1, value: string) => {
    const weakest: [string, string] = [mock.weakest[0], mock.weakest[1]];
    weakest[index] = value;
    setMock(mock.id, { weakest });
  };
  const toggleDone = () => {
    setMock(mock.id, { done: !mock.done });
    announce(mock.done ? `${name} reopened.` : `${name} marked done.`);
  };
  const again = rerun ? reruns(mock, rerun) : [];
  const rerunCount = again.filter((entry) => entry.done).length;
  const tickRerun = (index: number) => {
    const next: [boolean, boolean] = [again[0]!.done, again[1]!.done];
    next[index] = !next[index];
    setMockExtras({ rerun: next });
    announce(`${name}: re-run of ${again[index]!.name} ${next[index] ? "done" : "not done"}. ${next.filter(Boolean).length} of ${next.length} re-runs.`);
  };

  return (
    <Panel
      headingLevel={2}
      tone={look.tone === "neutral" ? undefined : look.tone}
      title={
        <>
          {name}
          <span className="ml-1 text-xs font-semibold tracking-normal text-ink-2">{LOOP_WHEN[mock.id]}</span>
        </>
      }
      action={
        <StateChip tone={look.tone} icon={look.icon}>
          {stateLabel(mock)}
        </StateChip>
      }
    >
      <div className={PAIR}>
        <TextInput type="date" label="Date" value={mock.date} onChange={(date) => setMock(mock.id, { date })} hint={dateHint} />
        <TextInput label="Interviewer" value={mock.interviewer} onChange={(interviewer) => setMock(mock.id, { interviewer })} autoComplete="off" hint="Someone who interviews engineers or architects." />
      </div>

      <div className="grid min-w-0 gap-2" role="group" aria-labelledby={`${mock.id}-rounds`}>
        <p className={BLOCK_LABEL}>
          <span id={`${mock.id}-rounds`}>Four rounds: tick each as it ends</span>
          <span className="tabular-nums text-ink">
            {finished} of {LOOP_ROUNDS.length}, {minutesLabel(finished * ROUND_MINUTES)} of {minutesLabel(LOOP_ROUNDS.length * ROUND_MINUTES)}
          </span>
        </p>
        <ol className={ROUND_LIST}>
          {LOOP_ROUNDS.map((round, i) => (
            <li key={round.id} className="grid [counter-increment:round]">
              <RoundTile checked={rounds[i]!} onChange={() => tick(i)} icon={rounds[i] ? Check : ROUND_ICON[round.id]} name={round.name} note={`${ROUND_MINUTES} min`} />
            </li>
          ))}
        </ol>
      </div>

      <div className="grid min-w-0 gap-2">
        <p className={BLOCK_LABEL} id={`${mock.id}-asks`}>
          Ask the interviewer to
        </p>
        <ul className="flex flex-wrap gap-1.5" aria-labelledby={`${mock.id}-asks`}>
          {LOOP_ASKS.map((ask) => {
            const Icon = ASK_ICON[ask.id];
            return (
              <li key={ask.id} className="inline-flex items-center gap-1.5 rounded-full border border-line-2 bg-mist py-1 pr-3 pl-2 text-sm font-semibold leading-tight text-ink">
                <Icon size={16} aria-hidden="true" className="flex-none text-brand" />
                {ask.text}
              </li>
            );
          })}
        </ul>
        <div>
          <CopyButton text={() => interviewerMessage(mock)}>Copy the ask as a message</CopyButton>
        </div>
      </div>

      <div className="border-t border-line-2 pt-2">
        <Disclosure summary="After the loop: record the result" icon={ClipboardCheck} open={resultOpen} onOpenChange={setResultOpen}>
          <div className="grid gap-3 pt-2">
            <div className={PAIR}>
              <TextInput
                type="number"
                inputMode="numeric"
                min={0}
                max={DESIGN_MAX}
                step={1}
                label={`Design score, out of ${DESIGN_MAX}`}
                value={mock.designScore === null ? "" : String(mock.designScore)}
                onChange={(raw) => setMock(mock.id, { designScore: parseScore(raw) })}
                hint="The interviewer's mark against the 8 steps."
              />
              <ScoreMeter score={mock.designScore} />
            </div>
            <TextInput label="Weakest answer 1" value={mock.weakest[0]} onChange={(value) => setWeakest(0, value)} />
            <TextInput
              label="Weakest answer 2"
              value={mock.weakest[1]}
              onChange={(value) => setWeakest(1, value)}
              hint={mock.id === "loop-3" ? "A few days later, re-run your two weakest rounds." : "Next week's out-loud time goes on these two."}
            />
            <TextBox label="Notes" rows={2} value={mock.notes} onChange={(notes) => setMock(mock.id, { notes })} />
            <div>
              <Button variant={mock.done ? "secondary" : "primary"} onClick={toggleDone}>
                {mock.done ? <Undo2 size={16} aria-hidden="true" /> : <Check size={16} aria-hidden="true" />}
                {mock.done ? "Reopen this loop" : "Mark this loop done"}
              </Button>
            </div>
          </div>
        </Disclosure>
      </div>

      {/* The loop of week 12 only: its two weakest rounds, run again a few days later. */}
      {rerun ? (
        <div className="grid min-w-0 gap-2 border-t border-line-2 pt-3" role="group" aria-labelledby={`${mock.id}-reruns`}>
          <p className={BLOCK_LABEL}>
            <span id={`${mock.id}-reruns`}>Two re-runs: tick each when it is run again</span>
            <span className="tabular-nums text-ink">
              {rerunCount} of {again.length}
            </span>
          </p>
          <ol className={ROUND_LIST}>
            {again.map((entry, i) => (
              <li key={i} className="grid [counter-increment:round]">
                {/* Until the loop has named its weakest answers, the tick is there but says what it is waiting for. */}
                <RoundTile checked={entry.done} onChange={() => tickRerun(i)} icon={entry.done ? Check : Repeat2} name={entry.name} note={entry.named ? "Re-run" : "Not named yet"} />
              </li>
            ))}
          </ol>
        </div>
      ) : null}
    </Panel>
  );
}
