/**
 * Pure helpers for the plan critique: which review marks sit on which phase, how counts are worded,
 * and a defensive read of the critique file. No React and no content imports, so it can be tested directly.
 */
import type { Finding, Improvement, PlanCritique } from "../../../shared/schema.ts";

export type MarkKind = "strength" | "gap" | "improvement";

/** One review mark on the plan: the id of a finding ("S1", "G2", "A3") and what it is. */
export type Mark = { id: string; kind: MarkKind; title: string };

export type MarkCounts = { strengths: number; gaps: number; improvements: number };

export const WHOLE_PLAN_ANCHOR = "whole-plan";

/** The element id a phase has on the critique page; `null` is the "Whole plan" group. */
export function phaseAnchor(phase: number | null): string {
  return phase === null ? WHOLE_PLAN_ANCHOR : `phase-${phase}`;
}

type Loose = Record<string, unknown>;

const isObject = (value: unknown): value is Loose => typeof value === "object" && value !== null && !Array.isArray(value);
/** The entries of a list that are objects. A missing list, or anything else found in one, gives nothing. */
const entries = (value: unknown): Loose[] => (Array.isArray(value) ? value.filter(isObject) : []);
const text = (value: unknown): string => (typeof value === "string" ? value : "");
const texts = (value: unknown): string[] => (Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : []);
/** A phase of the plan (1 to 6, as the schema has it); anything else pins the entry to the whole plan, so it is still placed. */
const phaseOrNull = (value: unknown): number | null => (typeof value === "number" && Number.isInteger(value) && value >= 1 && value <= 6 ? value : null);
/** A finding or improvement is shown and linked by its id, so one without an id is left out. */
const hasId = (item: Loose): boolean => text(item.id).trim() !== "";

/**
 * The critique in the shape the page renders. The file is written by a separate process and may be half-finished,
 * and nothing checks it on the way into the browser. So a missing list becomes an empty one, a missing sentence
 * becomes an empty string, and an entry that cannot be shown (a finding with no id, a score that is not a number)
 * is left out: the page shows what exists instead of failing.
 */
export function completeCritique(raw: unknown): PlanCritique {
  const file = isObject(raw) ? raw : {};
  const finding = (item: Loose): Finding => ({
    id: text(item.id),
    title: text(item.title),
    detail: text(item.detail),
    evidence: text(item.evidence),
    phase: phaseOrNull(item.phase),
  });
  return {
    verdict: text(file.verdict),
    scorecard: entries(file.scorecard).flatMap((row) =>
      typeof row.score === "number" && Number.isFinite(row.score) ? [{ dimension: text(row.dimension), score: row.score, note: text(row.note) }] : [],
    ),
    strengths: entries(file.strengths).filter(hasId).map(finding),
    gaps: entries(file.gaps).filter(hasId).map(finding),
    improvements: entries(file.improvements)
      .filter(hasId)
      .map((item) => ({
        id: text(item.id),
        title: text(item.title),
        action: text(item.action),
        addresses: texts(item.addresses),
        // Kept as written, or "" when missing: levelName() has no name for anything but the three levels, so nothing else is shown.
        impact: text(item.impact) as Improvement["impact"],
        effort: text(item.effort) as Improvement["effort"],
        when: text(item.when),
        phase: phaseOrNull(item.phase),
      })),
    revisedPlan: entries(file.revisedPlan).map((row) => ({
      weeks: text(row.weeks),
      title: text(row.title),
      focus: text(row.focus),
      deliverable: text(row.deliverable),
      checkpoint: text(row.checkpoint),
      change: text(row.change),
    })),
    compressedPlans: entries(file.compressedPlans).map((plan) => ({
      name: text(plan.name),
      when: text(plan.when),
      rows: entries(plan.rows).map((row) => ({ period: text(row.period), focus: text(row.focus), cut: text(row.cut) })),
    })),
  };
}

const pinnedTo = <T extends { phase: number | null }>(items: readonly T[], phase: number | null): T[] =>
  items.filter((item) => (item.phase ?? null) === phase);

/** Marks pinned to one phase, or to the whole plan when `phase` is null: strengths, then gaps, then improvements. */
export function marksFor(critique: PlanCritique, phase: number | null): Mark[] {
  return [
    ...pinnedTo(critique.strengths, phase).map((finding): Mark => ({ id: finding.id, kind: "strength", title: finding.title })),
    ...pinnedTo(critique.gaps, phase).map((finding): Mark => ({ id: finding.id, kind: "gap", title: finding.title })),
    ...pinnedTo(critique.improvements, phase).map((improvement): Mark => ({ id: improvement.id, kind: "improvement", title: improvement.title })),
  ];
}

export function countMarks(critique: PlanCritique, phase: number | null): MarkCounts {
  return {
    strengths: pinnedTo(critique.strengths, phase).length,
    gaps: pinnedTo(critique.gaps, phase).length,
    improvements: pinnedTo(critique.improvements, phase).length,
  };
}

/** The improvements that address a gap, in the order the critique lists them. */
export function improvementsClosing(critique: PlanCritique, gapId: string): Mark[] {
  return critique.improvements
    .filter((improvement) => improvement.addresses.includes(gapId))
    .map((improvement): Mark => ({ id: improvement.id, kind: "improvement", title: improvement.title }));
}

/** The gaps an improvement addresses, in the order it lists them. A gap the critique does not have keeps its id as its title. */
export function gapsClosedBy(critique: PlanCritique, improvementId: string): (Mark & { known: boolean })[] {
  const improvement = critique.improvements.find((candidate) => candidate.id === improvementId);
  return (improvement?.addresses ?? []).map((gapId) => {
    const gap = critique.gaps.find((candidate) => candidate.id === gapId);
    return { id: gapId, kind: "gap", title: gap?.title ?? gapId, known: Boolean(gap) };
  });
}

/**
 * The cards tied to one card: for a gap, the improvements that close it; for an improvement, the gaps it closes.
 * Used to light up both ends of a link when either end is pointed at.
 */
export function linkedIds(critique: PlanCritique, id: string): string[] {
  if (critique.gaps.some((gap) => gap.id === id)) return improvementsClosing(critique, id).map((mark) => mark.id);
  return gapsClosedBy(critique, id)
    .filter((mark) => mark.known)
    .map((mark) => mark.id);
}

/** What the link from an improvement to its place in the app says: a practice tool is opened, the plan is looked at. */
export function homeLinkLabel(path: string): "Open the tool" | "See it in the plan" {
  return path.startsWith("/practice") ? "Open the tool" : "See it in the plan";
}

/**
 * How full to draw the bar that shows where the learner stands on an improvement, from 0 to 1.
 * Null when there is nothing to measure out: a yes-or-no step (the start date, the flex week), or a count that
 * has no whole yet (the weekly re-ask before its first week is due).
 */
export function standingShare(standing: { value: number; max: number }): number | null {
  if (standing.max <= 1) return null;
  return Math.min(1, Math.max(0, standing.value / standing.max));
}

/** A scorecard dimension as a short axis label: "Sequencing and time allocation" is "Sequencing". */
export function shortDimension(dimension: string): string {
  return dimension.split(" and ")[0]?.trim() || dimension;
}

const count = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;

/** "2 gaps and 1 improvement", "1 gap", "3 improvements"; an empty string when there is neither. */
export function reviewMarksLabel(counts: Pick<MarkCounts, "gaps" | "improvements">): string {
  const parts: string[] = [];
  if (counts.gaps > 0) parts.push(count(counts.gaps, "gap"));
  if (counts.improvements > 0) parts.push(count(counts.improvements, "improvement"));
  return parts.join(" and ");
}

/** True when a row of the revised plan says nothing changed, so it is not shown as a redline. */
export function isUnchanged(change: string): boolean {
  return /^unchanged\.?$/i.test(change.trim());
}

/** One entry per segment of a score bar; true for the filled ones. */
export function scoreSegments(score: number, outOf = 5): boolean[] {
  const filled = Math.max(0, Math.min(outOf, Math.round(Number.isFinite(score) ? score : 0)));
  return Array.from({ length: outOf }, (_, index) => index < filled);
}

const LEVEL_NAME: Record<string, string> = { high: "High", medium: "Medium", low: "Low" };

/** "High", "Medium" or "Low" for an impact or effort; undefined when the critique gives none of the three. */
export function levelName(level: string): string | undefined {
  return Object.hasOwn(LEVEL_NAME, level) ? LEVEL_NAME[level] : undefined;
}
