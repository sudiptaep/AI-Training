/** What the fact-check page counts and filters, kept apart from how it is drawn. */
import type { FactCheckItem, FactVerdict } from "../../lib/content.ts";

/**
 * - corrected: flagged by the check, and the app's handbook now carries the corrected wording
 * - open: flagged by the check and not yet corrected
 * - holds: right as the handbook has it
 */
export type Filter = "all" | "corrected" | "open" | "holds";

const LABELS: Record<Filter, string> = { all: "All", corrected: "Corrected", open: "Still to correct", holds: "Holds" };

type Checked = Pick<FactCheckItem, "verdict" | "corrected">;

/** How many statements got each verdict. */
export function countsOf(items: Pick<FactCheckItem, "verdict">[]): Record<FactVerdict, number> {
  const counts: Record<FactVerdict, number> = { holds: 0, imprecise: 0, outdated: 0, wrong: 0, unconfirmed: 0 };
  for (const item of items) counts[item.verdict] += 1;
  return counts;
}

/** The statements a filter leaves. */
export function shown<T extends Checked>(items: T[], filter: Filter): T[] {
  if (filter === "all") return items;
  if (filter === "holds") return items.filter((item) => item.verdict === "holds");
  return items.filter((item) => item.verdict !== "holds" && Boolean(item.corrected) === (filter === "corrected"));
}

/** The filters worth offering: one that would show nothing is left out, apart from "All". */
export function filtersFor(items: Checked[]): { id: Filter; label: string; count: number }[] {
  return (Object.keys(LABELS) as Filter[]).map((id) => ({ id, label: LABELS[id], count: shown(items, id).length })).filter((entry) => entry.id === "all" || entry.count > 0);
}
