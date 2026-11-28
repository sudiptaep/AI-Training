// Writes the fact check's corrections into the handbook content, and records each one in content/fact-check.json.
// The PDF's own wording stays on record there (the "handbook" field of each statement) and in content/source/pages.json.
// Run from architect-prep/:  node ../.tools/apply-corrections.cjs
const fs = require("fs");

const TODAY = "2026-11-28";
const SERVING_NOW =
  "Serving engines: vLLM (PagedAttention, continuous batching), SGLang, TensorRT-LLM, Ollama/llama.cpp for local; managed: Amazon Bedrock, Microsoft Foundry (formerly Azure AI Foundry), Gemini Enterprise Agent Platform (formerly Vertex AI).";
const TOKENS_NOW =
  "Tokenisation (BPE and similar subword algorithms, via libraries such as SentencePiece): cost and context limits are in tokens; non-English text such as Hindi or Bengali costs noticeably more tokens than English, so measure it on the target model.";

/**
 * One entry per passage: the section file, the exact words to replace as they stand in the JSON, the words that
 * replace them, the fact-check statements it settles, and the passage as it reads afterwards (without the bold
 * markers), which is what the fact check records.
 */
const edits = [
  {
    section: "module-06",
    from: "Preference tuning: RLHF (reward model + PPO), DPO (direct preference optimisation, simpler), GRPO and RL from verifiable rewards for reasoning tasks.",
    to: "Preference and reinforcement tuning: RLHF (reward model + PPO), DPO (direct preference optimisation, simpler), and reinforcement fine-tuning with GRPO on verifiable rewards for reasoning tasks.",
    ids: ["fc-grpo"],
  },
  {
    section: "module-04",
    from: "(rewrite → retrieve → filter → rerank → assemble context → generate → cite → validate)",
    to: "(rewrite → retrieve with permission and metadata pre-filters → rerank → assemble context → generate → cite → validate)",
    ids: ["fc-filter-order"],
  },
  {
    section: "module-02",
    from: "Stores keys/values of past tokens so decode doesn't recompute; dominates GPU memory; drives batching limits and prompt-caching discounts.",
    to: "Stores keys/values of past tokens so decode doesn't recompute; grows with batch size and context, on top of the fixed weights; drives batching limits and prompt-caching discounts.",
    ids: ["fc-kv-cache"],
  },
  {
    section: "module-02",
    from: "Floating-point non-associativity, batch composition, MoE routing; design for idempotent validation instead.",
    to: "Floating-point non-associativity, triggered by batch composition and hardware; validate every output and make downstream actions idempotent instead of expecting identical text.",
    ids: ["fc-temperature-zero"],
  },
  {
    section: "module-02",
    from: "Reliable parsing; slightly lower creativity",
    to: "Reliable parsing; schema limits, and values still need validating",
    ids: ["fc-structured-output"],
  },
  {
    section: "module-02",
    from: "Tokenisation (BPE, SentencePiece): cost and context limits are in tokens; non-English text such as Hindi or Bengali often costs 2-4x more tokens than English.",
    to: TOKENS_NOW,
    ids: ["fc-tokenisation", "fc-indic-token-multiplier"],
  },
  {
    section: "module-01",
    from: "Architectures: CNNs (vision), RNN/LSTM (legacy sequence), Transformers (everything now), encoder vs decoder vs encoder-decoder.",
    to: "Architectures: CNNs (vision), RNN/LSTM (legacy sequence), Transformers (the default for language, and increasingly for vision and speech), encoder vs decoder vs encoder-decoder.",
    ids: ["fc-transformers-everything"],
  },
  {
    section: "module-09",
    from: "Under the Digital Omnibus provisional agreement of May 2026, high-risk obligations for stand-alone Annex III systems move to 2 December 2027 and for AI embedded in regulated products to 2 August 2028; confirm final adoption status before your interview. (Gibson Dunn, CMS)",
    to: "Under the Digital Omnibus on AI, adopted as Regulation (EU) 2026/1744 and in force since 27 July 2026, high-risk obligations for stand-alone Annex III systems apply from 2 December 2027 and for AI embedded in regulated products from 2 August 2028. (European Commission, European Parliament)",
    ids: ["fc-eu-ai-act-omnibus"],
  },
  {
    section: "module-09",
    from: "**OWASP Top 10 for LLM Applications (2025)**: prompt injection, sensitive information disclosure, supply chain, data and model poisoning, improper output handling, excessive agency, system prompt leakage, vector and embedding weaknesses, misinformation, unbounded consumption.",
    to: "**OWASP Top 10 for LLM Applications (2026)**: prompt injection, sensitive information disclosure, excessive agency, supply chain, data and model poisoning, unbounded consumption, misinformation, hidden context exposure, vector and embedding weaknesses, improper output handling.",
    ids: ["fc-owasp-llm"],
  },
  {
    section: "module-05",
    from: "Hosted by the Linux Foundation; at its one-year mark",
    to: "Hosted by the Linux Foundation, since August 2026 inside its Agentic AI Foundation alongside MCP; at its one-year mark",
    ids: ["fc-a2a-host"],
    now: "Hosted by the Linux Foundation, since August 2026 inside its Agentic AI Foundation alongside MCP",
  },
  {
    section: "module-07",
    from: "Serving engines: vLLM (PagedAttention, continuous batching), SGLang, TensorRT-LLM, TGI, Ollama/llama.cpp for local; managed: Bedrock, Azure AI Foundry, Vertex AI.",
    to: SERVING_NOW,
    ids: ["fc-tgi", "fc-cloud-platform-names"],
  },
  {
    section: "module-07",
    from: "Output tokens usually cost 3-5x input tokens.",
    to: "Output tokens usually cost about 5x input tokens, and up to about 8x on some models.",
    ids: ["fc-output-price-ratio"],
  },
  {
    section: "module-02",
    from: "control with a thinking budget.",
    to: "control with an effort or thinking-level setting and a cap on output tokens.",
    ids: ["fc-thinking-budget"],
    now: "control with an effort or thinking-level setting and a cap on output tokens",
  },
  {
    section: "module-02",
    from: "Big cost savings (often 40-70%); router itself can misroute",
    to: "Big cost savings (measure them on your own traffic mix); router itself can misroute",
    ids: ["fc-router-savings"],
  },
  {
    section: "module-10",
    from: "Feature stores (Feast, Tecton, Databricks) for classical ML: online/offline consistency.",
    to: "Feature stores (Feast, Databricks Feature Store, which absorbed Tecton in 2025) for classical ML: online/offline consistency.",
    ids: ["fc-tecton"],
  },
  {
    section: "module-10",
    from: "Semantic layer and data catalogue (dbt metrics, Unity Catalog, Purview): business definitions that make text-to-SQL reliable.",
    to: "Semantic layer and data catalogue (dbt Semantic Layer, Unity Catalog, Purview): business definitions that make text-to-SQL reliable.",
    ids: ["fc-dbt-metrics"],
  },
  {
    section: "module-09",
    from: "Guardrails: input filters, output filters, topic restrictions, PII scrubbing, jailbreak classifiers (Llama Guard, NeMo Guardrails, cloud content safety services).",
    to: "Guardrails: input filters, output filters, topic restrictions, PII scrubbing, safety and jailbreak classifiers (Llama Guard for content safety, Prompt Guard for jailbreaks and prompt injection, cloud content safety services), run by a guardrails framework such as NeMo Guardrails.",
    ids: ["fc-guardrail-tools"],
  },
  {
    section: "module-04",
    from: "Vector stores: pgvector, OpenSearch/Elasticsearch, Pinecone, Weaviate, Qdrant, Milvus, Azure AI Search, Vertex AI Vector Search.",
    to: "Vector stores: pgvector, OpenSearch/Elasticsearch, Pinecone, Weaviate, Qdrant, Milvus, Foundry IQ (formerly Azure AI Search), Vector Search on Gemini Enterprise Agent Platform (formerly Vertex AI Vector Search).",
    ids: ["fc-vector-store-names"],
  },
  {
    section: "module-08",
    from: "Tools to name: LangSmith, Langfuse, Arize Phoenix, Braintrust, Weights & Biases Weave, MLflow, Datadog/Grafana LLM observability.",
    to: "Tools to name: LangSmith, Langfuse (now part of ClickHouse), Arize Phoenix (Arize is now part of Dynatrace), Braintrust, W&B Weave (now a CoreWeave product), MLflow, Datadog Agent Observability, Grafana.",
    ids: ["fc-observability-tools"],
  },
  // The cheat sheet repeats three of the statements. Each repeat is a statement of its own in the fact check.
  {
    section: "cheat-sheet",
    from: "Output usually 3-5x input per token",
    to: "Output usually about 5x input per token, up to about 8x",
    ids: ["fc-cheat-output-ratio"],
  },
  {
    section: "cheat-sheet",
    from: "Cloud reference architectures: AWS Bedrock, Azure AI Foundry, Google Vertex AI generative AI architecture guides.",
    to: "Cloud reference architectures: Amazon Bedrock, Microsoft Foundry (formerly Azure AI Foundry) and Google's Gemini Enterprise Agent Platform (formerly Vertex AI) architecture guides.",
    ids: ["fc-cheat-cloud-names"],
  },
  {
    section: "cheat-sheet",
    from: "Gibson Dunn: EU AI Act Omnibus agreement",
    to: "European Commission: AI Omnibus in force (Jul 2026)",
    ids: ["fc-cheat-omnibus-source"],
  },
];

// ---- the three cheat-sheet repeats, as statements of the fact check -------------------------------------
const check = JSON.parse(fs.readFileSync("content/fact-check.json", "utf8"));
const byId = new Map(check.items.map((item) => [item.id, item]));
const like = (id) => {
  const found = byId.get(id);
  if (!found) throw new Error("no statement " + id);
  return found;
};
const pages = JSON.parse(fs.readFileSync("content/source/pages.json", "utf8"));
const squash = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, "");
const pageOf = (quote, from, to) => {
  for (const entry of pages) if (entry.page >= from && entry.page <= to && squash(entry.flow + entry.layout).includes(squash(quote))) return entry.page;
  throw new Error("quote not found on pages " + from + "-" + to + ": " + quote);
};
const repeats = [
  {
    id: "fc-cheat-output-ratio",
    topic: "Cheat sheet: output is 3-5x input",
    handbook: "Output usually 3-5x input per token",
    verdict: "imprecise",
    of: "fc-output-price-ratio",
  },
  {
    id: "fc-cheat-cloud-names",
    topic: "Cheat sheet: the cloud platforms' names",
    handbook: "Cloud reference architectures: AWS Bedrock, Azure AI Foundry, Google Vertex AI generative AI architecture guides.",
    verdict: "outdated",
    of: "fc-cloud-platform-names",
  },
  {
    id: "fc-cheat-omnibus-source",
    topic: "Cheat sheet: the source for the EU AI Act dates",
    handbook: "Gibson Dunn: EU AI Act Omnibus agreement",
    verdict: "outdated",
    of: "fc-eu-ai-act-omnibus",
    now: "The alert this line cites describes a provisional agreement. The Omnibus has since been adopted and is in force, so the source to cite for the dates is the European Commission's own notice of 27 July 2026, or the regulation itself, Regulation (EU) 2026/1744.",
    say: "For the AI Act's revised dates I'd cite the regulation itself, Regulation (EU) 2026/1744, in force since 27 July 2026.",
    sources: [{ title: "AI Omnibus enters into force", publisher: "European Commission", year: "2026", url: "https://digital-strategy.ec.europa.eu/en/news/ai-omnibus-enters-force" }],
  },
];
for (const repeat of repeats) {
  if (byId.has(repeat.id)) continue;
  const base = like(repeat.of);
  const item = {
    id: repeat.id,
    sectionId: "cheat-sheet",
    page: pageOf(repeat.handbook, 32, 34),
    topic: repeat.topic,
    handbook: repeat.handbook,
    verdict: repeat.verdict,
    now: repeat.now ?? base.now,
    say: repeat.say ?? base.say,
    sources: repeat.sources ?? base.sources,
    confidence: base.confidence,
    ...(base.note && !repeat.now ? { note: base.note } : {}),
  };
  check.items.push(item);
  byId.set(item.id, item);
}

// ---- apply ---------------------------------------------------------------------------------------------
const escaped = (text) => JSON.stringify(text).slice(1, -1);
const count = (haystack, needle) => haystack.split(needle).length - 1;
const files = new Map();
for (const edit of edits) {
  const file = `content/handbook/${edit.section}.json`;
  if (!files.has(file)) files.set(file, fs.readFileSync(file, "utf8"));
  let text = files.get(file);
  const from = escaped(edit.from);
  const to = escaped(edit.to);
  if (count(text, to) === 1 && count(text, from) === 0) {
    // Already applied on an earlier run.
  } else if (count(text, from) === 1) {
    text = text.replace(from, () => to);
    files.set(file, text);
  } else {
    throw new Error(`${file}: expected exactly one "${edit.from.slice(0, 60)}...", found ${count(text, from)}`);
  }
  const plain = (edit.now ?? edit.to).replace(/\*\*/g, "");
  for (const id of edit.ids) like(id).corrected = plain;
}
for (const [file, text] of files) {
  JSON.parse(text); // still valid JSON
  fs.writeFileSync(file, text);
}

// Every statement that does not simply hold must now carry its correction.
const open = check.items.filter((item) => item.verdict !== "holds" && !item.corrected);
if (open.length > 0) throw new Error("no correction for: " + open.map((item) => item.id).join(", "));
check.correctedOn = TODAY;
// Keep the file's keys in a steady order: the two dates first.
const { checkedOn, correctedOn, items } = check;
fs.writeFileSync("content/fact-check.json", JSON.stringify({ checkedOn, correctedOn, items }, null, 2) + "\n");
console.log(`${edits.length} passages corrected in ${files.size} section files; ${check.items.filter((item) => item.corrected).length} statements carry a correction.`);
