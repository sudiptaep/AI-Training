/**
 * Content contracts shared by the content files, the validator, the server and the UI.
 * Everything under /content must parse against these schemas (run `npm run validate`).
 */
import { z } from "zod";
import { SECTION_IDS } from "./sections.ts";

/* ------------------------------------------------------------------ */
/* Handbook sections                                                    */
/* ------------------------------------------------------------------ */

export { SECTION_IDS };

export const SectionIdSchema = z.enum(SECTION_IDS);
export type { SectionId } from "./sections.ts";

/** Non-empty, trimmed text. Inline markdown is limited to **bold**, *italic* and `code`. */
const text = z.string().trim().min(1);

export const BlockSchema = z.discriminatedUnion("type", [
  /** A sub-heading inside a section, e.g. "Key concepts" or "Case 1 — Enterprise knowledge assistant". */
  z.object({ type: z.literal("heading"), text }),
  z.object({ type: z.literal("paragraph"), text }),
  z.object({ type: z.literal("list"), ordered: z.boolean(), items: z.array(text).min(1) }),
  /** A paragraph that opens with a bold lead-in in the handbook, e.g. "Model selection framework". */
  z.object({ type: z.literal("callout"), label: text, text }),
  /** Any table that is not a three-column design-pattern table. */
  z.object({
    type: z.literal("table"),
    caption: text.optional(),
    columns: z.array(text).min(2),
    rows: z.array(z.array(z.string().trim())).min(1),
  }),
  /** The "Pattern / Use when / Trade-off" tables. */
  z.object({
    type: z.literal("patterns"),
    rows: z.array(z.object({ pattern: text, useWhen: text, tradeOff: text })).min(1),
  }),
  /** Numbered interview questions. `pointer` is the italic answer pointer ("" when the handbook gives none). */
  z.object({
    type: z.literal("questions"),
    items: z.array(z.object({ id: text, question: text, pointer: z.string().trim() })).min(1),
  }),
  /** A figure in the handbook. `description` restates everything the figure shows, in prose. */
  z.object({
    type: z.literal("figure"),
    title: text,
    caption: text,
    description: text,
    diagramId: z.string().trim().min(1).optional(),
    /** The node of that diagram the handbook's figure highlights, e.g. the gateway. */
    highlightNode: z
      .string()
      .regex(/^[A-Za-z][A-Za-z0-9_]*$/)
      .optional(),
  }),
]);
export type Block = z.infer<typeof BlockSchema>;

export const SectionSchema = z.object({
  id: SectionIdSchema,
  kind: z.enum(["intro", "module", "reference", "cases", "catalog", "behavioral", "cheatsheet"]),
  /** Module number, 1-10. Only for kind === "module". */
  number: z.number().int().min(1).max(10).optional(),
  /** Title without the "Module N —" prefix. */
  title: text,
  /** First and last handbook page the section appears on. */
  pages: z.tuple([z.number().int().min(1).max(34), z.number().int().min(1).max(34)]),
  /** The opening paragraph of the section, verbatim. */
  summary: text,
  blocks: z.array(BlockSchema).min(1),
});
export type Section = z.infer<typeof SectionSchema>;

/* ------------------------------------------------------------------ */
/* 12-week study plan (transcribed from the figure on page 3)           */
/* ------------------------------------------------------------------ */

export const StudyPhaseSchema = z.object({
  phase: z.number().int().min(1).max(6),
  weeks: text,
  title: text,
  topics: text,
  output: z.object({ kind: z.enum(["Milestone", "Build"]), text }),
  sectionIds: z.array(SectionIdSchema),
  highlighted: z.boolean(),
});
export const StudyPlanSchema = z.object({
  title: text,
  headline: text,
  guidance: z.array(text),
  phases: z.array(StudyPhaseSchema).length(6),
});
export type StudyPhase = z.infer<typeof StudyPhaseSchema>;
export type StudyPlan = z.infer<typeof StudyPlanSchema>;

/* ------------------------------------------------------------------ */
/* Practice quiz                                                        */
/* ------------------------------------------------------------------ */

export const QuestionSchema = z.object({
  /** `${sectionId}-q${nn}`, e.g. "module-04-q07". */
  id: text,
  sectionId: SectionIdSchema,
  /** Short topic tag, 1-4 words, e.g. "Hybrid search". */
  topic: text.max(40),
  /** recall = a fact; application = apply a concept; scenario = judge a concrete situation. */
  type: z.enum(["recall", "application", "scenario"]),
  difficulty: z.union([z.literal(1), z.literal(2), z.literal(3)]),
  stem: text.max(420),
  /** Exactly four options. The UI shuffles them, so wording must not depend on position. */
  options: z.array(text.max(240)).length(4),
  answerIndex: z.number().int().min(0).max(3),
  /** Why the keyed answer is right and why the most tempting distractor is wrong. */
  explanation: text.max(700),
  source: z.object({
    page: z.number().int().min(1).max(34),
    /** Verbatim supporting text from that handbook page. */
    quote: text.max(320),
  }),
});
export type Question = z.infer<typeof QuestionSchema>;

export const QuizFileSchema = z.object({
  sectionId: SectionIdSchema,
  questions: z.array(QuestionSchema).min(1),
});
export type QuizFile = z.infer<typeof QuizFileSchema>;

/* ------------------------------------------------------------------ */
/* Plan critique                                                        */
/* ------------------------------------------------------------------ */

const phaseRef = z.number().int().min(1).max(6).nullable();

export const FindingSchema = z.object({
  /** "S1", "S2"... for strengths; "G1", "G2"... for gaps. */
  id: z.string().regex(/^[SG]\d+$/),
  title: text.max(90),
  detail: text,
  /** What in the handbook supports this: a quote or a precise reference with page number. */
  evidence: text,
  /** Plan phase (1-6) this finding attaches to, or null when it concerns the whole plan. */
  phase: phaseRef,
});
export type Finding = z.infer<typeof FindingSchema>;

export const ImprovementSchema = z.object({
  id: z.string().regex(/^A\d+$/),
  title: text.max(90),
  /** Concrete, imperative, doable this week. */
  action: text,
  /** Gap ids this improvement closes. */
  addresses: z.array(z.string().regex(/^G\d+$/)).min(1),
  impact: z.enum(["high", "medium", "low"]),
  effort: z.enum(["low", "medium", "high"]),
  /** Where in the 12 weeks it lands, e.g. "Week 1" or "Every week". */
  when: text,
  phase: phaseRef,
});
export type Improvement = z.infer<typeof ImprovementSchema>;

const planRow = z.object({
  weeks: text,
  title: text,
  focus: text,
  /** The build or milestone for the period. */
  deliverable: text,
  /** A pass/fail check the candidate can run on themselves. */
  checkpoint: text,
  /** What changed versus the original plan, or "Unchanged". */
  change: text,
});

export const PlanCritiqueSchema = z.object({
  /** Two or three sentences: the overall judgment. */
  verdict: text,
  scorecard: z
    .array(z.object({ dimension: text, score: z.number().int().min(1).max(5), note: text }))
    .min(3)
    .max(8),
  strengths: z.array(FindingSchema).min(3),
  gaps: z.array(FindingSchema).min(3),
  improvements: z.array(ImprovementSchema).min(3),
  revisedPlan: z.array(planRow).min(4),
  compressedPlans: z
    .array(z.object({ name: text, when: text, rows: z.array(z.object({ period: text, focus: text, cut: text })).min(2) }))
    .min(1),
});
export type PlanCritique = z.infer<typeof PlanCritiqueSchema>;

/* ------------------------------------------------------------------ */
/* Fact check                                                           */
/* ------------------------------------------------------------------ */

/**
 * What a check against current sources found for one statement of the handbook:
 * - holds: right as written (the note may still add what to say beside it)
 * - imprecise: right in spirit, but loose enough that an interviewer could pick at it
 * - outdated: was right when written and no longer is
 * - wrong: was not right
 * - unconfirmed: no source that settles it could be opened
 */
export const FACT_VERDICTS = ["holds", "imprecise", "outdated", "wrong", "unconfirmed"] as const;
export type FactVerdict = (typeof FACT_VERDICTS)[number];

export const FactCheckItemSchema = z.object({
  /** Stable id, e.g. "fc-kv-cache"; also the anchor on the fact-check page. */
  id: z.string().regex(/^fc-[a-z0-9-]+$/, 'ids look like "fc-kv-cache"'),
  sectionId: SectionIdSchema,
  /** The handbook page the statement is on. */
  page: z.number().int().positive(),
  /** What the statement is about, in a few words. */
  topic: text.max(70),
  /** The handbook's own words, verbatim. */
  handbook: text,
  verdict: z.enum(FACT_VERDICTS),
  /** What is true on the day of the check. */
  now: text.max(900),
  /** One sentence to say in an interview that is right on the day of the check. */
  say: text.max(340),
  sources: z.array(z.object({ title: text, publisher: text.optional(), year: z.string().regex(/^\d{4}$/).optional(), url: z.string().url() })),
  confidence: z.enum(["high", "medium", "low"]),
  /** Why the confidence is not high, or which part it does not cover. */
  note: text.max(260).optional(),
  /**
   * The passage as the app's handbook now has it, once the statement has been corrected there. `handbook` keeps
   * the wording of the PDF, which is not changed.
   */
  corrected: text.optional(),
});
export type FactCheckItem = z.infer<typeof FactCheckItemSchema>;

export const FactCheckSchema = z.object({
  /** The day the sources were opened, yyyy-mm-dd. Facts move: the page shows this date. */
  checkedOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  /** The day the corrections were written into the app's handbook, when any have been. */
  correctedOn: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  items: z.array(FactCheckItemSchema).min(1),
});
export type FactCheck = z.infer<typeof FactCheckSchema>;

/* ------------------------------------------------------------------ */
/* Diagrams                                                             */
/* ------------------------------------------------------------------ */

export const DiagramSchema = z.object({
  /** File stem: content/diagrams/<id>.mmd */
  id: z.string().regex(/^[a-z0-9-]+$/),
  title: text,
  /** One or two sentences: what process this shows and when to draw it. */
  description: text,
  /** Sections this diagram illustrates. */
  sectionIds: z.array(SectionIdSchema).min(1),
  /** The walkthrough: nodes in the order a person would explain them. */
  steps: z
    .array(
      z.object({
        /** A node id that exists in the .mmd source. */
        node: z.string().regex(/^[A-Za-z][A-Za-z0-9_]*$/),
        title: text.max(80),
        detail: text.max(420),
      }),
    )
    .min(3),
});
export type Diagram = z.infer<typeof DiagramSchema>;
export const DiagramIndexSchema = z.array(DiagramSchema).min(1);

/* ------------------------------------------------------------------ */
/* Chat API                                                             */
/* ------------------------------------------------------------------ */

/** What the learner was looking at when they asked. The server resolves ids to content; clients never send prompt text here. */
export const ChatContextSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("section"), sectionId: SectionIdSchema }),
  z.object({ kind: z.literal("interview-question"), sectionId: SectionIdSchema, questionId: z.string().max(60) }),
  /** `revealed` is true once the learner has checked the answer, so the tutor may discuss the key. */
  z.object({ kind: z.literal("quiz-question"), questionId: z.string().max(60), revealed: z.boolean() }),
  z.object({ kind: z.literal("diagram"), diagramId: z.string().max(60) }),
  z.object({ kind: z.literal("plan-critique") }),
  z.object({ kind: z.literal("module-example") }),
  /** A visual topic: its explanation, design diagram and scenario. */
  z.object({ kind: z.literal("topic"), sectionId: SectionIdSchema, topicId: z.string().max(60) }),
]);
export type ChatContext = z.infer<typeof ChatContextSchema>;

/** The longest question the learner can send. The chat box enforces the same number. */
const MAX_QUESTION_CHARS = 12_000;

export const ChatMessageSchema = z
  .object({
    role: z.enum(["user", "assistant"]),
    content: z.string().min(1),
    context: ChatContextSchema.optional(),
  })
  // The limit is on what the learner types. An earlier answer comes back in full and can be several times longer,
  // so assistant turns are bounded only by the server's limit on the whole conversation.
  .superRefine((message, ctx) => {
    if (message.role === "user" && message.content.length > MAX_QUESTION_CHARS)
      ctx.addIssue({ code: "too_big", origin: "string", maximum: MAX_QUESTION_CHARS, inclusive: true, input: message.content, path: ["content"] });
  });
export type ChatMessage = z.infer<typeof ChatMessageSchema>;

export const ChatRequestSchema = z.object({
  messages: z.array(ChatMessageSchema).min(1).max(60),
});

/** Server-sent events emitted by POST /api/chat. */
export type ChatEvent =
  | { type: "start"; model: string }
  | { type: "thinking" }
  | { type: "text"; text: string }
  /**
   * `to` answered instead of `from`, the configured model. With `earlier`, `from` did not decline this question:
   * it declined an earlier one, and the API has sent the conversation straight to `to` since (for about an hour).
   */
  | { type: "fallback"; from: string; to: string; earlier?: true }
  | { type: "done"; stopReason: string | null; model: string; usage: ChatUsage }
  | { type: "error"; code: ChatErrorCode; message: string };

export type ChatUsage = { inputTokens: number; outputTokens: number; cacheReadTokens: number; cacheWriteTokens: number };

export type ChatErrorCode =
  | "not_configured"
  | "invalid_request"
  | "auth"
  | "permission"
  | "model_not_found"
  | "rate_limited"
  | "overloaded"
  | "refused"
  | "network"
  | "server";

export type HealthResponse = {
  ok: true;
  claude: { configured: boolean; model: string; effort: string };
  content: { sections: number; questions: number; diagrams: number };
};

/* ------------------------------------------------------------------ */
/* Visual topics: a short explanation, a design diagram and a scenario  */
/* ------------------------------------------------------------------ */

/** What a box in a design diagram is. The app picks its icon and colour from this. */
export const NODE_KINDS = ["user", "client", "gateway", "service", "model", "data", "tool", "guard", "human", "decision", "external", "metric"] as const;
export type NodeKind = (typeof NODE_KINDS)[number];

const nodeId = z.string().regex(/^[a-z][a-z0-9_]*$/);

export const TopicNodeSchema = z.object({
  id: nodeId,
  /** One to four words. */
  label: text.max(30),
  kind: z.enum(NODE_KINDS),
  /** An optional second line: a number, a default or an example ("300-800 tokens"). */
  note: z.string().trim().min(1).max(34).optional(),
});

export const TopicEdgeSchema = z.object({
  from: nodeId,
  to: nodeId,
  /** One to three words. */
  label: z.string().trim().min(1).max(22).optional(),
  /** flow: the normal path. control: a check, a setting or a feedback line. blocked: a path the design stops. */
  style: z.enum(["flow", "control", "blocked"]).optional(),
});

export const TopicSchema = z.object({
  /** `${sectionId}-t01`, `-t02` and so on. */
  id: text,
  title: text.max(52),
  /** The handbook items this topic covers: the opening words of each key-concept bullet, or a case title. */
  covers: z.array(text).min(1),
  /** Two short sentences in plain words. */
  explanation: text.max(280),
  /** The one line to say in an interview. */
  takeaway: text.max(130),
  diagram: z.object({
    direction: z.enum(["LR", "TB"]),
    nodes: z.array(TopicNodeSchema).min(3).max(9),
    edges: z.array(TopicEdgeSchema).min(2).max(14),
  }),
  /** A real-world situation that plays through the diagram, one step at a time. */
  scenario: z.object({
    title: text.max(64),
    /** Who, where and what, with a number in it. */
    setting: text.max(210),
    steps: z
      .array(
        z.object({
          /** The boxes this step lights up. */
          nodes: z.array(nodeId).min(1).max(3),
          text: text.max(170),
          /** problem: something goes wrong here. fix: the design choice that puts it right. */
          mood: z.enum(["normal", "problem", "fix"]).optional(),
        }),
      )
      .min(3)
      .max(6),
    /** What happened in the end, with the measured result where there is one. */
    outcome: text.max(190),
  }),
});
export type Topic = z.infer<typeof TopicSchema>;
export type TopicNode = z.infer<typeof TopicNodeSchema>;
export type TopicEdge = z.infer<typeof TopicEdgeSchema>;

export const TopicFileSchema = z.object({
  sectionId: SectionIdSchema,
  topics: z.array(TopicSchema).min(1),
});
export type TopicFile = z.infer<typeof TopicFileSchema>;
