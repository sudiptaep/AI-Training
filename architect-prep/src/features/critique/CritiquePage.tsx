import { CalendarRange, CircleAlert, GitCompareArrows, Hourglass, PencilLine, Radar, Stamp, Wrench, type LucideIcon } from "lucide-react";
import { useState, type ReactNode } from "react";
import { critiqueToMarkdown } from "../../../shared/render.ts";
import { askClaude, useScreenContext } from "../../lib/chat.ts";
import { studyPlan, type PlanCritique } from "../../lib/content.ts";
import { IMPROVEMENT_HOME, standing } from "../../lib/practice.ts";
import { useStudy } from "../../lib/study.ts";
import { Button, ButtonLink, CopyButton, EmptyState, InlineText, Reveal, Ring, Sheet, TONE, TabPanel, Tabs, Tag, cx, downloadText, ui, type Tone } from "../../ui/index.ts";
import { TutorName } from "../chat/TutorName.tsx";
import { cutsNothing } from "./compressed.ts";
import { CompressedPlanStrip } from "./CompressedPlan.tsx";
import { isUnchanged, marksFor, phaseAnchor, WHOLE_PLAN_ANCHOR, type Mark } from "./critiqueModel.ts";
import { Disclosure } from "./Disclosure.tsx";
import { LinkedFindings, StrengthCards } from "./FindingCards.tsx";
import { JumpLink, useHashTarget } from "./jump.tsx";
import { MarkLink } from "./Mark.tsx";
import { PhaseSwatch, PlanCalendars } from "./PlanCalendars.tsx";
import { moveLabel, originalCalendar, planMoves, revisedCalendar, type PlanMove } from "./planDiff.ts";
import { review } from "./review.ts";
import { ScoreRadar } from "./ScoreRadar.tsx";
import { StackTable } from "./StackTable.tsx";
import { afterFirstSentence, firstLine, sentences, verdictLines, withoutFullStop } from "./text.ts";

const CONTEXT = { kind: "plan-critique" } as const;
const CONTEXT_LABEL = "Plan critique";

/** The page's sections, in reading order. The ids are the deep links: /critique#gaps and so on. */
const SECTIONS = {
  scorecard: { title: "Scorecard", icon: Radar },
  plan: { title: "Before and after", icon: GitCompareArrows },
  "revised-plan": { title: "Revised 12-week plan", icon: CalendarRange },
  gaps: { title: "Gaps", icon: CircleAlert },
  improvements: { title: "Improvements", icon: Wrench },
  strengths: { title: "Strengths", icon: Stamp },
  "compressed-plans": { title: "Compressed plans", icon: Hourglass },
} as const satisfies Record<string, { title: string; icon: LucideIcon }>;
type SectionKey = keyof typeof SECTIONS;

/*
 * The plan critique: a pale cobalt band with the verdict, then the review as pictures on paper.
 * The page is the container (named "critique") its parts measure themselves against, so they adapt to the column
 * they are given (a phone, or a laptop with the Ask dock open), not to the window.
 */

/** The ink of a section's icon: a gap is redlined, a strength is stamped, everything else is drawn in cobalt. */
const sectionTone = (id: SectionKey): Tone => (id === "gaps" ? "redline" : id === "strengths" ? "stamp" : "brand");

// A quiet aside: a part not written yet, a cell with nothing in it.
const QUIET = "text-sm text-ink-2";
// Critique prose behind a disclosure, at a width that reads.
const PROSE = "max-w-[68ch] leading-relaxed text-ink";
// The last cell of a revised-plan row (what changed, or "Unchanged") keeps to the title's column once the row has two.
const ROW_CHANGE = "@max-[40rem]/critique:col-start-2 @max-[24rem]/critique:col-start-1";

/** A section's heading. It can be focused, so a link to the section lands on it. */
function Heading({ id, count }: { id: SectionKey; count?: number }) {
  const { title, icon: Icon } = SECTIONS[id];
  const look = TONE[sectionTone(id)];
  return (
    <h2 id={id} tabIndex={-1} className="flex items-center gap-2 rounded-lg" data-section={id}>
      <span className={cx("grid size-8 flex-none place-items-center rounded-lg", look.tint, look.text)} aria-hidden="true">
        <Icon size={18} />
      </span>
      {title}
      {count !== undefined ? (
        <>
          {" "}
          <span className={cx(ui.chip, "tracking-normal tabular-nums")}>{count}</span>
        </>
      ) : null}
    </h2>
  );
}

/** A section drawn as a framed piece of paper. */
function Part({ id, action, children }: { id: SectionKey; action?: ReactNode; children: ReactNode }) {
  return (
    <section className={cx(ui.card, "grid min-w-0 grid-cols-[minmax(0,1fr)] gap-4 p-[clamp(1rem,3cqi,1.75rem)]")} aria-labelledby={id}>
      <header className="flex flex-wrap items-center justify-between gap-3">
        <Heading id={id} />
        {action}
      </header>
      {children}
    </section>
  );
}

/** Shown in place of a part the critique file does not have yet. */
function NotWritten() {
  return (
    <p className={cx(QUIET, "max-w-[68ch]")}>
      This part of the critique has not been written yet. It will appear here once <code>content/plan-critique.json</code> includes it.
    </p>
  );
}

/** Prose as a short list, one sentence a line with a dash before it, so a table cell is scanned and not read. */
function Lines({ text }: { text: string }) {
  const lines = sentences(text);
  if (lines.length === 0) return null;
  return (
    <ul className="grid gap-1.5">
      {lines.map((line, index) => (
        <li key={index} className="relative pl-3 before:absolute before:top-[0.62em] before:left-0 before:h-px before:w-1.5 before:bg-current before:content-['']">
          <InlineText text={withoutFullStop(line)} />
        </li>
      ))}
    </ul>
  );
}

function Marks({ marks }: { marks: Mark[] }) {
  if (marks.length === 0) return <span className={QUIET}>Nothing marked</span>;
  return (
    <span className="inline-flex flex-wrap gap-1.5">
      {marks.map((mark) => (
        <MarkLink key={mark.id} mark={mark} />
      ))}
    </span>
  );
}

const MOVE_TONE: Record<PlanMove["kind"], "neutral" | "redline" | "guide"> = { unchanged: "neutral", changed: "redline", removed: "redline", new: "guide" };

/** The plan critique as a picture of the review, and of how far the learner has carried it out in the app. */
export function CritiquePage() {
  useScreenContext(review ? CONTEXT : null, CONTEXT_LABEL);
  useHashTarget();
  return review ? <Review review={review} /> : <NotGenerated />;
}

function NotGenerated() {
  return (
    <Sheet title="Plan critique" lede="A review of the handbook's 12-week preparation path: what holds up, what is missing, and what to change.">
      <EmptyState
        title="The plan critique has not been generated yet"
        action={
          <ButtonLink to="/" variant="primary">
            Go to the 12-week plan
          </ButtonLink>
        }
      >
        <p>
          This page reads <code>content/plan-critique.json</code>, and that file is not there yet. Once it has been added, reload this page to see the
          scorecard, the strengths and gaps, and the revised plan. The plan itself is ready to use in the meantime.
        </p>
      </EmptyState>
    </Sheet>
  );
}

function Review({ review }: { review: PlanCritique }) {
  const study = useStudy();
  const [compressed, setCompressed] = useState("plan-0");

  const markdown = () => critiqueToMarkdown(review);
  const verdict = verdictLines(review.verdict);
  const verdictIsCut = verdict.join(" ") !== review.verdict.trim();

  const original = originalCalendar(studyPlan.phases);
  const revised = revisedCalendar(review.revisedPlan, studyPlan.phases);
  const moves = planMoves(original, revised);
  // Marks on the plan as a whole, and any pinned to a phase the calendar has no row for, so that none goes unplaced.
  const phasesShown = new Set(moves.map((move) => move.phase));
  const wholePlan = [...marksFor(review, null), ...[1, 2, 3, 4, 5, 6].filter((phase) => !phasesShown.has(phase)).flatMap((phase) => marksFor(review, phase))];

  // How much of the review the learner has acted on: the improvements that have a place in the app and are done there.
  const inApp = review.improvements.filter((improvement) => Object.hasOwn(IMPROVEMENT_HOME, improvement.id));
  const carriedOut = inApp.filter((improvement) => standing(study, improvement.id).done).length;

  const tallies: { id: SectionKey; count: number }[] = [
    { id: "strengths", count: review.strengths.length },
    { id: "gaps", count: review.gaps.length },
    { id: "improvements", count: review.improvements.length },
  ];

  return (
    <div className="@container/critique grid min-w-0 grid-cols-[minmax(0,1fr)] gap-8">
      <Reveal className="grid grid-cols-[minmax(0,1fr)] gap-6">
        <header className={cx(ui.band, "grid grid-cols-[minmax(0,1fr)] items-center gap-x-12 gap-y-6 p-[clamp(1.25rem,4cqi,2.75rem)] text-ink @min-[54rem]/critique:grid-cols-[minmax(0,1fr)_auto]")}>
          <div className="grid min-w-0 justify-items-start gap-3">
            <p className="text-sm font-semibold text-brand">A review of the {studyPlan.title || "12-week preparation path"}</p>
            <h1 className="text-2xl">Plan critique</h1>
            {/* The verdict is the loud line of the page: a sentence a line. */}
            {verdict.length > 0 ? (
              <p className="grid max-w-[34ch] gap-[0.2em] text-[clamp(1.3rem,3.2cqi,1.95rem)] leading-[1.14] font-bold tracking-tight text-balance text-ink">
                {verdict.map((line, index) => (
                  <span key={index}>
                    <InlineText text={line} />{" "}
                  </span>
                ))}
              </p>
            ) : null}
            <div className="mt-2 flex flex-wrap gap-2">
              <CopyButton text={markdown} size="md" variant="inverse">
                Copy as Markdown
              </CopyButton>
              <Button variant="inverse" onClick={() => downloadText("plan-critique.md", markdown(), "text/markdown;charset=utf-8")}>
                Download Markdown
              </Button>
              <Button variant="inverse" onClick={() => askClaude({ context: CONTEXT, label: CONTEXT_LABEL, draft: "Which improvement should I do first, and why?" })}>
                Ask <TutorName /> about this
              </Button>
            </div>
            {verdictIsCut ? (
              <Disclosure label="Read the full verdict">
                <p className={PROSE}>
                  <InlineText text={review.verdict} />
                </p>
              </Disclosure>
            ) : null}
          </div>

          {/* The figures of the review on a slip of paper: beside the verdict where there is room, beneath it where there is not. */}
          <div className="flex flex-wrap items-center gap-x-8 gap-y-4 rounded-xl border border-brand-line bg-paper/80 p-4 @min-[54rem]/critique:flex-col @min-[54rem]/critique:items-start">
            {inApp.length > 0 ? <Ring value={carriedOut} max={inApp.length} label="Improvements you have carried out" size={112} /> : null}
            <ul className="grid gap-0.5" aria-label="What the review found">
              {tallies.map(({ id, count }) => {
                const { title, icon: Icon } = SECTIONS[id];
                return (
                  <li key={id}>
                    {/* The icon carries the kind, in the ink of its section. */}
                    <JumpLink to={id} className="grid grid-cols-[1.25rem_2.1rem_minmax(0,1fr)] items-center gap-2 rounded-lg py-1.5 pr-2.5 pl-1.5 text-sm text-ink no-underline transition-colors hover:bg-brand-tint hover:text-ink" data-section={id}>
                      <Icon size={18} aria-hidden="true" className={TONE[sectionTone(id)].text} />
                      <strong className={cx(ui.figure, "text-right text-xl")}>{count}</strong> <span className="underline decoration-1 underline-offset-[0.2em]">{count === 1 ? title.toLowerCase().replace(/s$/, "") : title.toLowerCase()}</span>
                    </JumpLink>
                  </li>
                );
              })}
            </ul>
          </div>
        </header>

        <Part id="scorecard">{review.scorecard.length > 0 ? <ScoreRadar rows={review.scorecard} /> : <NotWritten />}</Part>
      </Reveal>

      <Part id="plan">
        {original.length > 0 || revised.length > 0 ? (
          <>
            <PlanCalendars original={original} revised={revised} />
            <StackTable
              caption="What moved between the original plan and the revised plan"
              columns={["Phase", "Original", "Revised", "What moved", "Marks"]}
              rows={moves.map((move) => ({
                key: move.key,
                id: move.phase !== null ? phaseAnchor(move.phase) : undefined,
                header: (
                  <span className="inline-flex items-center gap-2 whitespace-normal">
                    <PhaseSwatch phase={move.phase} />
                    <span>
                      {move.phase !== null ? <span className="visually-hidden">Phase {move.phase}: </span> : null}
                      {move.name}
                    </span>
                  </span>
                ),
                cells: [
                  move.original ? { content: move.original.weeks } : { content: "None", tone: "quiet" as const },
                  move.revised ? { content: move.revised.weeks } : { content: "Dropped", tone: "quiet" as const },
                  { content: <Tag tone={MOVE_TONE[move.kind]}>{moveLabel(move)}</Tag> },
                  { content: <Marks marks={move.phase !== null ? marksFor(review, move.phase) : []} /> },
                ],
              }))}
            />
            {wholePlan.length > 0 ? (
              <p id={WHOLE_PLAN_ANCHOR} tabIndex={-1} className={cx(ui.well, "flex flex-wrap items-center gap-x-3 gap-y-2 px-3 py-2 focus:bg-brand-tint")}>
                <span className="text-sm font-semibold text-ink">On the whole plan</span>
                <Marks marks={wholePlan} />
              </p>
            ) : null}
          </>
        ) : (
          <NotWritten />
        )}
      </Part>

      <Part
        id="revised-plan"
        action={
          review.revisedPlan.length > 0 ? (
            <ButtonLink to="/" size="sm">
              See it in the plan
            </ButtonLink>
          ) : null
        }
      >
        {review.revisedPlan.length > 0 ? (
          <>
            {/* A row a line, the change as a redline. In a narrow column the change drops beneath the title, then everything stacks. */}
            <ol className="grid border-t border-line">
              {review.revisedPlan.map((row, position) => (
                <li
                  key={`${position}-${row.weeks}`}
                  className="grid grid-cols-[6.5rem_minmax(0,1fr)_minmax(0,1.15fr)] items-baseline gap-x-4 gap-y-0.5 border-b border-line-2 px-1 py-2.5 text-sm leading-snug @max-[40rem]/critique:grid-cols-[6.5rem_minmax(0,1fr)] @max-[24rem]/critique:grid-cols-[minmax(0,1fr)]"
                >
                  <span className="font-semibold whitespace-nowrap tabular-nums text-ink-2">{row.weeks}</span>
                  <span className="font-semibold text-ink">{row.title}</span>
                  {row.change && !isUnchanged(row.change) ? (
                    <span className={cx(ROW_CHANGE, "grid grid-cols-[auto_minmax(0,1fr)] items-start gap-1.5 font-medium text-redline")}>
                      <PencilLine size={16} aria-hidden="true" className="mt-0.5" />
                      <span>
                        <span className="visually-hidden">Changed: </span>
                        <InlineText text={withoutFullStop(firstLine(row.change, 96))} />
                      </span>
                    </span>
                  ) : (
                    <span className={cx(ROW_CHANGE, QUIET)}>{row.change ? "Unchanged" : ""}</span>
                  )}
                </li>
              ))}
            </ol>
            <Disclosure label="Show the focus, deliverable and checkpoint of every row">
              <StackTable
                caption={SECTIONS["revised-plan"].title}
                columns={["Weeks", "Focus", "Deliverable", "Checkpoint", "What changed"]}
                rows={review.revisedPlan.map((row, position) => ({
                  key: `${position}-${row.weeks}`,
                  header: row.weeks,
                  cells: [
                    {
                      content: (
                        <>
                          <strong className="block font-semibold text-ink">{row.title}</strong>
                          <InlineText text={row.focus} />
                        </>
                      ),
                    },
                    { content: <InlineText text={row.deliverable} /> },
                    { content: <InlineText text={row.checkpoint} /> },
                    isUnchanged(row.change) ? { content: row.change, tone: "quiet" as const } : { content: <InlineText text={row.change} />, tone: "redline" as const },
                  ],
                }))}
              />
            </Disclosure>
          </>
        ) : (
          <NotWritten />
        )}
      </Part>

      <LinkedFindings
        review={review}
        plan={studyPlan}
        study={study}
        gapsHeading={<Heading id="gaps" count={review.gaps.length} />}
        improvementsHeading={<Heading id="improvements" count={review.improvements.length} />}
        missing={<NotWritten />}
      />

      {/* A section of cards, laid straight on the page ground. */}
      <section className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-4" aria-labelledby="strengths">
        <Heading id="strengths" count={review.strengths.length} />
        {review.strengths.length > 0 ? <StrengthCards strengths={review.strengths} plan={studyPlan} /> : <NotWritten />}
      </section>

      <Part id="compressed-plans">
        {review.compressedPlans.length > 0 ? (
          <Tabs
            value={compressed}
            onChange={setCompressed}
            label="Compressed plans, by how many weeks you have"
            tabs={review.compressedPlans.map((plan, position) => ({ value: `plan-${position}`, label: plan.name || `Plan ${position + 1}` }))}
          >
            {review.compressedPlans.map((plan, position) => {
              const why = afterFirstSentence(plan.when);
              return (
                <TabPanel key={`${position}-${plan.name}`} value={`plan-${position}`}>
                  <div className="grid grid-cols-[minmax(0,1fr)] gap-3">
                    {plan.when ? (
                      <p className="max-w-[68ch] font-semibold text-ink">
                        <InlineText text={firstLine(plan.when, 200)} />
                      </p>
                    ) : null}
                    <CompressedPlanStrip plan={plan} />
                    {plan.rows.length > 0 || why ? (
                      <Disclosure label="Read the plan in full">
                        {why ? (
                          <p className={PROSE}>
                            <InlineText text={why} />
                          </p>
                        ) : null}
                        <StackTable
                          caption={plan.name}
                          columns={["Period", "Focus", "What to cut"]}
                          rows={plan.rows.map((row, rowPosition) => ({
                            key: `${rowPosition}-${row.period}`,
                            header: row.period,
                            cells: [{ content: <Lines text={row.focus} /> }, { content: <Lines text={row.cut} />, tone: cutsNothing(row.cut) ? ("quiet" as const) : ("redline" as const) }],
                          }))}
                        />
                      </Disclosure>
                    ) : null}
                  </div>
                </TabPanel>
              );
            })}
          </Tabs>
        ) : (
          <NotWritten />
        )}
      </Part>
    </div>
  );
}
