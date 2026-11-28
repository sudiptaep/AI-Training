/**
 * What the two design tools read out of the handbook: the answer framework, the five cases, the six practice
 * prompts, the reference architecture's layers and the eight anti-patterns.
 *
 * The parsers take a section and return plain data, so they can be tested against a fixture. The constants at
 * the foot of the file are the same parsers run on the app's own content.
 */
import { getDiagram, getSection, type Section } from "../../../lib/content.ts";

/* ------------------------------------------------------------------ */
/* Small text helpers                                                   */
/* ------------------------------------------------------------------ */

/** Markdown bold and a closing full stop removed: "**Design**: a → b." becomes "Design: a → b". */
export const plain = (text: string) => text.replace(/\*\*/g, "").trim().replace(/\.$/, "");

const upperFirst = (text: string) => (text ? text[0]!.toUpperCase() + text.slice(1) : text);

/** Splits on a separator that is not inside brackets or double quotes. */
function splitTopLevel(text: string, separator: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let quoted = false;
  let current = "";
  for (const char of text) {
    if (char === '"') quoted = !quoted;
    else if (!quoted && char === "(") depth++;
    else if (!quoted && char === ")") depth = Math.max(0, depth - 1);
    if (char === separator && depth === 0 && !quoted) {
      parts.push(current);
      current = "";
    } else current += char;
  }
  parts.push(current);
  return parts.map((part) => part.trim()).filter(Boolean);
}

/**
 * The separate points of one handbook line. The handbook separates them with semicolons where a point has a
 * comma of its own, and with commas otherwise.
 */
export function splitPoints(text: string): string[] {
  const body = plain(text);
  const parts = body.includes(";") ? splitTopLevel(body, ";") : splitTopLevel(body, ",");
  return parts.map((part) => part.replace(/^(?:or|and)\s+/i, ""));
}

/** A one-line design as the stages between its arrows, with whatever follows a semicolon kept as a side note. */
export function designStages(design: string): { stages: string[]; aside: string | null } {
  const [flow = "", ...rest] = plain(design).split(";");
  return {
    stages: flow
      .split("→")
      .map((stage) => stage.trim())
      .filter(Boolean),
    aside: rest.join(";").trim() || null,
  };
}

/* ------------------------------------------------------------------ */
/* The answer framework                                                 */
/* ------------------------------------------------------------------ */

export type FrameworkStep = {
  name: string;
  /** The handbook's time guidance for the step, e.g. "5-8 min". */
  time: string | null;
  /** What to cover, as short cues. */
  cues: string[];
};

/** The numbered list under the framework heading: "**Clarify** (5-8 min): users, use cases, ...". */
export function parseFramework(section: Section | undefined): FrameworkStep[] {
  const blocks = section?.blocks ?? [];
  const at = blocks.findIndex((block) => block.type === "heading" && /framework/i.test(block.text));
  const list = blocks.slice(at + 1).find((block) => block.type === "list");
  if (at === -1 || !list || list.type !== "list" || !list.ordered) return [];
  return list.items.map((item) => {
    const match = /^\*\*(.+?)\*\*(.*)$/s.exec(item.trim());
    if (!match) return { name: plain(item), time: null, cues: [] };
    let rest = match[2]!.trim();
    const time = /^\(([^)]*\bmin[^)]*)\)/.exec(rest);
    if (time) rest = rest.slice(time[0].length).trim();
    const colon = rest.indexOf(":");
    const bracketed = /^\((.*)\)\.?$/.exec(rest);
    const detail = colon !== -1 ? rest.slice(colon + 1) : bracketed ? bracketed[1]! : rest;
    return { name: match[1]!.trim(), time: time ? time[1]!.trim() : null, cues: splitPoints(detail) };
  });
}

/* ------------------------------------------------------------------ */
/* The cases and the practice prompts                                   */
/* ------------------------------------------------------------------ */

export type DesignCase = {
  /** "case-1" */
  id: string;
  number: number;
  /** "Enterprise knowledge assistant" */
  title: string;
  /** The bracketed remark after the title, e.g. "your own platform story". */
  aside: string | null;
  requirements: string;
  design: string;
  tradeOffs: string;
  watchOuts: string;
};

/** What a round or a drill on this case is called in the practice record. */
export const caseLabel = (item: Pick<DesignCase, "number" | "title">) => `Case ${item.number}: ${item.title}`;

/** Each "Case N — title" heading with the list beneath it: Requirements, Design, Key trade-offs, Watch-outs. */
export function parseCases(section: Section | undefined): DesignCase[] {
  const blocks = section?.blocks ?? [];
  const cases: DesignCase[] = [];
  blocks.forEach((block, i) => {
    if (block.type !== "heading") return;
    const heading = /^Case\s+(\d+)\s*[—–:-]\s*(.+)$/.exec(block.text.trim());
    const list = blocks[i + 1];
    if (!heading || !list || list.type !== "list") return;
    const lines = new Map<string, string>();
    for (const item of list.items) {
      const line = /^\*\*(.+?)\*\*\s*:?\s*(.*)$/s.exec(item.trim());
      if (line) lines.set(line[1]!.trim().toLowerCase(), plain(line[2]!));
    }
    const titled = /^(.*?)\s*\((.+)\)\s*$/.exec(heading[2]!);
    cases.push({
      id: `case-${heading[1]}`,
      number: Number(heading[1]),
      title: (titled ? titled[1]! : heading[2]!).trim(),
      aside: titled ? titled[2]!.trim() : null,
      requirements: lines.get("requirements") ?? "",
      design: lines.get("design") ?? "",
      tradeOffs: lines.get("key trade-offs") ?? lines.get("trade-offs") ?? "",
      watchOuts: lines.get("watch-outs") ?? "",
    });
  });
  return cases;
}

/** The "More practice prompts" callout: six prompts in one sentence, separated by semicolons. */
export function parsePrompts(section: Section | undefined): string[] {
  const callout = section?.blocks.find((block) => block.type === "callout" && /practice prompts/i.test(block.label));
  if (!callout || callout.type !== "callout") return [];
  return splitTopLevel(plain(callout.text), ";").map(upperFirst);
}

/* ------------------------------------------------------------------ */
/* The catalog's anti-patterns                                          */
/* ------------------------------------------------------------------ */

/** The list that follows the "Common anti-patterns to call out" callout. */
export function parseAntiPatterns(section: Section | undefined): string[] {
  const blocks = section?.blocks ?? [];
  const at = blocks.findIndex((block) => block.type === "callout" && /anti-patterns/i.test(block.label));
  const list = at === -1 ? undefined : blocks.slice(at + 1).find((block) => block.type === "list");
  return list && list.type === "list" ? list.items.map(plain) : [];
}

/* ------------------------------------------------------------------ */
/* The reference architecture                                           */
/* ------------------------------------------------------------------ */

export type ArchitecturePart = { name: string; hint: string };
export type Architecture = { layers: ArchitecturePart[]; concerns: ArchitecturePart[] };

/** The picture on page 26, for when the handbook's description of it cannot be read. */
const ARCHITECTURE_NAMES = {
  layers: ["Channels", "AI gateway and policy layer", "Orchestration", "Capabilities", "Data foundation"],
  concerns: ["Evaluation", "Observability", "Governance"],
};

/** Node labels of a Mermaid flowchart, flattened: `gateway["AI gateway and<br/>policy layer<br/>auth"]` reads "AI gateway and policy layer auth". */
function diagramLabels(source: string): string[] {
  return Array.from(source.matchAll(/\w+\["([^"]+)"\]/g), (match) => match[1]!.replace(/<br\s*\/?>/g, " ").replace(/\s+/g, " ").trim());
}

/**
 * The five layers and the three cross-cutting concerns, named as the handbook's figure names them.
 * `diagramSource` is the Mermaid source of the same figure; each box there carries a few words under its name,
 * which become the hint. A layer drawn as a group of boxes (Capabilities) is hinted with the names of its boxes.
 */
export function parseArchitecture(section: Section | undefined, diagramSource = ""): Architecture {
  const figure = section?.blocks.find((block) => block.type === "figure");
  const description = figure && figure.type === "figure" ? figure.description : "";
  const split = description.search(/cross-cutting, wired/i);
  const stack = split === -1 ? description : description.slice(0, split);
  const crossCutting = split === -1 ? "" : description.slice(split);

  let layers = Array.from(stack.matchAll(/\bbox \d+(?: is|,) "([^"]+)"/gi), (match) => match[1]!);
  // The first quoted name in that sentence is the panel's own label; the boxes are the names followed by a bracket.
  let concerns = Array.from(crossCutting.matchAll(/"([^"]+)" \(/g), (match) => match[1]!);
  if (layers.length !== ARCHITECTURE_NAMES.layers.length) layers = ARCHITECTURE_NAMES.layers;
  if (concerns.length !== ARCHITECTURE_NAMES.concerns.length) concerns = ARCHITECTURE_NAMES.concerns;

  const labels = diagramLabels(diagramSource);
  const inner = Array.from(stack.matchAll(/"([^"]+)" \(/g), (match) => match[1]!);
  const hint = (name: string) => {
    const mine = labels.filter((text) => text.toLowerCase().startsWith(name.toLowerCase()));
    const worded = mine.find((text) => text.length > name.length);
    if (worded) return worded.slice(name.length).trim();
    // Named in the diagram with no words of its own: a group of smaller boxes, hinted with their names.
    return mine.length > 0 ? inner.map((box, i) => (i === 0 ? box : box[0]!.toLowerCase() + box.slice(1))).join(", ") : "";
  };
  return { layers: layers.map((name) => ({ name, hint: hint(name) })), concerns: concerns.map((name) => ({ name, hint: hint(name) })) };
}

/* ------------------------------------------------------------------ */
/* The app's own handbook                                               */
/* ------------------------------------------------------------------ */

const caseStudies = getSection("case-studies");

export const framework = parseFramework(caseStudies);
export const cases = parseCases(caseStudies);
export const prompts = parsePrompts(caseStudies);
export const antiPatterns = parseAntiPatterns(getSection("patterns-catalog"));
export const architecture = parseArchitecture(getSection("reference-architecture"), getDiagram("reference-architecture")?.source);

/** The case the handbook marks as the learner's own platform: its bracketed remark opens with "your", as in "(your own platform story)". */
export const flagshipCase = cases.find((item) => /\byour\b/i.test(item.aside ?? ""));
