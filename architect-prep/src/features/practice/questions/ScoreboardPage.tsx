/**
 * The scoreboard (critique, improvement A4): every interview question as a cell, passed or missed, against the
 * 80% pass mark. Choose a cell to see the question, its pointer and its attempts, and to practise it on the spot.
 * The seven behavioral questions the handbook gives no pointer for take one the learner writes here.
 *
 * Another page can open a practice run by linking to /practice/scoreboard?practise=<section id or question id>.
 */
import { ChartNoAxesColumn, Check, CircleDot, Eye, EyeOff, Flag, Hourglass, LayoutGrid, MousePointerClick, PencilLine, Play, Repeat, Timer, TrendingDown, X, type LucideIcon } from "lucide-react";
import { useAnimate, useReducedMotion } from "motion/react";
import { ToggleGroup } from "radix-ui";
import { useEffect, useId, useRef, useState, type CSSProperties, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { getSection, type SectionId } from "../../../lib/content.ts";
import { PHASES, phaseLines, type PhaseLine } from "../../../lib/practice.ts";
import { DESIGN_MAX, DESIGN_PASS, PASS_MARK, designTotal, getStudy, missList, overallScore, sectionScore, setCustomPointer, useStudy, type Study } from "../../../lib/study.ts";
import { Bars, Button, InlineText, Panel, Reveal, Ring, Sheet, cx, plainText, ui, type TitleBlockCell } from "../../../ui/index.ts";
import { AttemptDots, Band, BandButton, CAPTION, MARK, STACK, STATUS, StatusChip, StatusLegend } from "./parts.tsx";
import { OWN_POINT_COUNT, joinOwnPoints, ownPoints, pointsFor } from "./pointer.ts";
import { QuestionRun } from "./QuestionRun.tsx";
import { RunSummary } from "./RunSummary.tsx";
import { getQuestion, questionItems, sectionShort, tallyBars, type RunItem, type RunResult } from "./run.ts";
import { boardRows, lowestSection, modulesAtPassMark, practiceIds, scoredSections, sectionTallies, studiedSections, type BoardCell, type BoardRow } from "./scores.ts";

const PASS_PERCENT = Math.round(PASS_MARK * 100);

// What the band says beside its rings: a name in large type, then a line about it.
const CALLOUT_NAME = "text-2xl leading-tight font-extrabold tracking-tight tabular-nums text-ink";
const CALLOUT_NOTE = "text-sm text-ink-2";

type ActiveRun = { id: number; label: string; items: RunItem[]; single: boolean };
let runCount = 0;

/** A practice run for one question, or for what is still open in a section. Null when the target is neither. */
function buildRun(target: string | null): ActiveRun | null {
  if (!target) return null;
  const study = getStudy();
  if (getQuestion(target)) return { id: ++runCount, label: "Practise this question", items: questionItems([target], study.customPointers), single: true };
  const section = scoredSections.find((candidate) => candidate.id === target);
  if (!section) return null;
  const items = questionItems(practiceIds(study, section.id), study.customPointers);
  return items.length > 0 ? { id: ++runCount, label: `Practise ${sectionShort(section.id)}`, items, single: false } : null;
}

export function ScoreboardPage() {
  const study = useStudy();
  const [params] = useSearchParams();
  const linked = useRef(params.get("practise"));
  const [selected, setSelected] = useState<string | null>(null);
  const [run, setRun] = useState<ActiveRun | null>(() => buildRun(linked.current));
  const [summary, setSummary] = useState<{ label: string; results: RunResult[] } | null>(null);
  const [message, setMessage] = useState("");
  const side = useRef<HTMLDivElement>(null);
  const focusSide = useRef(false);
  const [now] = useState(() => Date.now());

  const rows = boardRows(study);
  const overall = overallScore(study);
  const modules = modulesAtPassMark(study);
  const waiting = missList(study).length;
  // Only what has been studied is ranked: two baseline questions do not make a later module the lowest.
  const lowest = lowestSection(study, now);
  const nothingStudied = studiedSections(study, now).length === 0;
  const columns = Math.max(...rows.map((row) => row.cells.length));
  const needPointer = rows.flatMap((row) => row.cells).filter((cell) => cell.needsPointer);
  const chosenRow = rows.find((row) => row.cells.some((cell) => cell.id === selected));
  const chosen = chosenRow?.cells.find((cell) => cell.id === selected);

  const start = (target: string) => {
    const next = buildRun(target);
    if (!next) return;
    setSummary(null);
    setMessage("");
    setRun(next);
  };

  const finish = (results: RunResult[]) => {
    const ended = run;
    setRun(null);
    if (!ended) return;
    if (ended.single) {
      // Back to the question, which now carries its new mark.
      const result = results[0];
      setSelected(ended.items[0]?.questionId ?? null);
      setMessage(result ? `Saved as ${result.passed ? "passed" : "missed"}.` : "");
      focusSide.current = true;
      return;
    }
    setSummary({ label: ended.label, results });
  };

  const choose = (id: string | null) => {
    setSelected(id);
    setSummary(null);
    setMessage("");
  };

  // After a one-question run the panel beside the grid takes focus again.
  useEffect(() => {
    if (!focusSide.current || run) return;
    focusSide.current = false;
    side.current?.focus({ preventScroll: true });
  }, [run]);

  // A run opened by a link from another page: bring it into view once the page has settled at the top.
  useEffect(() => {
    if (!linked.current) return;
    const timer = window.setTimeout(() => side.current?.scrollIntoView?.({ block: "start" }), 80);
    return () => window.clearTimeout(timer);
  }, []);

  const cells: TitleBlockCell[] = [
    { label: "Passed", value: `${overall.passed} of ${overall.total}` },
    { label: `At ${PASS_PERCENT}%`, value: `${modules.met} of ${modules.total} modules` },
    { label: "Re-ask list", value: waiting },
    { label: "Pass mark", value: `${PASS_PERCENT}% of a module` },
  ];

  const rounds = study.designRounds;
  const bestRound = rounds.length > 0 ? Math.max(...rounds.map(designTotal)) : null;

  return (
    <Sheet kicker="Practice" title="Scoreboard" titleBlock={cells}>
      <Reveal className={STACK}>
        <Band label="Where you stand">
          {/* Two rings and what to do about them. On a narrow sheet the rings sit side by side and the words go beneath. */}
          <div className="grid grid-cols-[auto_auto_minmax(0,1fr)] items-center gap-x-8 gap-y-4 @max-[46rem]/sheet:grid-cols-2 @max-[46rem]/sheet:justify-items-center">
            <Ring value={overall.passed} max={overall.total} label="Questions passed" size={124} />
            <Ring value={modules.met} max={modules.total} label={`Modules at ${PASS_PERCENT}%`} size={124} />
            <div className="grid min-w-0 justify-items-start gap-2 border-l border-brand-line pl-6 @max-[46rem]/sheet:col-span-full @max-[46rem]/sheet:justify-self-stretch @max-[46rem]/sheet:border-t @max-[46rem]/sheet:border-l-0 @max-[46rem]/sheet:pt-4 @max-[46rem]/sheet:pl-0">
              {lowest ? (
                <>
                  <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-redline">
                    <TrendingDown size={16} aria-hidden="true" /> Lowest so far
                  </p>
                  <p className={CALLOUT_NAME}>
                    {sectionShort(lowest.section.id)}: {lowest.score.percent}%
                  </p>
                  <p className={CALLOUT_NOTE}>
                    {lowest.score.passed} of {lowest.score.total} passed. Give it next week's out-loud time.
                  </p>
                  <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
                    <BandButton disabled={Boolean(run)} onClick={() => start(lowest.section.id)}>
                      <Play size={18} aria-hidden="true" />
                      Practise {sectionShort(lowest.section.id)}
                    </BandButton>
                    <Link to={`/handbook/${lowest.section.id}?view=questions`}>Open its questions</Link>
                  </div>
                </>
              ) : overall.tried === 0 ? (
                <>
                  <p className={CALLOUT_NAME}>Nothing tried yet</p>
                  <p className={CALLOUT_NOTE}>Every answer you mark fills a cell below.</p>
                  <Link to="/practice/baseline">Start with the cold baseline</Link>
                </>
              ) : nothingStudied ? (
                <>
                  <p className={CALLOUT_NAME}>No module finished yet</p>
                  <p className={CALLOUT_NOTE}>A module is ranked here once you have studied it. The baseline is only a first sort.</p>
                  <Link to="/practice/baseline">Open the cold baseline</Link>
                </>
              ) : (
                <>
                  <p className={CALLOUT_NAME}>Everything studied is at {PASS_PERCENT}%</p>
                  <p className={CALLOUT_NOTE}>Take the next module, or keep the old ones warm.</p>
                  <Link to="/practice/re-ask">Open the weekly re-ask</Link>
                </>
              )}
            </div>
          </div>
        </Band>

        <PhaseStrip study={study} now={now} />

        <Panel title="By module" icon={ChartNoAxesColumn} headingLevel={2}>
          <Bars rows={tallyBars(sectionTallies(study))} unit="%" />
          <p className={CAPTION}>The line on each bar is the {PASS_PERCENT}% pass mark.</p>
        </Panel>

        {/* The grid, and beside it the question chosen from it. One column on a narrow sheet. */}
        <div className="grid grid-cols-[minmax(0,1fr)_minmax(19rem,25rem)] items-start gap-4 @max-[58rem]/sheet:grid-cols-1">
          {/* The panel is a container named "board": its rows and cells are laid out by its own width. */}
          <Panel title="Every question" icon={LayoutGrid} headingLevel={2} className="@container/board">
            <ul className="grid" style={{ "--columns": columns } as CSSProperties}>
              {rows.map((row) => (
                <Row key={row.section.id} row={row} selected={selected} busy={Boolean(run)} onChoose={choose} />
              ))}
            </ul>
            <StatusLegend
              extra={[
                { icon: Repeat, label: "On the re-ask list" },
                { icon: PencilLine, label: "Needs your pointer" },
              ]}
            />
            {needPointer.length > 0 ? (
              <p className="flex flex-wrap items-center gap-2 text-sm text-ink">
                {/* The icon sits in the line of words, so the two wrap together and the button goes beneath them. */}
                <span>
                  <PencilLine className="mr-1.5 inline align-[-3px] text-brand" size={16} aria-hidden="true" />
                  {needPointer.length} behavioral {needPointer.length === 1 ? "question has" : "questions have"} no pointer yet.
                </span>
                <Button size="sm" disabled={Boolean(run)} onClick={() => choose(needPointer[0]!.id)}>
                  Write the next one
                </Button>
              </p>
            ) : null}
          </Panel>

          {/*
            Beside the grid it stays in view while the rows scroll, and a long checklist scrolls inside it.
            The negative margin and the padding leave room for the focus ring of what is inside, which the scroll box would clip.
          */}
          <div
            className="sticky top-16 -m-1 grid max-h-[calc(100vh-4.75rem)] min-w-0 scroll-mt-16 gap-3 overflow-y-auto rounded-xl p-1 [scrollbar-width:thin] @max-[58rem]/sheet:static @max-[58rem]/sheet:max-h-none @max-[58rem]/sheet:overflow-y-visible"
            ref={side}
            tabIndex={-1}
            role="region"
            aria-label="The question you chose"
          >
            {run ? (
              <div className="min-w-0">
                <QuestionRun key={run.id} label={run.label} items={run.items} onItem={(item) => setSelected(item.questionId ?? null)} onFinish={finish} />
              </div>
            ) : summary ? (
              <div className="min-w-0">
                <RunSummary
                  title={summary.label}
                  results={summary.results}
                  actions={
                    <Button variant="primary" onClick={() => setSummary(null)}>
                      Back to the scoreboard
                    </Button>
                  }
                />
              </div>
            ) : chosen && chosenRow ? (
              <QuestionDetail key={chosen.id} cell={chosen} sectionId={chosenRow.section.id} study={study} onPractise={() => start(chosen.id)} />
            ) : (
              <div className="grid justify-items-start gap-2 rounded-xl border border-dashed border-line px-4 py-6 text-sm text-ink-2">
                <MousePointerClick className="text-brand" size={22} aria-hidden="true" />
                <p>Choose a cell to see its question, pointer and attempts.</p>
              </div>
            )}
            <p className="visually-hidden" role="status">
              {message}
            </p>
          </div>
        </div>

        <p className={cx(ui.card, "flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3 text-sm text-ink")}>
          <Timer className="flex-none text-brand" size={18} aria-hidden="true" />
          <span className="min-w-0 grow basis-48">
            {bestRound === null ? "No design round scored yet." : `${rounds.length} design ${rounds.length === 1 ? "round" : "rounds"} scored, best ${bestRound} of ${DESIGN_MAX}.`} A design passes at {DESIGN_PASS} of {DESIGN_MAX}.
          </span>
          <Link to="/practice/design-round">See your design scores</Link>
        </p>
      </Reveal>
    </Sheet>
  );
}

/* ---------------- Phase by phase ---------------- */

type Stamp = "pass" | "fail" | "running" | "ahead";
/** The stamp: pass or fail once the phase is over, running or ahead until then. Always an icon and a word. `chip` is its look, `fill` the phase's meter. */
const STAMPS: Record<Stamp, { label: string; icon: LucideIcon; chip: string; fill: string }> = {
  pass: { label: "Pass", icon: Check, chip: "border-stamp-line bg-stamp-tint text-stamp", fill: "bg-stamp" },
  fail: { label: "Fail", icon: X, chip: "border-redline-line bg-redline-tint text-redline", fill: "bg-redline" },
  running: { label: "Running", icon: CircleDot, chip: "border-brand-line bg-brand-tint text-brand-ink", fill: "bg-brand" },
  ahead: { label: "Ahead", icon: Hourglass, chip: "border-line bg-paper text-ink-2", fill: "bg-ink-3" },
};

/** A phase is stamped pass or fail only once its weeks are over. Until then it is running, or still ahead. */
const stampOf = (line: PhaseLine): Stamp => (line.state === "over" ? (line.meets ? "pass" : "fail") : line.state);
const weeksOf = (line: PhaseLine) => (line.weeks[0] === line.weeks[1] ? `Week ${line.weeks[0]}` : `Weeks ${line.weeks[0]}-${line.weeks[1]}`);

/**
 * One pass-or-fail line per study phase (improvement A4): the phase's questions passed as a meter against the 80%
 * mark, and a chip for each of its modules, since the mark is 80% of each module and one weak module fails the line.
 */
function PhaseStrip({ study, now }: { study: Study; now: number }) {
  const lines = phaseLines(study, now);
  return (
    <Panel title="Phase by phase" icon={Flag} headingLevel={2} action={study.startDate ? null : <Link to="/">Set your start date</Link>}>
      <ol className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,13.5rem),1fr))] gap-3">
        {lines.map((line) => {
          const stamp = stampOf(line);
          const { label, icon: Icon, chip, fill } = STAMPS[stamp];
          const phaseModules = PHASES.find((phase) => phase.id === line.id)?.modules ?? [];
          return (
            <li key={line.id} className={cx(ui.well, "grid min-w-0 content-start gap-2 p-3")} data-stamp={stamp}>
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold tabular-nums text-ink-2">{weeksOf(line)}</span>
                <span className={cx("inline-flex items-center gap-1 rounded-full border py-0.5 pr-2 pl-1.5 text-xs font-bold whitespace-nowrap", chip)} data-stamp={stamp}>
                  <Icon size={13} strokeWidth={2.8} aria-hidden="true" />
                  {label}
                </span>
              </div>
              <h3 className="text-base leading-tight">{line.name}</h3>
              <span className="relative my-1 block h-2 rounded-full bg-line" role="img" aria-label={`${line.name}: ${line.passed} of ${line.total} questions passed, ${line.percent}%`}>
                <span className={cx("block h-full rounded-full transition-[width] duration-200", fill)} style={{ width: `${Math.min(100, line.percent)}%` }} />
                {/* The pass mark: a thin ink line across the meter. */}
                <span className="absolute -inset-y-1 w-0.5 bg-ink" style={{ left: `${PASS_PERCENT}%` }} />
              </span>
              <p className="text-xs tabular-nums text-ink-2">
                <strong className="mr-1 text-xl leading-none font-extrabold text-ink">{line.percent}%</strong> {line.passed} of {line.total}
              </p>
              <ul className="flex flex-wrap gap-1" aria-label={`${line.name}, module by module`}>
                {phaseModules.map((id) => {
                  const score = sectionScore(study, id);
                  return (
                    <li
                      key={id}
                      className="inline-flex items-center gap-1 rounded-full border border-line bg-paper px-2 py-px text-[0.72rem] font-semibold tabular-nums text-ink-2 data-[met=true]:border-stamp-line data-[met=true]:bg-stamp-tint data-[met=true]:text-stamp"
                      data-met={score.meetsPassMark ? "true" : "false"}
                    >
                      M{getSection(id)?.number ?? ""} {score.percent}%
                      {score.meetsPassMark ? <Check size={11} strokeWidth={3.2} aria-hidden="true" /> : null}
                      <span className="visually-hidden">{score.meetsPassMark ? ", at the pass mark" : ", under the pass mark"}</span>
                    </li>
                  );
                })}
              </ul>
            </li>
          );
        })}
      </ol>
      <p className={CAPTION}>The line on each meter is the {PASS_PERCENT}% mark. A phase passes when each of its modules is at it.</p>
    </Panel>
  );
}

/* ---------------- The grid ---------------- */

function Row({ row, selected, busy, onChoose }: { row: BoardRow; selected: string | null; busy: boolean; onChoose: (id: string | null) => void }) {
  const id = row.section.id;
  const name = sectionShort(id);
  const mine = row.cells.some((cell) => cell.id === selected);
  return (
    // A narrow board: the module's name moves above its cells.
    <li className="grid grid-cols-[6rem_minmax(0,1fr)] items-center gap-x-3 gap-y-2 border-b border-line-2 py-1.5 last:border-b-0 @max-[34rem]/board:grid-cols-1">
      <div className="grid min-w-0 @max-[34rem]/board:flex @max-[34rem]/board:items-baseline @max-[34rem]/board:gap-2">
        <Link id={`board-${id}`} to={`/handbook/${id}?view=questions`} className="text-sm font-bold whitespace-nowrap text-ink no-underline hover:text-brand-ink hover:underline" title={plainText(row.section.title)}>
          {name}
        </Link>
        <span className="inline-flex items-center gap-1 text-xs tabular-nums text-ink-2 data-[met=true]:font-bold data-[met=true]:text-stamp" data-met={row.score.meetsPassMark ? "true" : "false"}>
          {row.score.percent}%{row.score.meetsPassMark ? <Check size={12} strokeWidth={3.2} aria-hidden="true" /> : null}
          <span className="visually-hidden">{row.score.meetsPassMark ? ", at the pass mark" : `, ${row.score.passed} of ${row.score.total} passed`}</span>
        </span>
      </div>
      {/*
        One tab stop a row; the arrow keys move along it. Every row uses the same columns, so question 3 of one module
        sits under question 3 of the next. On a phone: five cells a line, so each stays big enough to tap.
      */}
      <ToggleGroup.Root
        type="single"
        className="grid grid-cols-[repeat(var(--columns,10),minmax(0,2.5rem))] gap-[0.28rem] perspective-[30rem] @max-[22rem]/board:grid-cols-[repeat(5,minmax(0,2.75rem))]"
        value={mine ? (selected ?? "") : ""}
        onValueChange={(value) => onChoose(value || null)}
        aria-labelledby={`board-${id}`}
        disabled={busy}
      >
        {row.cells.map((cell) => (
          <Cell key={cell.id} cell={cell} where={name} />
        ))}
      </ToggleGroup.Root>
    </li>
  );
}

/** One question. It turns over when its mark changes, so a cell practised beside the grid is seen to flip. */
function Cell({ cell, where }: { cell: BoardCell; where: string }) {
  const calm = useReducedMotion();
  const [scope, animate] = useAnimate<HTMLButtonElement>();
  const previous = useRef(cell.status);
  useEffect(() => {
    if (previous.current === cell.status) return;
    previous.current = cell.status;
    if (!calm && scope.current) void animate(scope.current, { rotateX: [90, 0], scale: [1.2, 1] }, { duration: 0.4, ease: "easeOut" });
  }, [cell.status, calm, animate, scope]);

  const { icon: Icon, label } = STATUS[cell.status];
  const words = `${where}, question ${cell.number}: ${label.toLowerCase()}${cell.onReaskList ? ", on the re-ask list" : ""}${cell.needsPointer ? ", needs your pointer" : ""}`;
  return (
    <ToggleGroup.Item
      ref={scope}
      value={cell.id}
      // Its mark is its colour. The chosen cell is ringed in ink, whatever its mark; the focus ring is drawn outside that one.
      className={cx(
        "relative grid aspect-square min-w-0 place-items-center content-center gap-px rounded border transition-[border-color,background-color,box-shadow] duration-150",
        "focus-visible:z-10 enabled:hover:border-brand enabled:hover:shadow-[0_2px_0_0_var(--color-brand-line)] disabled:cursor-default data-[state=on]:ring-2 data-[state=on]:ring-ink",
        MARK[cell.status],
      )}
      data-question={cell.id}
      data-status={cell.status}
      aria-label={words}
      title={plainText(cell.question)}
    >
      <Icon size={14} strokeWidth={3} aria-hidden="true" />
      <span className="text-[0.66rem] leading-none font-bold tabular-nums" aria-hidden="true">
        {cell.number}
      </span>
      {cell.onReaskList ? <Repeat className="absolute top-0.5 right-0.5 text-ochre" size={10} strokeWidth={3} aria-hidden="true" /> : null}
      {cell.needsPointer ? <PencilLine className="absolute top-0.5 left-0.5 text-brand" size={10} strokeWidth={2.6} aria-hidden="true" /> : null}
    </ToggleGroup.Item>
  );
}

/* ---------------- The chosen question ---------------- */

function QuestionDetail({ cell, sectionId, study, onPractise }: { cell: BoardCell; sectionId: SectionId; study: Study; onPractise: () => void }) {
  const [shown, setShown] = useState(false);
  const [editing, setEditing] = useState(false);
  const [note, setNote] = useState("");
  const pointerId = useId();
  const question = getQuestion(cell.id);
  if (!question) return null;
  const { points, source } = pointsFor(question, study.customPointers);
  const own = study.customPointers[cell.id] ?? "";

  const saved = (text: string) => {
    setEditing(false);
    setNote(text ? "Your pointer is saved." : "Your pointer is removed.");
  };

  return (
    <Panel title={`${sectionShort(sectionId)}, question ${cell.number}`} headingLevel={2} action={<StatusChip status={cell.status} />}>
      <p className="text-xl leading-snug font-semibold wrap-anywhere text-ink">
        <InlineText text={question.question} />
      </p>

      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <span className="label">Attempts</span>
        {cell.attempts.length > 0 ? <AttemptDots attempts={cell.attempts} /> : <span className="text-sm text-ink-2">None yet</span>}
      </div>

      {cell.onReaskList ? (
        <p className="flex items-center gap-1.5 rounded-lg border border-ochre-line bg-ochre-tint px-2.5 py-1.5 text-xs font-semibold text-ochre">
          <Repeat className="flex-none" size={15} aria-hidden="true" />
          On the re-ask list until two clean answers a week apart.
        </p>
      ) : null}

      {source === "standard" ? (
        <OwnPointer questionId={cell.id} saved="" onSaved={saved} />
      ) : (
        <div className="grid justify-items-start gap-3">
          <Button size="sm" aria-expanded={shown} aria-controls={pointerId} onClick={() => setShown(!shown)}>
            {shown ? <EyeOff size={15} aria-hidden="true" /> : <Eye size={15} aria-hidden="true" />}
            {shown ? "Hide the answer pointer" : "Show the answer pointer"}
          </Button>
          <div id={pointerId} className={cx(ui.well, "grid w-full justify-items-start gap-2 p-3")} hidden={!shown}>
            <p className="label">{source === "own" ? "Your pointer" : "Answer pointer"}</p>
            <ul className="grid list-disc gap-1.5 pl-5 font-serif leading-normal text-ink">
              {points.map((point, i) => (
                <li key={i}>
                  <InlineText text={point} />
                </li>
              ))}
            </ul>
            {source === "own" && !editing ? (
              <Button size="sm" variant="quiet" onClick={() => setEditing(true)}>
                <PencilLine size={15} aria-hidden="true" />
                Edit your pointer
              </Button>
            ) : null}
            {source === "own" && editing ? <OwnPointer questionId={cell.id} saved={own} onSaved={saved} /> : null}
          </div>
        </div>
      )}
      <p className="text-xs font-semibold text-stamp empty:hidden" role="status">
        {note}
      </p>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
        <Button variant="primary" onClick={onPractise}>
          <Play size={16} aria-hidden="true" />
          Practise now
        </Button>
        <Link to={`/handbook/${sectionId}?view=questions`}>Open in the handbook</Link>
      </div>
    </Panel>
  );
}

const OWN_HINTS = ["The situation, with its scale", "What you decided, and why", "The result, with a number"];

/** The learner's own three-point pointer for a question the handbook gives none for (improvement A4). */
function OwnPointer({ questionId, saved, onSaved }: { questionId: string; saved: string; onSaved: (text: string) => void }) {
  const fieldId = useId();
  const [lines, setLines] = useState<string[]>(() => {
    const own = ownPoints(saved);
    return Array.from({ length: Math.max(OWN_POINT_COUNT, own.length) }, (_, i) => own[i] ?? "");
  });
  const text = joinOwnPoints(lines);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    setCustomPointer(questionId, text);
    onSaved(text);
  };

  return (
    <form className="grid w-full justify-items-start gap-3" onSubmit={submit}>
      <fieldset className="grid w-full min-w-0 gap-2">
        <legend className="mb-1 inline-flex items-center gap-1.5 font-bold text-ink">
          <PencilLine size={16} aria-hidden="true" />
          Write your pointer
        </legend>
        <p className={CAPTION}>The handbook gives none here. Name three points a strong answer must hit.</p>
        <ol className="grid list-decimal gap-2 pl-5 text-sm font-bold text-ink">
          {lines.map((line, i) => (
            <li key={i}>
              <label className="visually-hidden" htmlFor={`${fieldId}-${i}`}>
                Point {i + 1}
              </label>
              <input
                id={`${fieldId}-${i}`}
                className={cx(ui.field, "font-normal")}
                type="text"
                value={line}
                maxLength={140}
                placeholder={OWN_HINTS[i]}
                autoComplete="off"
                onChange={(event) => setLines(lines.map((value, at) => (at === i ? event.target.value : value)))}
              />
            </li>
          ))}
        </ol>
      </fieldset>
      <Button type="submit" size="sm" variant="secondary" disabled={text === joinOwnPoints(ownPoints(saved))}>
        Save your pointer
      </Button>
    </form>
  );
}
