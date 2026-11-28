/**
 * The two calendars: the handbook's original six phases and the critique's revised rows, each laid out on the
 * same twelve weeks, and what moved between them. Pure functions, so the picture and its table are tested directly.
 */
import { weekRange } from "../../lib/study.ts";

export const PLAN_WEEKS = 12;

/** One run of weeks in a calendar: a phase of the original plan or a row of the revised one. */
export type PlanBlock = {
  /** Unique within its calendar. */
  key: string;
  /** The weeks as the plan writes them: "Weeks 6-8". */
  weeks: string;
  title: string;
  /** A short name that fits a small label: "Production". */
  name: string;
  first: number;
  last: number;
  /** The phase of the original plan this block is (1 to 6), or null when it has no counterpart there. */
  phase: number | null;
};

export const blockLength = (block: Pick<PlanBlock, "first" | "last">) => block.last - block.first + 1;

/** "Retrieval and context: Modules 3-4" is "Retrieval"; "Flex week and mock loop 2" is "Flex week". */
export function shortName(title: string): string {
  const head = title.split(/:|,| and /)[0]?.trim() ?? "";
  return head || title.trim();
}

/** The weeks of a label, kept inside the twelve; null when the label names no week. */
function span(label: string): [number, number] | null {
  const range = weekRange(label);
  if (!range) return null;
  const first = Math.max(1, Math.min(range[0], range[1]));
  const last = Math.min(PLAN_WEEKS, Math.max(range[0], range[1]));
  return first <= last ? [first, last] : null;
}

/** The handbook's plan as blocks. A phase whose weeks cannot be read is left out. */
export function originalCalendar(phases: readonly { phase: number; weeks: string; title: string }[]): PlanBlock[] {
  return phases.flatMap((phase) => {
    const range = span(phase.weeks);
    return range ? [{ key: `phase-${phase.phase}`, weeks: phase.weeks, title: phase.title, name: shortName(phase.title), first: range[0], last: range[1], phase: phase.phase }] : [];
  });
}

const FILLER = new Set(["with", "your", "week", "weeks", "module", "modules", "that", "this", "from", "into", "each", "over"]);
const words = (title: string) => new Set(title.toLowerCase().split(/[^a-z]+/).filter((word) => word.length >= 4 && !FILLER.has(word)));

/**
 * Which original phase each revised row continues, by the words their titles share: "Baseline, foundations and
 * your story" is phase 1, "Foundations". A phase is continued by one row at most, the one that shares the most;
 * a row left without a phase is new (the flex week).
 */
export function matchPhases(rows: readonly { title: string }[], phases: readonly { phase: number; title: string }[]): (number | null)[] {
  const pairs = rows
    .flatMap((row, index) => {
      const rowWords = words(row.title);
      return phases.map((phase) => ({ index, phase: phase.phase, shared: [...words(phase.title)].filter((word) => rowWords.has(word)).length }));
    })
    .filter((pair) => pair.shared > 0)
    .sort((a, b) => b.shared - a.shared || a.index - b.index || a.phase - b.phase);

  const matched: (number | null)[] = rows.map(() => null);
  const taken = new Set<number>();
  for (const pair of pairs) {
    if (matched[pair.index] !== null || taken.has(pair.phase)) continue;
    matched[pair.index] = pair.phase;
    taken.add(pair.phase);
  }
  return matched;
}

/** The revised plan as blocks, each tied to the original phase it continues. */
export function revisedCalendar(rows: readonly { weeks: string; title: string }[], phases: readonly { phase: number; title: string }[]): PlanBlock[] {
  const matched = matchPhases(rows, phases);
  return rows.flatMap((row, index) => {
    const range = span(row.weeks);
    const phase = matched[index] ?? null;
    const continued = phases.find((candidate) => candidate.phase === phase);
    return range
      ? [{ key: `row-${index + 1}`, weeks: row.weeks, title: row.title, name: shortName(continued?.title ?? row.title), first: range[0], last: range[1], phase }]
      : [];
  });
}

/** The block that holds each of the twelve weeks, or null for a week no block covers. */
export function weekOwners(blocks: readonly PlanBlock[]): (PlanBlock | null)[] {
  return Array.from({ length: PLAN_WEEKS }, (_, index) => blocks.find((block) => index + 1 >= block.first && index + 1 <= block.last) ?? null);
}

export type PlanMove = {
  key: string;
  phase: number | null;
  name: string;
  original: PlanBlock | null;
  revised: PlanBlock | null;
  /** Weeks gained (positive) or given up (negative). */
  delta: number;
  /** Weeks later (positive) or earlier (negative) that it starts. */
  shift: number;
  kind: "unchanged" | "changed" | "new" | "removed";
};

/** One line per phase, in calendar order: where it was, where it is now, and how it moved. */
export function planMoves(original: readonly PlanBlock[], revised: readonly PlanBlock[]): PlanMove[] {
  const moves: PlanMove[] = original.map((block) => {
    const now = revised.find((candidate) => candidate.phase === block.phase) ?? null;
    const delta = now ? blockLength(now) - blockLength(block) : -blockLength(block);
    const shift = now ? now.first - block.first : 0;
    return { key: block.key, phase: block.phase, name: block.name, original: block, revised: now, delta, shift, kind: !now ? "removed" : delta === 0 && shift === 0 ? "unchanged" : "changed" };
  });
  for (const block of revised) {
    if (block.phase !== null && original.some((candidate) => candidate.phase === block.phase)) continue;
    moves.push({ key: block.key, phase: null, name: block.name, original: null, revised: block, delta: blockLength(block), shift: 0, kind: "new" });
  }
  const start = (move: PlanMove) => (move.revised ?? move.original)!.first;
  return moves.map((move, order) => ({ move, order })).sort((a, b) => start(a.move) - start(b.move) || a.order - b.order).map((entry) => entry.move);
}

const weeksCount = (n: number) => `${n} week${n === 1 ? "" : "s"}`;

/** "1 week longer, starts 2 weeks earlier", "New", "Unchanged". */
export function moveLabel(move: Pick<PlanMove, "kind" | "delta" | "shift">): string {
  if (move.kind === "new") return "New";
  if (move.kind === "removed") return "Removed";
  const parts: string[] = [];
  if (move.delta !== 0) parts.push(`${weeksCount(Math.abs(move.delta))} ${move.delta < 0 ? "shorter" : "longer"}`);
  if (move.shift !== 0) parts.push(`starts ${weeksCount(Math.abs(move.shift))} ${move.shift < 0 ? "earlier" : "later"}`);
  if (parts.length === 0) return "Unchanged";
  const label = parts.join(", ");
  return label.charAt(0).toUpperCase() + label.slice(1);
}

/**
 * The band that joins a phase in the original calendar (top edge) to its place in the revised one (bottom edge),
 * in week units from 0 to 12. Phases that are new or removed have no band.
 */
export function ribbons(moves: readonly PlanMove[]): { key: string; phase: number | null; top: [number, number]; bottom: [number, number] }[] {
  return moves.flatMap((move) =>
    move.original && move.revised
      ? [{ key: move.key, phase: move.phase, top: [move.original.first - 1, move.original.last] as [number, number], bottom: [move.revised.first - 1, move.revised.last] as [number, number] }]
      : [],
  );
}
