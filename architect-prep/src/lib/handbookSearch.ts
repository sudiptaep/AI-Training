/**
 * Answers without Claude.
 *
 * When no API key is set, or the app's server is not running, the Ask panel answers from what the app already
 * holds: the handbook sections, the diagrams' walkthroughs, the plan critique, the 12-week plan and the complete
 * module example. This is a keyword search (BM25), so it returns the handbook's own passages. It does not explain,
 * rephrase or reason; that is what the key buys.
 *
 * The practice quiz is left out of the search on purpose: its questions would give their own answers away.
 */
import type { ChatContext } from "../../shared/schema.ts";
import { VERDICT_WORDS } from "../../shared/render.ts";
import { allTopics, critique, diagrams, factCheck, getSection, moduleExample, questions, sectionLabel, sections, studyPlan, topicsFor, type Section, type SectionId } from "./content.ts";
import { slugify } from "./slug.ts";

export type Passage = {
  /** Where the passage comes from, shown above it: "Module 4 — RAG architecture: Key concepts". */
  source: string;
  /** The page of the app that shows it. */
  href: string;
  /** Markdown shown to the learner. */
  body: string;
  /** Plain text that is searched; defaults to the body. */
  text: string;
  group: "handbook" | "topic" | "module-example" | "diagram" | "critique" | "plan" | "fact-check";
  sectionId?: SectionId;
  /** Lets a caller leave out the item the learner is already looking at. */
  key?: string;
};

/* ------------------------------------------------------------------ */
/* Passages                                                             */
/* ------------------------------------------------------------------ */

const plain = (markdown: string) => markdown.replace(/[*`>#|]/g, " ").replace(/\s+/g, " ").trim();

/** A bold lead-in. It ends in a full stop unless the title brings its own punctuation ("Can you draw the flowchart?"). */
const lead = (title: string) => `**${title}${/[.:?!]$/.test(title) ? "" : "."}**`;

function sectionPassages(section: Section): Passage[] {
  const label = sectionLabel(section);
  // A section opens on its blueprints or its board, so a passage of its text links to the text tab.
  // (A section with one flow and no tabs ignores the view it is asked for.)
  const href = `/handbook/${section.id}?view=text`;
  const out: Passage[] = [];
  let heading = "";
  const add = (body: string, key?: string) => {
    out.push({
      source: heading ? `${label}: ${heading}` : label,
      href,
      body,
      text: plain(body),
      group: "handbook",
      sectionId: section.id,
      ...(key ? { key } : {}),
    });
  };

  add(section.summary);
  for (const block of section.blocks) {
    switch (block.type) {
      case "heading":
        heading = block.text;
        break;
      case "paragraph":
        add(block.text);
        break;
      case "callout":
        add(`**${block.label}** ${block.text}`);
        break;
      case "list":
        block.items.forEach((item) => add(item));
        break;
      case "patterns":
        block.rows.forEach((row) => add(`${lead(row.pattern)} Use when: ${row.useWhen}. Trade-off: ${row.tradeOff}.`));
        break;
      case "table":
        block.rows.forEach((row) =>
          add(
            row
              .map((value, i) => (i === 0 ? lead(value) : `${block.columns[i] ?? ""}: ${value}`))
              .filter((part) => !part.endsWith(": "))
              .join(" "),
          ),
        );
        break;
      case "questions":
        block.items.forEach((item) =>
          add(`**${item.question}**\n\n${item.pointer ? `Answer pointer: ${item.pointer}` : "The handbook gives no answer pointer for this one."}`, item.id),
        );
        break;
      case "figure":
        add(`${lead(block.title)} ${block.description}`);
        break;
    }
  }
  return out;
}

/** The complete module example, one passage per heading. */
function moduleExamplePassages(markdown: string): Passage[] {
  const out: Passage[] = [];
  let heading = "";
  let lines: string[] = [];
  let inFence = false;
  const flush = () => {
    const text = lines.join("\n").trim();
    if (heading && text) {
      // Show the opening of the part; the link leads to the rest.
      const paragraphs = text.split(/\n{2,}/);
      let shown = "";
      for (const paragraph of paragraphs) {
        if (shown && shown.length + paragraph.length > 700) break;
        shown += (shown ? "\n\n" : "") + paragraph;
      }
      out.push({
        source: `Complete module example: ${heading}`,
        href: `/module-example#${slugify(heading)}`,
        body: shown.length < text.length ? `${shown}\n\n*This part continues on the page.*` : shown,
        text: `${heading} ${plain(text)}`,
        group: "module-example",
      });
    }
    lines = [];
  };
  for (const line of markdown.split("\n")) {
    if (/^\s*```/.test(line)) {
      inFence = !inFence;
      continue;
    }
    if (inFence) continue;
    const match = /^(##|###)\s+(.+?)\s*$/.exec(line);
    if (match) {
      flush();
      heading = match[2]!.replace(/[`*_]/g, "");
    } else if (!/^#\s/.test(line)) {
      lines.push(line);
    }
  }
  flush();
  return out;
}

function buildPassages(): Passage[] {
  const out: Passage[] = sections.flatMap(sectionPassages);

  // The visual topics: the explanation and the line to say, linked to the blueprint and its scenario.
  for (const { sectionId, topic } of allTopics) {
    const section = getSection(sectionId);
    const body = `${topic.explanation}\n\n*Say it:* ${topic.takeaway}\n\n*Scenario:* ${topic.scenario.title}. ${topic.scenario.setting}`;
    out.push({
      source: `Blueprint: ${topic.title}${section ? ` (${sectionLabel(section)})` : ""}`,
      href: `/handbook/${sectionId}?topic=${topic.id}`,
      body,
      text: `${topic.title} ${topic.title} ${plain(body)} ${topic.scenario.outcome} ${topic.diagram.nodes.map((node) => node.label).join(" ")}`,
      group: "topic",
      sectionId,
      key: topic.id,
    });
  }

  for (const phase of studyPlan.phases) {
    const body = `${lead(phase.title)} ${phase.topics}. ${phase.output.kind}: ${phase.output.text}.`;
    out.push({ source: `12-week plan: ${phase.weeks}`, href: "/", body, text: plain(body), group: "plan" });
  }

  for (const diagram of diagrams) {
    const href = `/diagrams/${diagram.id}`;
    out.push({ source: `Diagram: ${diagram.title}`, href, body: diagram.description, text: `${diagram.title} ${diagram.description}`, group: "diagram", key: diagram.id });
    for (const step of diagram.steps) {
      const body = `${lead(step.title)} ${step.detail}`;
      out.push({ source: `Diagram: ${diagram.title}`, href, body, text: plain(body), group: "diagram", key: diagram.id });
    }
  }

  if (critique) {
    for (const finding of [...critique.strengths, ...critique.gaps]) {
      const kind = finding.id.startsWith("S") ? "strength" : "gap";
      out.push({
        source: `Plan critique, ${kind} ${finding.id}: ${finding.title}`,
        href: `/critique#${finding.id}`,
        body: finding.detail,
        text: `${finding.title} ${finding.detail}`,
        group: "critique",
      });
    }
    for (const improvement of critique.improvements) {
      out.push({
        source: `Plan critique, improvement ${improvement.id}: ${improvement.title}`,
        href: `/critique#${improvement.id}`,
        body: improvement.action,
        text: `${improvement.title} ${improvement.action}`,
        group: "critique",
      });
    }
    for (const row of critique.revisedPlan) {
      const body = `${lead(row.title)} ${row.focus}\n\nDeliverable: ${row.deliverable}\n\nCheckpoint: ${row.checkpoint}`;
      out.push({ source: `Plan critique, revised plan: ${row.weeks}`, href: "/critique#revised-plan", body, text: plain(body), group: "critique" });
    }
  }

  // What a check against current sources found: shown beside the handbook's own passage, so an out-of-date line is not read alone.
  for (const item of factCheck?.items ?? []) {
    const said = item.corrected ? `The PDF says: "${item.handbook}" The handbook in the app now says: "${item.corrected}"` : `The handbook says: "${item.handbook}"`;
    const body = `${lead(item.corrected ? `${VERDICT_WORDS[item.verdict]}, and corrected` : VERDICT_WORDS[item.verdict])} ${said}\n\n${item.now}\n\n**Say it like this:** ${item.say}`;
    out.push({
      source: `Fact check: ${item.topic}`,
      href: `/fact-check#${item.id}`,
      body,
      text: `${item.topic} ${item.handbook} ${item.corrected ?? ""} ${item.now} ${item.say}`,
      group: "fact-check",
      sectionId: item.sectionId,
      key: item.id,
    });
  }

  if (moduleExample) out.push(...moduleExamplePassages(moduleExample));
  return out;
}

/* ------------------------------------------------------------------ */
/* Search                                                               */
/* ------------------------------------------------------------------ */

/** Words that carry no topic, including the ones the app's own "ask" buttons put into a question. */
const STOP = new Set(
  (
    "a about above all also am an and any are as ask at be because been but by can could did do does each explain for from " +
    "get give had has have how i if in into is it its just me more most much my no not of on one only or our out over " +
    "please question questions say should show so some tell than that the their them then there these they this those to " +
    "under up us use used using very was we were what when where which who why will with without would you your " +
    "answer answers pointer hint wait grade walk through diagram whiteboard handbook passage correct right wrong option"
  ).split(" "),
);

/** Different spellings of one term in this handbook. */
const ALIAS: Record<string, string> = {
  agentic: "agent",
  embedding: "embed",
  embeddings: "embed",
  eval: "evaluate",
  evals: "evaluate",
  finetune: "tune",
  finetuning: "tune",
  tokenisation: "token",
  tokenization: "token",
  llms: "llm",
};

/** A crude stem: enough for "chunks" to find "chunking" and "evaluate" to find "evaluation". */
export function stem(word: string): string {
  let token = ALIAS[word] ?? word;
  for (const suffix of ["ing", "ed", "es", "s", "e"]) {
    if (token.endsWith(suffix) && token.length - suffix.length >= 3) {
      token = token.slice(0, -suffix.length);
      break;
    }
  }
  return token.slice(0, 6);
}

function terms(text: string): string[] {
  return (text.toLowerCase().match(/[a-z0-9]+/g) ?? []).filter((word) => !STOP.has(word) && (word.length > 1 || /\d/.test(word))).map(stem);
}

type Entry = { passage: Passage; counts: Map<string, number>; length: number };
type Index = { entries: Entry[]; documentFrequency: Map<string, number>; averageLength: number };

let index: Index | undefined;

function getIndex(): Index {
  if (index) return index;
  const entries: Entry[] = buildPassages().map((passage) => {
    // The source line counts too, so "Module 4" or "reranker" in a heading helps.
    const tokens = [...terms(passage.text), ...terms(passage.source)];
    const counts = new Map<string, number>();
    for (const token of tokens) counts.set(token, (counts.get(token) ?? 0) + 1);
    return { passage, counts, length: tokens.length };
  });
  const documentFrequency = new Map<string, number>();
  for (const entry of entries) for (const token of entry.counts.keys()) documentFrequency.set(token, (documentFrequency.get(token) ?? 0) + 1);
  const averageLength = entries.reduce((sum, entry) => sum + entry.length, 0) / Math.max(1, entries.length);
  index = { entries, documentFrequency, averageLength };
  return index;
}

export type Hit = { passage: Passage; score: number };

export type SearchOptions = {
  limit?: number;
  /** Passages from this handbook section rank a little higher. */
  sectionId?: SectionId;
  /** Passages of this kind rank higher. */
  prefer?: Passage["group"];
  /** Leave out passages carrying this key. */
  excludeKey?: string;
};

/** The passages that best match the question, best first. Empty when nothing in the app matches. */
export function search(question: string, options: SearchOptions = {}): Hit[] {
  const { entries, documentFrequency, averageLength } = getIndex();
  const query = [...new Set(terms(question))];
  if (query.length === 0) return [];
  const known = query.filter((term) => documentFrequency.has(term));
  // When most of the question's words appear nowhere in the app, it is about something else: say so, do not guess.
  if (known.length === 0 || known.length / query.length < 0.5) return [];

  const K1 = 1.4;
  const B = 0.75;
  const hits: Hit[] = [];
  for (const entry of entries) {
    if (options.excludeKey && entry.passage.key === options.excludeKey) continue;
    let score = 0;
    let matched = 0;
    for (const term of known) {
      const frequency = entry.counts.get(term);
      if (!frequency) continue;
      matched++;
      const df = documentFrequency.get(term)!;
      const idf = Math.log(1 + (entries.length - df + 0.5) / (df + 0.5));
      score += (idf * frequency * (K1 + 1)) / (frequency + K1 * (1 - B + (B * entry.length) / averageLength));
    }
    if (matched === 0) continue;
    // A passage that covers more of the question beats one that repeats a single word of it.
    score *= 0.4 + 0.6 * (matched / known.length);
    if (options.sectionId && entry.passage.sectionId === options.sectionId) score *= 1.25;
    if (options.prefer && entry.passage.group === options.prefer) score *= 1.5;
    hits.push({ passage: entry.passage, score });
  }
  hits.sort((a, b) => b.score - a.score);

  const best = hits[0]?.score ?? 0;
  const seen = new Set<string>();
  const out: Hit[] = [];
  for (const hit of hits) {
    if (hit.score < best * 0.5) break;
    if (seen.has(hit.passage.body)) continue;
    seen.add(hit.passage.body);
    out.push(hit);
    if (out.length >= (options.limit ?? 4)) break;
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Answers                                                              */
/* ------------------------------------------------------------------ */

const show = (hit: Hit) => `**[${hit.passage.source}](${hit.passage.href})**\n\n${hit.passage.body}`;

const NOTHING =
  "Nothing in the handbook matches those words. Try the term the handbook uses, for example *reranking*, *prompt injection*, *LoRA* or *eval gate*, or pick a section from the contents.";

function related(question: string, options: SearchOptions, title = "Related passages"): string[] {
  const hits = search(question, { limit: 3, ...options });
  return hits.length > 0 ? [`**${title}**`, ...hits.map(show)] : [];
}

/**
 * The reply the Ask panel gives when Claude is not available: the handbook's own passages, as Markdown.
 * `context` is what the learner has on screen, the same note Claude would be given.
 */
export function handbookAnswer(question: string, context?: ChatContext): string {
  const parts: string[] = [];

  switch (context?.kind) {
    case "interview-question": {
      const section = getSection(context.sectionId);
      const item = section?.blocks.flatMap((block) => (block.type === "questions" ? block.items : [])).find((q) => q.id === context.questionId);
      if (section && item) {
        parts.push(
          `**[${sectionLabel(section)}: the answer pointer](/handbook/${section.id}?view=questions)**`,
          `*${item.question}*`,
          item.pointer || "The handbook gives no answer pointer for this question.",
          ...related(`${item.question} ${item.pointer} ${question}`, { sectionId: section.id, excludeKey: item.id }),
        );
        return parts.join("\n\n");
      }
      break;
    }
    case "quiz-question": {
      const quiz = questions.find((q) => q.id === context.questionId);
      if (quiz) {
        const section = getSection(quiz.sectionId);
        const where = section ? `[${sectionLabel(section)}](/handbook/${section.id}?view=text)` : "the handbook";
        if (context.revealed) {
          parts.push("**Why, from the quiz's explanation**", quiz.explanation, `**The handbook, page ${quiz.source.page}** (${where})`, `> ${quiz.source.quote}`);
          parts.push(...related(`${quiz.stem} ${quiz.source.quote}`, { sectionId: quiz.sectionId, limit: 2 }));
        } else {
          // Before the answer is checked, the hint is where to look. The explanation would give the answer away,
          // and so would the passage itself: for some questions the quoted words are the answer.
          parts.push(
            `**A hint from the handbook**`,
            `This question is about *${quiz.topic}*. The passage it rests on is on page ${quiz.source.page} of the handbook, in ${where}.`,
            "Read that part, weigh each option against it, then check your answer. The explanation and the passage are shown once you have.",
          );
        }
        return parts.join("\n\n");
      }
      break;
    }
    case "diagram": {
      const diagram = diagrams.find((d) => d.id === context.diagramId);
      if (diagram) {
        parts.push(
          `**[${diagram.title}: the steps](/diagrams/${diagram.id})**`,
          diagram.steps.map((step, i) => `${i + 1}. ${lead(step.title)} ${step.detail}`).join("\n"),
          ...related(question, { excludeKey: diagram.id, limit: 2 }),
        );
        return parts.join("\n\n");
      }
      break;
    }
    case "plan-critique": {
      const hits = search(question, { prefer: "critique" });
      if (hits.length > 0) return hits.map(show).join("\n\n");
      if (critique) {
        return [
          "**[The critique's first improvements](/critique#improvements)**",
          critique.improvements
            .slice(0, 3)
            .map((a) => `- ${lead(`${a.id}. ${a.title}`)} ${a.when}.`)
            .join("\n"),
        ].join("\n\n");
      }
      break;
    }
    case "module-example": {
      const hits = search(question, { prefer: "module-example" });
      if (hits.length > 0) return hits.map(show).join("\n\n");
      break;
    }
    case "topic": {
      const topic = topicsFor(context.sectionId).find((t) => t.id === context.topicId);
      if (topic) {
        const names = new Map(topic.diagram.nodes.map((node) => [node.id, node.label]));
        parts.push(
          `**[Blueprint: ${topic.title}](/handbook/${context.sectionId}?topic=${topic.id})**`,
          topic.explanation,
          topic.scenario.steps.map((step, i) => `${i + 1}. ${lead(step.nodes.map((id) => names.get(id) ?? id).join(", "))} ${step.text}`).join("\n"),
          `*Say it:* ${topic.takeaway}`,
          ...related(`${topic.title} ${question}`, { sectionId: context.sectionId, excludeKey: topic.id }),
        );
        return parts.join("\n\n");
      }
      break;
    }
    case "section": {
      const hits = search(question, { sectionId: context.sectionId });
      if (hits.length > 0) return hits.map(show).join("\n\n");
      break;
    }
  }

  const hits = search(question);
  return hits.length > 0 ? hits.map(show).join("\n\n") : NOTHING;
}

/** A few questions the handbook answers well, offered in an empty conversation. */
export function handbookStarters(context?: ChatContext): string[] {
  if (context?.kind === "section" || context?.kind === "interview-question" || context?.kind === "topic") {
    const section = getSection(context.sectionId);
    const items = section?.blocks.flatMap((block) => (block.type === "questions" ? block.items : [])) ?? [];
    if (items.length > 0) return items.slice(0, 4).map((item) => item.question);
  }
  if (context?.kind === "plan-critique" && critique) return critique.improvements.slice(0, 3).map((a) => a.title);
  if (context?.kind === "module-example") return ["Chunk size and overlap", "Hybrid search and reranking", "Evaluate retrieval and generation separately"];
  return ["When would you not use an LLM?", "Why add BM25 if you have embeddings?", "MCP or A2A: when do you need each?", "How do you evaluate a RAG system?"];
}
