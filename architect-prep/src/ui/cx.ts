/**
 * Joins Tailwind class names, leaving out whatever is false or empty:
 *
 *   cx("rounded-xl border", active && "border-brand", className)
 *
 * It does not resolve conflicts between classes: give an element one class per property.
 */
export function cx(...parts: (string | false | null | undefined)[]): string {
  return parts.filter(Boolean).join(" ");
}

/** The five tones a figure, a chip or a meter can take. "brand" is the plain one. */
export type Tone = "brand" | "stamp" | "redline" | "ochre" | "sky";

/** The classes of each tone, written out whole so that Tailwind finds them. */
export const TONE: Record<Tone, { text: string; bg: string; tint: string; line: string; stroke: string; border: string }> = {
  brand: { text: "text-brand", bg: "bg-brand", tint: "bg-brand-tint", line: "border-brand-line", stroke: "stroke-brand", border: "border-brand" },
  stamp: { text: "text-stamp", bg: "bg-stamp", tint: "bg-stamp-tint", line: "border-stamp-line", stroke: "stroke-stamp", border: "border-stamp" },
  redline: { text: "text-redline", bg: "bg-redline", tint: "bg-redline-tint", line: "border-redline-line", stroke: "stroke-redline", border: "border-redline" },
  ochre: { text: "text-ochre", bg: "bg-ochre", tint: "bg-ochre-tint", line: "border-ochre-line", stroke: "stroke-ochre", border: "border-ochre" },
  sky: { text: "text-sky", bg: "bg-sky", tint: "bg-sky-tint", line: "border-sky-line", stroke: "stroke-sky", border: "border-sky" },
};

/**
 * Recipes used by more than one page, so that the same thing looks the same everywhere.
 * Prefer the components in this folder (Sheet, Panel, Button, Tag); reach for these when a page needs the look on
 * its own element.
 */
export const ui = {
  /** A white card on the page ground. */
  card: "rounded-xl border border-line bg-paper",
  /** The lead block of a page: a pale cobalt sheet with a drafting grid. Put big numbers and the main action here. */
  band: "rounded-2xl border border-brand-line bg-brand-tint bg-grid-brand",
  /** A quiet inset inside a card. */
  well: "rounded-lg border border-line-2 bg-mist",
  /** A text field, a date field or a textarea. */
  field:
    "w-full rounded-lg border border-line bg-paper px-3 py-2 text-sm text-ink placeholder:text-ink-3 hover:border-brand-line focus-visible:border-brand disabled:bg-mist disabled:text-ink-3",
  /** The caption above a field or beside a figure. */
  label: "text-xs font-semibold text-ink-2",
  /** A small round chip that is not a Tag: a count, a week number. */
  chip: "inline-flex items-center gap-1 rounded-full border border-line bg-paper px-2 py-0.5 text-xs font-semibold text-ink-2",
  /** A row of things side by side that wraps. */
  row: "flex flex-wrap items-center gap-2",
  /** A plain list with no bullets. */
  list: "m-0 list-none p-0",
  /** A big figure: a score, a count, a clock. */
  figure: "font-extrabold leading-none tracking-tight tabular-nums text-ink",
} as const;
