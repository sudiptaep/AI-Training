/**
 * A small, fixed set of study content for the server tests, so assertions do not depend on the files under /content.
 * Every object satisfies the schemas in shared/schema.ts (claude.test.ts checks that).
 */
import type { Diagram, PlanCritique, Question, Section, StudyPlan } from "../../shared/schema.ts";
import type { Content } from "../content.ts";

export const introSection: Section = {
  id: "intro",
  kind: "intro",
  title: "How to use this handbook",
  pages: [1, 3],
  summary: "FIXTURE-INTRO-SUMMARY: read one module a week and answer every question out loud.",
  blocks: [{ type: "paragraph", text: "Each module ends with interview questions and answer pointers." }],
};

export const ragSection: Section = {
  id: "module-04",
  kind: "module",
  number: 4,
  title: "RAG architecture",
  pages: [9, 12],
  summary: "FIXTURE-RAG-SUMMARY: retrieval-augmented generation grounds answers in your own documents.",
  blocks: [
    { type: "heading", text: "Key concepts" },
    { type: "list", ordered: false, items: ["Chunking decides what can be retrieved.", "Hybrid search combines BM25 with dense vectors."] },
    {
      type: "patterns",
      rows: [{ pattern: "Hybrid search", useWhen: "Queries mix exact terms and meaning", tradeOff: "Two indexes to keep in step" }],
    },
    {
      type: "questions",
      items: [
        { id: "module-04-iq01", question: "How would you debug a RAG system that gives wrong answers?", pointer: "Separate retrieval failures from generation failures first." },
        { id: "module-04-iq02", question: "When is fine-tuning a better choice than RAG?", pointer: "" },
      ],
    },
  ],
};

export const hybridSearchQuestion: Question = {
  id: "module-04-q01",
  sectionId: "module-04",
  topic: "Hybrid search",
  type: "application",
  difficulty: 2,
  stem: "A support bot misses tickets that mention exact error codes. Which retrieval change helps most?",
  options: [
    "Add keyword search next to the vector index and merge the two result lists",
    "Raise the sampling temperature of the generator",
    "Double the size of every chunk",
    "Move the documents into the system prompt",
  ],
  answerIndex: 0,
  explanation: "FIXTURE-EXPLANATION: exact tokens such as error codes are what keyword search finds and embeddings blur.",
  source: { page: 10, quote: "FIXTURE-QUOTE: hybrid search combines BM25 with dense vectors" },
};

export const ragPipelineDiagram: Diagram & { source: string } = {
  id: "rag-pipeline",
  title: "RAG pipeline, from question to grounded answer",
  description: "The request path of a retrieval-augmented system. Draw it when asked to design a knowledge assistant.",
  sectionIds: ["module-04"],
  steps: [
    { node: "Query", title: "Rewrite the query", detail: "Turn the user's message into a standalone search query." },
    { node: "Retrieve", title: "Retrieve candidates", detail: "Run keyword and vector search and merge the results." },
    { node: "Generate", title: "Generate with citations", detail: "Answer only from the retrieved passages and cite them." },
  ],
  source: 'flowchart TD\n  Query["Rewrite the query"] --> Retrieve["Retrieve candidates"]\n  Retrieve --> Generate["Generate with citations"]\n',
};

export const studyPlan: StudyPlan = {
  title: "12-week preparation path",
  headline: "FIXTURE-PLAN-HEADLINE: six phases, two weeks each.",
  guidance: ["Build something in every phase."],
  phases: [1, 2, 3, 4, 5, 6].map((phase) => ({
    phase,
    weeks: `Weeks ${phase * 2 - 1}-${phase * 2}`,
    title: `Phase ${phase}`,
    topics: "Fixture topics",
    output: { kind: "Build" as const, text: "A small prototype" },
    sectionIds: phase === 2 ? ["module-04" as const] : [],
    highlighted: phase === 2,
  })),
};

export const critique: PlanCritique = {
  verdict: "FIXTURE-VERDICT: a sound plan that leaves practice until too late.",
  scorecard: [
    { dimension: "Coverage", score: 4, note: "Every module has a slot." },
    { dimension: "Practice", score: 2, note: "Mock interviews start in week 11." },
    { dimension: "Feedback", score: 2, note: "No checkpoint before the end." },
  ],
  strengths: [
    { id: "S1", title: "Builds in every phase", detail: "Each phase ends in something made.", evidence: "Page 3 figure.", phase: null },
    { id: "S2", title: "RAG gets the most time", detail: "The highlighted phase matches interview weight.", evidence: "Page 3 figure.", phase: 2 },
    { id: "S3", title: "Ends with mocks", detail: "The last phase rehearses the real format.", evidence: "Page 3 figure.", phase: 6 },
  ],
  gaps: [
    { id: "G1", title: "No spaced review", detail: "Early modules are never revisited.", evidence: "Page 3 figure.", phase: null },
    { id: "G2", title: "Mocks start late", detail: "Speaking practice waits until week 11.", evidence: "Page 3 figure.", phase: 6 },
    { id: "G3", title: "No baseline", detail: "Nothing measures where the candidate starts.", evidence: "Page 3 figure.", phase: 1 },
  ],
  improvements: [
    { id: "A1", title: "Weekly review", action: "Re-answer five old questions every Friday.", addresses: ["G1"], impact: "high", effort: "low", when: "Every week", phase: null },
    { id: "A2", title: "Mock every fortnight", action: "Book a 30 minute mock at the end of each phase.", addresses: ["G2"], impact: "high", effort: "medium", when: "Weeks 2-12", phase: null },
    { id: "A3", title: "Baseline quiz", action: "Take the full quiz cold in week 1.", addresses: ["G3"], impact: "medium", effort: "low", when: "Week 1", phase: 1 },
  ],
  revisedPlan: [1, 2, 3, 4].map((n) => ({
    weeks: `Weeks ${n * 3 - 2}-${n * 3}`,
    title: `Block ${n}`,
    focus: "Fixture focus",
    deliverable: "Fixture deliverable",
    checkpoint: "Fixture checkpoint",
    change: "Unchanged",
  })),
  compressedPlans: [
    {
      name: "Four-week plan",
      when: "Use it when the interview is a month away.",
      rows: [
        { period: "Week 1", focus: "Modules 1-4", cut: "Optional reading" },
        { period: "Weeks 2-4", focus: "Design practice", cut: "The capstone build" },
      ],
    },
  ],
};

export const MODULE_EXAMPLE = "# Module 4, complete edition\n\nFIXTURE-MODULE-EXAMPLE: every step of a RAG design, worked through.\n";

/** Everything present. */
export const fullContent: Content = {
  sections: [introSection, ragSection],
  questions: new Map([[hybridSearchQuestion.id, hybridSearchQuestion]]),
  topics: new Map(),
  diagrams: [ragPipelineDiagram],
  studyPlan,
  critique,
  factCheck: null,
  moduleExample: MODULE_EXAMPLE,
  signature: "fixture-full",
};

/** Only the handbook: what the server has while the other content is still being written. */
export const handbookOnlyContent: Content = {
  sections: [introSection, ragSection],
  questions: new Map(),
  topics: new Map(),
  diagrams: [],
  studyPlan: null,
  critique: null,
  factCheck: null,
  moduleExample: null,
  signature: "fixture-handbook-only",
};
