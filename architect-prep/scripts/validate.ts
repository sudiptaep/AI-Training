/**
 * Content validator.
 *
 *   npx tsx scripts/validate.ts handbook content/handbook/module-04.json [...more files]
 *   npx tsx scripts/validate.ts quiz content/quiz/module-04.json [...more files]
 *   npx tsx scripts/validate.ts critique            # content/plan-critique.json
 *   npx tsx scripts/validate.ts diagrams            # content/diagrams/index.json + every .mmd
 *   npx tsx scripts/validate.ts plan                # content/study-plan.json
 *   npx tsx scripts/validate.ts markdown [file.md]  # content/module-example.md by default
 *   npx tsx scripts/validate.ts all                 # everything that exists
 *
 * Exit code 1 when any ERROR is reported. WARN lines never fail the run.
 * Exit code 2 when the mode is not one of the above: nothing is checked.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { ZodType } from "zod";
import {
  DiagramIndexSchema,
  FactCheckSchema,
  PlanCritiqueSchema,
  QuizFileSchema,
  SECTION_IDS,
  SectionSchema,
  StudyPlanSchema,
  TopicFileSchema,
} from "../shared/schema.ts";
import { topicToMermaid } from "../shared/render.ts";
import { crossings, liveEdges } from "../src/ui/blueprint/layout.ts";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const contentDir = path.join(root, "content");

let errors = 0;
let warnings = 0;
const err = (file: string, msg: string) => {
  errors++;
  console.log(`ERROR ${rel(file)}: ${msg}`);
};
const warn = (file: string, msg: string) => {
  warnings++;
  console.log(`WARN  ${rel(file)}: ${msg}`);
};
const rel = (file: string) => path.relative(root, file).replaceAll("\\", "/");

function readJson(file: string): unknown | undefined {
  let raw: string;
  try {
    raw = fs.readFileSync(file, "utf8");
  } catch {
    err(file, "file not found");
    return undefined;
  }
  if (raw.includes("�")) err(file, "contains the Unicode replacement character (bad encoding)");
  try {
    return JSON.parse(raw);
  } catch (e) {
    err(file, `invalid JSON: ${(e as Error).message}`);
    return undefined;
  }
}

function parse<T>(file: string, schema: ZodType<T>): T | undefined {
  const json = readJson(file);
  if (json === undefined) return undefined;
  const result = schema.safeParse(json);
  if (!result.success) {
    for (const issue of result.error.issues.slice(0, 25)) {
      err(file, `${issue.path.join(".") || "(root)"}: ${issue.message}`);
    }
    return undefined;
  }
  return result.data;
}

/* ------------------------------------------------------------------ */
/* Handbook page text, for grounding checks                             */
/* ------------------------------------------------------------------ */

type PageText = { page: number; flow: string; layout: string };
const pages: PageText[] = JSON.parse(fs.readFileSync(path.join(contentDir, "source", "pages.json"), "utf8"));

const squash = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "");
const tokens = (s: string) => s.toLowerCase().match(/[a-z0-9]{4,}/g) ?? [];

const squashedByPage = new Map<number, string>();
const tokenSetByPage = new Map<number, Set<string>>();
for (const p of pages) {
  squashedByPage.set(p.page, squash(p.flow) + "\n" + squash(p.layout));
  tokenSetByPage.set(p.page, new Set([...tokens(p.flow), ...tokens(p.layout)]));
}

/**
 * Where the fact check has corrected the handbook, the app's text departs from the PDF on purpose. The corrected
 * wording counts as text of its page, so that the handbook check, and a quiz question that quotes it, still ground.
 */
type Correction = { sectionId: string; page: number; corrected: string };
const corrections: Correction[] = (() => {
  try {
    const parsed = JSON.parse(fs.readFileSync(path.join(contentDir, "fact-check.json"), "utf8")) as { items?: Partial<Correction>[] };
    return (parsed.items ?? []).flatMap((item) => (item.corrected && item.sectionId && item.page ? [{ sectionId: item.sectionId, page: item.page, corrected: item.corrected }] : []));
  } catch {
    // No fact check, or one that does not parse: its own check reports that.
    return [];
  }
})();
for (const correction of corrections) {
  squashedByPage.set(correction.page, (squashedByPage.get(correction.page) ?? "") + "\n" + squash(correction.corrected));
  const known = tokenSetByPage.get(correction.page) ?? new Set<string>();
  for (const word of tokens(correction.corrected)) known.add(word);
  tokenSetByPage.set(correction.page, known);
}

/** "exact" when the quote appears on the page (ignoring case, spacing and punctuation), "loose" when at least 90% of its words do. */
function grounding(quote: string, page: number): "exact" | "loose" | "missing" {
  const window = [page - 1, page, page + 1].filter((n) => squashedByPage.has(n));
  const needle = squash(quote);
  const hay = window.map((n) => squashedByPage.get(n)!).join("");
  if (needle.length >= 12 && hay.includes(needle)) return "exact";
  const words = tokens(quote);
  if (words.length === 0) return "missing";
  const pool = new Set(window.flatMap((n) => [...tokenSetByPage.get(n)!]));
  const hit = words.filter((w) => pool.has(w)).length / words.length;
  return hit >= 0.9 ? "loose" : "missing";
}

/* ------------------------------------------------------------------ */
/* Handbook sections                                                    */
/* ------------------------------------------------------------------ */

function validateHandbook(file: string) {
  const section = parse(file, SectionSchema);
  if (!section) return;
  const stem = path.basename(file, ".json");
  if (stem !== section.id) err(file, `file name must match id (${section.id}.json)`);
  if (section.pages[0] > section.pages[1]) err(file, "pages[0] must be <= pages[1]");
  if (section.kind === "module" && section.number === undefined) err(file, "modules need a number");
  if (/^module\s+\d+/i.test(section.title)) err(file, 'title must not repeat the "Module N" prefix');

  const serialized = JSON.stringify(section);
  if (/Page \d+ of 34/.test(serialized)) err(file, 'contains a page footer ("Page N of 34")');
  if (/|•/.test(serialized)) warn(file, "contains a literal bullet character; use list blocks");

  const ids = new Set<string>();
  section.blocks.forEach((block, i) => {
    if (block.type === "table") {
      block.rows.forEach((row, r) => {
        if (row.length !== block.columns.length)
          err(file, `blocks.${i} row ${r + 1} has ${row.length} cells, expected ${block.columns.length}`);
      });
    }
    if (block.type === "questions") {
      block.items.forEach((item, q) => {
        const expected = `${section.id}-iq${String(q + 1).padStart(2, "0")}`;
        if (ids.has(item.id)) err(file, `duplicate question id ${item.id}`);
        ids.add(item.id);
        if (!item.id.startsWith(`${section.id}-iq`)) err(file, `question id ${item.id} should look like ${expected}`);
      });
    }
    if (block.type === "figure" && block.highlightNode) {
      // The highlighted node must exist in the diagram the figure is drawn from.
      if (!block.diagramId) {
        err(file, `blocks.${i} names highlightNode "${block.highlightNode}" but has no diagramId`);
      } else {
        const diagramFile = path.join(contentDir, "diagrams", `${block.diagramId}.mmd`);
        const source = fs.existsSync(diagramFile) ? fs.readFileSync(diagramFile, "utf8") : null;
        const declared = new RegExp(`(^|[\\s;&>|])${block.highlightNode}\\s*(\\[|\\(|\\{|>|@\\{)`, "m");
        if (source === null) warn(file, `blocks.${i} highlights a node of ${block.diagramId}.mmd, which does not exist yet`);
        else if (!declared.test(source)) err(file, `blocks.${i} highlightNode "${block.highlightNode}" is not declared in ${block.diagramId}.mmd`);
      }
    }
  });

  // Every sentence we transcribed should be traceable to the cited pages.
  const range = pages.filter((p) => p.page >= section.pages[0] && p.page <= section.pages[1]);
  const pool = new Set([
    ...range.flatMap((p) => [...tokens(p.flow), ...tokens(p.layout)]),
    // Wording the fact check corrected is not on the PDF's pages, and is not meant to be.
    ...corrections.filter((correction) => correction.sectionId === section.id).flatMap((correction) => tokens(correction.corrected)),
  ]);
  const check = (label: string, value: string) => {
    const words = tokens(value.replace(/[*`]/g, ""));
    if (words.length < 4) return;
    const missing = words.filter((w) => !pool.has(w));
    if (missing.length / words.length > 0.25)
      warn(file, `${label} has words not found on pages ${section.pages.join("-")}: ${[...new Set(missing)].slice(0, 6).join(", ")}`);
  };
  check("summary", section.summary);
  section.blocks.forEach((block, i) => {
    if (block.type === "paragraph" || block.type === "callout") check(`blocks.${i}`, block.text);
    if (block.type === "list") block.items.forEach((item, n) => check(`blocks.${i}.items.${n}`, item));
    if (block.type === "patterns")
      block.rows.forEach((row, n) => check(`blocks.${i}.rows.${n}`, `${row.pattern} ${row.useWhen} ${row.tradeOff}`));
    if (block.type === "questions")
      block.items.forEach((item, n) => check(`blocks.${i}.items.${n}`, `${item.question} ${item.pointer}`));
    if (block.type === "table") block.rows.forEach((row, n) => check(`blocks.${i}.rows.${n}`, row.join(" ")));
  });
}

/* ------------------------------------------------------------------ */
/* Quiz                                                                 */
/* ------------------------------------------------------------------ */

const BANNED_OPTION = /\b(all|none) of the above\b|\bboth [a-d] and [a-d]\b|\bneither of the\b/i;
const LETTER_REFERENCE = /\b(option|choice|answer)\s+[A-D]\b|\(([A-D])\)|\b[A-D]\)\s/;

function validateQuiz(file: string, seenIds: Map<string, string>) {
  const quiz = parse(file, QuizFileSchema);
  if (!quiz) return;
  const stem = path.basename(file, ".json");
  if (stem !== quiz.sectionId) err(file, `file name must match sectionId (${quiz.sectionId}.json)`);

  let keyIsLongest = 0;
  let keyIsShortest = 0;
  const mix: Record<string, number> = { recall: 0, application: 0, scenario: 0 };

  for (const q of quiz.questions) {
    const where = `${q.id}:`;
    if (q.sectionId !== quiz.sectionId) err(file, `${where} sectionId must be ${quiz.sectionId}`);
    if (!new RegExp(`^${quiz.sectionId}-q\\d{2}$`).test(q.id)) err(file, `${where} id must look like ${quiz.sectionId}-q07`);
    if (seenIds.has(q.id)) err(file, `${where} duplicate id (also in ${seenIds.get(q.id)})`);
    seenIds.set(q.id, rel(file));

    const normalized = q.options.map((o) => squash(o));
    if (new Set(normalized).size !== 4) err(file, `${where} options must be four distinct answers`);
    q.options.forEach((option) => {
      if (BANNED_OPTION.test(option)) err(file, `${where} option uses a banned form ("${option}")`);
    });
    if (LETTER_REFERENCE.test(q.explanation) || LETTER_REFERENCE.test(q.stem))
      err(file, `${where} refers to an option by letter; options are shuffled at run time`);
    if (/\b(first|second|third|fourth|last) option\b/i.test(q.explanation))
      err(file, `${where} explanation refers to an option by position`);
    if (!/[?:.]$/.test(q.stem.trim()) && !q.stem.includes("___")) warn(file, `${where} stem should end as a question or sentence`);

    const lengths = q.options.map((o) => o.length);
    const keyLength = lengths[q.answerIndex];
    const others = lengths.filter((_, i) => i !== q.answerIndex);
    if (keyLength > Math.max(...others)) keyIsLongest++;
    if (keyLength < Math.min(...others)) keyIsShortest++;
    if (keyLength > 1.6 * Math.max(...others) && keyLength - Math.max(...others) > 25)
      warn(file, `${where} keyed answer is much longer than every distractor`);

    const g = grounding(q.source.quote, q.source.page);
    if (g === "missing") err(file, `${where} source.quote was not found on handbook page ${q.source.page} (or the pages next to it)`);
    if (g === "loose") warn(file, `${where} source.quote matches page ${q.source.page} only loosely; prefer a verbatim phrase`);

    const sectionPages = sectionPageRange(q.sectionId);
    if (sectionPages && (q.source.page < sectionPages[0] || q.source.page > sectionPages[1]))
      warn(file, `${where} source.page ${q.source.page} is outside the section's pages ${sectionPages.join("-")}`);

    mix[q.type]++;
  }

  const n = quiz.questions.length;
  const longestRate = keyIsLongest / n;
  if (n >= 6 && longestRate > 0.5)
    err(file, `the keyed answer is the longest option in ${keyIsLongest}/${n} questions; rebalance option lengths (aim for under 40%)`);
  else if (n >= 6 && longestRate > 0.4)
    warn(file, `the keyed answer is the longest option in ${keyIsLongest}/${n} questions (aim for under 40%)`);
  if (n >= 6 && keyIsShortest / n > 0.5) warn(file, `the keyed answer is the shortest option in ${keyIsShortest}/${n} questions`);
  if (n >= 8 && mix.recall / n > 0.6) warn(file, `${mix.recall}/${n} questions are plain recall; add application and scenario items`);
  console.log(
    `ok    ${rel(file)}: ${n} questions (recall ${mix.recall}, application ${mix.application}, scenario ${mix.scenario}); key longest in ${keyIsLongest}`,
  );
}

/**
 * The page range of a section, used to sanity-check quiz citations: `pages` from content/handbook/<id>.json.
 * Falls back to the known layout of the PDF when that file is missing or its `pages` cannot be read.
 * Says nothing about a broken section file; the handbook check reports that.
 */
function sectionPageRange(sectionId: string): [number, number] | undefined {
  if (!pageRangeCache.has(sectionId)) pageRangeCache.set(sectionId, readSectionPages(sectionId) ?? knownPageRange.get(sectionId));
  return pageRangeCache.get(sectionId);
}
/** One read of a section file per run, however many questions cite the section. */
const pageRangeCache = new Map<string, [number, number] | undefined>();

function readSectionPages(sectionId: string): [number, number] | undefined {
  let json: unknown;
  try {
    json = JSON.parse(fs.readFileSync(path.join(contentDir, "handbook", `${sectionId}.json`), "utf8"));
  } catch {
    return undefined;
  }
  if (typeof json !== "object" || json === null) return undefined;
  const result = SectionSchema.shape.pages.safeParse((json as { pages?: unknown }).pages);
  return result.success && result.data[0] <= result.data[1] ? result.data : undefined;
}

/** The layout of the PDF as transcribed. Only the fallback for sectionPageRange. */
const knownPageRange = new Map<string, [number, number]>([
  ["intro", [1, 3]],
  ["module-01", [3, 5]],
  ["module-02", [5, 7]],
  ["module-03", [7, 9]],
  ["module-04", [9, 12]],
  ["module-05", [12, 15]],
  ["module-06", [15, 16]],
  ["module-07", [17, 19]],
  ["module-08", [19, 21]],
  ["module-09", [21, 24]],
  ["module-10", [24, 25]],
  ["reference-architecture", [25, 26]],
  ["case-studies", [27, 29]],
  ["patterns-catalog", [29, 30]],
  ["behavioral", [31, 32]],
  ["cheat-sheet", [32, 34]],
]);

/* ------------------------------------------------------------------ */
/* Plan critique                                                        */
/* ------------------------------------------------------------------ */

function validateCritique(file: string) {
  const critique = parse(file, PlanCritiqueSchema);
  if (!critique) return;
  const gapIds = new Set(critique.gaps.map((g) => g.id));
  const all = [...critique.strengths, ...critique.gaps];
  const ids = new Set<string>();
  for (const f of all) {
    if (ids.has(f.id)) err(file, `duplicate finding id ${f.id}`);
    ids.add(f.id);
  }
  critique.strengths.forEach((s) => s.id.startsWith("S") || err(file, `strength ${s.id} must use an S id`));
  critique.gaps.forEach((g) => g.id.startsWith("G") || err(file, `gap ${g.id} must use a G id`));
  const closed = new Set<string>();
  for (const a of critique.improvements) {
    for (const g of a.addresses) {
      if (!gapIds.has(g)) err(file, `improvement ${a.id} addresses unknown gap ${g}`);
      closed.add(g);
    }
  }
  for (const g of gapIds) if (!closed.has(g)) warn(file, `gap ${g} has no improvement that addresses it`);
  console.log(
    `ok    ${rel(file)}: ${critique.strengths.length} strengths, ${critique.gaps.length} gaps, ${critique.improvements.length} improvements`,
  );
}

/* ------------------------------------------------------------------ */
/* Diagrams                                                             */
/* ------------------------------------------------------------------ */

async function loadMermaid() {
  const { JSDOM } = await import("jsdom");
  const dom = new JSDOM("<!doctype html><html><body></body></html>", { pretendToBeVisual: true });
  const g = globalThis as Record<string, unknown>;
  g.window = dom.window;
  g.document = dom.window.document;
  for (const key of ["Element", "HTMLElement", "SVGElement", "Node", "DOMParser", "XMLSerializer", "getComputedStyle"]) {
    if (!(key in g)) g[key] = (dom.window as unknown as Record<string, unknown>)[key];
  }
  const mermaid = (await import("mermaid")).default;
  mermaid.initialize({ startOnLoad: false, securityLevel: "strict" });
  return mermaid;
}

async function validateDiagrams() {
  const dir = path.join(contentDir, "diagrams");
  const indexFile = path.join(dir, "index.json");
  const index = parse(indexFile, DiagramIndexSchema);
  if (!index) return;

  let mermaid: Awaited<ReturnType<typeof loadMermaid>> | undefined;
  try {
    mermaid = await loadMermaid();
  } catch (e) {
    warn(indexFile, `could not load mermaid for syntax checks: ${(e as Error).message}`);
  }

  const ids = new Set<string>();
  for (const diagram of index) {
    if (ids.has(diagram.id)) err(indexFile, `duplicate diagram id ${diagram.id}`);
    ids.add(diagram.id);
    const file = path.join(dir, `${diagram.id}.mmd`);
    if (!fs.existsSync(file)) {
      err(file, "missing .mmd file");
      continue;
    }
    const source = fs.readFileSync(file, "utf8");
    if (!/^\s*(%%.*\n\s*)*(flowchart|graph)\s+(TD|TB|LR|RL|BT)\b/.test(source))
      err(file, 'must be a Mermaid flowchart (first statement "flowchart TD" or "flowchart LR")');
    if (/^\s*(classDef|style|linkStyle)\b/m.test(source) || /:::/.test(source))
      err(file, "do not style nodes in the source (no classDef, style, linkStyle or :::); the app themes diagrams");
    if (/click\s+\w+/.test(source)) err(file, "click handlers are not allowed");
    for (const step of diagram.steps) {
      const declared = new RegExp(`(^|[\\s;&>|])${step.node}\\s*(\\[|\\(|\\{|>|@\\{)`, "m");
      if (!declared.test(source)) err(file, `walkthrough step "${step.title}" points at node "${step.node}", which is not declared in the source`);
    }
    if (mermaid) {
      try {
        await mermaid.parse(source);
        console.log(`ok    ${rel(file)}: parses, ${diagram.steps.length} walkthrough steps`);
      } catch (e) {
        err(file, `Mermaid syntax error: ${String((e as Error).message).split("\n").slice(0, 4).join(" | ")}`);
      }
    }
  }
  for (const f of fs.readdirSync(dir).filter((f) => f.endsWith(".mmd"))) {
    if (!ids.has(path.basename(f, ".mmd"))) warn(path.join(dir, f), "not listed in index.json");
  }
}

/* ------------------------------------------------------------------ */
/* Markdown documents (the complete module example)                     */
/* ------------------------------------------------------------------ */

async function validateMarkdown(file: string) {
  let source: string;
  try {
    source = fs.readFileSync(file, "utf8");
  } catch {
    err(file, "file not found");
    return;
  }
  if (source.includes("�")) err(file, "contains the Unicode replacement character (bad encoding)");
  const fenceLines = source.split("\n").filter((line) => /^\s*```/.test(line));
  if (fenceLines.length % 2 !== 0) err(file, "unbalanced ``` code fences");

  const prose = source.replace(/```[\s\S]*?```/g, "").replace(/`[^`\n]*`/g, "");
  const html = prose.match(/<\/?(div|span|details|summary|br|table|tr|td|th|img|p|a|b|i|u|sub|sup|kbd|h[1-6])\b[^>]*>/gi);
  if (html) err(file, `raw HTML is not rendered by the app (found ${[...new Set(html)].slice(0, 4).join(" ")}); use Markdown only`);

  const h1 = prose.split("\n").filter((line) => /^# \S/.test(line)).length;
  if (h1 !== 1) err(file, `expected exactly one "# " title, found ${h1}`);
  if (/^#{5,} /m.test(prose)) warn(file, "headings deeper than #### make the outline hard to scan");

  // Table rows must have as many cells as their header.
  const lines = prose.split("\n");
  for (let i = 0; i < lines.length - 1; i++) {
    if (/^\s*\|.*\|\s*$/.test(lines[i]) && /^\s*\|[\s:|-]+\|\s*$/.test(lines[i + 1])) {
      const cells = (row: string) => row.trim().replace(/^\||\|$/g, "").split(/(?<!\\)\|/).length;
      const width = cells(lines[i]);
      let j = i + 2;
      while (j < lines.length && /^\s*\|.*\|\s*$/.test(lines[j])) {
        if (cells(lines[j]) !== width) err(file, `table row has ${cells(lines[j])} cells, header has ${width}: "${lines[j].trim().slice(0, 70)}"`);
        j++;
      }
      i = j;
    }
  }

  const blocks = [...source.matchAll(/```mermaid\s*\n([\s\S]*?)```/g)].map((m) => m[1]);
  if (blocks.length > 0) {
    try {
      const mermaid = await loadMermaid();
      for (const [n, block] of blocks.entries()) {
        try {
          await mermaid.parse(block);
        } catch (e) {
          err(file, `mermaid block ${n + 1} has a syntax error: ${String((e as Error).message).split("\n").slice(0, 4).join(" | ")}`);
        }
      }
    } catch (e) {
      warn(file, `could not load mermaid for syntax checks: ${(e as Error).message}`);
    }
  }
  const words = prose.split(/\s+/).filter(Boolean).length;
  console.log(`ok    ${rel(file)}: ${words} words, ${blocks.length} mermaid block(s) checked`);
}

/* ------------------------------------------------------------------ */
/* Visual topics                                                        */
/* ------------------------------------------------------------------ */

const normal = (s: string) => s.toLowerCase().replace(/[*`]/g, "").replace(/\s+/g, " ").trim();

/**
 * What a topic may claim to cover in a section. `required` items must each have a topic: the key-concept bullets,
 * or the "Case N" headings. `optional` items may have one: the section's callouts, such as "Model selection framework".
 */
function coverable(sectionId: string): { required: string[]; optional: string[] } {
  const section = readJsonQuiet(path.join(contentDir, "handbook", `${sectionId}.json`)) as
    | { blocks?: { type: string; text?: string; label?: string; title?: string; caption?: string; items?: string[] }[] }
    | undefined;
  if (!section?.blocks) return { required: [], optional: [] };
  const out: string[] = [];
  const optional: string[] = [];
  let heading = "";
  for (const block of section.blocks) {
    if (block.type === "heading") {
      heading = block.text ?? "";
      if (/^case \d/i.test(heading)) out.push(heading);
      // Any other heading may have a topic of its own (the answer framework, for one), but none has to.
      else optional.push(heading);
    }
    // A figure may have topics too: the reference architecture is one picture.
    if (block.type === "figure") optional.push(...[block.title, block.caption].filter((line): line is string => Boolean(line)));
    if (block.type === "list" && /key concepts/i.test(heading)) out.push(...(block.items ?? []));
    if (block.type === "callout" && block.label) optional.push(block.label);
  }
  return { required: out.map(normal), optional: optional.map(normal) };
}

function readJsonQuiet(file: string): unknown | undefined {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch {
    return undefined;
  }
}

async function validateTopics(file: string, seenIds: Map<string, string>, mermaid?: Awaited<ReturnType<typeof loadMermaid>>) {
  const topics = parse(file, TopicFileSchema);
  if (!topics) return;

  // The export turns each diagram into Mermaid, so that form has to parse too.
  if (mermaid) {
    for (const topic of topics.topics) {
      try {
        await mermaid.parse(topicToMermaid(topic));
      } catch (e) {
        err(file, `${topic.id}: its diagram does not convert to valid Mermaid: ${String((e as Error).message).split("\n").slice(0, 3).join(" | ")}`);
      }
    }
  }
  const stem = path.basename(file, ".json");
  if (stem !== topics.sectionId) err(file, `file name must match sectionId (${topics.sectionId}.json)`);

  const { required: items, optional } = coverable(topics.sectionId);
  const covered = new Set<number>();

  topics.topics.forEach((topic, n) => {
    const where = `${topic.id}:`;
    const expected = `${topics.sectionId}-t${String(n + 1).padStart(2, "0")}`;
    if (topic.id !== expected) err(file, `${where} id should be ${expected} (ids are numbered in order)`);
    if (seenIds.has(topic.id)) err(file, `${where} duplicate id (also in ${seenIds.get(topic.id)})`);
    seenIds.set(topic.id, rel(file));

    // The diagram: every box is connected, every line joins two boxes that exist.
    const ids = new Set<string>();
    for (const node of topic.diagram.nodes) {
      if (ids.has(node.id)) err(file, `${where} duplicate node id "${node.id}"`);
      ids.add(node.id);
    }
    const touched = new Set<string>();
    const lines = new Set<string>();
    for (const edge of topic.diagram.edges) {
      if (!ids.has(edge.from)) err(file, `${where} an edge starts at "${edge.from}", which is not a node`);
      if (!ids.has(edge.to)) err(file, `${where} an edge ends at "${edge.to}", which is not a node`);
      if (edge.from === edge.to) err(file, `${where} an edge joins "${edge.from}" to itself`);
      const key = `${edge.from}>${edge.to}`;
      if (lines.has(key)) err(file, `${where} two edges join "${edge.from}" to "${edge.to}"`);
      lines.add(key);
      touched.add(edge.from).add(edge.to);
    }
    for (const id of ids) if (!touched.has(id)) err(file, `${where} node "${id}" has no edge`);

    // The scenario: each step lights up boxes that exist, and together the steps use most of the diagram.
    const lit = new Set<string>();
    topic.scenario.steps.forEach((step, s) => {
      for (const id of step.nodes) {
        if (!ids.has(id)) err(file, `${where} scenario step ${s + 1} names "${id}", which is not a node`);
        lit.add(id);
      }
    });
    // Played in the app, a step lights the lines that lead into its boxes from boxes already visited.
    // A step that lights no line reads as a jump, not as movement through the design.
    const visited: string[] = [];
    topic.scenario.steps.forEach((step, s) => {
      visited.push(...step.nodes);
      if (s > 0 && step.nodes.every((id) => ids.has(id)) && liveEdges(topic.diagram, step.nodes, visited).size === 0)
        warn(file, `${where} scenario step ${s + 1} lights no line: none of its boxes is reached from a box already visited`);
    });
    // The app turns a design to suit the width it has, so a line must run behind no box either way round.
    if (topic.diagram.edges.every((edge) => ids.has(edge.from) && ids.has(edge.to))) {
      for (const way of ["LR", "TB"] as const) {
        for (const found of crossings(topic.diagram, way)) {
          warn(file, `${where} drawn ${way === "LR" ? "left to right" : "top to bottom"}, the line ${found.edge} runs behind ${found.boxes.join(", ")}`);
        }
      }
    }
    if (lit.size / ids.size < 0.6) warn(file, `${where} the scenario touches ${lit.size} of ${ids.size} boxes; a scenario should walk most of the diagram`);
    if (!/\d/.test(topic.scenario.setting + topic.scenario.outcome)) warn(file, `${where} the scenario has no number in its setting or outcome`);

    // What it covers must be something the handbook section has.
    for (const claim of topic.covers) {
      const wanted = normal(claim);
      // The opening words of a bullet come first; only then a longer phrase from inside one.
      const opens = items.findIndex((item) => item.startsWith(wanted));
      const hit = opens !== -1 ? opens : wanted.length >= 12 ? items.findIndex((item) => item.includes(wanted)) : -1;
      if (hit === -1 && optional.some((item) => item.startsWith(wanted))) continue;
      if (hit === -1) {
        // A claim that matches nothing is an error in every section, not only in those with key concepts.
        err(file, `${where} covers "${claim}", which does not start any key concept, case title, heading or figure of ${topics.sectionId}`);
      } else covered.add(hit);
    }
  });

  items.forEach((item, i) => {
    if (!covered.has(i)) err(file, `no topic covers the handbook item "${item.slice(0, 60)}..."`);
  });
  console.log(`ok    ${rel(file)}: ${topics.topics.length} topics covering ${covered.size} of ${items.length} handbook items`);
}

/* ------------------------------------------------------------------ */
/* Fact check                                                           */
/* ------------------------------------------------------------------ */

/** Every string inside a JSON value, in order. */
function stringsOf(value: unknown): string[] {
  if (typeof value === "string") return [value];
  if (Array.isArray(value)) return value.flatMap(stringsOf);
  if (value && typeof value === "object") return Object.values(value).flatMap(stringsOf);
  return [];
}

function validateFactCheck(file: string) {
  const check = parse(file, FactCheckSchema);
  if (!check) return;
  const seen = new Set<string>();
  const counts = new Map<string, number>();
  for (const item of check.items) {
    const where = `[${item.id}]`;
    if (seen.has(item.id)) err(file, `${where} id is used twice`);
    seen.add(item.id);
    counts.set(item.verdict, (counts.get(item.verdict) ?? 0) + 1);

    // The statement checked must be the handbook's own words, on the page it is said to be on.
    const section = readJsonQuiet(path.join(contentDir, "handbook", `${item.sectionId}.json`)) as { pages?: [number, number] } | undefined;
    if (!section) err(file, `${where} names the section "${item.sectionId}", which has no handbook file`);
    else if (section.pages && (item.page < section.pages[0] || item.page > section.pages[1]))
      err(file, `${where} page ${item.page} is outside ${item.sectionId} (pages ${section.pages[0]}-${section.pages[1]})`);
    const found = grounding(item.handbook, item.page);
    if (found === "missing") err(file, `${where} the quoted words were not found on handbook page ${item.page} (or the pages next to it)`);
    if (found === "loose") warn(file, `${where} the quoted words match page ${item.page} only loosely; quote the handbook verbatim`);

    // A verdict other than "unconfirmed" rests on something that was opened.
    if (item.verdict !== "unconfirmed" && item.sources.length === 0) err(file, `${where} is marked "${item.verdict}" with no source`);
    if (item.confidence !== "high" && !item.note) warn(file, `${where} has ${item.confidence} confidence and no note saying why`);

    // A statement marked corrected must read that way in the app's handbook, and no longer the old way.
    if (item.corrected) {
      const text = section ? normal(stringsOf(section).join("\n")) : "";
      if (item.verdict === "holds") err(file, `${where} holds, so it should carry no correction`);
      if (!check.correctedOn) err(file, `${where} is corrected, but the file gives no correctedOn date`);
      if (!text.includes(normal(item.corrected))) err(file, `${where} the corrected wording is not in content/handbook/${item.sectionId}.json`);
      else if (!normal(item.corrected).includes(normal(item.handbook)) && text.includes(normal(item.handbook)))
        err(file, `${where} is marked corrected, but content/handbook/${item.sectionId}.json still has the old wording`);
    }
  }
  const summary = [...counts].map(([verdict, n]) => `${n} ${verdict}`).join(", ");
  const fixed = check.items.filter((item) => item.corrected).length;
  const open = check.items.filter((item) => item.verdict !== "holds" && !item.corrected).length;
  console.log(
    `ok    ${rel(file)}: ${check.items.length} statements checked on ${check.checkedOn} (${summary}); ${fixed} corrected in the handbook${check.correctedOn ? ` on ${check.correctedOn}` : ""}, ${open} still open`,
  );
}

/* ------------------------------------------------------------------ */
/* Entry                                                                */
/* ------------------------------------------------------------------ */

const MODES = ["handbook", "quiz", "critique", "diagrams", "plan", "markdown", "topics", "factcheck", "all"];
const [, , mode = "all", ...files] = process.argv;
// An unknown mode would match none of the blocks below and report success without opening a file.
if (!MODES.includes(mode)) {
  console.error(`Unknown mode "${mode}". Nothing was checked.`);
  console.error(`Usage: npx tsx scripts/validate.ts <${MODES.join(" | ")}> [files]`);
  console.error("The mode comes first, then any files: npx tsx scripts/validate.ts quiz content/quiz/module-04.json");
  process.exit(2);
}
const resolveFiles = (dir: string) =>
  files.length > 0
    ? files.map((f) => path.resolve(f))
    : fs.existsSync(dir)
      ? fs.readdirSync(dir).filter((f) => f.endsWith(".json")).map((f) => path.join(dir, f))
      : [];

if (mode === "handbook" || mode === "all") {
  const list = mode === "all" ? resolveFilesAll("handbook") : resolveFiles(path.join(contentDir, "handbook"));
  list.forEach(validateHandbook);
  if (mode === "all") {
    const present = new Set(list.map((f) => path.basename(f, ".json")));
    for (const id of SECTION_IDS) if (!present.has(id)) err(path.join(contentDir, "handbook", `${id}.json`), "section file is missing");
  }
  if (list.length) console.log(`checked ${list.length} handbook section file(s)`);
}
if (mode === "quiz" || mode === "all") {
  const list = mode === "all" ? resolveFilesAll("quiz") : resolveFiles(path.join(contentDir, "quiz"));
  const seen = new Map<string, string>();
  list.forEach((f) => validateQuiz(f, seen));
}
if (mode === "topics" || mode === "all") {
  const list = mode === "all" ? resolveFilesAll("topics") : resolveFiles(path.join(contentDir, "topics"));
  const seen = new Map<string, string>();
  let mermaid: Awaited<ReturnType<typeof loadMermaid>> | undefined;
  try {
    if (list.length > 0) mermaid = await loadMermaid();
  } catch {
    /* without Mermaid the diagrams are checked as graphs only */
  }
  for (const f of list) await validateTopics(f, seen, mermaid);
}
if (mode === "plan" || mode === "all") {
  const file = path.join(contentDir, "study-plan.json");
  if (fs.existsSync(file) || mode === "plan") parse(file, StudyPlanSchema) && console.log(`ok    ${rel(file)}`);
}
if (mode === "critique" || mode === "all") {
  const file = path.join(contentDir, "plan-critique.json");
  if (fs.existsSync(file) || mode === "critique") validateCritique(file);
}
if (mode === "factcheck" || mode === "all") {
  const file = path.join(contentDir, "fact-check.json");
  if (fs.existsSync(file) || mode === "factcheck") validateFactCheck(file);
}
if (mode === "diagrams" || mode === "all") {
  if (fs.existsSync(path.join(contentDir, "diagrams", "index.json")) || mode === "diagrams") await validateDiagrams();
}
if (mode === "markdown" || mode === "all") {
  const example = path.join(contentDir, "module-example.md");
  const list = mode === "markdown" && files.length > 0 ? files.map((f) => path.resolve(f)) : fs.existsSync(example) ? [example] : [];
  for (const file of list) await validateMarkdown(file);
}

function resolveFilesAll(sub: string) {
  const dir = path.join(contentDir, sub);
  return fs.existsSync(dir)
    ? fs.readdirSync(dir).filter((f) => f.endsWith(".json") && f !== "index.json").map((f) => path.join(dir, f))
    : [];
}

console.log(`\n${errors} error(s), ${warnings} warning(s)`);
process.exit(errors > 0 ? 1 : 0);
