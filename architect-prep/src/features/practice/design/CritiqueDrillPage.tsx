import { History, Layers, Play, ScanSearch, Trash2, TriangleAlert, Wrench } from "lucide-react";
import { MotionConfig } from "motion/react";
import { RadioGroup } from "radix-ui";
import { useEffect, useId, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { useScreenContext } from "../../../lib/chat.ts";
import { countOf, weeklyDrills } from "../../../lib/practice.ts";
import { currentWeek, getStudy, removeDrill, useStudy, type Drill } from "../../../lib/study.ts";
import { Button, EmptyState, Panel, Reveal, Ring, Sheet, Tag, cx, ui, type TitleBlockCell } from "../../../ui/index.ts";
import { CodeReview, REVIEW_ID } from "./CodeReview.tsx";
import { DRILLS_TARGET, DRILL_MINUTES, DRILL_WEEKS, FLAGSHIP_SUBJECT, REVIEW_WEEK, failureModesOf, missingOf, reviewStanding, suggestDrill } from "./drill.ts";
import { DrillRun, type DrillSubject } from "./DrillRun.tsx";
import { caseLabel, cases, flagshipCase } from "./handbook.ts";
import { ConfirmDialog, FlowInline, dayLabel, shared, useAnnouncer } from "./parts.tsx";

// One of the three things the drill asks for: an icon, a bold name, then a line under it.
const METHOD = cx(ui.well, "grid grid-cols-[auto_minmax(0,1fr)] items-start gap-3 p-3 text-xs leading-snug text-ink-2");
const METHOD_NAME = "block text-sm font-bold text-ink";
const METHOD_ICON = "text-brand";

/** The five cases, then the learner's own platform, which the critique asks to be drilled once. */
const SUBJECTS: DrillSubject[] = [
  ...cases.map((item) => ({ id: item.id, label: caseLabel(item), item, flagship: false })),
  ...(flagshipCase ? [{ id: "flagship", label: FLAGSHIP_SUBJECT, item: flagshipCase, flagship: true }] : []),
];

const weekLabel = (week: number | null) => (week === null ? "No start date" : week === 0 ? "Before week 1" : week > 12 ? "Plan finished" : `Week ${week}`);

/** Past drills, newest first, with a way to remove one. */
function PastDrills({ drills, onRemoved }: { drills: Drill[]; onRemoved: (message: string) => void }) {
  const [removing, setRemoving] = useState<Drill | null>(null);
  // Removing a drill removes the button that asked for it, so focus comes back to the list as a whole.
  const list = useRef<HTMLDivElement>(null);
  return (
    <div ref={list} tabIndex={-1} role="group" aria-label="Past drills" className={shared.pastWrap}>
      {drills.length === 0 ? <EmptyState title="No drills yet">Each drill you save is listed here with what you found.</EmptyState> : null}
      {/* With no drills the list is empty, and draws no rule under the empty state. */}
      <ol className="grid border-t border-line empty:hidden" aria-label="Past drills, newest first">
        {[...drills].reverse().map((drill) => {
          const missing = missingOf(drill);
          const modes = failureModesOf(drill);
          return (
            // In a narrow sheet the date and the remove button share the first line, and what was found goes underneath.
            <li key={drill.id} className="grid grid-cols-[4.5rem_minmax(0,1fr)_auto] items-start gap-x-4 gap-y-2 border-b border-line py-3 @max-[34rem]/sheet:grid-cols-[minmax(0,1fr)_auto]">
              <p className="text-xs font-semibold tabular-nums text-ink-2 @max-[34rem]/sheet:self-center">
                <time dateTime={new Date(drill.at).toISOString()}>{dayLabel(drill.at)}</time>
              </p>
              <div className="grid min-w-0 gap-1.5 @max-[34rem]/sheet:col-span-full @max-[34rem]/sheet:row-start-2">
                <p className="leading-snug font-semibold text-ink">{drill.subject}</p>
                <p className="flex flex-wrap gap-1.5">
                  {missing.length === 0 ? <Tag>No layer marked missing</Tag> : missing.map((name) => <Tag key={name} tone="redline">Missing: {name}</Tag>)}
                  <Tag tone={drill.antiPatterns.length > 0 ? "ochre" : "neutral"}>
                    {drill.antiPatterns.length} {drill.antiPatterns.length === 1 ? "anti-pattern" : "anti-patterns"}
                  </Tag>
                </p>
                {modes.length > 0 ? (
                  <ol className="list-decimal pl-5 text-sm leading-normal text-ink" aria-label="Failure modes">
                    {modes.map((mode, i) => (
                      <li key={i}>{mode}</li>
                    ))}
                  </ol>
                ) : null}
                {drill.firstChange ? (
                  <p className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-2 text-sm leading-normal text-ink">
                    <Wrench size={16} className="mt-1 text-brand" aria-hidden="true" />
                    <span>
                      <span className="visually-hidden">First change: </span>
                      {drill.firstChange}
                    </span>
                  </p>
                ) : null}
              </div>
              <Button variant="quiet" size="sm" onClick={() => setRemoving(drill)} aria-label={`Remove the drill of ${dayLabel(drill.at)}: ${drill.subject}`}>
                <Trash2 size={16} aria-hidden="true" />
              </Button>
            </li>
          );
        })}
      </ol>
      <ConfirmDialog
        open={removing !== null}
        onOpenChange={(open) => {
          if (!open) setRemoving(null);
        }}
        title="Remove this drill?"
        confirm="Remove the drill"
        cancel="Keep it"
        focusAfterConfirm={list}
        onConfirm={() => {
          if (!removing) return;
          removeDrill(removing.id);
          onRemoved(`Drill removed: ${removing.subject}.`);
        }}
      >
        {removing ? `${removing.subject}, ${dayLabel(removing.at)}. It leaves your record.` : ""}
      </ConfirmDialog>
    </div>
  );
}

/**
 * Follows a #fragment of the address to the element with that id: on arrival, and whenever the fragment is
 * followed again. The element takes the scroll and the focus, so it needs tabIndex={-1}.
 */
function useFragment(id: string) {
  const { hash, key } = useLocation();
  useEffect(() => {
    if (hash !== `#${id}`) return;
    // One frame later, after the app shell has reset scroll and focus for the new page.
    const frame = requestAnimationFrame(() => {
      const target = document.getElementById(id);
      target?.scrollIntoView?.({ block: "start" });
      target?.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(frame);
  }, [hash, key, id]);
}

/**
 * The critique drill (plan critique, improvement A10): 20 minutes on a case's one-line design as if someone
 * else proposed it, once a week in weeks 8 to 11; the same once on the learner's own platform; and one code
 * review of their own build. A drill in progress lives here only; leaving the page abandons it.
 */
export function CritiqueDrillPage() {
  const study = useStudy();
  const drills = study.drills;
  const suggested = suggestDrill(drills, cases, study.designRounds.at(-1)?.prompt);
  const [subjectId, setSubjectId] = useState(suggested?.id ?? SUBJECTS[0]?.id ?? "");
  const [drilling, setDrilling] = useState<DrillSubject | null>(null);
  const { announce, region } = useAnnouncer();
  const title = useRef<HTMLSpanElement>(null);
  const left = useRef(false);
  const ids = useId();

  useScreenContext({ kind: "section", sectionId: "case-studies" }, "System design case studies");
  // The plan links straight to the code review, further down this page.
  useFragment(REVIEW_ID);

  // Back from a drill, focus returns to the top of the page. The drill focuses its own heading.
  useEffect(() => {
    if (drilling) left.current = true;
    else if (left.current) title.current?.focus();
  }, [drilling]);

  const lastDrilled = (label: string) => drills.findLast((drill) => drill.subject === label)?.at;
  const flagshipDone = lastDrilled(FLAGSHIP_SUBJECT) !== undefined;
  const chosen = SUBJECTS.find((subject) => subject.id === subjectId);
  // The four weekly drills are on other people's designs. The one on the learner's own platform is counted apart.
  const weekly = weeklyDrills(study);
  const titleBlock: TitleBlockCell[] = [
    { label: "Drills done", value: countOf(weekly, DRILLS_TARGET) },
    { label: "Drill weeks", value: `${DRILL_WEEKS.from} to ${DRILL_WEEKS.to}` },
    { label: "This week", value: weekLabel(currentWeek(study)) },
    { label: "Your own platform", value: flagshipDone ? "Drilled" : "Not yet" },
    { label: `Code review, week ${REVIEW_WEEK}`, value: reviewStanding(study.codeReview), wide: true },
  ];
  const backToStart = (message: string) => {
    announce(message);
    setDrilling(null);
  };

  return (
    <MotionConfig reducedMotion="user">
      <Sheet
        title={
          <span ref={title} tabIndex={-1} className="rounded-lg">
            Critique drill
          </span>
        }
        kicker={
          <>
            Carries out <Link to="/critique#A10">improvement A10 of the plan critique</Link>
          </>
        }
        lede={drilling ? undefined : `Take ${DRILL_MINUTES} minutes to review a design out loud, as if someone else proposed it.`}
        titleBlock={drilling ? undefined : titleBlock}
      >
        {region}
        {drilling ? (
          <DrillRun
            subject={drilling}
            onAnnounce={announce}
            onSaved={() => {
              // The drill just saved is no longer the one to do next.
              const { drills: saved, designRounds } = getStudy();
              setSubjectId(suggestDrill(saved, cases, designRounds.at(-1)?.prompt)?.id ?? subjectId);
              backToStart("Drill saved.");
            }}
            onLeave={() => backToStart("Drill left without saving.")}
          />
        ) : SUBJECTS.length === 0 ? (
          <EmptyState title="There is no design to review">The handbook's case studies are missing, so the drill has nothing to show.</EmptyState>
        ) : (
          <Reveal className={shared.stack}>
            <Panel title="Your record" icon={ScanSearch} headingLevel={2}>
              <div className={shared.record}>
                <Ring value={Math.min(DRILLS_TARGET, weekly)} max={DRILLS_TARGET} label="Drills done, one a week" size={116} tone={weekly >= DRILLS_TARGET ? "stamp" : "guide"} />
                <ol className="grid w-full grid-cols-[repeat(auto-fit,minmax(min(100%,11rem),1fr))] gap-3" aria-label={`What you say in the ${DRILL_MINUTES} minutes`}>
                  <li className={METHOD}>
                    <Layers size={20} className={METHOD_ICON} aria-hidden="true" />
                    <span>
                      <b className={METHOD_NAME}>What is missing</b> Five layers, three cross-cutting concerns
                    </span>
                  </li>
                  <li className={METHOD}>
                    <TriangleAlert size={20} className={METHOD_ICON} aria-hidden="true" />
                    <span>
                      <b className={METHOD_NAME}>What it risks</b> The eight anti-patterns
                    </span>
                  </li>
                  <li className={METHOD}>
                    <Wrench size={20} className={METHOD_ICON} aria-hidden="true" />
                    <span>
                      <b className={METHOD_NAME}>What fails first</b> Three failure modes, one first change
                    </span>
                  </li>
                </ol>
              </div>
            </Panel>

            <Panel title="Pick a design to review" icon={Layers} headingLevel={2}>
              <RadioGroup.Root className={shared.picks} value={subjectId} onValueChange={setSubjectId} aria-label="Design to review">
                {SUBJECTS.map((subject) => {
                  const at = lastDrilled(subject.label);
                  const isSuggested = suggested?.id === subject.id;
                  return (
                    <RadioGroup.Item key={subject.id} value={subject.id} className={shared.pick} aria-label={subject.label} aria-describedby={`${ids}-${subject.id}`}>
                      <span className={shared.pickHead}>
                        <span className={shared.pickDot} aria-hidden="true" />
                        <span className={shared.pickNumber}>{subject.flagship ? "Once, on your own work" : `Case ${subject.item.number}`}</span>
                      </span>
                      <span className={shared.pickTitle}>{subject.flagship ? subject.label : subject.item.title}</span>
                      <span className="grid content-start gap-2" id={`${ids}-${subject.id}`}>
                        {subject.flagship ? <span className="text-sm leading-normal text-ink-2">What failed, and what did you change?</span> : <FlowInline design={subject.item.design} />}
                        <span className={shared.pickTags}>
                          {isSuggested ? <Tag tone="guide">Suggested: {drills.length === 0 ? "the plan starts here" : at === undefined ? "not drilled yet" : "drilled longest ago"}</Tag> : null}
                          {at !== undefined ? <Tag tone="stamp">Drilled {dayLabel(at)}</Tag> : isSuggested ? null : <Tag>Not drilled yet</Tag>}
                        </span>
                      </span>
                    </RadioGroup.Item>
                  );
                })}
              </RadioGroup.Root>
              <div className={shared.go}>
                <Button variant="primary" onClick={() => chosen && setDrilling(chosen)} disabled={!chosen}>
                  <Play size={16} aria-hidden="true" /> Start the {DRILL_MINUTES}-minute drill
                </Button>
                <p className={shared.goNote}>The clock starts at once. The handbook's watch-outs stay covered until you reveal them.</p>
              </div>
            </Panel>

            <CodeReview study={study} onAnnounce={announce} />

            <Panel title="Past drills" icon={History} headingLevel={2}>
              <PastDrills drills={drills} onRemoved={announce} />
            </Panel>
          </Reveal>
        )}
      </Sheet>
    </MotionConfig>
  );
}
