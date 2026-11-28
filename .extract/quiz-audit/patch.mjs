// Cross-file audit of the quiz bank: rewrites (same id, new content) and additions (appended, ids continue the sequence).
// Reads the pre-audit files from .audit/backup so the script can be re-run safely.
import fs from "node:fs";
import path from "node:path";

const q = (topic, type, difficulty, stem, options, answerIndex, explanation, page, quote) => ({
  topic,
  type,
  difficulty,
  stem,
  options,
  answerIndex,
  explanation,
  source: { page, quote },
});

/** Questions that replace an existing id. */
const rewrites = {
  /* ------------------------------ module-02 ------------------------------ */
  "module-02-q03": q(
    "KV cache",
    "application",
    3,
    "Two requests share a 6,000-token system prompt and differ only in the user's question at the end. The provider bills the shared prefix of the second request at a fraction of the normal input price. What is being reused to make that possible?",
    [
      "The full response that was generated for the first request",
      "The embedding of the prefix, looked up in a vector index",
      "The compressed form of the prefix, which holds fewer tokens",
      "The keys and values already computed for the prefix tokens",
    ],
    3,
    "The KV cache stores the keys and values of past tokens so that they are not recomputed, and reusing them for a repeated prefix is what drives prompt-caching discounts. Replaying a stored response is a response cache, a different layer that only helps when the whole request repeats; here the questions differ.",
    7,
    "Stores keys/values of past tokens so decode doesn't recompute; dominates GPU memory; drives batching limits and prompt-caching discounts.",
  ),
  "module-02-q04": q(
    "TTFT vs throughput",
    "scenario",
    1,
    "Users of a live chat assistant say it feels slow: after sending a message they look at an empty reply for several seconds, and then the whole answer appears at once. Which optimisation target fits this workload?",
    [
      "Highest tokens per second, with larger serving batches",
      "Time to first token, with streaming responses enabled",
      "Throughput and total cost per reply, using a batch API",
      "Lowest cost per conversation, with a smaller model tier",
    ],
    1,
    "For chat, the target is time to first token with streaming, because a person is watching the reply arrive. Throughput and cost with batch APIs are the targets for a batch workload such as an overnight summariser, where nobody waits on each response.",
    7,
    "Chat: TTFT and streaming; batch: throughput and cost, use batch APIs.",
  ),
  "module-02-q13": q(
    "Structured output contract",
    "application",
    2,
    "A platform team wants a strict structured output contract on every LLM call. One call drafts free-form campaign slogans that copywriters read and edit by hand. Why is that call a poor fit for the contract?",
    [
      "Its output is short, and contracts only pay off on long responses",
      "Its output is prose, and contracts can only describe numeric fields",
      "Its output varies, and contracts require a temperature setting of zero",
      "Its output feeds people, not code, and the contract costs creativity",
    ],
    3,
    "A structured output contract is for LLM output that feeds code: it buys reliable parsing at the price of slightly lower creativity. Slogans that people read and edit gain nothing from parsing guarantees, so this call would pay the price without the benefit; nothing restricts contracts to numeric fields or long responses.",
    6,
    "Reliable parsing; slightly lower creativity",
  ),

  /* ------------------------------ module-03 ------------------------------ */
  "module-03-q07": q(
    "Trimming tool outputs",
    "scenario",
    2,
    "An agent's context fills up after about 30 steps. A token breakdown shows that most of the window holds raw tool results: full API payloads of which the agent uses two or three fields. Which change targets the cause?",
    [
      "Trim tool outputs to the needed fields and fetch further detail on demand",
      "Move to a model with a larger window so that the payloads fit for longer",
      "Place the payloads in a stable prefix so that prompt caching absorbs them",
      "Summarise the system prompt so that more room is left for the payloads",
    ],
    0,
    "The window is a budget in which every token costs money and attention, so the direct fix is to trim tool outputs and retrieve detail on demand instead of carrying whole payloads. A larger window only delays the overflow and still pays for text the agent never reads, and caching lowers the price of a repeated prefix without freeing any space.",
    9,
    "Summarise/compact history, offload to external memory, sub-agents with clean contexts, trim tool outputs, retrieve-on-demand.",
  ),

  /* ------------------------------ module-04 ------------------------------ */
  "module-04-q09": q(
    "Choosing chunk size",
    "application",
    2,
    "A team cannot agree whether to index its policy manuals in 300-token or 800-token chunks. Which approach settles the question soundly?",
    [
      "Adopt 512 tokens, the size that works as a standard for any corpus",
      "Use the largest size the context window allows, to keep passages whole",
      "Ask the generation model which chunk size produces the clearer answers",
      "Index both ways and compare retrieval metrics on a golden question set",
    ],
    3,
    "Chunk size depends on document structure and query type, so it is settled by experiments on retrieval metrics such as recall@k, not by a universal number. A single standard size ignores how these manuals are structured and what users ask of them.",
    11,
    "Depends on document structure and query type; run experiments on retrieval metrics; parent-child to decouple retrieval and context size.",
  ),
  "module-04-q11": q(
    "Corrective RAG",
    "scenario",
    2,
    "A RAG assistant draws on a corpus of uneven quality. For some questions retrieval returns nothing relevant, yet the generator still answers confidently from the weak chunks. Which pattern fits, and what does it cost?",
    [
      "Semantic cache: reuse answers to similar questions; stale or wrong matches",
      "GraphRAG: retrieve through entities and relations; expensive indexing",
      "Parent-child retrieval: return the larger parent passage; more storage",
      "Corrective RAG: grade relevance, then retry or fall back; more model calls",
    ],
    3,
    "When retrieval quality varies, corrective RAG (or self-RAG) has the model check the relevance of what was retrieved and retry or fall back instead of answering from weak chunks, at the price of more calls. Parent-child retrieval widens the context around a good match, which does not help when the match itself is irrelevant.",
    11,
    "Model checks relevance, retries or falls back; more calls",
  ),
  "module-04-q13": q(
    "Updates and deletions",
    "scenario",
    3,
    "Policies in the source system are revised and withdrawn every week. The assistant keeps citing superseded versions next to current ones, and withdrawn policies still turn up in answers. Which ingestion design prevents this?",
    [
      "Incremental ingestion that appends new and changed documents on a nightly run",
      "A reranker that scores recently modified chunks higher than the older versions",
      "Stable doc IDs mapped to chunks, with upserts, tombstones and reconciliation",
      "A metadata date filter that limits retrieval to the last twelve months",
    ],
    2,
    "With stable document IDs and a chunk-to-doc mapping, a revised policy replaces its old chunks by upsert, a withdrawn one is tombstoned, and periodic reconciliation catches what the pipeline missed. Appending changed documents leaves the superseded chunks in the index, and ranking recent chunks higher only pushes the old ones down the list.",
    11,
    "Stable doc IDs, chunk-to-doc mapping, CDC, upsert, tombstones, periodic reconciliation; GDPR/DPDP deletion requests.",
  ),

  /* ------------------------------ module-05 ------------------------------ */
  "module-05-q12": q(
    "Idempotent tools",
    "scenario",
    2,
    "An agent calls a \"create payment\" tool, the call times out, and the agent retries. The first call had in fact succeeded, so the supplier is paid twice. Which tool property would have made the retry safe?",
    [
      "Helpful error messages, so that the agent can tell why the call failed",
      "Idempotency, so that repeating a call has the same effect as making it once",
      "Typed schemas, so that malformed arguments are rejected before the call runs",
      "Pagination, so that large result sets come back in smaller pieces",
    ],
    1,
    "Retries are only safe when the tool is idempotent: a repeated \"create payment\" for the same request must not pay again. A clearer error message would tell the agent that the call timed out, but not whether the payment went through, so the retry would still risk a duplicate.",
    14,
    "Fewer steps, verification after each step, checkpoints, retries with idempotency, human gates, deterministic code where possible.",
  ),
  "module-05-q15": q(
    "Agent test environment",
    "scenario",
    2,
    "An agent's regression suite runs every scenario against the live refund and email tools. Runs are slow and flaky, and one test emailed a real customer. Which change fixes the test setup?",
    [
      "Run fewer scenarios so that live tool calls become rarer",
      "Run scenarios in a sandbox with the tool calls mocked",
      "Run the suite at night when the live tools are quiet",
      "Run only unit tests on the code behind each tool",
    ],
    1,
    "Agent tests need tool-call mocks and sandboxed environments, so that scenarios are repeatable and cannot cause real side effects. Falling back to unit tests of each tool removes the side effects, but it also stops testing how the agent behaves across a whole scenario.",
    15,
    "Scenario-based evals with expected outcomes, trajectory evaluation, tool-call mocks, sandboxed environments, regression suites, red-teaming.",
  ),

  /* ------------------------------ module-09 ------------------------------ */
  "module-09-q08": q(
    "PII redaction",
    "scenario",
    2,
    "A health insurer must keep patient identifiers away from a hosted model, so it redacts PII at the AI gateway. Soon afterwards, answers to questions such as \"When is my next follow-up due?\" turn vague. What is the most likely cause?",
    [
      "The redaction removed context that the model needed for the answer",
      "The gateway hop added latency, so answers are cut off before the end",
      "The output filter raised false positives and blocked parts of answers",
      "The scoped tool tokens stopped the model from reading patient records",
    ],
    0,
    "PII redaction at the gateway buys compliance for regulated data, but it may remove useful context: with names and dates masked, the model can no longer tell whose follow-up is meant. An extra gateway hop adds a little latency; it does not shorten or blur the content of an answer.",
    23,
    "Compliance; may remove useful context",
  ),

  /* ----------------------------- case-studies ---------------------------- */
  "case-studies-q05": q(
    "Noisy-neighbour limits",
    "scenario",
    2,
    "In a 500-tenant embeddable chat SaaS, one tenant's marketing campaign triples its traffic, and response times degrade for every other tenant. Which element of the design is meant to contain this?",
    [
      "A namespace-per-tenant vector index for isolation",
      "Noisy-neighbour rate limits applied per tenant",
      "Usage metering that records each tenant's calls",
      "Per-tenant configuration of prompt and model tier",
    ],
    1,
    "Noisy-neighbour rate limits cap what any one tenant can consume, so a spike in one tenant cannot starve the rest. Usage metering only records consumption for billing, and a separate namespace isolates each tenant's data, not its share of capacity.",
    28,
    "tenant-aware gateway → namespace-per-tenant vector index or shared index with tenant filter → per-tenant config (prompt, model tier) → usage metering → noisy-neighbour rate limits",
  ),
  "case-studies-q07": q(
    "Autonomy vs risk",
    "scenario",
    2,
    "A support platform must answer open-ended product questions and also process refunds, under the rule that no unauthorised refund is ever issued. How should autonomy be divided between the two kinds of work?",
    [
      "A deterministic workflow for refunds; an agent for open questions",
      "An agent for refunds; a deterministic workflow for open questions",
      "An agent for both, with the refund policy written into its prompt",
      "A deterministic workflow for both, with one script per question",
    ],
    0,
    "The trade-off is autonomy against risk: refunds are high-risk and rule-bound, so they run as a deterministic workflow, while open questions have no fixed path and suit an agent. Writing the refund policy into an agent's prompt leaves the decision with the model, which a customer message can talk round.",
    28,
    "autonomy vs risk; workflow for refunds (deterministic) vs agent for open questions",
  ),

  "case-studies-q12": q(
    "Batch and distillation",
    "scenario",
    3,
    "A document pipeline went live a month ago. New document types are still added every week, volume doubles each month, and results are needed by the next morning. The large-model bill is already a concern. Which cost plan fits these conditions?",
    [
      "Use the batch API now; distil to a small model once volume is stable",
      "Distil to a small model now; add the batch API once volume is stable",
      "Distil to a small model now, and retrain it weekly as new types arrive",
      "Keep real-time calls for now; revisit cost only when growth has stopped",
    ],
    0,
    "Results are only needed by the next morning, so the batch API's savings are available at once, in exchange for latency the business does not need. Distillation pays off once volume is stable; with document types still changing every week, a distilled model would have to be rebuilt and re-evaluated again and again.",
    29,
    "Key trade-offs: batch API cost savings vs latency; distil to a small model once volume is stable.",
  ),

  /* ------------------------ reference-architecture ----------------------- */
  "reference-architecture-q02": q(
    "AI gateway role",
    "application",
    2,
    "While sketching an enterprise GenAI platform, a candidate has to place model routing, per-team quotas, guardrails and cost tagging so that every product team gets them without building its own. Where do they belong in the reference architecture?",
    [
      "In the orchestration layer, next to the step and cost budgets",
      "In the observability stack, next to the cost and latency traces",
      "In the governance function, next to the model registry",
      "In the AI gateway and policy layer, which every request passes",
    ],
    3,
    "The gateway is the one place where routing, quotas, guardrails and cost tagging live for every team, which is why it is the highlighted layer. Observability records cost and latency after the fact, but it neither enforces quotas nor applies guardrails.",
    26,
    "The gateway is highlighted because it is where routing, quotas, guardrails and cost tagging live for every team",
  ),

  /* --------------------------- patterns-catalog -------------------------- */
  "patterns-catalog-q01": q(
    "Standard protocols",
    "scenario",
    1,
    "Eight agent teams have each hand-written their own connector to the same ticketing system, and a partner's agent can only be reached through a custom webhook. Which design rule should you cite when proposing a clean-up?",
    [
      "Pay for intelligence only where the task needs it",
      "AI systems are distributed systems",
      "Standard protocols over bespoke glue",
      "Use the least autonomy that solves the problem",
    ],
    2,
    "Duplicated hand-written connectors and a custom webhook between agents are bespoke glue; the integration rule points to standard protocols instead, with MCP servers for tools and A2A delegation between agents. Least autonomy is about how much freedom an agent is given, which is not the problem here.",
    30,
    "Standard protocols over bespoke glue",
  ),
  "patterns-catalog-q03": q(
    "Saga pattern",
    "scenario",
    3,
    "A booking agent completes a trip through three tool calls: reserve a flight, reserve a hotel, charge the card. When the charge fails, the two reservations are left dangling. Which classic pattern fits, and which design rule does it sit under?",
    [
      "Saga for multi-step actions; AI systems are distributed systems",
      "Strangler fig for gradual migration; AI systems are distributed systems",
      "Saga for multi-step actions; the model is not a security boundary",
      "Circuit breaker for failing calls; standard protocols over bespoke glue",
    ],
    0,
    "A sequence of tool calls that must complete together or be undone is a multi-step action, which is what the saga pattern is for, and classic patterns like it sit under the rule that AI systems are distributed systems. A circuit breaker stops further calls to a failing dependency, but it does nothing about the reservations already made.",
    30,
    "saga for multi-step actions",
  ),
  "patterns-catalog-q04": q(
    "Traceable answers",
    "scenario",
    1,
    "A customer disputes an answer from a RAG assistant, and an auditor asks which document it came from. The team cannot say, because chunks carry no link back to their source documents. Which design rule has the team ignored?",
    [
      "Fix retrieval before blaming the model",
      "Every answer traceable to a source",
      "No eval, no release",
      "Measure cost and latency per request, always",
    ],
    1,
    "The data rule is that every answer is traceable to a source, which is what lineage from source document to chunk to answer provides. The retrieval rule concerns answer quality; here the answer may even be right, but nobody can show where it came from.",
    30,
    "Every answer traceable to a source",
  ),
  "patterns-catalog-q07": q(
    "Agent safety patterns",
    "application",
    2,
    "An interviewer asks how you would keep an agent in check when it runs generated code and can issue payments. Which set of patterns answers that question?",
    [
      "Workflow, router, orchestrator-workers, plan-and-execute and sub-agents",
      "Human approval gate, least-privilege tools, sandbox and kill switch",
      "Eval gate in CI, LLM-as-judge, shadow deploy and end-to-end tracing",
      "MCP servers, tool gateway, A2A delegation and an async job queue",
    ],
    1,
    "Running code and moving money are safety questions, and the agent-safety patterns answer them: a sandbox for the code, a human approval gate for the payments, with least-privilege tools and a kill switch around both. The agent-control patterns decide how the work is orchestrated, not what the agent is prevented from doing.",
    29,
    "Human approval gate, least-privilege tools, sandbox, budgets and kill switch, dual-LLM quarantine",
  ),

  /* ------------------------------ cheat-sheet ---------------------------- */
  "cheat-sheet-q03": q(
    "Token estimate",
    "application",
    2,
    "A prompt template contains about 3,000 English words. Using the usual rule of thumb, roughly how many tokens will it consume?",
    ["About 750 tokens", "About 2,250 tokens", "About 4,000 tokens", "About 12,000 tokens"],
    2,
    "One token is roughly 0.75 English words, so 3,000 words come to about 3,000 / 0.75 = 4,000 tokens. Multiplying by 0.75 instead of dividing gives 2,250, which understates the count; the 4 in the rule is characters per token, not tokens per word.",
    33,
    "~4 English characters, ~0.75 words; Indic scripts cost more",
  ),
  "cheat-sheet-q04": q(
    "Chunk size start",
    "recall",
    1,
    "A team is about to build its first RAG index and wants a sensible chunking configuration to start from, before it runs any experiments. Which starting point matches the usual rule of thumb?",
    [
      "50-100 tokens with no overlap",
      "300-800 tokens with 10-20% overlap",
      "300-800 tokens with 50-60% overlap",
      "2,000-4,000 tokens with 10-20% overlap",
    ],
    1,
    "The rule of thumb is to start at 300-800 tokens per chunk with 10-20% overlap and tune from there. The other figures each keep one half of the rule and distort the other: far heavier overlap, or chunks several times larger than the starting range.",
    33,
    "300-800 tokens, 10-20% overlap",
  ),
};

/** Questions appended to a file; ids continue the file's sequence. */
const additions = {
  "module-01": [
    q(
      "Human-in-the-loop labelling",
      "scenario",
      2,
      "A new document-triage classifier goes live with no labelled history. It is confident on common document types and unsure on rare ones. Which pattern handles the unsure cases while improving the model over time, and what does it cost?",
      [
        "Champion / challenger; a traffic split and metrics to compare",
        "LLM as feature extractor; added latency and cost on every row",
        "Human-in-the-loop labelling; the cost of the human reviewers",
        "Embedding + classifier; a labelled set before it can be trained",
      ],
      2,
      "Human-in-the-loop labelling fits a cold start and low-confidence cases: people decide the uncertain items and their decisions become training data, at a human cost. Champion / challenger compares a new model with an existing one, and no existing model is in place here.",
      4,
      "Builds training data; human cost",
    ),
    q(
      "Overfitting",
      "scenario",
      1,
      "A churn model scores 99% on its training data but only 71% on the validation set. Which diagnosis and remedy fit?",
      [
        "Overfitting; add regularisation or stop training earlier",
        "Underfitting; add model capacity and train for more epochs",
        "Data leakage; replace the random split with a temporal one",
        "Class imbalance; report PR-AUC in place of plain accuracy",
      ],
      0,
      "A model that is far better on its training data than on held-out data has overfitted, and regularisation (L1/L2, dropout, early stopping) is the remedy. Leakage would inflate the validation score too, so it cannot explain a validation score that sits far below the training score.",
      3,
      "Bias-variance trade-off, overfitting, regularisation (L1/L2, dropout, early stopping).",
    ),
    q(
      "Moderation threshold",
      "application",
      2,
      "A team is setting the blocking threshold of a content moderation filter for a discussion forum. Which consideration should decide whether the filter leans toward recall or toward precision?",
      [
        "The share of posts that violate policy against the share that are harmless",
        "The harm of a missed violation against the friction of wrongly blocked posts",
        "The accuracy on a balanced test set against the accuracy on last month's posts",
        "The cost of the model per post against the cost of the human reviewers",
      ],
      1,
      "For moderation there is no fixed answer: the threshold depends on the harm of false negatives (violations that get through) weighed against the user friction of false positives. The base rate of violations affects how the metrics should be read, but it does not say which kind of error is worse.",
      5,
      "moderation depends on harm of false negatives vs user friction.",
    ),
  ],

  "module-02": [
    q(
      "Reasoning model fit",
      "application",
      1,
      "A team can switch on a reasoning (thinking) model for any one of four workloads. Which workload justifies the extra latency and cost?",
      [
        "Extracting invoice numbers and dates from scanned receipts",
        "Answering greetings and FAQs in a latency-critical chat widget",
        "Planning a multi-step refactoring across several services",
        "Sorting short support tickets into five fixed categories",
      ],
      2,
      "Reasoning models spend extra test-time compute, which pays off on multi-step logic, planning, code and math. Simple extraction and latency-critical chat are the named cases where a reasoning model is slower and pricier without a matching gain.",
      7,
      "Multi-step logic, planning, code, math; not for simple extraction or latency-critical chat.",
    ),
    q(
      "Effective context",
      "scenario",
      2,
      "A contract-review tool sends whole 300-page agreements to a long-context model. Reviewers find that clauses near the start and the end are picked up, while clauses deep inside the document are often missed. What does this show, and what should the team do?",
      [
        "Effective context is shorter than the window; test recall at real document lengths",
        "The window is too small for the agreements; move to a model with a larger limit",
        "Temperature is too high for long inputs; set it to zero so every clause is read",
        "Tokenisation is splitting the clauses apart; switch to a model with a larger vocabulary",
      ],
      0,
      "A large context window is not the same as effective context: long-context models still lose recall in the middle, so retrieval has to be tested at the lengths actually used. The agreements already fit in the window, so a larger limit leaves the mid-document loss in place.",
      6,
      "long-context models still lose recall in the middle (\"lost in the middle\"); test retrieval at your real lengths.",
    ),
    q(
      "Training stages",
      "application",
      1,
      "A model that has only been pre-trained completes text fluently, but when it is given an instruction it tends to continue the text instead of carrying the instruction out. Which training stage addresses this?",
      ["Continued pre-training", "Supervised fine-tuning", "Preference tuning", "Distillation"],
      1,
      "Pre-training teaches next-token prediction; supervised fine-tuning is the stage that teaches instruction following, and preference tuning (RLHF, DPO) comes after it to shape which responses are preferred. More pre-training gives more of the same completion behaviour.",
      5,
      "Training stages: pre-training (next-token prediction) → supervised fine-tuning (instruction following) → preference tuning (RLHF, DPO, constitutional methods).",
    ),
  ],

  "module-04": [
    q(
      "Vector index trade-offs",
      "scenario",
      3,
      "An HNSW vector index answers queries quickly, but at 400 million vectors it no longer fits in the memory budget. Which change targets that constraint directly?",
      [
        "Add a cross-encoder reranker and keep only the top few results",
        "Compress the vectors with PQ / quantisation and re-check recall",
        "Fuse BM25 with the dense results through Reciprocal Rank Fusion",
        "Switch to a higher-dimension embedding model and re-embed the corpus",
      ],
      1,
      "HNSW is fast but memory-heavy, while PQ / quantisation stores compressed vectors, so it is the change that attacks memory; because index choice trades recall against latency and memory, recall has to be measured again afterwards. A reranker improves the order of the results but leaves the index footprint unchanged.",
      10,
      "Vector indexes: HNSW (fast, memory-heavy), IVF (partitioned), PQ/quantisation (compressed); recall vs latency vs memory.",
    ),
    q(
      "Query decomposition",
      "scenario",
      2,
      "Users ask questions such as \"Which suppliers named in the 2023 audit report also appear in this year's recall notices?\" A single vector search keeps returning passages about only one half of the question. Which query transformation fits?",
      [
        "HyDE, embedding a hypothetical answer in place of the question",
        "Multi-query, retrieving with several paraphrases of the question",
        "Decomposition into sub-questions that are retrieved separately",
        "Rewriting, condensing the question into one keyword-style query",
      ],
      2,
      "The question needs two separate lookups whose results are then combined, which makes it multi-hop, and decomposition is the transformation meant for multi-hop questions. Paraphrasing the whole question several times still searches for both halves at once, so each search keeps favouring one of them.",
      10,
      "Query transformation: rewriting, multi-query, HyDE (hypothetical answer embedding), decomposition for multi-hop questions.",
    ),
  ],

  "module-05": [
    q(
      "Blackboard pattern",
      "scenario",
      2,
      "Five specialist agents each add sections to one design document, reading what the others have written so far. The team wants them loosely coupled, with no agent directing another. Which pattern fits, and what must the design handle?",
      [
        "Orchestrator-workers; a single point of failure in the orchestrator",
        "Prompt chaining workflow; a fixed order with no room for flexibility",
        "Sub-agents with clean context; summaries that lose some of the detail",
        "Blackboard / shared state; conflicting writes and race conditions",
      ],
      3,
      "A blackboard suits many agents contributing to one artefact: they stay loosely coupled through the shared state, and the price is conflicts and race conditions when they write at the same time. Orchestrator-workers would also coordinate the work, but through a central agent that directs the others, which is the coupling the team wants to avoid.",
      14,
      "Loose coupling; conflicts and race conditions",
    ),
    q(
      "Parallelisation by voting",
      "application",
      2,
      "A security-review assistant gives a different verdict on some pull requests each time it runs. The team now runs the same review five times in parallel and acts on the majority verdict. Which pattern is this, and what does it cost?",
      [
        "Parallelisation by voting; more robust results for more cost",
        "Parallelisation by sectioning; faster results for more cost",
        "Evaluator-optimizer; higher quality for loops that cost money",
        "Orchestrator-workers; flexibility for a single point of failure",
      ],
      0,
      "Running the same task several times and taking the majority is the voting form of parallelisation, used when consensus is needed: results are more robust, and the extra runs cost more. Sectioning is the other form, which splits a task into independent subtasks for speed; nothing is being split here.",
      13,
      "Faster or more robust; more cost",
    ),
    q(
      "Hierarchical multi-agent",
      "scenario",
      3,
      "A single agent with eight tools handles short IT-helpdesk requests reliably. An engineer proposes replacing it with a supervisor and twelve specialist agents so that the system can \"scale\". What is the strongest objection?",
      [
        "Specialist agents need fine-tuned models, which turns this into a training project",
        "A supervisor is a single point of failure, which only a peer-to-peer swarm avoids",
        "Small tasks gain little, while coordination overhead and error compounding grow",
        "Agents in a hierarchy cannot share tools, which forces twelve separate integrations",
      ],
      2,
      "A hierarchical multi-agent design is meant for large tasks with specialist domains; its price is coordination overhead and error compounding across agents, which short single-domain requests do not repay. A supervisor is indeed a single point of failure, but that is a risk to manage inside the hierarchy, not a reason to prefer a swarm.",
      13,
      "Scales to complex work; coordination overhead, error compounding",
    ),
  ],

  "module-06": [
    q(
      "Training set size",
      "application",
      2,
      "Before approving a LoRA fine-tune for a narrow classification task, a sponsor asks how many labelled examples to budget for. Which planning answer is soundest?",
      [
        "Often 20-50 examples; LoRA trains only a few small matrices",
        "Often 100,000 or more; smaller sets cause catastrophic forgetting",
        "Often 500-5,000 quality examples; confirm with a learning curve",
        "Often 500-5,000 examples; label quality can be fixed after training",
      ],
      2,
      "The need depends on the task, but supervised fine-tuning with LoRA often works with 500-5,000 quality examples, and a learning curve shows whether more data is still helping. The same number of poorly labelled examples is not equivalent, because data quality beats quantity.",
      16,
      "Depends on task; often 500-5,000 quality examples for SFT with LoRA; measure learning curve.",
    ),
    q(
      "QLoRA",
      "application",
      2,
      "A team wants to train a LoRA adapter on a large open-weight model, but the base model at full precision does not fit on the one GPU it has. Which technique is designed for this situation?",
      [
        "QLoRA: train the adapter on a 4-bit quantised copy of the base",
        "Distillation: train a small student on the large model's outputs",
        "RLHF: train a reward model first, then optimise the base with PPO",
        "Continued pre-training: update all base weights on domain text",
      ],
      0,
      "QLoRA is LoRA on a 4-bit quantised base, so the frozen base takes far less memory while the small adapter is trained. Distillation would produce a different, smaller model instead of an adapter on the large one, and continued pre-training updates every base weight, which needs more memory, not less.",
      15,
      "QLoRA (LoRA on 4-bit quantised base)",
    ),
  ],

  "module-07": [
    q(
      "Streaming trade-off",
      "scenario",
      2,
      "A chat assistant checks each complete answer with an output guardrail before showing it. The team now enables streaming, so that text appears as it is generated. Which trade-off must the design address?",
      [
        "Cost per answer rises, since streamed output tokens are billed at a higher rate",
        "Validation gets harder, since text is shown before the answer is complete",
        "Total generation time rises, since streaming slows the decode step down",
        "Caching stops working, since a streamed response can no longer be stored",
      ],
      1,
      "Streaming gives better perceived latency in user-facing chat, but validation becomes harder because users see tokens before the complete answer can be checked. Streaming changes when text is displayed, not the price per token.",
      18,
      "Better perceived latency; harder validation",
    ),
    q(
      "Async processing",
      "scenario",
      2,
      "A research agent takes 5-20 minutes per run. Each request is handled inside one synchronous HTTP call, so runs die on gateway timeouts and traffic spikes overload the workers. Which pattern fits, and what does the product give up?",
      [
        "Streaming responses; harder validation of what users see",
        "Multi-provider failover; behaviour differences between models",
        "Speculative decoding; a draft model to deploy and maintain",
        "Async / queue-based processing; no instant answer for users",
      ],
      3,
      "Long tasks and agent runs suit async, queue-based processing: jobs survive timeouts and the queue absorbs spikes, which makes the system resilient and scalable, at the price of no instant answer. Streaming improves perceived latency for a reply that is already arriving; it does not keep a 20-minute run alive inside one request.",
      18,
      "Resilient, scalable; no instant answer",
    ),
    q(
      "Speculative decoding",
      "application",
      2,
      "A team self-hosts a large model for a latency-sensitive assistant whose questions rarely repeat. Traces show that most of each response time is spent in decode. Which technique targets this, and what does it need?",
      [
        "Speculative decoding, which needs a small draft model",
        "Multi-LoRA serving, which needs adapter management",
        "A batch API, which needs jobs that can wait for hours",
        "Semantic caching, which needs handling of stale hits",
      ],
      0,
      "Speculative decoding is the pattern for self-hosted, latency-sensitive serving: it makes decode faster, and its price is a draft model to run and maintain. A semantic cache also cuts latency, but only for repeated questions, which this traffic lacks.",
      18,
      "Faster decode; needs a draft model",
    ),
  ],

  "module-08": [
    q(
      "Eval gate upkeep",
      "scenario",
      2,
      "A team's CI/CD eval gate has blocked regressions for a year. Lately it fails sound changes, because many golden cases describe features that have since been redesigned. What does this show about the pattern?",
      [
        "The gate has outlived its use: mature products should rely on online metrics alone",
        "The gate is too strict: the pass threshold should drop until good changes get through",
        "The gate has an upkeep cost: the eval set must be maintained as the product changes",
        "The gate is misplaced: evals belong after release, where real traffic can judge",
      ],
      2,
      "An eval gate in CI/CD prevents regressions on any prompt, model or retrieval change, and its stated price is eval maintenance: the cases have to be updated as the product changes. Lowering the threshold lets real regressions through together with the false failures.",
      20,
      "Prevents regressions; eval maintenance cost",
    ),
    q(
      "Sampling + human review",
      "scenario",
      2,
      "An insurer uses an LLM to draft claim-denial letters. Structural checks and an LLM judge already score every letter, but compliance wants assurance beyond automated scores for these high-stakes outputs. Which pattern fits, and what does it cost?",
      [
        "Shadow deployment; double inference cost while two models run",
        "Pairwise A/B judging; a result that is only relative",
        "End-to-end tracing; storage and PII handling for the traces",
        "Sampling + human review; the cost of the reviewers' time",
      ],
      3,
      "For regulated or high-stakes outputs, sampling plus human review adds quality assurance that automated metrics cannot give, at the price of reviewer cost. Shadow deployment tests a model swap on real traffic; it adds no human judgement of the letters.",
      20,
      "Quality assurance; reviewer cost",
    ),
    q(
      "Online signals",
      "application",
      1,
      "Only 2% of the users of a drafting assistant ever click thumbs up or down, so the team says it has no usable quality signal from production. Which signals could it be reading instead?",
      [
        "Faithfulness and context recall measured on the offline golden set",
        "Edits, copy rate, retries and abandonment in the product logs",
        "Token counts, prefill time and tokens per second for each call",
        "Benchmark rank and release notes for the model now in use",
      ],
      1,
      "Online signals go well beyond explicit ratings: edits, copy rate, retries, abandonment, escalation to a human and resolution rate all show how users actually treat the output. Golden-set scores are useful, but they are offline metrics and say nothing about live traffic.",
      19,
      "Online signals: thumbs up/down, edits, copy rate, retries, abandonment, escalation to human, resolution rate.",
    ),
  ],

  "module-09": [
    q(
      "Least-privilege tools",
      "scenario",
      2,
      "A calendar assistant only needs to read events, but its tool token also allows sending mail and deleting files across the workspace. An instruction hidden in a meeting invite makes it delete a shared folder. Which pattern would have limited the damage, and what does it cost?",
      [
        "Red-team programme; ongoing investment in adversarial testing",
        "PII redaction at the gateway; some useful context is removed",
        "Least-privilege tools; more configuration to set up and maintain",
        "A jailbreak classifier on user input; added latency and false positives",
      ],
      2,
      "Least-privilege tools limit the blast radius: a read-only token cannot delete anything, however the agent is manipulated, at the price of more configuration. A classifier on user input would not have seen the instruction, which arrived inside a meeting invite.",
      23,
      "Limits blast radius; more config",
    ),
    q(
      "Red-team programme",
      "scenario",
      1,
      "A team ran one red-team exercise two weeks before launching its agent, fixed the findings and closed the item. Since then it has added tools, changed prompts and moved to a new model version. What does the red-team pattern call for?",
      [
        "Red-teaming once per product, since findings that are fixed stay fixed",
        "Red-teaming only after an incident, since tests cannot predict attacks",
        "Red-teaming by the model vendor alone, since it knows the weak points",
        "Red-teaming before launch and continuously, as an ongoing investment",
      ],
      3,
      "A red-team programme runs before launch and continuously, because new tools, prompts and model versions open new attack paths; it finds real issues and needs ongoing investment. Treating it as a one-off assumes that the system stops changing after launch.",
      23,
      "Finds real issues; needs ongoing investment",
    ),
    q(
      "DPDP Act scope",
      "application",
      2,
      "An assistant for customers in India keeps chat prompts in its logs and embeds support tickets into a vector store. Which statement about India's Digital Personal Data Protection (DPDP) Act holds for this system?",
      [
        "Its duties cover Indian users' data in prompts, logs and vector stores alike",
        "Its duties cover the source database only, as embeddings are not personal data",
        "Its duties begin only once a model vendor trains on the stored conversations",
        "Its duties cover high-risk systems only, following the EU AI Act's risk tiers",
      ],
      0,
      "The DPDP Act's duties (consent, purpose limitation, data principal rights, breach notification) are relevant to any Indian user data in prompts, logs or vector stores, not only to the source database. Risk tiers belong to the EU AI Act, which is a separate regime.",
      22,
      "Relevant for any Indian user data in prompts, logs or vector stores.",
    ),
  ],

  "module-10": [
    q(
      "Medallion corpus",
      "scenario",
      2,
      "A RAG corpus is fed by a dozen raw sources: wiki exports, scanned PDFs, ticket dumps and shared drives. Each time the team improves its parsing or cleaning logic, it has to pull everything from the source systems again. Which pattern fits, and what does it cost?",
      [
        "CDC-driven index refresh; more complexity in the pipeline",
        "Medallion layers for the corpus; more storage and pipeline cost",
        "Data mesh with AI-ready data products; governance coordination",
        "Dual-index (blue/green) re-embedding; double storage for a while",
      ],
      1,
      "A medallion (bronze/silver/gold) layout suits a corpus fed by many raw sources: the data ends up clean and stays reprocessable when the logic improves, at the price of storage and pipeline cost. CDC keeps an index fresh as sources change, but it does not make what was already ingested reprocessable.",
      24,
      "Clean, reprocessable; storage and pipeline cost",
    ),
    q(
      "Event-driven pipelines",
      "scenario",
      2,
      "Claims documents must be classified and summarised within a minute of upload, so the team replaces its hourly batch job with a pipeline that processes each upload as an event. Which new concern must the design handle?",
      [
        "Ordering of events and retries of failed ones",
        "Double storage while two indexes run side by side",
        "Governance coordination between domain teams",
        "A semantic layer that has to exist beforehand",
      ],
      0,
      "Event-driven pipelines process documents as they arrive and give near real-time results, but events can arrive out of order or fail, so ordering and retries have to be handled. Double storage is the price of a dual-index migration, which is not what is changing here.",
      25,
      "Near real-time; ordering and retries to handle",
    ),
    q(
      "Data mesh",
      "scenario",
      2,
      "In a large group, the central AI team has become a bottleneck: it cleans and documents every dataset itself, and domain teams wait months for their data to reach the assistants. Which pattern addresses this, and what does it demand?",
      [
        "Medallion layers for the corpus; more storage and pipeline cost",
        "A feature store for every team; online and offline consistency",
        "Data mesh with AI-ready data products; governance coordination",
        "Event-driven AI pipelines; handling of ordering and retries",
      ],
      2,
      "A data mesh suits a large organisation with domain-owned data: each domain publishes AI-ready data products, which scales ownership, and the cost is coordinating governance across the domains. A medallion layout improves how a corpus is refined; it leaves the central team as the bottleneck.",
      25,
      "Scales ownership; governance coordination",
    ),
  ],
};

const root = path.resolve(import.meta.dirname, "..");
const backupDir = path.join(root, ".audit", "backup");
const quizDir = path.join(root, "content", "quiz");
const used = new Set();

for (const file of fs.readdirSync(backupDir).filter((f) => f.endsWith(".json"))) {
  const section = file.replace(/\.json$/, "");
  const quiz = JSON.parse(fs.readFileSync(path.join(backupDir, file), "utf8"));
  quiz.questions = quiz.questions.map((old) => {
    const next = rewrites[old.id];
    if (!next) return old;
    used.add(old.id);
    return { id: old.id, sectionId: old.sectionId, ...next };
  });
  for (const extra of additions[section] ?? []) {
    const id = `${section}-q${String(quiz.questions.length + 1).padStart(2, "0")}`;
    quiz.questions.push({ id, sectionId: section, ...extra });
  }
  fs.writeFileSync(path.join(quizDir, file), JSON.stringify(quiz, null, 2) + "\n");
}
const unused = Object.keys(rewrites).filter((id) => !used.has(id));
if (unused.length) throw new Error(`rewrite ids not found: ${unused.join(", ")}`);
console.log(`rewrote ${used.size} questions; added ${Object.values(additions).reduce((n, a) => n + a.length, 0)}`);
