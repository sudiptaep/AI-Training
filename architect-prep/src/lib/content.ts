/**
 * Typed access to everything under /content. The files are bundled at build time;
 * `npm run validate` is what guarantees they match the schemas in shared/schema.ts.
 */
import type {
  Diagram,
  FactCheck,
  FactCheckItem,
  Topic,
  TopicFile,
  PlanCritique,
  Question,
  QuizFile,
  Section,
  StudyPhase,
  StudyPlan,
} from "../../shared/schema.ts";
import { SECTION_IDS, type SectionId } from "../../shared/sections.ts";

export type { Block, ChatContext, Diagram, FactCheck, FactCheckItem, FactVerdict, Finding, Improvement, PlanCritique, Question, Section, StudyPhase, StudyPlan } from "../../shared/schema.ts";
export type { SectionId } from "../../shared/sections.ts";
export { SECTION_IDS } from "../../shared/sections.ts";
export { pageLabel, sectionLabel } from "../../shared/render.ts";

const sectionFiles = import.meta.glob<Section>("../../content/handbook/*.json", { eager: true, import: "default" });
const quizFiles = import.meta.glob<QuizFile>("../../content/quiz/*.json", { eager: true, import: "default" });
const diagramIndexFiles = import.meta.glob<Diagram[]>("../../content/diagrams/index.json", { eager: true, import: "default" });
const diagramSources = import.meta.glob<string>("../../content/diagrams/*.mmd", { eager: true, query: "?raw", import: "default" });
const critiqueFiles = import.meta.glob<PlanCritique>("../../content/plan-critique.json", { eager: true, import: "default" });
const exampleFiles = import.meta.glob<string>("../../content/module-example.md", { eager: true, query: "?raw", import: "default" });
const planFiles = import.meta.glob<StudyPlan>("../../content/study-plan.json", { eager: true, import: "default" });

const first = <T>(record: Record<string, T>): T | null => Object.values(record)[0] ?? null;

/* ---- Handbook sections ---- */

const sectionById = new Map<SectionId, Section>();
for (const section of Object.values(sectionFiles)) sectionById.set(section.id, section);

/** Sections in handbook order. */
export const sections: Section[] = SECTION_IDS.flatMap((id) => {
  const section = sectionById.get(id);
  return section ? [section] : [];
});

export function getSection(id: string | undefined): Section | undefined {
  return id ? sectionById.get(id as SectionId) : undefined;
}

/** Position in the set, shown as a two-digit sheet number: intro is 00, modules are 01-10, the rest follow. */
export function sheetNumber(id: SectionId): string {
  return String(SECTION_IDS.indexOf(id)).padStart(2, "0");
}

export function neighbours(id: SectionId): { previous?: Section; next?: Section } {
  const index = sections.findIndex((s) => s.id === id);
  return { previous: sections[index - 1], next: sections[index + 1] };
}

/** Interview questions of a section, flattened. */
export function interviewQuestions(section: Section) {
  return section.blocks.flatMap((block) => (block.type === "questions" ? block.items : []));
}

/* ---- Study plan ---- */

/** The plan, or one with no phases when content/study-plan.json is missing, so that every other page still works. */
export const studyPlan: StudyPlan = first(planFiles) ?? { title: "", headline: "", guidance: [], phases: [] };

export function phaseOf(id: SectionId): StudyPhase | undefined {
  return studyPlan.phases.find((phase) => phase.sectionIds.includes(id));
}

/* ---- Quiz ---- */

export const questions: Question[] = SECTION_IDS.flatMap((id) => {
  const file = Object.values(quizFiles).find((quiz) => quiz.sectionId === id);
  return file ? file.questions : [];
});

export const questionsFor = (id: SectionId) => questions.filter((q) => q.sectionId === id);

/* ---- Diagrams ---- */

export type DiagramWithSource = Diagram & { source: string };

export const diagrams: DiagramWithSource[] = (first(diagramIndexFiles) ?? []).flatMap((diagram) => {
  const entry = Object.entries(diagramSources).find(([file]) => file.endsWith(`/${diagram.id}.mmd`));
  return entry ? [{ ...diagram, source: entry[1] }] : [];
});

export const getDiagram = (id: string | undefined) => diagrams.find((d) => d.id === id);
export const diagramsFor = (id: SectionId) => diagrams.filter((d) => d.sectionIds.includes(id));

/* ---- Visual topics: a short explanation, a design diagram and a scenario for each key concept ---- */

const topicFiles = import.meta.glob<TopicFile>("../../content/topics/*.json", { eager: true, import: "default" });

export type { Topic, TopicEdge, TopicNode, NodeKind } from "../../shared/schema.ts";

export const topicsFor = (id: SectionId): Topic[] => Object.values(topicFiles).find((file) => file.sectionId === id)?.topics ?? [];

/** Every topic in handbook order, with the section it belongs to. */
export const allTopics: { sectionId: SectionId; topic: Topic }[] = SECTION_IDS.flatMap((sectionId) => topicsFor(sectionId).map((topic) => ({ sectionId, topic })));

/* ---- Plan critique and the complete module example ---- */

export const critique: PlanCritique | null = first(critiqueFiles);

/* ---- Fact check ---- */

const factCheckFiles = import.meta.glob<FactCheck>("../../content/fact-check.json", { eager: true, import: "default" });
/** The check of the handbook's statements against current sources, or null when there is none. */
export const factCheck: FactCheck | null = first(factCheckFiles);
/** The checked statements of one section, in handbook order. */
export const factsFor = (sectionId: SectionId): FactCheckItem[] => (factCheck?.items ?? []).filter((item) => item.sectionId === sectionId).sort((a, b) => a.page - b.page);
/** A statement the check did not simply confirm: imprecise, out of date, wrong or unconfirmed. */
export const flagged = (item: Pick<FactCheckItem, "verdict">) => item.verdict !== "holds";
/** A flagged statement that the app's handbook has been corrected for. */
export const wasCorrected = (item: Pick<FactCheckItem, "corrected">) => Boolean(item.corrected);
/** A flagged statement still waiting for a correction. */
export const needsCare = (item: Pick<FactCheckItem, "verdict" | "corrected">) => flagged(item) && !item.corrected;

const plainWords = (text: string) => text.toLowerCase().replace(/[*`]/g, "").replace(/\s+/g, " ").trim();
const correctedWording = (factCheck?.items ?? []).flatMap((item) => (item.corrected ? [{ item, words: plainWords(item.corrected) }] : []));
/** The corrections that a passage of the handbook now carries, so that it can be marked where it is read. */
export function correctionsIn(text: string): FactCheckItem[] {
  if (correctedWording.length === 0) return [];
  const words = plainWords(text);
  return correctedWording.filter((entry) => words.includes(entry.words)).map((entry) => entry.item);
}
export const moduleExample: string | null = first(exampleFiles);
/** The section the complete module example expands. */
export const MODULE_EXAMPLE_SECTION: SectionId = "module-04";
