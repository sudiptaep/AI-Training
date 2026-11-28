/** Pure helpers for the complete module example: its title, its length and its contents list. */
import type { OutlineItem } from "../../ui/index.ts";

const FENCE = /^\s*```/;

/**
 * Takes the first "# " heading out of a Markdown document so the page can show it as its own title.
 * `title` is null when the document has no such heading; the body is then returned unchanged.
 */
export function splitTitle(markdown: string): { title: string | null; body: string } {
  const lines = markdown.replace(/\r\n?/g, "\n").split("\n");
  let inFence = false;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!;
    if (FENCE.test(line)) inFence = !inFence;
    if (inFence) continue;
    const match = /^#\s+(.+?)\s*$/.exec(line);
    if (!match) continue;
    const title = match[1]!.replace(/[`*_]/g, "").trim();
    const body = [...lines.slice(0, i), ...lines.slice(i + 1)].join("\n").replace(/^\n+/, "");
    return { title: title || null, body };
  }
  return { title: null, body: lines.join("\n") };
}

/** Words a person reads: prose, list items and table cells. Diagram and code sources are left out. */
export function countWords(markdown: string): number {
  let inFence = false;
  let count = 0;
  for (const raw of markdown.split("\n")) {
    if (FENCE.test(raw)) {
      inFence = !inFence;
      continue;
    }
    if (inFence) continue;
    // Drop the list number, bullet, heading or quote marker that opens the line.
    const line = raw.replace(/^\s*(?:\d+[.)]|[-*+]|#{1,6}|>)\s+/, "");
    for (const token of line.split(/\s+/)) {
      if (/[\p{L}\p{N}]/u.test(token)) count++;
    }
  }
  return count;
}

/** Minutes to read at a study pace, never less than one. */
export function readingMinutes(words: number, wordsPerMinute = 220): number {
  return Math.max(1, Math.round(words / wordsPerMinute));
}

export type OutlineGroup = { item: OutlineItem; children: OutlineItem[] };

/** Level 2 headings, each with the level 3 headings that follow it. A level 3 heading with no parent stands alone. */
export function nestOutline(outline: OutlineItem[]): OutlineGroup[] {
  const groups: OutlineGroup[] = [];
  for (const item of outline) {
    const parent = groups[groups.length - 1];
    if (item.level === 3 && parent && parent.item.level === 2) parent.children.push(item);
    else groups.push({ item, children: [] });
  }
  return groups;
}

/**
 * How far below the top of the viewport a heading counts as reached, in pixels. A contents link lands
 * its heading at the page's scroll padding plus the heading's own scroll margin; the line sits a little
 * below that (`slack`), so the heading a link has just landed is the one marked, not the one before it.
 */
export function readingLine(scrollPadding: number, scrollMargin: number, slack: number): number {
  return Math.max(0, scrollPadding) + Math.max(0, scrollMargin) + slack;
}

/**
 * The heading the reader is under: the lowest one whose top edge has reached the line `offset` pixels
 * below the top of the viewport. Null while the reader is still above the first heading.
 */
export function currentHeading(headings: { id: string; top: number }[], offset: number): string | null {
  let current: { id: string; top: number } | null = null;
  for (const heading of headings) {
    if (heading.top <= offset && (!current || heading.top >= current.top)) current = heading;
  }
  return current?.id ?? null;
}
