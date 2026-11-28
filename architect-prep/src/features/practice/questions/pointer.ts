/**
 * Answer pointers as checklists.
 *
 * The handbook prints one italic pointer under each interview question: the points a strong answer must hit,
 * run together in a line. The critique's scoreboard (improvement A4) marks a question passed only when every
 * point was hit inside two minutes, so the pointer is cut into its separate points here.
 *
 *   splitPointer("Class imbalance; accuracy hides poor recall. Use PR-AUC.")
 *     -> ["Class imbalance", "Accuracy hides poor recall", "Use PR-AUC"]
 */

/** The single tick for a question that has no pointer at all: the handbook's standard for a behavioral answer. */
export const STAR_POINT = "I gave a two-minute STAR answer with a number";

/** How many points the learner writes for a question the handbook gives no pointer for. */
export const OWN_POINT_COUNT = 3;

/** Words that end in a full stop without ending a sentence. Dotted ones ("e.g.") are read without their dots. */
const ABBREVIATIONS = new Set(["eg", "ie", "vs", "cf", "approx", "incl", "fig"]);

/** What a new sentence can open with: a capital, a figure, a quote, a bracket or an inline marker. */
const SENTENCE_OPENER = /^[A-Z0-9"'“‘([*`~<₹$]/;

function endsSentence(text: string, at: number, before: string): boolean {
  const rest = text.slice(at + 1);
  if (rest.trim() === "") return true;
  const gap = /^\s+/.exec(rest);
  if (!gap) return false;
  if (!SENTENCE_OPENER.test(rest.slice(gap[0].length))) return false;
  if (text[at] !== ".") return true;
  const lastWord = /([A-Za-z]+(?:\.[A-Za-z]+)*)$/.exec(before)?.[1] ?? "";
  return !ABBREVIATIONS.has(lastWord.replace(/\./g, "").toLowerCase());
}

/** One point, tidied: no stray spaces, and a capital on a plain first word ("dense models" but not "p95" or "pgvector's"). */
function tidy(text: string): string {
  const point = text.replace(/\s+/g, " ").trim();
  const first = /^[a-z]+(?:-[a-z]+)*(?=[\s,:]|$)/.exec(point)?.[0];
  return first ? point.charAt(0).toUpperCase() + point.slice(1) : point;
}

/** A pointer written as one plain list is cut at its commas once it has this many items. */
const LIST_ITEMS = 3;

/**
 * Cuts text wherever `breaksAt` says so, never inside brackets or `code`. `breaksAt` returns what to keep of the
 * breaking character ("" for none), or null to carry on.
 */
function cut(text: string, breaksAt: (char: string, at: number, before: string) => string | null): string[] {
  const parts: string[] = [];
  let current = "";
  let depth = 0;
  let code = false;
  const close = () => {
    const part = tidy(current);
    if (part) parts.push(part);
    current = "";
  };

  for (let i = 0; i < text.length; i++) {
    const char = text[i]!;
    if (char === "`") code = !code;
    else if (!code && (char === "(" || char === "[")) depth++;
    else if (!code && (char === ")" || char === "]")) depth = Math.max(0, depth - 1);

    const kept = !code && depth === 0 ? breaksAt(char, i, current) : null;
    if (kept === null) current += char;
    else {
      current += kept;
      close();
    }
  }
  close();
  return parts;
}

/**
 * Splits a pointer into its points: at semicolons, at line breaks and at the end of each sentence.
 * Brackets and `code` are never cut, and neither is an abbreviation such as "e.g.".
 *
 * Four pointers in ten have none of those breaks: they are one list ("Golden dataset, canary release, online
 * metrics."). A list of three or more is cut at its commas, so each item is a point to hit.
 */
export function splitPointer(pointer: string): string[] {
  const points = cut(pointer, (char, at, before) => {
    if (char === ";" || char === "\n") return "";
    // A question keeps its mark; a statement loses its full stop, as a checklist line has none.
    if ((char === "." || char === "?" || char === "!") && endsSentence(pointer, at, before)) return char === "." ? "" : char;
    return null;
  });
  if (points.length !== 1) return points;

  const list = points[0]!;
  // A comma inside a number ("5,000") has no space after it and is left alone.
  const items = cut(list, (char, at) => (char === "," && /\s/.test(list[at + 1] ?? "") ? "" : null)).map((item) => tidy(item.replace(/^(and|or)\s+/i, "")));
  return items.length >= LIST_ITEMS ? items : points;
}

/** The learner's own pointer as its points. It is stored one point a line. */
export function ownPoints(text: string | undefined): string[] {
  return (text ?? "")
    .split("\n")
    .map((line) => line.replace(/\s+/g, " ").trim())
    .filter(Boolean);
}

/** The reverse of ownPoints: what the form's fields become in the store. Empty fields are left out. */
export function joinOwnPoints(lines: string[]): string {
  return ownPoints(lines.join("\n")).join("\n");
}

/** Where a checklist came from: the handbook's pointer, the learner's own, or the one-tick standard. */
export type PointerSource = "handbook" | "own" | "standard";

/**
 * The checklist a question is marked against. The handbook's pointer wins; a question without one uses the
 * learner's own pointer if they have written it, and otherwise a single tick for a two-minute STAR answer.
 */
export function pointsFor(question: { id: string; pointer: string }, customPointers: Record<string, string> = {}): { points: string[]; source: PointerSource } {
  const fromHandbook = splitPointer(question.pointer);
  if (fromHandbook.length > 0) return { points: fromHandbook, source: "handbook" };
  const own = ownPoints(customPointers[question.id]);
  if (own.length > 0) return { points: own, source: "own" };
  return { points: [STAR_POINT], source: "standard" };
}

/** The pass rule of the scoreboard: every point ticked, and the clock had not run out. */
export function isPassed(ticked: boolean[], timedOut: boolean): boolean {
  return ticked.length > 0 && ticked.every(Boolean) && !timedOut;
}
