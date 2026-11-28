/**
 * Writes the study material as copy-pasteable files into deliverables/.
 *
 *   npm run export
 *
 *   deliverables/handbook.md                                every handbook section, then the 12-week plan as a table
 *   deliverables/plan-critique.md                           the critique of the 12-week plan
 *   deliverables/fact-check.md                              the handbook's statements checked against current sources
 *   deliverables/module-4-rag-architecture-complete.md      the complete module example
 *   deliverables/diagrams/<id>.mmd, diagrams/README.md      each flowchart as Mermaid source, and all of them with walkthroughs
 *   deliverables/practice-quiz.md                           every quiz question, without answers
 *   deliverables/practice-quiz-answer-key.md                the same questions with answer, explanation and handbook source
 *
 * Everything is read from content/, checked against the schemas in shared/schema.ts and rendered by shared/render.ts,
 * the same renderers the app and the tutor use, so these files cannot say something the app does not.
 *
 * Content that does not exist yet is skipped with a message, and the run still succeeds. Content that exists but
 * does not match its schema is left out and reported as a problem, and the exit code is 1.
 *
 * deliverables/ is this script's output folder. So that nothing stale stays behind, each run removes the files
 * listed above that it did not write this time, and any .mmd in deliverables/diagrams/ that is not a current
 * diagram. Other files in the folder are left alone.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { ZodType } from "zod";
import {
  critiqueToMarkdown,
  diagramToMarkdown,
  factCheckToMarkdown,
  pageLabel,
  questionToMarkdown,
  sectionLabel,
  sectionToMarkdown,
  studyPlanToMarkdown,
  topicToMarkdown,
} from "../shared/render.ts";
import {
  DiagramIndexSchema,
  FactCheckSchema,
  PlanCritiqueSchema,
  QuizFileSchema,
  SECTION_IDS,
  SectionSchema,
  StudyPlanSchema,
  TopicFileSchema,
  type Diagram,
  type Question,
  type Section,
  type SectionId,
  type StudyPlan,
} from "../shared/schema.ts";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const contentDir = path.join(root, "content");
const outDir = path.join(root, "deliverables");
const rel = (file: string) => path.relative(root, file).replaceAll("\\", "/");

/* ------------------------------------------------------------------ */
/* Report                                                               */
/* ------------------------------------------------------------------ */

type Line = { status: "wrote" | "skipped" | "removed" | "problem" | "note"; subject: string; detail: string };
const report: Line[] = [];
const written = new Set<string>();

const skipped = (file: string, why: string) => report.push({ status: "skipped", subject: rel(file), detail: why });
const problem = (file: string, what: string) => report.push({ status: "problem", subject: rel(file), detail: what });
const note = (subject: string, detail: string) => report.push({ status: "note", subject, detail });

function write(file: string, text: string, detail: string) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text.endsWith("\n") ? text : `${text}\n`, "utf8");
  written.add(file);
  report.push({ status: "wrote", subject: rel(file), detail });
}

/* ------------------------------------------------------------------ */
/* Reading content                                                      */
/* ------------------------------------------------------------------ */

type Read<T> = { state: "ok"; data: T } | { state: "missing" } | { state: "invalid" };

/** Reads and validates one JSON file. An invalid file is reported here, once. */
function readJson<T>(file: string, schema: ZodType<T>): Read<T> {
  if (!fs.existsSync(file)) return { state: "missing" };
  let json: unknown;
  try {
    json = JSON.parse(fs.readFileSync(file, "utf8"));
  } catch (error) {
    problem(file, `is not valid JSON (${(error as Error).message}); left out`);
    return { state: "invalid" };
  }
  const parsed = schema.safeParse(json);
  if (!parsed.success) {
    const issues = parsed.error.issues;
    const shown = issues.slice(0, 3).map((issue) => `${issue.path.join(".") || "(root)"}: ${issue.message}`);
    const more = issues.length > shown.length ? `, and ${issues.length - shown.length} more` : "";
    problem(file, `does not match its schema (${shown.join("; ")}${more}); left out. Run "npm run validate" for the full list`);
    return { state: "invalid" };
  }
  return { state: "ok", data: parsed.data };
}

const jsonFilesIn = (dir: string) =>
  fs.existsSync(dir)
    ? fs
        .readdirSync(dir)
        .filter((name) => name.endsWith(".json"))
        .sort()
        .map((name) => path.join(dir, name))
    : [];

/** Section titles contain commas, so lists of them are separated with semicolons. */
const list = (items: string[]) => items.join("; ");
const count = (n: number, singular: string, plural = `${singular}s`) => `${n} ${n === 1 ? singular : plural}`;

/* ------------------------------------------------------------------ */
/* Handbook                                                             */
/* ------------------------------------------------------------------ */

const sections: Section[] = [];
const missingSections: SectionId[] = [];
for (const id of SECTION_IDS) {
  const result = readJson(path.join(contentDir, "handbook", `${id}.json`), SectionSchema);
  if (result.state === "ok") sections.push(result.data);
  else if (result.state === "missing") missingSections.push(id);
}
const sectionById = new Map(sections.map((section) => [section.id, section]));
const labelOf = (id: SectionId) => {
  const section = sectionById.get(id);
  return section ? sectionLabel(section) : id;
};

const planFile = path.join(contentDir, "study-plan.json");
const planResult = readJson(planFile, StudyPlanSchema);
const studyPlan: StudyPlan | null = planResult.state === "ok" ? planResult.data : null;

function handbookDocument(all: Section[], plan: StudyPlan | null): string {
  const parts = [
    "# AI Architect Interview Handbook",
    `The handbook as Markdown: ${count(all.length, "section")} in handbook order${plan ? ", then the 12-week preparation path as a table" : ""}. The page numbers are those of the PDF.`,
    "## Contents",
    all.map((section) => `- ${sectionLabel(section)} (${pageLabel(section.pages)})`).join("\n") + (plan ? "\n- Appendix: the 12-week preparation path as a table" : ""),
    ...all.map((section) => sectionToMarkdown(section, 2)),
  ];
  if (plan) {
    parts.push(
      "## Appendix: the 12-week preparation path as a table",
      "The handbook shows this plan as a figure on page 3. This is the same plan, phase by phase.",
      studyPlanToMarkdown(plan, 3),
    );
  }
  return parts.join("\n\n");
}

{
  const file = path.join(outDir, "handbook.md");
  if (sections.length === 0) {
    const none = missingSections.length === SECTION_IDS.length;
    skipped(file, none ? "content/handbook/ has no section files yet" : "no section file in content/handbook/ is usable (see the problems below)");
  } else {
    const detail = [count(sections.length, "section"), studyPlan ? "the study plan table" : "no study plan table"].join(", ");
    write(file, handbookDocument(sections, studyPlan), detail);
    if (missingSections.length > 0)
      note(rel(file), `${count(missingSections.length, "section is", "sections are")} not written yet and left out: ${list(missingSections)}`);
    if (planResult.state === "missing") note(rel(file), `${rel(planFile)} does not exist yet, so the plan table is left out`);
  }
}

/* ------------------------------------------------------------------ */
/* Plan critique                                                        */
/* ------------------------------------------------------------------ */

{
  const source = path.join(contentDir, "plan-critique.json");
  const file = path.join(outDir, "plan-critique.md");
  const result = readJson(source, PlanCritiqueSchema);
  if (result.state === "ok") {
    const c = result.data;
    write(file, critiqueToMarkdown(c), `${count(c.strengths.length, "strength")}, ${count(c.gaps.length, "gap")}, ${count(c.improvements.length, "improvement")}`);
  } else if (result.state === "missing") {
    skipped(file, `${rel(source)} does not exist yet`);
  }
}

/* ------------------------------------------------------------------ */
/* Fact check                                                           */
/* ------------------------------------------------------------------ */

{
  const source = path.join(contentDir, "fact-check.json");
  const file = path.join(outDir, "fact-check.md");
  const result = readJson(source, FactCheckSchema);
  if (result.state === "ok") {
    const corrected = result.data.items.filter((item) => item.corrected).length;
    const open = result.data.items.filter((item) => item.verdict !== "holds" && !item.corrected).length;
    write(file, factCheckToMarkdown(result.data), `${count(result.data.items.length, "statement")} checked on ${result.data.checkedOn}, ${corrected} corrected in the handbook, ${open} still to correct`);
  } else if (result.state === "missing") {
    skipped(file, `${rel(source)} does not exist yet`);
  }
}

/* ------------------------------------------------------------------ */
/* Complete module example                                              */
/* ------------------------------------------------------------------ */

{
  const source = path.join(contentDir, "module-example.md");
  const file = path.join(outDir, "module-4-rag-architecture-complete.md");
  if (!fs.existsSync(source)) {
    skipped(file, `${rel(source)} does not exist yet`);
  } else {
    const text = fs.readFileSync(source, "utf8");
    if (text.trim() === "") skipped(file, `${rel(source)} is empty`);
    else write(file, text, `copied from ${rel(source)}, ${count(text.split(/\s+/).filter(Boolean).length, "word")}`);
  }
}

/* ------------------------------------------------------------------ */
/* Diagrams                                                             */
/* ------------------------------------------------------------------ */

type DiagramWithSource = Diagram & { source: string };

function diagramsDocument(diagrams: DiagramWithSource[], sectionName: (id: SectionId) => string): string {
  const parts = [
    "# Diagrams",
    `${count(diagrams.length, "flowchart")} from the app's Diagrams page, each with its walkthrough. Every diagram is also in this folder as a Mermaid source file. Paste a block into any Markdown viewer that renders Mermaid, or open the .mmd file in a Mermaid editor.`,
  ];
  for (const diagram of diagrams) {
    parts.push(
      diagramToMarkdown(diagram, diagram.source),
      `Source file: \`${diagram.id}.mmd\`  \nIllustrates: ${list(diagram.sectionIds.map(sectionName))}`,
    );
  }
  return parts.join("\n\n");
}

{
  const sourceDir = path.join(contentDir, "diagrams");
  const indexFile = path.join(sourceDir, "index.json");
  const readme = path.join(outDir, "diagrams", "README.md");
  const result = readJson(indexFile, DiagramIndexSchema);
  if (result.state === "missing") {
    skipped(readme, `${rel(indexFile)} does not exist yet`);
  } else if (result.state === "ok") {
    const diagrams: DiagramWithSource[] = [];
    for (const diagram of result.data) {
      const sourceFile = path.join(sourceDir, `${diagram.id}.mmd`);
      const outFile = path.join(outDir, "diagrams", `${diagram.id}.mmd`);
      if (!fs.existsSync(sourceFile)) {
        skipped(outFile, `${rel(sourceFile)} does not exist yet (${rel(indexFile)} lists it); the diagram is left out of the README too`);
        continue;
      }
      const source = fs.readFileSync(sourceFile, "utf8");
      if (source.trim() === "") {
        skipped(outFile, `${rel(sourceFile)} is empty; the diagram is left out of the README too`);
        continue;
      }
      diagrams.push({ ...diagram, source });
      write(outFile, source, diagram.title);
    }
    if (diagrams.length > 0) write(readme, diagramsDocument(diagrams, labelOf), `${count(diagrams.length, "diagram")} with walkthroughs`);
    else skipped(readme, "no diagram has its .mmd source yet");
  }
}

/* ------------------------------------------------------------------ */
/* Practice quiz                                                        */
/* ------------------------------------------------------------------ */

type QuizGroup = { sectionId: SectionId; questions: Question[] };

function quizDocument(groups: QuizGroup[], sectionName: (id: SectionId) => string, withAnswer: boolean): string {
  const total = groups.reduce((sum, group) => sum + group.questions.length, 0);
  const parts = withAnswer
    ? [
        "# Practice quiz: answer key",
        `Answers to the ${count(total, "question")} in practice-quiz.md, in the same order and with the same numbers. Each entry repeats the question, then gives the answer, why it is right, and the handbook page and passage it rests on.`,
      ]
    : [
        "# Practice quiz",
        `${count(total, "multiple-choice question")} on the AI Architect Interview Handbook, grouped by handbook section. Each question has one correct option. The answers are in practice-quiz-answer-key.md, with an explanation and the handbook page for each.`,
      ];
  parts.push("The app shows the options of each question in a shuffled order, so the letters apply to these two files only.");

  let number = 0;
  for (const group of groups) {
    parts.push(`## ${sectionName(group.sectionId)}`);
    for (const question of group.questions) {
      number++;
      parts.push(`### Question ${number}`, questionToMarkdown(question, { withAnswer }));
    }
  }
  return parts.join("\n\n");
}

{
  const quizDir = path.join(contentDir, "quiz");
  const quizFile = path.join(outDir, "practice-quiz.md");
  const keyFile = path.join(outDir, "practice-quiz-answer-key.md");

  const files = jsonFilesIn(quizDir);
  const bySection = new Map<SectionId, Question[]>();
  /** File stems of the question files that were left out. A quiz file is named after its section. */
  const unusable = new Set<string>();
  for (const file of files) {
    const result = readJson(file, QuizFileSchema);
    if (result.state !== "ok") {
      unusable.add(path.basename(file, ".json"));
      continue;
    }
    for (const question of result.data.questions) bySection.set(question.sectionId, [...(bySection.get(question.sectionId) ?? []), question]);
  }
  // Handbook order, whatever the file names are.
  const groups: QuizGroup[] = SECTION_IDS.flatMap((sectionId) => {
    const questions = bySection.get(sectionId);
    return questions ? [{ sectionId, questions }] : [];
  });
  const total = groups.reduce((sum, group) => sum + group.questions.length, 0);

  if (total === 0) {
    const why = files.length === 0 ? `${rel(quizDir)}/ has no question files yet` : `no question file in ${rel(quizDir)}/ is usable (see the problems below)`;
    skipped(quizFile, why);
    skipped(keyFile, why);
  } else {
    const detail = `${count(total, "question")} in ${count(groups.length, "section")}`;
    write(quizFile, quizDocument(groups, labelOf, false), `${detail}, without answers`);
    write(keyFile, quizDocument(groups, labelOf, true), `${detail}, with answers, explanations and handbook sources`);
    const notWritten = SECTION_IDS.filter((id) => !bySection.has(id) && !unusable.has(id));
    if (notWritten.length > 0) note(rel(quizFile), `no questions yet for: ${list(notWritten.map(labelOf))}`);
  }
}

/* ------------------------------------------------------------------ */
/* Visual topics: explanation, design diagram (Mermaid) and scenario    */
/* ------------------------------------------------------------------ */

{
  const topicsDir = path.join(contentDir, "topics");
  const files = jsonFilesIn(topicsDir);
  if (files.length === 0) {
    skipped(path.join(outDir, "topics"), "content/topics has no files yet");
  } else {
    let total = 0;
    for (const file of files) {
      const read = readJson(file, TopicFileSchema);
      if (read.state !== "ok") continue;
      const { sectionId, topics } = read.data;
      const heading = labelOf(sectionId);
      const text = [
        `# ${heading}: visual topics`,
        `${count(topics.length, "topic")}. Each has a short explanation, a design diagram you can paste anywhere Mermaid is drawn, and a scenario that walks the diagram step by step. The scenarios are illustrations written for study, not real cases.`,
        ...topics.map((topic) => topicToMarkdown(topic, 2)),
      ].join("\n\n");
      write(path.join(outDir, "topics", `${sectionId}.md`), text, `${count(topics.length, "topic")} with Mermaid diagrams`);
      total += topics.length;
    }
    if (total > 0) note("deliverables/topics", `${count(total, "topic")} in all`);
  }
}

/* ------------------------------------------------------------------ */
/* Remove what an earlier run wrote and this run did not                */
/* ------------------------------------------------------------------ */

{
  const managed = [
    "handbook.md",
    "plan-critique.md",
    "fact-check.md",
    "module-4-rag-architecture-complete.md",
    "practice-quiz.md",
    "practice-quiz-answer-key.md",
    path.join("diagrams", "README.md"),
  ].map((name) => path.join(outDir, name));
  const diagramsOut = path.join(outDir, "diagrams");
  if (fs.existsSync(diagramsOut)) {
    for (const name of fs.readdirSync(diagramsOut)) if (name.endsWith(".mmd")) managed.push(path.join(diagramsOut, name));
  }
  for (const file of managed) {
    if (written.has(file) || !fs.existsSync(file)) continue;
    fs.rmSync(file);
    report.push({ status: "removed", subject: rel(file), detail: "nothing usable in content/ produces it now" });
  }
  if (fs.existsSync(diagramsOut) && fs.readdirSync(diagramsOut).length === 0) fs.rmdirSync(diagramsOut);
  const topicsOut = path.join(outDir, "topics");
  if (fs.existsSync(topicsOut)) {
    for (const name of fs.readdirSync(topicsOut)) {
      const file = path.join(topicsOut, name);
      if (name.endsWith(".md") && !written.has(file)) {
        fs.rmSync(file);
        report.push({ status: "removed", subject: rel(file), detail: "nothing usable in content/ produces it now" });
      }
    }
    if (fs.readdirSync(topicsOut).length === 0) fs.rmdirSync(topicsOut);
  }
}

/* ------------------------------------------------------------------ */
/* Summary                                                              */
/* ------------------------------------------------------------------ */

{
  const width = Math.max(...report.map((line) => line.subject.length));
  const order: Line["status"][] = ["wrote", "removed", "skipped", "note", "problem"];
  console.log(`Deliverables from ${rel(contentDir)}/ into ${rel(outDir)}/\n`);
  for (const status of order) {
    for (const line of report.filter((entry) => entry.status === status)) {
      console.log(`${line.status.padEnd(8)} ${line.subject.padEnd(width)}  ${line.detail}`);
    }
  }
  const tally = (status: Line["status"]) => report.filter((line) => line.status === status).length;
  const problems = tally("problem");
  console.log(
    `\n${count(tally("wrote"), "file")} written, ${tally("skipped")} skipped, ${tally("removed")} removed, ${count(problems, "problem")}.` +
      (tally("skipped") > 0 ? " Run this again when the skipped content exists." : ""),
  );
  if (problems > 0) {
    console.log('Fix the files marked "problem", then run this again. "npm run validate" lists every error in them.');
    process.exit(1);
  }
}
