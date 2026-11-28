/**
 * Loads the study content from /content and keeps it in memory.
 * Files are re-read when they change on disk, so content can be edited without restarting the server.
 * A file that cannot be used is left out and named in the server log.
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
  type Diagram,
  type FactCheck,
  type PlanCritique,
  type Question,
  type Section,
  type StudyPlan,
  type Topic,
} from "../shared/schema.ts";

export const appRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const contentDir = path.join(appRoot, "content");

export type Content = {
  sections: Section[];
  questions: Map<string, Question>;
  /** Visual topics by id. */
  topics: Map<string, Topic>;
  diagrams: (Diagram & { source: string })[];
  studyPlan: StudyPlan | null;
  critique: PlanCritique | null;
  factCheck: FactCheck | null;
  moduleExample: string | null;
  /** Changes whenever any content file changes. */
  signature: string;
};

/**
 * Reads one JSON content file and checks it against its schema. A file that cannot be used is left out, and
 * `report` is told why. The reader pages bundle their own copy of the content and keep showing it, so that
 * report is the only sign that Claude is answering without the file.
 */
function readChecked<T>(file: string, schema: ZodType<T>, report: (file: string, problem: string) => void): T | null {
  let text: string;
  try {
    text = fs.readFileSync(file, "utf8");
  } catch {
    report(file, "could not be read");
    return null;
  }
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch (error) {
    report(file, `is not valid JSON (${error instanceof Error ? error.message : String(error)})`);
    return null;
  }
  const parsed = schema.safeParse(data);
  if (parsed.success) return parsed.data;
  const issue = parsed.error.issues[0];
  report(file, `does not match its schema (${issue ? `${issue.path.join(".")}: ${issue.message}` : "no detail given"})`);
  return null;
}

function listFiles(dir: string, ext: string): string[] {
  try {
    return fs
      .readdirSync(dir)
      .filter((f) => f.endsWith(ext))
      .sort()
      .map((f) => path.join(dir, f));
  } catch {
    return [];
  }
}

function signature(): string {
  const files = [
    ...listFiles(path.join(contentDir, "handbook"), ".json"),
    ...listFiles(path.join(contentDir, "quiz"), ".json"),
    ...listFiles(path.join(contentDir, "topics"), ".json"),
    ...listFiles(path.join(contentDir, "diagrams"), ".json"),
    ...listFiles(path.join(contentDir, "diagrams"), ".mmd"),
    ...listFiles(contentDir, ".json"),
    ...listFiles(contentDir, ".md"),
  ];
  return files
    .map((file) => {
      try {
        const stat = fs.statSync(file);
        return `${path.basename(file)}:${stat.size}:${stat.mtimeMs}`;
      } catch {
        // Removed or renamed between the listing and this call, as happens while content is being written.
        return `${path.basename(file)}:gone`;
      }
    })
    .join("|");
}

/**
 * Reads the study content from `dir`. A file that is missing, is not valid JSON or fails its schema is left out,
 * and the server log names it and the first problem found.
 */
export function loadContent(dir: string = contentDir, sig = ""): Content {
  let leftOut = 0;
  const report = (file: string, problem: string) => {
    leftOut++;
    console.warn(`[content] content/${path.relative(dir, file).split(path.sep).join("/")} ${problem}, so it is left out.`);
  };

  const sections: Section[] = [];
  for (const id of SECTION_IDS) {
    const section = readChecked(path.join(dir, "handbook", `${id}.json`), SectionSchema, report);
    if (section) sections.push(section);
  }

  const questions = new Map<string, Question>();
  for (const file of listFiles(path.join(dir, "quiz"), ".json")) {
    const quiz = readChecked(file, QuizFileSchema, report);
    if (quiz) for (const q of quiz.questions) questions.set(q.id, q);
  }

  const topics = new Map<string, Topic>();
  for (const file of listFiles(path.join(dir, "topics"), ".json")) {
    const parsed = readChecked(file, TopicFileSchema, report);
    if (parsed) for (const topic of parsed.topics) topics.set(topic.id, topic);
  }

  const diagrams: Content["diagrams"] = [];
  for (const diagram of readChecked(path.join(dir, "diagrams", "index.json"), DiagramIndexSchema, report) ?? []) {
    const file = path.join(dir, "diagrams", `${diagram.id}.mmd`);
    try {
      diagrams.push({ ...diagram, source: fs.readFileSync(file, "utf8") });
    } catch {
      report(file, "could not be read");
    }
  }

  const studyPlan = readChecked(path.join(dir, "study-plan.json"), StudyPlanSchema, report);
  const critique = readChecked(path.join(dir, "plan-critique.json"), PlanCritiqueSchema, report);
  // The fact check is optional: with no file there is nothing to report.
  const factCheck = fs.existsSync(path.join(dir, "fact-check.json")) ? readChecked(path.join(dir, "fact-check.json"), FactCheckSchema, report) : null;
  let moduleExample: string | null = null;
  try {
    moduleExample = fs.readFileSync(path.join(dir, "module-example.md"), "utf8");
  } catch {
    report(path.join(dir, "module-example.md"), "could not be read");
  }

  if (leftOut > 0)
    console.warn("[content] Claude answers without what was left out, even where the app still shows it. Run `npm run validate` to see every problem.");

  return { sections, questions, topics, diagrams, studyPlan, critique, factCheck: factCheck ?? null, moduleExample, signature: sig };
}

let cached: Content | undefined;
let lastCheck = 0;

/** Current content. Checks the disk for changes at most once every five seconds. */
export function getContent(): Content {
  const now = Date.now();
  if (cached && now - lastCheck < 5_000) return cached;
  lastCheck = now;
  const sig = signature();
  if (!cached || cached.signature !== sig) cached = loadContent(contentDir, sig);
  return cached;
}
