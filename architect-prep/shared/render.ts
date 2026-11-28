/**
 * Deterministic Markdown renderers for content. Used by the server (Claude grounding),
 * the export script (copy-pasteable deliverables) and the UI ("Copy as Markdown").
 * Output must be byte-stable for the same input: the server's cached prompt prefix is built from it.
 */
import type { Block, Diagram, FactCheck, FactVerdict, PlanCritique, Question, Section, StudyPlan, Topic } from "./schema.ts";

export function sectionLabel(section: Pick<Section, "kind" | "number" | "title">): string {
  return section.kind === "module" && section.number ? `Module ${section.number} — ${section.title}` : section.title;
}

export function pageLabel(pages: readonly [number, number]): string {
  return pages[0] === pages[1] ? `page ${pages[0]}` : `pages ${pages[0]}–${pages[1]}`;
}

const cell = (value: string) => value.replace(/\|/g, "\\|").replace(/\s*\n\s*/g, " ").trim();

function table(columns: string[], rows: string[][]): string {
  const head = `| ${columns.map(cell).join(" | ")} |`;
  const rule = `| ${columns.map(() => "---").join(" | ")} |`;
  const body = rows.map((row) => `| ${row.map(cell).join(" | ")} |`);
  return [head, rule, ...body].join("\n");
}

export function blockToMarkdown(block: Block, headingLevel = 3): string {
  switch (block.type) {
    case "heading":
      return `${"#".repeat(headingLevel)} ${block.text}`;
    case "paragraph":
      return block.text;
    case "callout": {
      // The handbook's lead-ins end in a full stop unless they run straight into a dash, a bracket or their own punctuation.
      const joined = /[.:?!]$/.test(block.label) || /^[—–(:-]/.test(block.text);
      return joined ? `**${block.label}** ${block.text}` : `**${block.label}.** ${block.text}`;
    }
    case "list":
      return block.items.map((item, i) => (block.ordered ? `${i + 1}. ${item}` : `- ${item}`)).join("\n");
    case "table":
      return (block.caption ? `${block.caption}\n\n` : "") + table(block.columns, block.rows);
    case "patterns":
      return table(
        ["Pattern", "Use when", "Trade-off"],
        block.rows.map((row) => [row.pattern, row.useWhen, row.tradeOff]),
      );
    case "questions":
      return block.items
        .map((item, i) => `${i + 1}. ${item.question}${item.pointer ? ` *${item.pointer}*` : ""}`)
        .join("\n");
    case "figure":
      return `**Figure: ${block.title}.** ${block.description}\n\n*${block.caption}*`;
  }
}

export function sectionToMarkdown(section: Section, headingLevel = 2): string {
  const parts = [
    `${"#".repeat(headingLevel)} ${sectionLabel(section)}`,
    `*Handbook ${pageLabel(section.pages)}*`,
    section.summary,
    ...section.blocks.map((block) => blockToMarkdown(block, headingLevel + 1)),
  ];
  return parts.join("\n\n");
}

export function studyPlanToMarkdown(plan: StudyPlan, headingLevel = 2): string {
  const rows = plan.phases.map((p) => [
    p.weeks,
    p.title + (p.highlighted ? " (highlighted: carries the most weight)" : ""),
    p.topics,
    `${p.output.kind}: ${p.output.text}`,
  ]);
  return [
    `${"#".repeat(headingLevel)} ${plan.title}`,
    plan.headline,
    table(["Weeks", "Phase", "Topics", "Build or milestone"], rows),
    ...plan.guidance,
  ].join("\n\n");
}

export function questionToMarkdown(question: Question, options: { withAnswer: boolean }): string {
  const letters = ["A", "B", "C", "D"];
  // List items and separate paragraphs, so the text renders as written in any Markdown viewer.
  const parts = [question.stem, question.options.map((option, i) => `- ${letters[i]}. ${option}`).join("\n")];
  if (options.withAnswer) {
    parts.push(
      `**Answer:** ${letters[question.answerIndex]}. ${question.options[question.answerIndex]}`,
      `**Why:** ${question.explanation}`,
      `**Handbook, page ${question.source.page}:** "${question.source.quote}"`,
    );
  }
  return parts.join("\n\n");
}

export function critiqueToMarkdown(critique: PlanCritique): string {
  const phase = (p: number | null) => (p ? `Phase ${p}` : "Whole plan");
  const out: string[] = [
    "# Plan critique: the 12-week preparation path",
    critique.verdict,
    "## Scorecard",
    table(
      ["Dimension", "Score (1-5)", "Why"],
      critique.scorecard.map((s) => [s.dimension, String(s.score), s.note]),
    ),
    "## Strengths",
    ...critique.strengths.map((s) => `### ${s.id}. ${s.title}\n\n${s.detail}\n\n*Applies to: ${phase(s.phase)}. Evidence: ${s.evidence}*`),
    "## Structural gaps",
    ...critique.gaps.map((g) => `### ${g.id}. ${g.title}\n\n${g.detail}\n\n*Applies to: ${phase(g.phase)}. Evidence: ${g.evidence}*`),
    "## Actionable improvements",
    table(
      ["#", "Improvement", "Do this", "Closes", "Impact", "Effort", "When"],
      critique.improvements.map((a) => [a.id, a.title, a.action, a.addresses.join(", "), a.impact, a.effort, a.when]),
    ),
    "## Revised 12-week plan",
    table(
      ["Weeks", "Focus", "Deliverable", "Checkpoint", "What changed"],
      critique.revisedPlan.map((r) => [r.weeks, `**${r.title}.** ${r.focus}`, r.deliverable, r.checkpoint, r.change]),
    ),
  ];
  for (const plan of critique.compressedPlans) {
    out.push(
      `## ${plan.name}`,
      plan.when,
      table(
        ["Period", "Focus", "What to cut"],
        plan.rows.map((r) => [r.period, r.focus, r.cut]),
      ),
    );
  }
  return out.join("\n\n") + "\n";
}

export function diagramToMarkdown(diagram: Diagram, source: string): string {
  // A step title that already ends in punctuation keeps it: "**Is the task done?**", not "?.".
  const lead = (title: string) => (/[.:?!]$/.test(title) ? title : `${title}.`);
  return [
    `## ${diagram.title}`,
    diagram.description,
    "```mermaid\n" + source.trim() + "\n```",
    "Walkthrough:",
    diagram.steps.map((step, i) => `${i + 1}. **${lead(step.title)}** ${step.detail}`).join("\n"),
  ].join("\n\n");
}

/** A topic's design diagram as a Mermaid flowchart, so it can be pasted anywhere Mermaid is drawn. */
export function topicToMermaid(topic: Topic): string {
  const quote = (value: string) => value.replace(/"/g, "'");
  // Mermaid reserves some words (graph, end, class, style ...), so every id gets a prefix.
  const id = (value: string) => `n_${value}`;
  const lines = [`flowchart ${topic.diagram.direction === "LR" ? "LR" : "TD"}`];
  for (const node of topic.diagram.nodes) {
    const label = quote(node.label) + (node.note ? `<br/>${quote(node.note)}` : "");
    lines.push(node.kind === "decision" ? `  ${id(node.id)}{"${label}"}` : node.kind === "data" ? `  ${id(node.id)}[("${label}")]` : `  ${id(node.id)}["${label}"]`);
  }
  for (const edge of topic.diagram.edges) {
    const label = edge.style === "blocked" ? `blocked${edge.label ? `: ${quote(edge.label)}` : ""}` : edge.label ? quote(edge.label) : "";
    const arrow = edge.style === "blocked" ? "-.-x" : edge.style === "control" ? "-.->" : "-->";
    lines.push(label ? `  ${id(edge.from)} ${arrow}|"${label}"| ${id(edge.to)}` : `  ${id(edge.from)} ${arrow} ${id(edge.to)}`);
  }
  return lines.join("\n");
}

/** One topic as Markdown: the explanation, the diagram, the scenario step by step, and the line to say. */
export function topicToMarkdown(topic: Topic, headingLevel = 3): string {
  const names = new Map(topic.diagram.nodes.map((node) => [node.id, node.label]));
  const steps = topic.scenario.steps.map((step, i) => {
    const tag = step.mood === "problem" ? " *(what goes wrong)*" : step.mood === "fix" ? " *(the design answers)*" : "";
    return `${i + 1}. **${step.nodes.map((id) => names.get(id) ?? id).join(", ")}**${tag}: ${step.text}`;
  });
  return [
    `${"#".repeat(headingLevel)} ${topic.title}`,
    topic.explanation,
    "```mermaid\n" + topicToMermaid(topic) + "\n```",
    `**Scenario: ${topic.scenario.title}.** ${topic.scenario.setting}`,
    steps.join("\n"),
    `**Result.** ${topic.scenario.outcome}`,
    `> Say it in the interview: ${topic.takeaway}`,
  ].join("\n\n");
}

/* ------------------------------------------------------------------ */
/* Fact check                                                           */
/* ------------------------------------------------------------------ */

/** A verdict as it is written for the reader. */
export const VERDICT_WORDS: Record<FactVerdict, string> = {
  holds: "Holds",
  imprecise: "Imprecise",
  outdated: "Out of date",
  wrong: "Wrong",
  unconfirmed: "Could not be confirmed",
};

/** A day as it is written for the reader: "27 November 2026". An unreadable date is returned as it is. */
export function longDay(iso: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  const months = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  return match && months[Number(match[2]) - 1] ? `${Number(match[3])} ${months[Number(match[2]) - 1]} ${match[1]}` : iso;
}

/** The statements that need care come first, then the ones that hold; each group in handbook order. */
export function factCheckOrder(check: FactCheck): FactCheck["items"] {
  const rank: Record<FactVerdict, number> = { wrong: 0, outdated: 1, imprecise: 2, unconfirmed: 3, holds: 4 };
  return [...check.items].sort((a, b) => rank[a.verdict] - rank[b.verdict] || a.page - b.page);
}

export function factCheckToMarkdown(check: FactCheck): string {
  const count = (verdict: FactVerdict) => check.items.filter((item) => item.verdict === verdict).length;
  const tally = (Object.keys(VERDICT_WORDS) as FactVerdict[])
    .filter((verdict) => count(verdict) > 0)
    .map((verdict) => `${count(verdict)} ${VERDICT_WORDS[verdict].toLowerCase()}`)
    .join(", ");
  const corrected = check.items.filter((item) => item.corrected).length;
  const out: string[] = [
    "# Handbook fact check",
    `${check.items.length} statements of the handbook, checked against current sources on ${longDay(check.checkedOn)}: ${tally}. Prices, product names, protocol versions and regulations move, so check again before an interview.`,
  ];
  if (corrected > 0) {
    out.push(
      `${corrected} of them ${corrected === 1 ? "has" : "have"} been corrected in the app's handbook${check.correctedOn ? ` on ${longDay(check.correctedOn)}` : ""}. The PDF file itself still has the old wording, which is quoted below.`,
    );
  }
  for (const item of factCheckOrder(check)) {
    out.push(`## ${item.topic}`);
    out.push(`**${VERDICT_WORDS[item.verdict]}.** Handbook page ${item.page}, confidence ${item.confidence}${item.note ? ` (${item.note})` : ""}.`);
    out.push(`${item.corrected ? "The PDF says:\n\n" : ""}> ${item.handbook}`);
    if (item.corrected) out.push(`The handbook in the app now says:\n\n> ${item.corrected}`);
    out.push(item.now);
    out.push(`**Say it like this:** ${item.say}`);
    if (item.sources.length > 0) {
      out.push(item.sources.map((source) => `- [${source.title}](${source.url})${source.publisher ? `, ${source.publisher}` : ""}${source.year ? `, ${source.year}` : ""}`).join("\n"));
    }
  }
  return out.join("\n\n") + "\n";
}
