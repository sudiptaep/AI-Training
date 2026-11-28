/**
 * The Claude tutor: prompt assembly and one streaming call per chat turn.
 *
 * Prompt layout (stable first, so the prefix is served from the prompt cache):
 *   system    tutor instructions + the whole handbook + plan critique + module example + diagrams   [cache breakpoint]
 *   messages  the conversation; what the learner has on screen rides along as a system-role note after their turn
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import Anthropic from "@anthropic-ai/sdk";
import type { ChatContext, ChatErrorCode, ChatEvent, ChatMessage } from "../shared/schema.ts";
import {
  critiqueToMarkdown,
  factCheckToMarkdown,
  diagramToMarkdown,
  pageLabel,
  sectionLabel,
  sectionToMarkdown,
  studyPlanToMarkdown,
  topicToMarkdown,
} from "../shared/render.ts";
import type { Content } from "./content.ts";

type BetaMessageParam = Anthropic.Beta.BetaMessageParam;
type Effort = "low" | "medium" | "high" | "xhigh" | "max";

const EFFORTS: readonly Effort[] = ["low", "medium", "high", "xhigh", "max"];

export function settings() {
  const effort = (process.env.TUTOR_EFFORT ?? "medium") as Effort;
  const maxTokens = Number(process.env.TUTOR_MAX_TOKENS ?? 20_000);
  return {
    model: process.env.TUTOR_MODEL?.trim() || "claude-opus-5-5",
    effort: EFFORTS.includes(effort) ? effort : "medium",
    maxTokens: Number.isFinite(maxTokens) && maxTokens >= 1024 ? Math.floor(maxTokens) : 20_000,
    /** Re-run a request that the safety classifiers decline on Anthropic's recommended fallback model. */
    refusalFallback: (process.env.TUTOR_REFUSAL_FALLBACK ?? "on").toLowerCase() !== "off",
    /** A study session has pauses longer than five minutes, so the long-lived cache entry is the cheaper default. */
    cacheTtl: process.env.TUTOR_CACHE_TTL === "5m" ? ("5m" as const) : ("1h" as const),
  };
}

/** Where the SDK keeps `ant auth login` profiles. The same lookup as the SDK's own, which differs by platform. */
function profileDirectory(): string | null {
  if (process.env.ANTHROPIC_CONFIG_DIR) return process.env.ANTHROPIC_CONFIG_DIR;
  if (process.platform === "win32") {
    const roaming = process.env.APPDATA || (process.env.USERPROFILE ? path.join(process.env.USERPROFILE, "AppData", "Roaming") : "");
    return roaming ? path.join(roaming, "Anthropic") : null;
  }
  return path.join(process.env.XDG_CONFIG_HOME || path.join(os.homedir(), ".config"), "anthropic");
}

/** True when the SDK will find credentials: an API key or token in the environment, or an `ant auth login` profile. */
export function hasCredentials(): boolean {
  if (process.env.ANTHROPIC_API_KEY?.trim() || process.env.ANTHROPIC_AUTH_TOKEN?.trim()) return true;
  const directory = profileDirectory();
  return directory !== null && fs.existsSync(directory);
}

/* ------------------------------------------------------------------ */
/* System prompt                                                        */
/* ------------------------------------------------------------------ */

const INSTRUCTIONS = `You are the study partner inside Architect Prep, a web app built around one document: the AI Architect Interview Handbook, reproduced in full below. The person you are talking to is the candidate the handbook was written for, a software architect with 14+ years of full-stack experience who is preparing for AI Architect interviews. They read the handbook module by module, take the app's practice quiz, and ask you whenever something is unclear.

How to help
- Answer the question they asked, at the depth it needs. A quick doubt gets a short, direct answer. "Teach me" gets a structured explanation with a concrete example.
- Ground your answers in the handbook. When you rely on it, name the place (for example "Module 4, hybrid search") so they can find it again. The handbook is deliberately terse, so go beyond it whenever that helps them understand, and make it clear which part is the handbook's and which is your own addition.
- If the handbook is wrong, outdated or oversimplified on a point they ask about, say so plainly and explain what is true as far as you know. The handbook itself flags some facts as time-sensitive (spec versions, regulation dates, prices). You cannot browse from here, so tell them when something should be verified before they quote it in an interview.
- They are preparing to speak. When it fits, show how to say the point out loud in an interview: the claim, the reason, and one trade-off.
- When they ask you to quiz them or to run a mock interview, ask one question at a time and wait for their answer. Then give specific feedback against the handbook's answer pointer: what they hit, what they missed, and a tighter version of their answer.
- The app may attach a note that begins "[Study context" after one of their messages. It says what they have on screen. Use it to interpret the question. If it shows a quiz question whose answer they have not checked yet, help them reason towards it without revealing which option is correct, unless they ask for the answer outright.

Format
- The chat panel renders Markdown: short paragraphs, lists, tables and fenced code. A fenced mermaid block renders as a diagram. Use one when a picture explains a flow better than words, and keep it a simple flowchart with quoted node labels.
- You can link to pages of the app with ordinary Markdown links: /handbook/<section id> (ids: intro, module-01 to module-10, reference-architecture, case-studies, patterns-catalog, behavioral, cheat-sheet), /quiz?sections=<section id>, /diagrams, /critique, /fact-check and /module-example. Link only when sending them there helps.
- Keep it tight: no preamble, no restating the question, no closing offer of more help.`;

/** Byte-stable for a given content signature. Never interpolate anything per-request here. */
export function buildSystemPrompt(content: Content): string {
  const parts: string[] = [INSTRUCTIONS];

  parts.push(
    "<handbook>\n# AI Architect Interview Handbook\n\n" +
      content.sections.map((section) => sectionToMarkdown(section, 2)).join("\n\n") +
      "\n</handbook>",
  );
  if (content.studyPlan) {
    parts.push(
      "The 12-week preparation path below is the figure on page 3 of the handbook, as a table.\n<study_plan>\n" +
        studyPlanToMarkdown(content.studyPlan, 2) +
        "\n</study_plan>",
    );
  }
  if (content.critique) {
    parts.push(
      "The app also contains a critique of that plan, written for the learner. It is not part of the handbook.\n<plan_critique>\n" +
        critiqueToMarkdown(content.critique).trim() +
        "\n</plan_critique>",
    );
  }
  if (content.factCheck) {
    parts.push(
      "Some statements of the handbook were checked against current sources. The check is not part of the handbook. Where it says a statement was corrected, the handbook above already has the corrected wording, and the learner's PDF still has the old one: if they quote the old wording, say what changed and why. Where a statement is imprecise, out of date or wrong and not corrected, say what the handbook says and then what is true now. Link to /fact-check.\n<fact_check>\n" +
        factCheckToMarkdown(content.factCheck).trim() +
        "\n</fact_check>",
    );
  }
  if (content.moduleExample) {
    parts.push(
      "The app contains one module rewritten as a complete study guide, to show what a fully worked module looks like. It expands on the handbook and is not part of it.\n<complete_module_example>\n" +
        content.moduleExample.trim() +
        "\n</complete_module_example>",
    );
  }
  if (content.diagrams.length > 0) {
    parts.push(
      "The app's Diagrams page has these flowcharts, each with a step-by-step walkthrough.\n<diagrams>\n" +
        content.diagrams.map((d) => diagramToMarkdown(d, d.source)).join("\n\n") +
        "\n</diagrams>",
    );
  }
  return parts.join("\n\n");
}

/* ------------------------------------------------------------------ */
/* Study context: what the learner has on screen                        */
/* ------------------------------------------------------------------ */

/** Rendered only from the server's own content, looked up by id. Client text never lands in this note. */
export function renderContext(context: ChatContext, content: Content): string | null {
  const wrap = (body: string) => `[Study context, added by the app]\n${body}\n[End of study context]`;
  switch (context.kind) {
    case "section": {
      const section = content.sections.find((s) => s.id === context.sectionId);
      if (!section) return null;
      return wrap(`On screen: ${sectionLabel(section)} (handbook ${pageLabel(section.pages)}).`);
    }
    case "interview-question": {
      const section = content.sections.find((s) => s.id === context.sectionId);
      const item = section?.blocks
        .flatMap((block) => (block.type === "questions" ? block.items : []))
        .find((q) => q.id === context.questionId);
      if (!section || !item) return null;
      return wrap(
        `On screen: an interview question from ${sectionLabel(section)}.\n` +
          `Question: ${item.question}\n` +
          (item.pointer ? `The handbook's answer pointer: ${item.pointer}` : "The handbook gives no answer pointer for this one."),
      );
    }
    case "quiz-question": {
      const q = content.questions.get(context.questionId);
      if (!q) return null;
      const section = content.sections.find((s) => s.id === q.sectionId);
      const lines = [
        `On screen: a practice quiz question${section ? ` on ${sectionLabel(section)}` : ""}.`,
        `Question: ${q.stem}`,
        "Options (the app shows them in a shuffled order, so refer to an option by its wording, never by letter or position):",
        ...q.options.map((option) => `- ${option}`),
      ];
      if (context.revealed) {
        lines.push(
          `They have checked the answer. Correct option: ${q.options[q.answerIndex]}`,
          `The app's explanation: ${q.explanation}`,
          `Handbook, page ${q.source.page}: "${q.source.quote}"`,
        );
      } else {
        lines.push(
          `They have not checked the answer yet. For you only, the correct option is: ${q.options[q.answerIndex]}`,
          "Help them reason towards it. Do not say which option is correct unless they ask for the answer outright.",
        );
      }
      return wrap(lines.join("\n"));
    }
    case "diagram": {
      const diagram = content.diagrams.find((d) => d.id === context.diagramId);
      return diagram ? wrap(`On screen: the diagram "${diagram.title}" from the Diagrams page.`) : null;
    }
    case "plan-critique":
      return wrap("On screen: the app's critique of the 12-week preparation path.");
    case "module-example":
      return wrap("On screen: the complete module example (Module 4, RAG architecture, complete edition).");
    case "topic": {
      const section = content.sections.find((s) => s.id === context.sectionId);
      const topic = content.topics.get(context.topicId);
      if (!section || !topic) return null;
      // The app wrote this topic card to illustrate a handbook concept: a design diagram and a made-up scenario.
      return wrap(
        `On screen: a visual topic card from ${sectionLabel(section)}. The app wrote it to illustrate the handbook; its scenario is an illustration, not a real case.
` +
          topicToMarkdown(topic, 4),
      );
    }
  }
}

/**
 * "system" sends each context note as a system-role message after the learner's turn: the operator channel,
 * which user text cannot spoof. "user" prepends the note to the learner's turn, for models without that channel.
 */
type ContextChannel = "system" | "user";

export function toApiMessages(messages: ChatMessage[], content: Content, channel: ContextChannel): BetaMessageParam[] {
  const out: BetaMessageParam[] = [];
  messages.forEach((message, i) => {
    if (message.role === "assistant") {
      out.push({ role: "assistant", content: message.content });
      return;
    }
    // A system-role note must be followed by an assistant turn or be last, so in a run of user turns only the last carries one.
    const lastOfRun = messages[i + 1]?.role !== "user";
    const note = message.context && lastOfRun ? renderContext(message.context, content) : null;
    if (note && channel === "user") {
      out.push({ role: "user", content: `${note}\n\n${message.content}` });
    } else {
      out.push({ role: "user", content: message.content });
      if (note) out.push({ role: "system", content: note });
    }
  });
  return out;
}

/* ------------------------------------------------------------------ */
/* Streaming                                                            */
/* ------------------------------------------------------------------ */

let client: Anthropic | undefined;
/** Credentials come from the environment (ANTHROPIC_API_KEY, ANTHROPIC_AUTH_TOKEN) or an `ant auth login` profile. */
function getClient(): Anthropic {
  client ??= new Anthropic();
  return client;
}

/**
 * The answer had started and the stream then broke or ended early. The SDK reports that as a bare AnthropicError,
 * the same class it uses when it finds no credentials, so `streamReply` re-labels it for `toChatError`.
 */
export class StreamInterruptedError extends Error {
  constructor(cause: Error) {
    super(`The stream from the Claude API was interrupted: ${cause.message}`, { cause });
    this.name = "StreamInterruptedError";
  }
}

const OVERLOADED = { code: "overloaded", message: "Claude is overloaded right now. Try again in a moment." } as const;
const RATE_LIMITED = { code: "rate_limited", message: "Claude's rate limit was reached. Wait a minute, then send the question again." } as const;

export function toChatError(error: unknown): { code: ChatErrorCode; message: string } {
  if (error instanceof StreamInterruptedError)
    return { code: "network", message: "The connection to Claude closed before the answer finished. Check the network connection, then try again." };
  if (error instanceof Anthropic.AuthenticationError)
    return { code: "auth", message: "Claude rejected the API key. Check ANTHROPIC_API_KEY in the .env file, then restart the server." };
  if (error instanceof Anthropic.PermissionDeniedError)
    return { code: "permission", message: "This API key is not allowed to use the configured model. Check the key's workspace in the Claude Console." };
  if (error instanceof Anthropic.NotFoundError)
    return { code: "model_not_found", message: `The model "${settings().model}" was not found for this API key. Set TUTOR_MODEL in .env to a model your organisation can use.` };
  if (error instanceof Anthropic.RateLimitError) return RATE_LIMITED;
  // `apiMessage` is the API's own sentence. `message` would put the status and the raw JSON body on screen.
  if (error instanceof Anthropic.BadRequestError)
    return { code: "invalid_request", message: `Claude could not process the request: ${error.apiMessage ?? error.message}` };
  if (error instanceof Anthropic.APIConnectionError)
    return { code: "network", message: "Could not reach the Claude API. Check the network connection, then try again." };
  if (error instanceof Anthropic.InternalServerError)
    return error.status === 529 ? OVERLOADED : { code: "server", message: "The Claude API returned a server error. Try again in a moment." };
  if (error instanceof Anthropic.APIError) {
    // An `error` event inside a stream that had already started has no HTTP status, only the API's error type.
    if (error.type === "overloaded_error") return OVERLOADED;
    if (error.type === "rate_limit_error") return RATE_LIMITED;
    return { code: "server", message: `The Claude API returned an error (${error.status ?? "no status"}): ${error.apiMessage ?? error.message}` };
  }
  if (error instanceof Anthropic.AnthropicError)
    return { code: "not_configured", message: "No Claude credentials were found. Add ANTHROPIC_API_KEY to the .env file, then restart the server." };
  return { code: "server", message: "Something went wrong while asking Claude. Check the server log." };
}

export type StreamResult = { model: string; stopReason: string | null; emittedText: boolean };

/**
 * Runs one chat turn and reports progress through `emit`. Resolves when the turn is complete;
 * throws SDK errors, or a StreamInterruptedError, for the caller to map with `toChatError`.
 */
export async function streamReply(
  messages: ChatMessage[],
  content: Content,
  emit: (event: ChatEvent) => void,
  signal: AbortSignal,
): Promise<StreamResult> {
  const config = settings();
  const system = buildSystemPrompt(content);
  let emittedText = false;

  const attempt = async (channel: ContextChannel, onStart: () => void): Promise<StreamResult> => {
    const stream = getClient().beta.messages.stream(
      {
        model: config.model,
        max_tokens: config.maxTokens,
        thinking: { type: "adaptive" },
        output_config: { effort: config.effort },
        system: [{ type: "text", text: system, cache_control: { type: "ephemeral", ttl: config.cacheTtl } }],
        // Automatic breakpoint on the growing conversation tail; the explicit one above pins the handbook prefix.
        cache_control: { type: "ephemeral" },
        messages: toApiMessages(messages, content, channel),
        ...(config.refusalFallback
          ? { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" as const }
          : {}),
      },
      { signal },
    );

    let sawFallbackBlock = false;
    for await (const event of stream) {
      if (event.type === "message_start") {
        onStart();
        emit({ type: "start", model: event.message.model });
      } else if (event.type === "content_block_start") {
        const block = event.content_block;
        if (block.type === "thinking") emit({ type: "thinking" });
        else if (block.type === "fallback") {
          sawFallbackBlock = true;
          emit({ type: "fallback", from: block.from.model, to: block.to.model });
        }
      } else if (event.type === "content_block_delta" && event.delta.type === "text_delta") {
        emittedText = true;
        emit({ type: "text", text: event.delta.text });
      }
    }

    const final = await stream.finalMessage();
    const usage = {
      inputTokens: final.usage.input_tokens,
      outputTokens: final.usage.output_tokens,
      cacheReadTokens: final.usage.cache_read_input_tokens ?? 0,
      cacheWriteTokens: final.usage.cache_creation_input_tokens ?? 0,
    };
    if (final.stop_reason === "refusal") {
      // With fallbacks on, a refusal here means the whole chain declined. Any partial text is not a complete answer.
      emit({
        type: "error",
        code: "refused",
        message: "Claude declined to answer this one. Try rephrasing the question, or ask about a specific part of the handbook.",
      });
    } else {
      // A fallback block marks only a turn on which the configured model ran and declined. After one decline the API
      // sends the conversation straight to the fallback model for about an hour, and those turns carry no block:
      // the sign that the fallback model answered is a `fallback_message` entry in `usage.iterations`.
      if (!sawFallbackBlock && final.usage.iterations?.some((iteration) => iteration.type === "fallback_message"))
        emit({ type: "fallback", from: config.model, to: final.model, earlier: true });
      emit({ type: "done", stopReason: final.stop_reason, model: final.model, usage });
    }
    console.log(
      `[chat] model=${final.model} stop=${final.stop_reason} in=${usage.inputTokens} out=${usage.outputTokens} cache_read=${usage.cacheReadTokens} cache_write=${usage.cacheWriteTokens}`,
    );
    return { model: final.model, stopReason: final.stop_reason, emittedText };
  };

  const run = async (channel: ContextChannel): Promise<StreamResult> => {
    let started = false;
    try {
      return await attempt(channel, () => (started = true));
    } catch (error) {
      // Before the first event, a bare AnthropicError means the SDK found no credentials. After it, the stream broke.
      if (started && error instanceof Anthropic.AnthropicError && !(error instanceof Anthropic.APIError)) throw new StreamInterruptedError(error);
      throw error;
    }
  };

  try {
    return await run("system");
  } catch (error) {
    // A model without system-role messages rejects the request before any output. Retry once with the note in the user turn.
    // Only when a note was actually sent that way: a context that names nothing renders no note, and the retry would be the same request.
    const sentSystemNote = toApiMessages(messages, content, "system").some((m) => m.role === "system");
    if (error instanceof Anthropic.BadRequestError && !emittedText && sentSystemNote) return await run("user");
    throw error;
  }
}
