import { Bot, ChartNoAxesColumn, Check, MessageSquareText, Users } from "lucide-react";
import { useMemo, useState } from "react";
import { TutorName } from "../../chat/TutorName.tsx";
import { askClaude, useScreenContext, useTutorName } from "../../../lib/chat.ts";
import { getSection } from "../../../lib/content.ts";
import { DESIGN_MAX, DESIGN_PASS, MOCK_WEEKS, currentWeek, setMockExtras, useStudy, type MockLoop, type Study } from "../../../lib/study.ts";
import { Button, Panel, Reveal, Sheet, cx, ui, type TitleBlockCell } from "../../../ui/index.ts";
import { LoopCard, ROUND_ICON, STATE_LOOK } from "./LoopCard.tsx";
import { LOOP_ROUNDS, RERUN_LOOP, loopName, loopState, outsideDesigns, scoreRows, scoreTrend, stateLabel, tutorRoundDraft, weekStrip, type LoopState, type OutsideDesign, type RoundId } from "./loopModel.ts";
import { ScoreChart } from "./ScoreChart.tsx";
import { Band, FOCUS_WITHIN, PracticeKicker, StateChip, useAnnouncer } from "./shared.tsx";
import { questionsToAsk } from "./storyModel.ts";

const weekWords = (week: number | null) => (week === null ? "No start date" : week === 0 ? "Before week 1" : week > 12 ? "Plan finished" : `${week} of 12`);

// A loop's week on the ruler: a flag at the top of a post. Booked is cobalt, done is green, not booked is an outline where the flag will go.
const FLAG: Record<LoopState, { flag: string; stem: string }> = {
  "not-booked": { flag: "border-[1.5px] border-dashed border-redline bg-paper text-redline", stem: "w-0 border-l-2 border-dashed border-redline" },
  booked: { flag: "bg-brand text-white", stem: "w-0.5 bg-brand" },
  done: { flag: "bg-stamp text-white", stem: "w-0.5 bg-stamp" },
};

// A round pill that is a tick box or a radio button: the caption above a set of them, the pill, and how it looks unpicked, picked and ticked.
const PICK_LEGEND = "mb-1.5 text-xs font-semibold text-ink-2";
const PICK = cx("relative inline-flex min-h-9 items-center gap-2 rounded-full border py-1 pr-3 pl-2.5 text-sm font-semibold leading-tight transition-colors", FOCUS_WITHIN);
const PICK_OFF = "border-line bg-paper text-ink hover:border-brand-line hover:bg-brand-tint hover:text-brand-ink";
const PICK_ON = "border-brand-line bg-brand-tint text-brand-ink";
const PICK_DONE = "border-stamp-line bg-stamp-tint text-ink";

/**
 * The twelve weeks as a ruler, with a post where each loop stands and a smaller mark in weeks 10 and 11, where a
 * timed design is to be run by someone else. The lists under it say the same in words, and the second is where
 * those two weeks are ticked.
 */
function WeekStrip({ mocks, week, outside, announce }: { mocks: MockLoop[]; week: number | null; outside: { designs: OutsideDesign[]; ticks: Study["mockExtras"]["outsideDesign"] }; announce: (text: string) => void }) {
  const cells = weekStrip(mocks, week);
  const inWords = [
    ...mocks.map((mock) => `${loopName(mock.id)} in week ${MOCK_WEEKS[mock.id]}: ${stateLabel(mock).toLowerCase()}.`),
    ...outside.designs.map((design) => `A design run by someone else in week ${design.week}: ${design.done ? "done" : "not yet"}.`),
    week !== null && week >= 1 && week <= 12 ? `You are in week ${week}.` : "",
  ]
    .filter(Boolean)
    .join(" ");
  const tick = (design: OutsideDesign) => {
    setMockExtras({ outsideDesign: { ...outside.ticks, [`week${design.week}`]: !design.done } });
    announce(`Week ${design.week}: a design run by someone else, ${design.done ? "not done" : "done"}.`);
  };
  return (
    <Band label="The three loops in the twelve weeks" className="grid gap-4">
      <div className="grid grid-cols-12" role="img" aria-label={`Twelve weeks. ${inWords}`}>
        {cells.map((cell) => {
          const Icon = cell.state ? STATE_LOOK[cell.state].icon : null;
          const guest = outside.designs.find((design) => design.week === cell.week);
          return (
            <span
              key={cell.week}
              className="grid min-w-0 grid-rows-[4.4rem_auto] justify-items-center"
              data-loop={cell.state ?? undefined}
              data-current={cell.current ? "yes" : undefined}
              data-outside={guest ? (guest.done ? "done" : "to-do") : undefined}
              aria-hidden="true"
            >
              {/* A week with a loop has a post the height of the ruler; weeks 10 and 11 a shorter one; the rest a tick. */}
              <span className={cx("grid grid-rows-[auto_1fr] justify-items-center self-end", cell.state ? "h-full" : guest ? "h-11" : "h-3")}>
                {Icon && cell.state ? (
                  <span className={cx("grid size-7.5 place-items-center rounded-full", FLAG[cell.state].flag)}>
                    <Icon size={16} />
                  </span>
                ) : null}
                {/* The timed design that someone else runs: an outline until it is done. */}
                {guest ? (
                  <span className={cx("grid size-6 place-items-center rounded-full", guest.done ? "bg-stamp text-white" : "border-[1.5px] border-dashed border-ink-3 bg-paper text-ink-2")}>
                    {guest.done ? <Check size={13} /> : <Users size={13} />}
                  </span>
                ) : null}
                <span className={cx("row-start-2", cell.state ? FLAG[cell.state].stem : guest?.done ? "w-0.5 bg-stamp" : "w-px bg-ink-3")} />
              </span>
              <span className={cx("grid w-full justify-items-center border-t-2 border-ink-3 pt-1 text-xs leading-snug tabular-nums", cell.state ? "font-bold text-ink" : "font-semibold text-ink-2")}>
                {/* The week the learner is in is a filled pill. */}
                <span className={cx("min-w-5 rounded-full text-center", cell.current && "bg-brand font-bold text-white")}>{cell.week}</span>
              </span>
            </span>
          );
        })}
      </div>
      <ul className="grid gap-2 @min-[40rem]/page:grid-cols-3 @min-[40rem]/page:gap-4">
        {mocks.map((mock) => {
          const look = STATE_LOOK[loopState(mock)];
          return (
            <li key={mock.id} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 @min-[40rem]/page:justify-start">
              <span className="inline-flex items-baseline gap-2 text-sm text-ink">
                <strong>{loopName(mock.id)}</strong>
                <span className="text-xs text-ink-2">week {MOCK_WEEKS[mock.id]}</span>
              </span>
              <StateChip tone={look.tone} icon={look.icon}>
                {stateLabel(mock)}
              </StateChip>
            </li>
          );
        })}
      </ul>
      {/* The two weeks a timed design is run by someone else: a tick each. */}
      <fieldset className="min-w-0">
        <legend className={PICK_LEGEND}>
          <Users size={14} aria-hidden="true" className="mr-1 inline-block align-text-bottom" /> A timed design run by someone else
        </legend>
        <div className="flex flex-wrap gap-1.5">
          {outside.designs.map((design) => (
            // A week the record already answers for cannot be unticked here: the round itself is the proof.
            <label key={design.week} className={cx(PICK, design.done ? PICK_DONE : PICK_OFF, !design.recorded && "cursor-pointer")}>
              <input type="checkbox" className="visually-hidden" checked={design.done} disabled={design.recorded} onChange={() => tick(design)} />
              {/* The tick box: empty until the week is done, by the learner's tick or by the record. */}
              <span className={cx("grid size-5 place-items-center rounded border-[1.5px]", design.done ? "border-stamp bg-stamp text-white" : "border-ink-3 bg-paper")} aria-hidden="true">
                {design.done ? <Check size={14} /> : null}
              </span>
              <span>Week {design.week}</span>
              {design.recorded ? <span className="text-xs font-medium text-ink-2">from a saved round</span> : null}
            </label>
          ))}
        </div>
      </fieldset>
    </Band>
  );
}

/** For when nobody is free: one round with the tutor, asked to interrupt and to mark against the answer pointers. */
function TutorRound() {
  const tutor = useTutorName();
  const [round, setRound] = useState<RoundId>("design");
  return (
    <section className={cx(ui.card, "grid min-w-0 gap-4 p-5")} aria-label="Run a round without an interviewer">
      <div className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-3">
        <span className="grid size-12 place-items-center rounded-full bg-brand-tint text-brand" aria-hidden="true">
          <Bot size={24} />
        </span>
        <div>
          <h2 className="text-lg">Nobody free?</h2>
          <p className="mt-1 max-w-[60ch] text-sm leading-normal text-ink-2">
            {tutor === "Claude"
              ? "Claude plays the interviewer: it interrupts, then marks you against the answer pointers. Record yourself."
              : "Claude is not connected, so the Ask panel can only show handbook passages. A round with interruptions and marking needs Claude."}
          </p>
        </div>
      </div>
      <fieldset className="min-w-0">
        <legend className={PICK_LEGEND}>Which round</legend>
        <div className="flex flex-wrap gap-1.5">
          {LOOP_ROUNDS.map((option) => {
            const Icon = ROUND_ICON[option.id];
            return (
              <label key={option.id} className={cx(PICK, "cursor-pointer", round === option.id ? PICK_ON : PICK_OFF)}>
                <input type="radio" className="visually-hidden" name="tutor-round" value={option.id} checked={round === option.id} onChange={() => setRound(option.id)} />
                <Icon size={16} aria-hidden="true" />
                {option.name}
              </label>
            );
          })}
        </div>
      </fieldset>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <Button variant="primary" onClick={() => askClaude({ draft: tutorRoundDraft(round) })}>
          <MessageSquareText size={16} aria-hidden="true" />
          <span>
            Run a round with <TutorName />
          </span>
        </Button>
        <p className="text-xs text-ink-2">Opens the Ask panel with the request written, ready for you to send.</p>
      </div>
    </section>
  );
}

/**
 * Improvement A6 of the plan critique: three mock loops spread over weeks 5, 9 and 12, each booked with a
 * person, run as four 45-minute rounds, and marked. Then what follows them: the two weakest rounds of the last
 * loop run again in week 12, and a timed design run by someone else in each of weeks 10 and 11.
 */
export function MockLoopsPage() {
  const study = useStudy();
  const { announce, region } = useAnnouncer();
  const askBack = useMemo(() => questionsToAsk(getSection("behavioral")), []);
  useScreenContext({ kind: "plan-critique" }, "Mock loops, from the plan critique");

  const { mocks } = study;
  const week = currentWeek(study);
  // A loop that is done counts as booked: it had its date, written down or not.
  const booked = mocks.filter((mock) => loopState(mock) !== "not-booked").length;
  const done = mocks.filter((mock) => mock.done).length;
  const rows = scoreRows(mocks);
  const latest = rows.filter((row) => row.score !== null).at(-1);

  const titleBlock: TitleBlockCell[] = [
    { label: "Booked", value: `${booked} of ${mocks.length}` },
    { label: "Done", value: `${done} of ${mocks.length}` },
    { label: "Latest design score", value: latest ? `${latest.score} of ${DESIGN_MAX}` : "None yet" },
    { label: "Week", value: weekWords(week) },
  ];

  return (
    <Sheet title="Mock loops" kicker={<PracticeKicker improvement="A6" />} titleBlock={titleBlock}>
      {/* The page measures itself, so its blocks restack by the room they have. */}
      <div className="@container/page min-w-0">
        {region}
        <Reveal className="grid gap-6 *:min-w-0">
          <WeekStrip mocks={mocks} week={week} outside={{ designs: outsideDesigns(study), ticks: study.mockExtras.outsideDesign }} announce={announce} />

          <ul className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,22rem),1fr))] gap-4">
            {mocks.map((mock) => (
              <li key={mock.id} className="grid min-w-0">
                <LoopCard mock={mock} startDate={study.startDate} rerun={mock.id === RERUN_LOOP ? study.mockExtras.rerun : undefined} announce={announce} />
              </li>
            ))}
          </ul>

          <Panel title="Design scores" icon={ChartNoAxesColumn} headingLevel={2} action={<span className={ui.label}>Pass line: {DESIGN_PASS} of {DESIGN_MAX}</span>}>
            <ScoreChart rows={rows} trend={scoreTrend(mocks)} />
          </Panel>

          <TutorRound />

          {askBack.length > 0 ? (
            <details className={ui.card}>
              <summary className="cursor-pointer rounded-xl px-4 py-3 text-sm font-semibold text-ink transition-colors hover:bg-brand-tint hover:text-brand-ink">{askBack.length} questions to ask the interviewer at the end of a round</summary>
              <ol className="grid list-decimal gap-2 pr-4 pb-4 pl-10 text-base leading-normal text-ink">
                {askBack.map((question) => (
                  <li key={question}>{question}</li>
                ))}
              </ol>
            </details>
          ) : null}
        </Reveal>
      </div>
    </Sheet>
  );
}
