import { useEffect, useId, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import { SECTION_IDS, type Question, type SectionId } from "../../lib/content.ts";
import { overallMastery, useProgress } from "../../lib/progress.ts";
import { Button, ButtonLink, EmptyState, Sheet, cx, type TitleBlockCell } from "../../ui/index.ts";
import { QuizHistory } from "./QuizHistory.tsx";
import {
  COUNT_CHOICES,
  DIFFICULTY_FILTERS,
  DIFFICULTY_NAMES,
  buildPool,
  countWord,
  resolveCount,
  scopeLabel,
  type CountChoice,
  type DifficultyFilter,
  type QuizMode,
  type Scope,
} from "./quizEngine.ts";
import { SectionPicker, type SectionRow } from "./SectionPicker.tsx";
import { sectionName } from "./sectionNames.ts";

/** What the learner asked for: enough to build a run. */
export type QuizRequest = { pool: Question[]; count: number; mode: QuizMode; scopeLabel: string };

/** The form as the learner left it, so "Start a new quiz" can bring it back the same way. */
export type SetupChoices = {
  scopeKind: Scope["kind"];
  /** Sections ticked under "Chosen sections", kept even while another scope is selected. */
  ticked: ReadonlySet<SectionId>;
  countChoice: CountChoice;
  difficulty: DifficultyFilter;
  mode: QuizMode;
};

const LEDE = "Multiple-choice questions built from the handbook. Each answer cites the page it comes from.";
/** progress.ts keeps this many sessions, so a full list may stand for more. */
const SESSIONS_KEPT = 30;

// One option of the form: the whole card is the target, so the focus ring is drawn round the card, not the radio inside it.
const CHOICE =
  "grid grid-cols-[auto_minmax(0,1fr)] items-start gap-3 rounded-lg border p-3 transition-colors has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-brand";
const CHOICE_LOOK = {
  on: "cursor-pointer border-brand bg-brand-tint",
  open: "cursor-pointer border-line bg-paper hover:border-brand-line",
  off: "cursor-not-allowed border-line-2 bg-mist",
} as const;
// One question of the form, ruled off from the next. The legend floats so that it sits in normal flow above the options.
const GROUP = "min-w-0 border-b border-line pb-6";
const LEGEND = "float-left mb-3 w-full text-lg font-bold leading-tight tracking-tight text-ink";
const CHOICES = "clear-both grid gap-2";
const CHOICES_ACROSS = cx(CHOICES, "grid-cols-[repeat(auto-fit,minmax(9.5rem,1fr))]");

/** A radio button with its label and a line of detail, as one large target. */
function Choice({
  name,
  checked,
  disabled,
  onChange,
  label,
  note,
  controls,
}: {
  name: string;
  checked: boolean;
  disabled?: boolean;
  onChange: () => void;
  label: ReactNode;
  note?: ReactNode;
  controls?: string;
}) {
  return (
    <label className={cx(CHOICE, CHOICE_LOOK[disabled ? "off" : checked ? "on" : "open"])}>
      <input
        type="radio"
        className="mt-0.5 size-4.5 cursor-[inherit] accent-brand focus-visible:outline-none"
        name={name}
        checked={checked}
        disabled={disabled}
        onChange={onChange}
        aria-controls={controls}
      />
      <span className="grid min-w-0 gap-0.5">
        <span className={cx("font-semibold leading-snug", disabled ? "text-ink-2" : "text-ink")}>{label}</span>
        {note ? <span className="text-xs leading-snug tabular-nums text-ink-2">{note}</span> : null}
      </span>
    </label>
  );
}

/**
 * The quiz's front page: what to practise, how many questions, how hard, and in which mode.
 * An option that would give no questions is disabled and says why, unless it is the one already chosen,
 * in which case "Start quiz" is disabled and says why instead.
 */
export function QuizSetup({
  bank,
  initialScope,
  initial,
  focusTitle,
  onStart,
}: {
  bank: readonly Question[];
  /** Read from the address, e.g. /quiz?sections=module-04 or /quiz?mode=missed. */
  initialScope: Scope;
  /** The choices this form last started a quiz with. When given, they come before the address. */
  initial?: SetupChoices;
  /** True when the learner came back here from results, so focus should land on this page's title. */
  focusTitle: boolean;
  /** Called with the run to build and the choices that produced it. */
  onStart: (request: QuizRequest, choices: SetupChoices) => void;
}) {
  const progress = useProgress();
  const history = progress.quiz;
  const ids = useId();

  const playable = useMemo(() => buildPool(bank, { kind: "all" }, "any"), [bank]);
  const sectionRows: SectionRow[] = useMemo(
    () =>
      SECTION_IDS.flatMap((id) => {
        const count = playable.filter((question) => question.sectionId === id).length;
        return count > 0 ? [{ id, count }] : [];
      }),
    [playable],
  );

  const [scopeKind, setScopeKind] = useState<Scope["kind"]>(initial?.scopeKind ?? initialScope.kind);
  const [ticked, setTicked] = useState<ReadonlySet<SectionId>>(() => {
    const listed = new Set(sectionRows.map((row) => row.id));
    const wanted = initial ? [...initial.ticked] : initialScope.kind === "sections" ? initialScope.sectionIds : [];
    return new Set(wanted.filter((id) => listed.has(id)));
  });
  const [countChoice, setCountChoice] = useState<CountChoice>(initial?.countChoice ?? 10);
  const [difficulty, setDifficulty] = useState<DifficultyFilter>(initial?.difficulty ?? "any");
  const [mode, setMode] = useState<QuizMode>(initial?.mode ?? "practice");

  const title = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!focusTitle) return;
    window.scrollTo(0, 0);
    title.current?.focus({ preventScroll: true });
  }, [focusTitle]);

  const scope: Scope = useMemo(
    () => (scopeKind === "sections" ? { kind: "sections", sectionIds: SECTION_IDS.filter((id) => ticked.has(id)) } : { kind: scopeKind }),
    [scopeKind, ticked],
  );
  const countIn = (candidate: Scope, level: DifficultyFilter = "any") => buildPool(bank, candidate, level, history).length;
  const missedCount = countIn({ kind: "missed" });
  const unseenCount = countIn({ kind: "unseen" });
  const pool = useMemo(() => buildPool(bank, scope, difficulty, history), [bank, scope, difficulty, history]);
  const available = pool.length;
  const count = resolveCount(countChoice, available);
  const overall = overallMastery(progress);

  /** Why the quiz cannot start, in words that say what to change. */
  const blocked = (): string => {
    if (scopeKind === "sections" && ticked.size === 0) return "Tick at least one section to start.";
    if (scopeKind === "missed" && missedCount === 0) return "You have no wrong answers on record. Choose something else to practise.";
    if (scopeKind === "unseen" && unseenCount === 0) return "You have tried every question. Choose something else to practise.";
    if (difficulty !== "any") return `This selection has no ${DIFFICULTY_NAMES[difficulty].toLowerCase()} questions. Choose another difficulty.`;
    return "This selection has no questions. Choose something else to practise.";
  };
  const startNote =
    count === 0
      ? blocked()
      : mode === "exam"
        ? `${countWord(count, "question")} with ${countWord(count, "minute")} on the clock.`
        : `${countWord(count, "question")}, with the answer after each one.`;

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (count === 0) return;
    onStart({ pool, count, mode, scopeLabel: scopeLabel(scope, difficulty, sectionName) }, { scopeKind, ticked, countChoice, difficulty, mode });
  };

  const titleNode = (
    <span ref={title} tabIndex={-1} className="rounded-lg">
      Practice quiz
    </span>
  );

  if (playable.length === 0) {
    return (
      <Sheet title={titleNode} lede={LEDE}>
        <EmptyState
          title="The question bank is empty"
          action={
            <ButtonLink to="/" variant="primary">
              Go to the 12-week plan
            </ButtonLink>
          }
        >
          <p>
            No quiz questions have been added yet. They are read from the JSON files in the <code>content/quiz</code> folder, one file for each
            handbook section. Add them, then reload this page. Until then the handbook, the plan and Ask Claude all work without them.
          </p>
        </EmptyState>
      </Sheet>
    );
  }

  const cells: TitleBlockCell[] = [
    { label: "Questions in the bank", value: playable.length },
    { label: "Answered so far", value: overall.answered },
    { label: "Right on the last try", value: overall.correct },
    { label: "Sessions taken", value: progress.sessions.length >= SESSIONS_KEPT ? `${SESSIONS_KEPT} or more` : progress.sessions.length },
  ];
  const sectionsId = `${ids}-sections`;
  const startNoteId = `${ids}-start`;
  const unavailable = initialScope.kind === "sections" ? initialScope.sectionIds.filter((id) => !sectionRows.some((row) => row.id === id)) : [];

  return (
    <Sheet title={titleNode} lede={LEDE} titleBlock={cells}>
      <div className="grid min-w-0 gap-8">
        <form className="grid max-w-[46rem] min-w-0 gap-6" onSubmit={onSubmit}>
          <fieldset className={GROUP}>
            <legend className={LEGEND}>What to practise</legend>
            <div className={CHOICES}>
              <Choice
                name={`${ids}-scope`}
                checked={scopeKind === "all"}
                onChange={() => setScopeKind("all")}
                label="Everything"
                note={countWord(playable.length, "question")}
              />
              <Choice
                name={`${ids}-scope`}
                checked={scopeKind === "missed"}
                disabled={missedCount === 0 && scopeKind !== "missed"}
                onChange={() => setScopeKind("missed")}
                label="Questions I got wrong"
                note={
                  missedCount > 0
                    ? `${countWord(missedCount, "question")} whose last try was wrong`
                    : overall.answered === 0
                      ? "None yet: you have not answered a question"
                      : "None: your last try was right on every question you have answered"
                }
              />
              <Choice
                name={`${ids}-scope`}
                checked={scopeKind === "unseen"}
                disabled={unseenCount === 0 && scopeKind !== "unseen"}
                onChange={() => setScopeKind("unseen")}
                label="Questions I have not seen"
                note={unseenCount > 0 ? countWord(unseenCount, "question") : "None: you have tried every question"}
              />
              <Choice
                name={`${ids}-scope`}
                checked={scopeKind === "sections"}
                onChange={() => setScopeKind("sections")}
                label="Chosen sections"
                note={
                  scopeKind === "sections"
                    ? `${ticked.size} of ${sectionRows.length} ticked`
                    : `${countWord(sectionRows.length, "section has", "sections have")} questions`
                }
                controls={scopeKind === "sections" ? sectionsId : undefined}
              />
            </div>
            {scopeKind === "sections" ? (
              <SectionPicker id={sectionsId} rows={sectionRows} ticked={ticked} onChange={setTicked} progress={progress} unavailable={unavailable} />
            ) : null}
          </fieldset>

          <fieldset className={GROUP}>
            <legend className={LEGEND}>How many</legend>
            <div className={CHOICES_ACROSS}>
              {COUNT_CHOICES.map((choice) => (
                <Choice
                  key={choice}
                  name={`${ids}-count`}
                  checked={countChoice === choice}
                  onChange={() => setCountChoice(choice)}
                  label={choice === "all" ? (available > 0 ? `All ${countWord(available, "question")}` : "All questions") : `${choice} questions`}
                  note={choice !== "all" && available > 0 && choice > available ? `Only ${available} match, so you get ${available}` : undefined}
                />
              ))}
            </div>
          </fieldset>

          <fieldset className={GROUP}>
            <legend className={LEGEND}>Difficulty</legend>
            <div className={CHOICES_ACROSS}>
              {DIFFICULTY_FILTERS.map((level) => {
                const matching = countIn(scope, level);
                return (
                  <Choice
                    key={level}
                    name={`${ids}-difficulty`}
                    checked={difficulty === level}
                    disabled={matching === 0 && difficulty !== level}
                    onChange={() => setDifficulty(level)}
                    label={level === "any" ? "Any" : `${DIFFICULTY_NAMES[level]} (${level})`}
                    note={matching > 0 ? countWord(matching, "question") : "None in this selection"}
                  />
                );
              })}
            </div>
          </fieldset>

          <fieldset className={GROUP}>
            <legend className={LEGEND}>Mode</legend>
            <div className={CHOICES}>
              <Choice
                name={`${ids}-mode`}
                checked={mode === "practice"}
                onChange={() => setMode("practice")}
                label="Practice: see the answer after each question"
              />
              <Choice
                name={`${ids}-mode`}
                checked={mode === "exam"}
                onChange={() => setMode("exam")}
                label="Timed exam: one minute per question, answers at the end"
              />
            </div>
          </fieldset>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <Button variant="primary" type="submit" disabled={count === 0} aria-describedby={startNoteId}>
              Start quiz
            </Button>
            <p id={startNoteId} className={cx("flex-[1_1_14rem] text-sm tabular-nums", count === 0 ? "font-semibold text-ink" : "text-ink-2")} role="status">
              {startNote}
            </p>
          </div>
        </form>

        <QuizHistory progress={progress} />
      </div>
    </Sheet>
  );
}
