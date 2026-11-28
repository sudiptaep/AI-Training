import { CalendarDays } from "lucide-react";
import { useState, type ReactNode } from "react";
import type { Finding, Improvement, PlanCritique, StudyPlan } from "../../lib/content.ts";
import { IMPROVEMENT_HOME, standing } from "../../lib/practice.ts";
import type { Study } from "../../lib/study.ts";
import { ButtonLink, InlineText, cx, ui } from "../../ui/index.ts";
import { gapsClosedBy, homeLinkLabel, improvementsClosing, levelName, linkedIds, phaseAnchor } from "./critiqueModel.ts";
import { Disclosure } from "./Disclosure.tsx";
import { actionSteps, gapFigure } from "./findings.ts";
import { GapFigure } from "./GapFigure.tsx";
import { JumpLink } from "./jump.tsx";
import { MarkLink, MarkSample } from "./Mark.tsx";
import { Standing } from "./Standing.tsx";

/*
 * Findings as cards: paper with hairline edges. The top edge carries the kind: redline for a gap, cobalt for an
 * improvement, stamp green for a strength. A card reached from a mark is washed in its kind for as long as it
 * holds focus. The other end of a link, while its partner is pointed at, gets the wash and a heavier edge, so it
 * is not shown by colour alone.
 */
type Kind = "strength" | "gap" | "improvement";
const CARD =
  "grid min-w-0 grid-cols-[minmax(0,1fr)] content-start gap-3 rounded-xl border border-t-3 border-line bg-paper px-4 py-3 transition-[background-color,box-shadow] duration-150 data-linked:inset-ring-2 data-linked:inset-ring-brand";
const CARD_KIND: Record<Kind, string> = {
  gap: "border-t-redline focus:bg-redline-tint data-linked:bg-redline-tint",
  improvement: "border-t-brand focus:bg-brand-tint data-linked:bg-brand-tint",
  strength: "border-t-stamp focus:bg-stamp-tint data-linked:bg-stamp-tint",
};
// A list of cards. Each list adds its own columns: as many as fit, none narrower than the width it names.
const CARDS = "grid gap-3";
// One of the two columns of linked findings: its heading, then its cards.
const COLUMN = "grid min-w-0 grid-cols-[minmax(0,1fr)] content-start gap-4";
// What sits under a card's title: levels, marks and where it is pinned, in a row that wraps.
const META = "flex flex-wrap items-center gap-x-4 gap-y-2";
// Text behind a disclosure.
const LONG = "max-w-[68ch] text-sm leading-relaxed text-ink";

/** Where on the plan a finding is pinned, as a link to that phase in the table of what moved. */
function PinnedOn({ phase, plan }: { phase: number | null; plan: StudyPlan }) {
  const planPhase = plan.phases.find((candidate) => candidate.phase === phase);
  return (
    <JumpLink to={phaseAnchor(planPhase ? planPhase.phase : null)} className="inline-block py-1 text-xs font-medium">
      {planPhase ? `On phase ${planPhase.phase}` : "On the whole plan"}
    </JumpLink>
  );
}

function CardTitle({ id, kind, title }: { id: string; kind: Kind; title: string }) {
  return (
    <h3 className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-2 text-base leading-snug font-semibold">
      <MarkSample kind={kind}>{id}</MarkSample> <span className="pt-0.5">{title}</span>
    </h3>
  );
}

/** The reasoning and the handbook evidence of a strength or gap. */
function Reasoning({ finding }: { finding: Finding }) {
  return (
    <>
      {finding.detail ? (
        <p className={LONG}>
          <InlineText text={finding.detail} />
        </p>
      ) : null}
      {finding.evidence ? (
        <div className="grid max-w-[68ch] gap-0.5 border-l-2 border-brand-line pl-3">
          <span className="label">Evidence in the handbook</span>
          {/* The handbook's own words, so in the reading face. */}
          <blockquote className="font-serif text-[0.94rem] leading-relaxed text-ink-2 italic">
            <InlineText text={finding.evidence} />
          </blockquote>
        </div>
      ) : null}
    </>
  );
}

/** What a card needs to light up its partners when the pointer or the keyboard is on it. */
type Pointing = { onMouseEnter: () => void; onMouseLeave: () => void; onFocus: () => void; onBlur: () => void; "data-linked": true | undefined };

const LEVEL_BARS: Record<string, number> = { low: 1, medium: 2, high: 3 };
// The three bars step up in height. More impact is good (stamp); more effort is a cost (ochre).
const LEVEL_HEIGHT = ["h-2/5", "h-[70%]", "h-full"];
const LEVEL_ON = { impact: "bg-stamp", effort: "bg-ochre" };

/** Impact or effort as three small bars and the level in words: "High impact", "Low effort". */
function Level({ of, level }: { of: "impact" | "effort"; level: string }) {
  const name = levelName(level);
  if (!name) return null;
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-semibold whitespace-nowrap text-ink" data-of={of}>
      <span className="inline-grid h-3.5 grid-cols-[repeat(3,0.28rem)] items-end gap-0.5" aria-hidden="true">
        {[1, 2, 3].map((bar) => {
          const on = bar <= (LEVEL_BARS[level] ?? 0);
          return <span key={bar} className={cx("rounded-xs", LEVEL_HEIGHT[bar - 1], on ? LEVEL_ON[of] : "bg-line")} data-on={on || undefined} />;
        })}
      </span>
      {name} {of}
    </span>
  );
}

function Chips({ label, children }: { label: string; children: ReactNode }) {
  return (
    <p className="inline-flex flex-wrap items-center gap-1.5">
      <span className="text-xs font-medium text-ink-2">{label}</span>
      {children}
    </p>
  );
}

/**
 * Gaps and improvements as two columns of cards tied to each other: a gap names the improvements that close
 * it, an improvement names the gaps it closes, and pointing at either end lights up the other. Each improvement
 * also shows where it lives in the app and where the learner stands on it.
 */
export function LinkedFindings({
  review,
  plan,
  study,
  gapsHeading,
  improvementsHeading,
  missing,
}: {
  review: PlanCritique;
  plan: StudyPlan;
  study: Study;
  gapsHeading: ReactNode;
  improvementsHeading: ReactNode;
  /** Shown in place of a list the critique does not have yet. */
  missing: ReactNode;
}) {
  // The card the pointer or the keyboard is on. Its partners are marked as linked.
  const [active, setActive] = useState<string | null>(null);
  const linked = active ? linkedIds(review, active) : [];
  const point = (id: string): Pointing => ({
    onMouseEnter: () => setActive(id),
    onMouseLeave: () => setActive((current) => (current === id ? null : current)),
    onFocus: () => setActive(id),
    onBlur: () => setActive((current) => (current === id ? null : current)),
    "data-linked": linked.includes(id) || undefined,
  });

  return (
    <div className="@container/findings min-w-0">
      {/* Gaps beside improvements where there is room; one above the other in a narrow column. */}
      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-x-6 gap-y-8 @min-[54rem]/findings:grid-cols-[minmax(0,1fr)_minmax(0,1.7fr)]">
        <section className={COLUMN} aria-labelledby="gaps">
          {gapsHeading}
          {review.gaps.length > 0 ? (
            <ul className={cx(CARDS, "grid-cols-[repeat(auto-fit,minmax(min(100%,15rem),1fr))] @min-[54rem]/findings:grid-cols-[minmax(0,1fr)]")} role="list">
              {review.gaps.map((gap) => {
                const fixes = improvementsClosing(review, gap.id);
                const figure = gapFigure(gap);
                return (
                  <li key={gap.id} id={gap.id} tabIndex={-1} className={cx(CARD, CARD_KIND.gap)} data-kind="gap" {...point(gap.id)}>
                    <CardTitle id={gap.id} kind="gap" title={gap.title} />
                    {figure ? <GapFigure figure={figure} /> : null}
                    <div className={META}>
                      {fixes.length > 0 ? (
                        <Chips label="Closed by">
                          {fixes.map((mark) => (
                            <MarkLink key={mark.id} mark={mark} />
                          ))}
                        </Chips>
                      ) : null}
                      <PinnedOn phase={gap.phase} plan={plan} />
                    </div>
                    {gap.detail || gap.evidence ? (
                      <Disclosure label={<>Read the gap and its evidence<span className="visually-hidden">: {gap.id}</span></>}>
                        <Reasoning finding={gap} />
                      </Disclosure>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          ) : (
            missing
          )}
        </section>

        <section className={COLUMN} aria-labelledby="improvements">
          {improvementsHeading}
          {review.improvements.length > 0 ? (
            <ul className={cx(CARDS, "grid-cols-[repeat(auto-fit,minmax(min(100%,18.5rem),1fr))]")} role="list">
              {review.improvements.map((improvement) => (
                <ImprovementCard key={improvement.id} improvement={improvement} review={review} study={study} point={point(improvement.id)} />
              ))}
            </ul>
          ) : (
            missing
          )}
        </section>
      </div>
    </div>
  );
}

function ImprovementCard({ improvement, review, study, point }: { improvement: Improvement; review: PlanCritique; study: Study; point: Pointing }) {
  const closes = gapsClosedBy(review, improvement.id);
  const steps = actionSteps(improvement);
  const home = Object.hasOwn(IMPROVEMENT_HOME, improvement.id) ? IMPROVEMENT_HOME[improvement.id] : undefined;
  const HomeIcon = home?.icon;
  return (
    <li id={improvement.id} tabIndex={-1} className={cx(CARD, CARD_KIND.improvement)} data-kind="improvement" {...point}>
      <CardTitle id={improvement.id} kind="improvement" title={improvement.title} />
      <div className={META}>
        <Level of="impact" level={improvement.impact} />
        <Level of="effort" level={improvement.effort} />
        {closes.length > 0 ? (
          <Chips label="Closes">
            {closes.map((mark) =>
              mark.known ? (
                <MarkLink key={mark.id} mark={mark} />
              ) : (
                <MarkSample key={mark.id} kind="gap">
                  {mark.id}
                </MarkSample>
              ),
            )}
          </Chips>
        ) : null}
      </div>
      {improvement.when ? (
        <p className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-2 text-sm leading-snug text-ink">
          <CalendarDays size={16} aria-hidden="true" className="mt-0.5 text-ink-2" />
          <span>
            <span className="visually-hidden">When: </span>
            {improvement.when}
          </span>
        </p>
      ) : null}
      {/* The action as steps: numbered chips, in order. The full wording stays behind the disclosure. */}
      {steps.length > 0 ? (
        <ol className="flex flex-wrap gap-x-1.5 gap-y-1" aria-label={`What to do: ${improvement.id}`}>
          {steps.map((entry, index) => (
            // A pill on one line, and still a tidy box when a long step wraps onto two.
            <li key={entry.text} className="inline-grid grid-cols-[auto_minmax(0,1fr)] items-start gap-1.5 rounded-2xl border border-line bg-paper py-1 pr-2.5 pl-1 text-sm leading-tight text-ink">
              <span className="grid size-5 place-items-center rounded-full bg-brand-tint text-xs leading-none font-bold tabular-nums text-brand-ink" aria-hidden="true">
                {index + 1}
              </span>
              {entry.text}
            </li>
          ))}
        </ol>
      ) : null}
      {/* Where the improvement lives in the app, and where the learner stands on it. */}
      {home && HomeIcon ? (
        <div className={cx(ui.well, "flex flex-wrap items-center justify-between gap-3 p-3")}>
          <div className="grid min-w-0 flex-[1_1_9rem] gap-1.5">
            <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-ink">
              <HomeIcon size={16} aria-hidden="true" className="flex-none text-brand" />
              {home.label}
            </span>
            <Standing standing={standing(study, improvement.id)} />
          </div>
          <ButtonLink to={home.path} size="sm">
            {homeLinkLabel(home.path)}
            <span className="visually-hidden">: {home.label}</span>
          </ButtonLink>
        </div>
      ) : null}
      {improvement.action ? (
        <Disclosure label={<>Read the action in full<span className="visually-hidden">: {improvement.id}</span></>}>
          <p className={LONG}>
            <InlineText text={improvement.action} />
          </p>
        </Disclosure>
      ) : null}
    </li>
  );
}

/** Strengths as compact cards: the claim in the title, the reasoning and the evidence behind a disclosure. */
export function StrengthCards({ strengths, plan }: { strengths: Finding[]; plan: StudyPlan }) {
  return (
    <ul className={cx(CARDS, "grid-cols-[repeat(auto-fit,minmax(min(100%,17rem),1fr))]")} role="list">
      {strengths.map((strength) => (
        <li key={strength.id} id={strength.id} tabIndex={-1} className={cx(CARD, CARD_KIND.strength)} data-kind="strength">
          <CardTitle id={strength.id} kind="strength" title={strength.title} />
          <div className={META}>
            <PinnedOn phase={strength.phase} plan={plan} />
          </div>
          {strength.detail || strength.evidence ? (
            <Disclosure label={<>Read why, with the evidence<span className="visually-hidden">: {strength.id}</span></>}>
              <Reasoning finding={strength} />
            </Disclosure>
          ) : null}
        </li>
      ))}
    </ul>
  );
}
