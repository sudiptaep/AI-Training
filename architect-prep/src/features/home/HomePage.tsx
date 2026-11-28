import { BookOpen, CalendarClock } from "lucide-react";
import { Tabs } from "radix-ui";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { allTopics, getSection, sectionLabel, sections, studyPlan } from "../../lib/content.ts";
import { overallMastery, useProgress } from "../../lib/progress.ts";
import { DESIGN_PASS, currentWeek, daysSince, designTotal, overallScore, planWeekFor, setStartDate, useStudy } from "../../lib/study.ts";
import { Button, ButtonLink, EmptyState, Panel, Reveal, Ring, cx, ui } from "../../ui/index.ts";
import { Disclosure } from "../critique/Disclosure.tsx";
import { useHashTarget } from "../critique/jump.tsx";
import { PlanCalendars } from "../critique/PlanCalendars.tsx";
import { PLAN_WEEKS, originalCalendar, revisedCalendar } from "../critique/planDiff.ts";
import { review } from "../critique/review.ts";
import { LostWeek } from "./LostWeek.tsx";
import { PhaseRoute } from "./PhaseRoute.tsx";
import { ThisWeek } from "./ThisWeek.tsx";
import { RowDetail, WeekStrip } from "./WeekStrip.tsx";
import { DESIGNS_ASKED_FOR, LOST_WEEK, formatDay, groupForWeek, isoDay, msToMidnight, planPosition, stripGroups, type PlanPosition } from "./weekModel.ts";

/*
 * The plan page: a pale cobalt band with where you are and the twelve weeks, then paper cards.
 * The page is the container named "home" that its parts measure themselves against, so they adapt to the column
 * they are given (a phone, or a laptop with the Ask dock open), not to the window.
 */

// The date field: the look of ui.field, as wide as its own content so that it sits in a row with its buttons.
const DATE_FIELD =
  "min-h-10 rounded-lg border border-line bg-paper px-3 text-sm tabular-nums text-ink hover:border-brand-line focus-visible:border-brand aria-[invalid=true]:border-redline";

/** The latest day a date field can hold. A year of five digits is a slip of the hand, and the record cannot read one. */
const LAST_DAY = "9999-12-31";

/**
 * The time the page is drawn for. It moves on at each local midnight, so a tab left open overnight turns over to
 * the new day, and to the new week when there is one, without being reloaded.
 */
function useToday(): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setTimeout(() => setNow(Date.now()), msToMidnight(now));
    return () => clearTimeout(timer);
  }, [now]);
  return now;
}

/** Where the learner is, in very large type: a figure with its unit, and a few quiet words beside it. */
function Where({ position }: { position: PlanPosition }) {
  const aside = (words: string) => <span className="text-[0.42em] font-semibold tracking-normal text-ink-2">{words}</span>;
  switch (position.kind) {
    case "running":
      return (
        <>
          Week {position.week} {aside(`of ${PLAN_WEEKS}`)}
        </>
      );
    case "before":
      return position.daysToStart === 1 ? (
        <>{aside("Starts")} Tomorrow</>
      ) : (
        <>
          {aside("Starts in")} {position.daysToStart} days
        </>
      );
    case "over":
      return (
        <>
          {PLAN_WEEKS} weeks {aside("done")}
        </>
      );
    default:
      return (
        <>
          {PLAN_WEEKS} weeks {aside("from the day you choose")}
        </>
      );
  }
}

/**
 * The learner's control panel for the revised 12-week plan: where they are in it, the twelve weeks as a strip,
 * what to practise this week, and what to do when a week is lost. The handbook's original plan is one toggle away.
 */
export function HomePage() {
  useHashTarget();
  const study = useStudy();
  const progress = useProgress();
  const now = useToday();

  const position = planPosition(currentWeek(study, now), study.startDate, now);
  // The week of the plan whose work this calendar week holds: a week behind once a week has been lost (A8).
  // Lost weeks are a rule of the critique's plan, so without a critique nothing moves.
  const planWeek = review ? planWeekFor(study, position.week) : position.week;
  const lostNow = Boolean(review) && position.kind === "running" && study.lostWeeks.includes(position.week);
  const original = originalCalendar(studyPlan.phases);
  const revised = revisedCalendar(review?.revisedPlan ?? [], studyPlan.phases);
  const groups = stripGroups(revised, position, study.lostWeeks);
  const current = groupForWeek(groups, position.week);

  // The row on show follows the calendar until the learner picks one.
  const [chosen, setChosen] = useState<string | null>(null);
  const shown = groups.find((group) => group.block.key === chosen) ?? current;
  const rowOf = (key: string) => review?.revisedPlan[Number(key.replace("row-", "")) - 1];

  /* ---- The start date ---- */
  // A start date the record cannot read (a year of five digits, say) counts as none: the form comes back for it.
  const started = study.startDate !== null && daysSince(study.startDate, now) !== null;
  const unreadable = study.startDate !== null && !started;
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(() => (started && study.startDate ? study.startDate : isoDay(now)));
  const [saved, setSaved] = useState("");
  const [refused, setRefused] = useState("");
  const dateField = useId();
  const dateProblem = useId();
  const changeButton = useRef<HTMLButtonElement>(null);
  const formShown = !started || editing;
  const problem = refused || (unreadable ? "The start date that was saved cannot be read. Choose it again." : "");
  const formWasShown = useRef(formShown);
  // When the form closes, focus goes to the button that opens it again, not to nowhere.
  useEffect(() => {
    if (formWasShown.current && !formShown) changeButton.current?.focus();
    formWasShown.current = formShown;
  }, [formShown]);

  const saveStart = (event: FormEvent) => {
    event.preventDefault();
    if (!draft) return;
    // The field's own limit stops most of these; a date typed past it, or pasted, is stopped here.
    if (daysSince(draft) === null) {
      setRefused("That date cannot be read. Choose a day in a year of four digits.");
      return;
    }
    setRefused("");
    setStartDate(draft);
    setEditing(false);
    setChosen(null);
    setSaved(`The plan starts on ${formatDay(draft)}.`);
  };

  /* ---- The rings ---- */
  const interview = overallScore(study);
  const quiz = overallMastery(progress);
  const topicIds = new Set(allTopics.map((entry) => entry.topic.id));
  const rings = [
    { label: "Interview questions passed", value: interview.passed, max: interview.total },
    { label: "Quiz questions right", value: quiz.correct, max: quiz.total },
    { label: `Design rounds at ${DESIGN_PASS} or more`, value: Math.min(DESIGNS_ASKED_FOR, study.designRounds.filter((round) => designTotal(round) >= DESIGN_PASS).length), max: DESIGNS_ASKED_FOR },
    { label: "Topics opened", value: Object.keys(study.topicsOpened).filter((id) => topicIds.has(id)).length, max: topicIds.size },
  ].filter((ring) => ring.max > 0);

  /* ---- Reading ---- */
  const lastOpened = getSection(progress.lastSection);
  const resume = lastOpened ?? sections.find((section) => section.kind === "module") ?? sections[0];

  const rowTitle = current?.block.title || current?.block.weeks || "";
  const subtitle =
    position.kind === "over"
      ? "Keep the weekly core going until your interview."
      : rowTitle
        ? position.kind === "running"
          ? rowTitle
          : `Week 1: ${rowTitle}`
        : "";

  return (
    <div className="@container/home grid min-w-0 grid-cols-[minmax(0,1fr)] gap-6">
      {/* The band and the detail of the chosen row are one object: the strip's pointer lands on the paper beneath it. */}
      <Tabs.Root className="grid min-w-0 grid-cols-[minmax(0,1fr)]" value={shown?.block.key ?? ""} onValueChange={setChosen}>
        <header
          className={cx(
            ui.band,
            "grid grid-cols-[minmax(0,1fr)] gap-6 p-[clamp(1.25rem,3.5cqi,2.25rem)] pb-[clamp(0.9rem,2.5cqi,1.4rem)] text-ink *:min-w-0",
            groups.length > 0 && "rounded-b-none",
          )}
        >
          {/* The rings sit beside the heading once the page is wide enough for both. */}
          <Reveal className="grid grid-cols-[minmax(0,1fr)] items-end gap-x-12 gap-y-6 *:min-w-0 @min-[62rem]/home:grid-cols-[minmax(0,1fr)_auto]">
            <div className="grid min-w-0 justify-items-start gap-3">
              {/* What this is, and when it started, on one line where there is room. */}
              <div className="flex flex-wrap items-center gap-x-4">
                <p className="text-sm font-semibold text-brand-ink">{review ? "The revised 12-week plan" : "The 12-week plan"}</p>
                {formShown ? null : (
                  <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-ink-2">
                    <CalendarClock className="flex-none" size={16} aria-hidden="true" />
                    <span>
                      {position.kind === "before" ? "Starts" : "Started"} {formatDay(study.startDate ?? "")}
                      {position.kind === "running" ? `, day ${position.day} of 7 this week` : ""}
                      {lostNow ? ", marked lost" : position.kind === "running" && planWeek !== position.week ? `, on week ${planWeek}'s work` : ""}
                    </span>
                    <button
                      type="button"
                      className="rounded-lg px-1 py-0.5 text-sm font-semibold text-brand-ink underline decoration-1 underline-offset-[0.2em] hover:decoration-2"
                      ref={changeButton}
                      onClick={() => {
                        setDraft(study.startDate ?? isoDay(now));
                        setRefused("");
                        setEditing(true);
                      }}
                    >
                      Change the start date
                    </button>
                  </p>
                )}
              </div>
              {/* Where you are, very large: the figure and its unit, with the words around them small and quiet. */}
              <h1 className={cx(ui.figure, "flex flex-wrap items-baseline gap-x-[0.28em] gap-y-1 text-[length:clamp(2.9rem,12cqi,5rem)]")}>
                <Where position={position} />
              </h1>
              {subtitle ? <p className="max-w-[34ch] text-xl leading-tight font-semibold text-balance text-ink">{subtitle}</p> : null}

              {formShown ? (
                <form className="grid gap-1" onSubmit={saveStart}>
                  <label className={ui.label} htmlFor={dateField}>
                    First day of week 1
                  </label>
                  <div className="flex flex-wrap gap-2">
                    <input
                      id={dateField}
                      className={DATE_FIELD}
                      type="date"
                      required
                      max={LAST_DAY}
                      value={draft}
                      aria-invalid={problem ? true : undefined}
                      aria-describedby={problem ? dateProblem : undefined}
                      onChange={(event) => {
                        setDraft(event.target.value);
                        setRefused("");
                      }}
                      autoFocus={editing}
                    />
                    {/* The one filled button in the band: the next thing to do. */}
                    <Button type="submit" variant="primary">
                      {started ? "Save the start date" : "Start the plan"}
                    </Button>
                    {started && study.startDate ? (
                      <Button
                        variant="inverse"
                        onClick={() => {
                          setEditing(false);
                          setRefused("");
                          setDraft(study.startDate ?? isoDay(now));
                        }}
                      >
                        Keep {formatDay(study.startDate)}
                      </Button>
                    ) : null}
                  </div>
                  {problem ? (
                    <p id={dateProblem} className="max-w-[44ch] text-sm leading-snug font-semibold text-redline" role="alert">
                      {problem}
                    </p>
                  ) : null}
                </form>
              ) : null}
              <p className="visually-hidden" role="status">
                {saved}
              </p>

              <div className="mt-1 flex flex-wrap items-center gap-2">
                {resume ? (
                  <ButtonLink to={`/handbook/${resume.id}`} variant={formShown ? "inverse" : "primary"}>
                    <BookOpen size={16} aria-hidden="true" />
                    Continue reading
                  </ButtonLink>
                ) : null}
                <ButtonLink to="/quiz" variant="inverse">
                  Start a quiz
                </ButtonLink>
                {review ? (
                  <ButtonLink to="/critique" variant="inverse">
                    See the critique
                  </ButtonLink>
                ) : null}
                {resume ? <p className="ml-1 text-xs text-ink-2">{lastOpened ? `You last opened ${sectionLabel(resume)}.` : `Reading starts at ${sectionLabel(resume)}.`}</p> : null}
              </div>
            </div>

            {rings.length > 0 ? (
              // Four rings in a row on a slip of paper, where their tracks show; two by two on a phone.
              <div
                className="grid w-fit max-w-full grid-cols-[repeat(4,auto)] items-start justify-start gap-4 rounded-xl border border-brand-line bg-paper p-4 @max-[25rem]/home:w-full @max-[25rem]/home:grid-cols-[repeat(2,auto)] @max-[25rem]/home:justify-around"
                role="group"
                aria-label="Your progress"
              >
                {rings.map((ring) => (
                  <Ring key={ring.label} value={ring.value} max={ring.max} label={ring.label} size={76} />
                ))}
              </div>
            ) : null}
          </Reveal>

          {groups.length > 0 ? <WeekStrip groups={groups} position={position} /> : null}
        </header>

        {groups.map((group) => (
          <Tabs.Content key={group.block.key} value={group.block.key} className="min-w-0 rounded-b-2xl">
            <RowDetail group={group} row={rowOf(group.block.key)} position={position} study={study} now={now} animate={chosen !== null} />
          </Tabs.Content>
        ))}
      </Tabs.Root>

      {groups.length > 0 && original.length > 0 ? (
        // The toggle for the original plan: a slim card that opens into the comparison.
        <div className={cx(ui.card, "min-w-0 px-4 py-3")}>
          <Disclosure label="Compare with the handbook's original plan">
            <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-8 pt-2">
              <PlanCalendars original={original} revised={revised} legend />
              <h2 className="visually-hidden">The original plan, phase by phase</h2>
              <PhaseRoute plan={studyPlan} progress={progress} review={review} />
            </div>
          </Disclosure>
        </div>
      ) : null}

      <ThisWeek week={position.week} planWeek={planWeek} running={position.kind === "running"} lost={lostNow} study={study} />

      {review ? <LostWeek rule={review.improvements.find((improvement) => improvement.id === LOST_WEEK.improvement)?.action} study={study} position={position} now={now} /> : null}

      {groups.length === 0 ? (
        studyPlan.phases.length > 0 ? (
          <Panel title="The handbook's 12-week plan" headingLevel={2}>
            <PhaseRoute plan={studyPlan} progress={progress} review={review} />
          </Panel>
        ) : (
          <EmptyState title="The study plan has not been loaded">The file content/study-plan.json is missing or empty. Restore it, then run npm run validate.</EmptyState>
        )
      ) : null}
    </div>
  );
}
