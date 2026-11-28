/** Small text helpers for the reader pages. Pure, so they can be tested without a browser. */

/** Cuts text at a word boundary so it fits a label. Adds an ellipsis when something was removed. */
export function shorten(text: string, max = 64): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max - 1);
  const space = cut.lastIndexOf(" ");
  const head = space > max * 0.6 ? cut.slice(0, space) : cut;
  return `${head.replace(/[\s,;:.(\-–—]+$/, "")}…`;
}

export function capitalise(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/**
 * The handbook opens some paragraphs with a bold lead-in ("How to study each module. Read the...").
 * The content files keep the lead-in and the text apart, so the full stop between them is put back here,
 * except where the handbook runs straight on ("Numbers to know (orders of magnitude...)", "Framework — score...").
 */
export function leadInStop(label: string, text: string): "" | "." {
  if (/[.:?!]$/.test(label.trim())) return "";
  if (/^[—–\-(:]/.test(text.trim())) return "";
  return ".";
}
