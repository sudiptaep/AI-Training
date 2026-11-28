/**
 * What a section's board draws, read from the section's own blocks. No React here.
 *
 * A board is a list of zones in handbook order. A zone is one block, with the heading or lead-in before it,
 * recognised by its shape: a two-column table, an ordered list of "name: detail" items, a table whose middle
 * column lists names. Every word a zone shows is the handbook's. A block with no shape the board knows is left
 * out, and the Handbook text tab still has it.
 */
import type { Block, Section } from "../../lib/content.ts";

type BlockOf<T extends Block["type"]> = Extract<Block, { type: T }>;

/* ------------------------------------------------------------------ */
/* Reading one line of text                                             */
/* ------------------------------------------------------------------ */

/** How deep inside parentheses the character at `index` is. */
function depthAt(text: string, index: number): number {
  let depth = 0;
  for (let i = 0; i < index; i++) {
    if (text[i] === "(") depth++;
    else if (text[i] === ")") depth = Math.max(0, depth - 1);
  }
  return depth;
}

/** "Router, cascade, saga (for multi-step actions, rarely)" → the three names. A comma inside parentheses does not split. */
export function splitNames(text: string): string[] {
  const names: string[] = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < text.length; i++) {
    const character = text[i];
    if (character === "(") depth++;
    else if (character === ")") depth = Math.max(0, depth - 1);
    else if (character === "," && depth === 0) {
      names.push(text.slice(start, i));
      start = i + 1;
    }
  }
  names.push(text.slice(start));
  return names.map((name) => name.trim()).filter(Boolean);
}

/** "Strangler fig (migrate gradually)" → the name, and what the handbook adds to it in parentheses. */
export function splitGloss(text: string): { name: string; gloss: string } {
  const match = /^([^()]*\S)\s*\(([^()]+)\)$/.exec(text.trim());
  return match ? { name: match[1]!, gloss: match[2]!.trim() } : { name: text.trim(), gloss: "" };
}

export type Lead = { lead: string; rest: string };

const even = (text: string, mark: RegExp) => (text.match(mark)?.length ?? 0) % 2 === 0;
/** No bracket, bold run or code run is left open. */
const balanced = (text: string) => depthAt(text, text.length) === 0 && even(text, /\*/g) && even(text, /`/g);

/** "System design (1-2 rounds): 45-60 minutes on a whiteboard." → the name before the colon and the detail after it. */
export function splitLead(text: string): Lead | null {
  const at = text.indexOf(": ");
  if (at < 1) return null;
  const lead = text.slice(0, at).trim();
  const rest = text.slice(at + 2).trim();
  // A name is short, is not a sentence or the opening of a quotation, and does not cut a bracket or a bold run in two.
  if (!lead || !rest || lead.length > 80 || /[.!?]\s/.test(lead) || /^["“'‘]/.test(lead) || !balanced(lead)) return null;
  return { lead, rest };
}

export type Figure = { before: string; figure: string; after: string };

const NUMBER = String.raw`[~≈]?\d+(?:[.,]\d+)*`;
const QUANTITY = String.raw`${NUMBER}(?:\s?[-–]\s?${NUMBER})?(?:%|x\b|×)?`;
/** A number, a range ("300-800"), or a short sum ("0.95^10 ≈ 0.60"). Not the digits inside a name such as "FP16". */
const FIGURE = new RegExp(String.raw`(?<![\p{L}\d.^])${QUANTITY}(?:\s?[\^≈=]\s?${QUANTITY})*`, "gu");

/**
 * The first figure of a rule of thumb, with the words around it: "Output usually 3-5x input per token" →
 * "Output usually", "3-5x", "input per token". Figures inside parentheses are examples, not the rule, so they do not count.
 */
export function leadFigure(text: string): Figure | null {
  for (const match of text.matchAll(FIGURE)) {
    if (depthAt(text, match.index) > 0) continue;
    return {
      before: text.slice(0, match.index).trim(),
      figure: match[0],
      // The figure is set on a line of its own, so the comma or colon that joined it to the rest is not drawn.
      after: text.slice(match.index + match[0].length).replace(/^[\s:;,]+/, ""),
    };
  }
  return null;
}

/** "six STAR stories (Situation, Task, Action, Result)" → STAR and its four parts. The initials must spell the acronym. */
export function acronymParts(text: string): { acronym: string; parts: string[] } | null {
  for (const match of text.matchAll(/(?<![\p{L}\d])(\p{Lu}{2,8})(?![\p{L}\d])[^()]{0,40}\(([^()]+)\)/gu)) {
    const acronym = match[1]!;
    const parts = splitNames(match[2]!);
    if (parts.length === acronym.length && parts.every((part, i) => part[0]?.toUpperCase() === acronym[i])) return { acronym, parts };
  }
  return null;
}

const LEVELS: Record<string, number> = { low: 1, medium: 2, high: 3 };
/** The top of the scale that `weightLevel` reads. */
export const TOP_LEVEL = 3;

/** "High" → 3, "Medium" → 2, "Medium-High" → 2.5. Anything else is not a weight. */
export function weightLevel(text: string): number | null {
  const words = text
    .toLowerCase()
    .split(/\s*(?:[-–/]|\bto\b)\s*/)
    .filter(Boolean);
  if (words.length === 0 || words.length > 2) return null;
  const values = words.map((word) => LEVELS[word.trim()]);
  if (values.some((value) => value === undefined)) return null;
  return values.reduce<number>((sum, value) => sum + value!, 0) / values.length;
}

/**
 * "Read the concepts, learn the patterns, then answer every question. Each question has a pointer." →
 * the three steps, and the sentences that follow them. Only a first sentence that ends its list with "then" counts.
 */
export function seriesSteps(text: string): { steps: string[]; rest: string } | null {
  const end = text.search(/[.!?](?:\s|$)/);
  const sentence = end === -1 ? text : text.slice(0, end);
  const steps = splitNames(sentence);
  if (steps.length < 3 || !/^(?:and\s+)?(?:then|finally)\s/i.test(steps[steps.length - 1]!)) return null;
  return { steps, rest: end === -1 ? "" : text.slice(end + 1).trim() };
}

/* ------------------------------------------------------------------ */
/* Zones                                                                */
/* ------------------------------------------------------------------ */

export type Tile = { prompt: string; answer: string; figure: Figure | null };
export type Chip = { name: string; gloss: string };
export type Category = { name: string; chips: Chip[]; rule: string };
export type StoryRow = { title: string; source: string; answers: string[] };
export type Criterion = { name: string; shows: string; weight: string; level: number };
export type QuestionItem = BlockOf<"questions">["items"][number];

export type Zone =
  /** The parts of an answer, in order: an acronym the handbook spells out. */
  | { kind: "structure"; acronym: string; parts: string[] }
  /** A two-column table: something to recall, and the rule of thumb for it. */
  | { kind: "tiles"; title: string; note: string; tiles: Tile[] }
  /** A list. Numbered when the handbook numbers it; redline when the handbook calls its items anti-patterns. */
  | { kind: "cards"; title: string; note: string; style: "numbered" | "shelf" | "redline"; items: Lead[] }
  /** Steps in order: an ordered list of "name: detail" items, or a sentence that lists its steps and then says more (`after`). */
  | { kind: "sequence"; title: string; note: string; steps: Lead[]; after: string }
  /** A three-column table whose middle column lists names: a category, its names, its one-line rule. */
  | { kind: "map"; title: string; labels: { category: string; names: string; rule: string }; categories: Category[]; total: number }
  /** A three-column table whose last column lists topics: a subject, where it comes from, what it answers. */
  | { kind: "stories"; title: string; labels: { subject: string; source: string; answers: string }; stories: StoryRow[] }
  /** A three-column table with a column of weights. */
  | { kind: "criteria"; title: string; labels: { name: string; shows: string; weight: string }; rows: Criterion[] }
  | { kind: "questions"; title: string; items: QuestionItem[] }
  /** A lead-in paragraph that stands on its own: shown as the handbook's own words. */
  | { kind: "note"; label: string; text: string }
  /** Paragraphs and figures under one heading, drawn as the handbook has them. */
  | { kind: "blocks"; title: string; blocks: (BlockOf<"paragraph"> | BlockOf<"figure">)[] };

export type ZoneKind = Zone["kind"];

const cell = (row: string[], index: number) => (row[index] ?? "").trim();

function tableZone(block: BlockOf<"table">, title: string, note: string): Zone | null {
  const rows = block.rows.filter((row) => cell(row, 0));
  if (rows.length === 0) return null;
  const [first, second, third] = block.columns;

  if (block.columns.length === 2) {
    const tiles = rows.filter((row) => cell(row, 1)).map((row) => ({ prompt: cell(row, 0), answer: cell(row, 1), figure: leadFigure(cell(row, 1)) }));
    return tiles.length > 0 ? { kind: "tiles", title: title || block.caption || "", note, tiles } : null;
  }
  if (block.columns.length !== 3) return null;

  const heading = title || block.caption || "";
  const everyRow = (test: (row: string[]) => boolean) => rows.length > 1 && rows.every(test);
  for (const weight of [2, 1]) {
    if (!everyRow((row) => weightLevel(cell(row, weight)) !== null)) continue;
    const shows = weight === 2 ? 1 : 2;
    return {
      kind: "criteria",
      title: heading,
      labels: { name: first!, shows: block.columns[shows]!, weight: block.columns[weight]! },
      rows: rows.map((row) => ({ name: cell(row, 0), shows: cell(row, shows), weight: cell(row, weight), level: weightLevel(cell(row, weight))! })),
    };
  }
  if (everyRow((row) => splitNames(cell(row, 1)).length > 1)) {
    const categories = rows.map((row) => ({ name: cell(row, 0), chips: splitNames(cell(row, 1)).map(splitGloss), rule: cell(row, 2) }));
    return {
      kind: "map",
      title: heading,
      labels: { category: first!, names: second!, rule: third! },
      categories,
      total: categories.reduce((sum, category) => sum + category.chips.length, 0),
    };
  }
  if (everyRow((row) => splitNames(cell(row, 2)).length > 1)) {
    return {
      kind: "stories",
      title: heading,
      labels: { subject: first!, source: second!, answers: third! },
      stories: rows.map((row) => ({ title: cell(row, 0), source: cell(row, 1), answers: splitNames(cell(row, 2)) })),
    };
  }
  return null;
}

function listZone(block: BlockOf<"list">, title: string, note: string): Zone {
  const leads = block.items.map(splitLead);
  if (block.ordered) {
    // Steps each have a name; a numbered list of plain sentences is a set of cards.
    if (leads.every((lead) => lead !== null)) return { kind: "sequence", title, note, steps: leads as Lead[], after: "" };
    return { kind: "cards", title, note, style: "numbered", items: block.items.map((item) => ({ lead: "", rest: item })) };
  }
  return {
    kind: "cards",
    title,
    note,
    style: /\banti-?patterns?\b/i.test(title) ? "redline" : "shelf",
    items: block.items.map((item, i) => leads[i] ?? { lead: "", rest: item }),
  };
}

/** The opening paragraph and the prose blocks: where the handbook may spell an acronym out. */
function structureZone(section: Section): Zone | null {
  const texts = [section.summary, ...section.blocks.flatMap((block) => (block.type === "paragraph" || block.type === "callout" ? [block.text] : []))];
  for (const text of texts) {
    const found = acronymParts(text);
    if (found) return { kind: "structure", ...found };
  }
  return null;
}

/** Every block of a section as a zone, in handbook order. A block that fits no zone is skipped. */
export function zonesOf(section: Section): Zone[] {
  const zones: Zone[] = [];
  const structure = structureZone(section);
  if (structure) zones.push(structure);

  const { blocks } = section;
  /** The heading or lead-in waiting for the block it introduces. */
  let lead: { title: string; note: string } | null = null;

  blocks.forEach((block, index) => {
    const title = lead?.title ?? "";
    const note = lead?.note ?? "";
    const next = blocks[index + 1];
    let zone: Zone | null = null;

    switch (block.type) {
      case "heading":
        lead = { title: block.text, note: "" };
        return;
      case "callout": {
        // Straight before a table or a list, a lead-in introduces it ("Numbers to know", then the table).
        if (next && (next.type === "table" || next.type === "list")) {
          lead = { title: block.label, note: block.text };
          return;
        }
        const series = seriesSteps(block.text);
        zone = series
          ? { kind: "sequence", title: block.label, note: "", steps: series.steps.map((step) => ({ lead: "", rest: step })), after: series.rest }
          : { kind: "note", label: block.label, text: block.text };
        break;
      }
      case "table":
        zone = tableZone(block, title, note);
        break;
      case "list":
        zone = listZone(block, title, note);
        break;
      case "questions":
        zone = { kind: "questions", title, items: block.items };
        break;
      case "paragraph":
      case "figure": {
        // Paragraphs and figures that follow one another stay together under the heading that opened them.
        const last = zones[zones.length - 1];
        if (!lead && last?.kind === "blocks" && blocks[index - 1] && (blocks[index - 1]!.type === "paragraph" || blocks[index - 1]!.type === "figure")) last.blocks.push(block);
        else zone = { kind: "blocks", title, blocks: [block] };
        break;
      }
      case "patterns":
        // The module pattern tables have a tab of their own.
        break;
    }

    if (zone) zones.push(zone);
    lead = null;
  });

  return zones;
}

/** The sections that open on a board: the ones with no blueprints, patterns tab or interview list of their own. */
const BOARD_KINDS: ReadonlySet<Section["kind"]> = new Set(["intro", "catalog", "behavioral", "cheatsheet"]);
/** Zones that are the handbook's text as it stands. A board made only of these would be the text tab again. */
const PLAIN: ReadonlySet<ZoneKind> = new Set(["note", "blocks"]);

/** The board for a section, or null when the section has none: then the page shows its text, as before. */
export function boardFor(section: Section): Zone[] | null {
  if (!BOARD_KINDS.has(section.kind)) return null;
  const zones = zonesOf(section);
  return zones.some((zone) => !PLAIN.has(zone.kind)) ? zones : null;
}
