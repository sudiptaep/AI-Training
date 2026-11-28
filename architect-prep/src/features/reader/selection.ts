/** Pure helpers behind the "Ask Claude about this" button that follows a text selection. */

/** Shorter than this is a stray click or a single letter; longer than this is a page, not a passage. */
export const MIN_SELECTION = 3;
export const MAX_SELECTION = 600;

/** Selected text with the spacing tidied: one line per selected line, no blank lines, single spaces. */
export function tidySelection(raw: string): string {
  return raw
    .split(/\r?\n/)
    .map((line) => line.replace(/\s+/g, " ").trim())
    .filter(Boolean)
    .join("\n");
}

export function isAskable(text: string): boolean {
  return text.length >= MIN_SELECTION && text.length <= MAX_SELECTION;
}

/** The draft put in the composer: the selection as a Markdown quote, then the request. */
export function selectionDraft(text: string): string {
  const quote = text
    .split("\n")
    .map((line) => `> ${line}`)
    .join("\n");
  return `${quote}\n\nExplain this.`;
}

export type Box = { top: number; left: number; right: number; bottom: number };
export type Size = { width: number; height: number };

/**
 * Where to put the button, in viewport coordinates: just under the last line of the selection,
 * starting where that line starts. If there is no room below, it goes above the first line.
 * It never leaves the viewport and never slides under the top bar (`minTop`).
 */
export function placeBeside(
  first: Box,
  last: Box,
  button: Size,
  viewport: Size,
  options: { gap?: number; margin?: number; minTop?: number } = {},
): { top: number; left: number } {
  const { gap = 6, margin = 8, minTop = 0 } = options;
  const floor = minTop + margin;
  const ceiling = Math.max(floor, viewport.height - button.height - margin);

  const below = last.bottom + gap;
  const above = first.top - gap - button.height;
  const top = below <= ceiling ? Math.max(floor, below) : above >= floor ? above : ceiling;

  const maxLeft = Math.max(margin, viewport.width - button.width - margin);
  const anchor = top === above ? first.left : last.left;
  const left = Math.min(Math.max(margin, anchor), maxLeft);

  return { top, left };
}
