# AI Architect Interview Handbook

The handbook as Markdown: 16 sections in handbook order, then the 12-week preparation path as a table. The page numbers are those of the PDF.

## Contents

- How to use this handbook (pages 1–3)
- Module 1 — ML and deep learning foundations (pages 3–5)
- Module 2 — LLM fundamentals and model selection (pages 5–7)
- Module 3 — Prompt and context engineering (pages 7–9)
- Module 4 — RAG architecture (pages 9–12)
- Module 5 — Agentic and multi-agent systems, MCP and A2A (pages 12–15)
- Module 6 — Fine-tuning and model customization (pages 15–16)
- Module 7 — LLMOps, serving, cost and latency (pages 17–19)
- Module 8 — Evaluation and observability (pages 19–21)
- Module 9 — Security, safety, governance and regulation (pages 21–24)
- Module 10 — Data architecture for AI (pages 24–25)
- Reference architecture: enterprise GenAI platform (pages 25–26)
- System design case studies (pages 27–29)
- Design patterns catalog (pages 29–30)
- Behavioral and leadership round (pages 31–32)
- Final-week cheat sheet and resources (pages 32–34)
- Appendix: the 12-week preparation path as a table

## How to use this handbook

*Handbook pages 1–3*

An AI Architect is hired to make sound, defensible decisions about AI systems in production: which model, which pattern, what it costs, how it fails, and how it is governed. Interviewers rarely test whether you can train a model; they test whether you can design, justify and de-risk a system end to end.

### What you are judged on

| Dimension | What a strong answer shows | Weight (typical) |
| --- | --- | --- |
| System design | Clear requirements, layered architecture, named trade-offs, failure modes | High |
| GenAI depth | RAG, agents, evaluation, serving economics, not just API calls | High |
| Judgment | When NOT to use an LLM, build vs buy, fine-tune vs prompt vs RAG | High |
| Production / LLMOps | Latency, cost per request, observability, rollout, rollback | Medium-High |
| Security & governance | Prompt injection, data leakage, access control, regulation | Medium |
| Leadership | Influencing stakeholders, aligning teams, decision records | Medium |
| ML fundamentals | Enough to talk to data scientists and spot bad evaluation | Medium |

### Typical interview loop (4-6 rounds)

1. Recruiter / hiring-manager screen: your story, why this role, scope you have owned.
2. AI fundamentals deep-dive: LLM internals, RAG, agents, evaluation. Often rapid-fire.
3. System design (1-2 rounds): "Design an enterprise knowledge assistant" or "Design a multi-agent workflow for X". 45-60 minutes on a whiteboard.
4. Architecture review / case study: critique an existing design or a past project of yours.
5. Coding or hands-on (sometimes): build a small RAG pipeline, write a tool-calling loop, or review code.
6. Behavioral / leadership: conflict, influence, failure, ambiguous requirements.

**How to position yourself.** Lead with the Agentic SDLC platform at Circana (natural-language-to-PR, 17-pillar / 19-agent architecture) as your flagship architecture story. Use WebMind (multi-tenant embeddable RAG chat), CrackDrive and the multi-conversational form agent as supporting evidence of breadth. Your 14+ years of full-stack work and SAFe Architect certification are the differentiator: you can talk about AI systems as real software with users, teams and release trains, which many ML-only candidates cannot.

**How to study each module.** Read the key concepts, learn the patterns by name with one trade-off each, then answer every interview question out loud in under 2 minutes. Each question has an answer pointer in italics: the points a strong answer must hit.

### 12-week preparation path

Plan for 8-10 hours a week: about 60% reading and building, 40% answering questions out loud. The system design phase is highlighted because it carries the most weight in AI Architect loops.

**Figure: Twelve weeks: foundations and builds first, timed system design last.** A vertical timeline of six phases, read from top to bottom, under the heading "Twelve weeks: foundations and builds first, timed system design last". A single vertical grey line runs down the left side through six dots, one dot per phase. The line has no arrowheads; the order is given by position, top to bottom. To the left of each dot is a bold week label. To the right of each dot is a rounded box holding three lines of text: a bold title, a line of topics, and a grey line that begins with "Milestone:" or "Build:". Phase 1, labelled "Weeks 1-2": the box reads "Foundations: Modules 1-2", then "ML basics, transformers, tokens, KV cache, sampling, reasoning models, model selection", then "Milestone: explain a transformer and choose a model with a cost estimate". Phase 2, labelled "Weeks 3-4": the box reads "Retrieval and context: Modules 3-4", then "Context engineering, chunking, embeddings, hybrid search, reranking, RAG evals", then "Build: hybrid RAG + reranker on your own docs, scored on a 50-question golden set". Phase 3, labelled "Weeks 5-7": the box reads "Agents and customisation: Modules 5-6", then "Agent patterns, tool design, memory, multi-agent, MCP, A2A, LoRA, distillation", then "Build: an MCP server plus an agent with budgets and a human approval gate". Phase 4, labelled "Weeks 8-9": the box reads "Production: Modules 7-10", then "Serving, gateway, caching, cost math, evals, tracing, security, regulation, data", then "Build: tracing and an eval gate on your RAG; threat-model your agent against OWASP". Phase 5, labelled "Weeks 10-11": the box reads "System design practice: 5 case studies + patterns catalog", then "Two timed 45-minute designs a week with the 8-step framework, out loud", then "Milestone: name a pattern, its use and one trade-off for every row of the catalog". Phase 6, labelled "Week 12": the box reads "Mock interviews and polish", then "Three full mock loops, six STAR stories with numbers, re-read the cheat sheet", then "Milestone: 30-second narrative and Agentic SDLC deep-dive rehearsed until smooth". Phase 5 (Weeks 10-11, system design practice) is the only highlighted phase: its box has a blue border and a light blue fill and its dot is blue. The other five boxes are white with grey borders, and their dots are grey.

*12-week preparation path · 6 phases*

Every build in weeks 3-9 doubles as a fresh interview story. If your interview is sooner, compress weeks 1-2 into a weekend (you know most of it) and protect weeks 10-12.

## Module 1 — ML and deep learning foundations

*Handbook pages 3–5*

You need enough fundamentals to choose between classical ML and an LLM, read an evaluation report critically, and talk credibly with data scientists. Depth expected: concepts and trade-offs, not derivations.

### Key concepts

- Supervised, unsupervised, self-supervised and reinforcement learning; where each shows up in a GenAI stack (pre-training is self-supervised, RLHF is RL).
- Bias-variance trade-off, overfitting, regularisation (L1/L2, dropout, early stopping).
- Train / validation / test splits, cross-validation, data leakage, temporal splits for time-series.
- Metrics: precision, recall, F1, ROC-AUC, PR-AUC (use PR-AUC for imbalanced data), MAE/RMSE, calibration.
- Neural network basics: embeddings, backpropagation, gradient descent, Adam, learning-rate schedules, batch size.
- Architectures: CNNs (vision), RNN/LSTM (legacy sequence), Transformers (the default for language, and increasingly for vision and speech), encoder vs decoder vs encoder-decoder.
- Embeddings and similarity: cosine vs dot product vs Euclidean; why normalised vectors make cosine and dot product equivalent.
- Classical ML still wins for tabular data: gradient-boosted trees (XGBoost, LightGBM) beat LLMs on cost, latency and explainability for forecasting, churn, fraud.

### Design patterns

| Pattern | Use when | Trade-off |
| --- | --- | --- |
| Classical ML first | Structured/tabular prediction with labelled data | Cheap and explainable, but needs feature engineering |
| LLM as feature extractor | Unstructured text feeding a tabular model | Adds signal; adds latency and cost per row |
| Embedding + classifier | High-volume text classification | Fast and cheap at inference; needs labelled set |
| LLM zero/few-shot classifier | Low volume, changing labels, no training data | Fast to ship; costly at scale, less consistent |
| Champion / challenger | Replacing an existing model | Safe rollout; needs traffic split and metrics |
| Human-in-the-loop labelling | Cold start, low-confidence cases | Builds training data; human cost |

### Interview questions

1. When would you NOT use an LLM? *Tabular prediction, strict latency (<50 ms), deterministic rules, regulated decisions needing explainability, very high volume where cost per call dominates. Give a concrete example.*
2. Explain precision vs recall to a business stakeholder, and which matters for a fraud detector vs a content moderation filter. *Fraud: recall (missed fraud is costly) balanced against reviewer load; moderation depends on harm of false negatives vs user friction.*
3. Your model has 98% accuracy but the business says it is useless. Why? *Class imbalance; accuracy hides poor minority-class recall. Use PR-AUC, confusion matrix, cost-weighted metrics.*
4. What is data leakage and how have you seen it happen? *Future info or target proxies in training features; random splits on time-series; duplicate records across splits.*
5. Encoder vs decoder vs encoder-decoder models: when do you use each? *Encoders (BERT) for embeddings and classification; decoders (GPT-style) for generation; encoder-decoder (T5) for translation/summarisation.*
6. Cosine similarity vs dot product for embeddings? *Equivalent on normalised vectors; dot product is faster; check what the embedding model was trained with.*
7. How do you detect and handle model drift? *Monitor input distribution (PSI, KL divergence), prediction distribution and outcome metrics; retrain triggers; shadow evaluation.*
8. How would you explain a model's decision to a regulator? *Global vs local explanations (SHAP, feature importance), model cards, decision logs, simpler surrogate models.*

## Module 2 — LLM fundamentals and model selection

*Handbook pages 5–7*

This is the round where interviewers check you understand what is happening under the API. You should be able to explain a transformer in 2 minutes and pick a model for a use case with numbers.

### Key concepts

- Tokenisation (BPE and similar subword algorithms, via libraries such as SentencePiece): cost and context limits are in tokens; non-English text such as Hindi or Bengali costs noticeably more tokens than English, so measure it on the target model.
- Transformer: self-attention (Q, K, V), multi-head attention, positional encoding (RoPE), feed-forward layers, residuals, layer norm. Attention cost grows quadratically with sequence length.
- Training stages: pre-training (next-token prediction) → supervised fine-tuning (instruction following) → preference tuning (RLHF, DPO, constitutional methods).
- Inference: prefill (process prompt, compute-bound) vs decode (one token at a time, memory-bandwidth-bound); KV cache; time to first token (TTFT) vs tokens per second.
- Sampling: temperature, top-p, top-k; temperature 0 is not fully deterministic across hardware/batches.
- Context window vs effective context: long-context models still lose recall in the middle ("lost in the middle"); test retrieval at your real lengths.
- Reasoning / thinking models: spend extra test-time compute; better on multi-step problems, slower and pricier; control with an effort or thinking-level setting and a cap on output tokens.
- Structured output: JSON mode, schema-constrained decoding, function/tool calling.
- Mixture-of-Experts (MoE): many parameters, few active per token; cheaper inference per quality point.
- Multimodal: vision, audio, document understanding; OCR-free PDF parsing.
- Hallucination: causes (training gaps, decoding, missing grounding) and mitigations (RAG, citations, verification, abstain option).

**Model selection framework** — score candidates on: task quality on YOUR eval set, latency (TTFT, p95), cost per 1K requests, context length, tool-use reliability, data residency and deployment (API, VPC, on-prem), licence, and vendor risk.

### Design patterns

| Pattern | Use when | Trade-off |
| --- | --- | --- |
| Model router / cascade | Mixed-difficulty traffic | Big cost savings (measure them on your own traffic mix); router itself can misroute |
| Small model + large fallback | Most requests are easy | Low average cost; needs confidence signal |
| Model abstraction layer (gateway) | Multi-vendor or fast-moving market | Avoids lock-in; lowest-common-denominator features |
| Open-weight self-hosting | Data residency, high steady volume, customisation | Control and unit cost; you own GPUs, ops, upgrades |
| Structured output contract | LLM output feeds code | Reliable parsing; schema limits, and values still need validating |
| Reasoning model for planning, fast model for execution | Agents with plan + many steps | Quality where it matters; two models to manage |

### Interview questions

1. Explain self-attention to a product manager, then to an engineer. *Each token weighs every other token to build context; Q·K similarity, softmax, weighted sum of V; quadratic cost.*
2. What is the KV cache and why does it matter for cost? *Stores keys/values of past tokens so decode doesn't recompute; grows with batch size and context, on top of the fixed weights; drives batching limits and prompt-caching discounts.*
3. TTFT vs throughput: which do you optimise for a chat app vs a batch summariser? *Chat: TTFT and streaming; batch: throughput and cost, use batch APIs.*
4. How do you choose between a frontier API model and a self-hosted open-weight model? *Quality gap on your evals, volume and break-even, data residency, team ops capacity, latency, licence. Show a break-even calculation.*
5. Why does temperature 0 still give different outputs? *Floating-point non-associativity, triggered by batch composition and hardware; validate every output and make downstream actions idempotent instead of expecting identical text.*
6. When would you use a reasoning model? *Multi-step logic, planning, code, math; not for simple extraction or latency-critical chat.*
7. A model works in English but fails for Hindi users. What do you check? *Tokenisation cost, eval set coverage, multilingual embeddings, translation pipeline vs native multilingual model.*
8. How do you reduce hallucinations without RAG? *Constrain task, ask for abstention, self-consistency, verification step, lower temperature, structured output, citations to provided text.*
9. 1M-token context exists, so why do we need RAG? *Cost per call, latency, lost-in-the-middle, access control per document, freshness, auditability.*

## Module 3 — Prompt and context engineering

*Handbook pages 7–9*

Architects treat prompts as versioned, tested code and treat the context window as a scarce resource to be budgeted. "Context engineering" (deciding what goes into the window, in what order, at what cost) is now the more senior framing than "prompt engineering".

### Key concepts

- Prompt anatomy: system instructions, role, task, constraints, examples, input data, output format.
- Techniques: zero-shot, few-shot, chain-of-thought, self-consistency, ReAct, decomposition, critique-and-revise.
- Context budget: system prompt + tool definitions + retrieved docs + conversation history + scratchpad must fit; every token costs money and attention.
- Context management: summarise or truncate history, compaction for long agent runs, retrieve-on-demand instead of preloading, structured memory.
- Prompt caching: stable prefix first (system prompt, tool schemas, static docs), variable content last; big savings on cost and TTFT.
- Separating instructions from data: delimiters / XML tags, never trust instructions inside retrieved content.
- Prompt versioning and registries; prompts reviewed like code; A/B testing prompts with eval sets.
- Structured outputs: JSON Schema, Pydantic / Zod validation, retry-on-invalid.

### Design patterns

| Pattern | Use when | Trade-off |
| --- | --- | --- |
| Prompt template + registry | Many prompts across teams | Governance and reuse; needs tooling |
| Few-shot with dynamic example selection | Varied inputs, quality-sensitive | Better accuracy; extra retrieval and tokens |
| Prompt chaining (pipeline) | Task splits into fixed steps | Debuggable, testable; more calls and latency |
| Generator + critic (reflection) | Quality matters more than latency | Higher quality; 2-3x cost |
| Cache-friendly prompt layout | High-volume, repeated prefix | Large cost/TTFT savings; discipline in ordering |
| Context compaction | Long-running agents or chats | Stays within window; may lose detail |
| Output schema + validator + repair loop | Output feeds downstream code | Robust; occasional extra call |

### Interview questions

1. How do you manage prompts across 20 teams in an enterprise? *Central registry, versioning, owners, eval gate in CI, rollback, environment promotion, usage analytics.*
2. What is context engineering and how is it different from prompt engineering? *Deciding what information enters the window and when: retrieval, memory, tool results, compaction, ordering, caching; prompts are one input.*
3. Your agent's context fills after 30 steps. What do you do? *Summarise/compact history, offload to external memory, sub-agents with clean contexts, trim tool outputs, retrieve-on-demand.*
4. How does prompt caching change how you design prompts? *Static prefix first, dynamic last; keep tool definitions stable; measure cache hit rate.*
5. How do you guarantee valid JSON from an LLM? *Schema-constrained decoding or tool calling, validator, repair retry, fallback; never regex-parse free text.*
6. Chain-of-thought increases accuracy but also latency. How do you decide? *Eval accuracy delta vs latency/cost SLO; use a reasoning model only for hard routes; hide reasoning from users if needed.*
7. How do you test a prompt change before production? *Golden dataset, automated metrics + LLM-as-judge, regression comparison vs current, canary release, online metrics.*

## Module 4 — RAG architecture

*Handbook pages 9–12*

RAG is the most-asked topic in AI Architect interviews. Expect to design one end to end and then defend every choice: chunking, embeddings, index, retrieval, reranking, generation, evaluation and access control.

### Key concepts

- Two pipelines: **ingestion** (load → parse → clean → chunk → enrich metadata → embed → index) and **query** (rewrite → retrieve with permission and metadata pre-filters → rerank → assemble context → generate → cite → validate).
- Parsing: PDFs, tables, scanned docs (OCR or vision models), slides; layout-aware parsing is often the biggest quality lever.
- Chunking: fixed-size with overlap, recursive by structure, semantic chunking, parent-child (small chunks for retrieval, larger parent for context), late chunking. Typical start: 300-800 tokens, 10-20% overlap.
- Embeddings: dimension vs cost, multilingual models, domain fit, Matryoshka (truncatable) embeddings; re-embedding cost when you change models.
- Vector indexes: HNSW (fast, memory-heavy), IVF (partitioned), PQ/quantisation (compressed); recall vs latency vs memory.
- Vector stores: pgvector, OpenSearch/Elasticsearch, Pinecone, Weaviate, Qdrant, Milvus, Foundry IQ (formerly Azure AI Search), Vector Search on Gemini Enterprise Agent Platform (formerly Vertex AI Vector Search). Choose on scale, filtering, hybrid support, ops model.
- Hybrid search: BM25 (keywords, IDs, codes) + dense vectors (meaning), fused with Reciprocal Rank Fusion.
- Reranking: cross-encoders or LLM rerankers over top 20-100 → keep top 3-8. Usually the cheapest big quality gain.
- Query transformation: rewriting, multi-query, HyDE (hypothetical answer embedding), decomposition for multi-hop questions.
- Access control: document-level ACLs carried as metadata and enforced at retrieval time (pre-filter), never by asking the model to hide things.
- Freshness: incremental ingestion, change-data-capture, deletes and tombstones, re-index strategy.
- GraphRAG / knowledge graphs: entities and relations for multi-hop and "global" questions; costly to build and maintain.

### Design patterns

| Pattern | Use when | Trade-off |
| --- | --- | --- |
| Naive RAG (retrieve top-k → generate) | Prototype, small clean corpus | Simple; weak on multi-hop and noisy docs |
| Hybrid search + reranker | Most production systems | Best quality per rupee; extra 50-200 ms |
| Parent-child / small-to-big retrieval | Precise match, but needs surrounding context | Better answers; more storage |
| Metadata pre-filtering | Multi-tenant, ACLs, time ranges | Secure, precise; filter design matters |
| Query router (multi-index) | Different sources: docs, SQL, APIs | Right tool per question; routing errors |
| Agentic RAG | Multi-hop, research-style questions | Handles complex queries; slower, harder to bound |
| GraphRAG | Relationship-heavy or corpus-wide questions | Strong on global queries; expensive indexing |
| Corrective RAG (CRAG) / self-RAG | Retrieval quality varies | Model checks relevance, retries or falls back; more calls |
| Semantic cache | Repeated similar questions | Big cost saving; stale or wrong-match risk |
| Text-to-SQL with semantic layer | Questions over structured data | Exact numbers; needs schema docs and guardrails |

### Interview questions

1. Design a RAG system over 5 million enterprise documents with per-user permissions. *Ingestion pipeline, chunking strategy, ACL metadata, hybrid index, pre-filtering, reranker, citations, eval, incremental updates, cost.*
2. Your RAG answers are wrong. How do you debug? *Separate retrieval from generation: check recall@k / context relevance first, then faithfulness; inspect parsing and chunks; golden set.*
3. How do you choose chunk size? *Depends on document structure and query type; run experiments on retrieval metrics; parent-child to decouple retrieval and context size.*
4. Why add BM25 if you have embeddings? *Exact terms, product codes, names, acronyms, rare words; dense models blur them. Fuse with RRF.*
5. When would you pick pgvector over a dedicated vector DB? *Under ~10-50M vectors, existing Postgres skills, need for transactional joins and filters; dedicated DB for very large scale or advanced features.*
6. How do you handle document updates and deletions? *Stable doc IDs, chunk-to-doc mapping, CDC, upsert, tombstones, periodic reconciliation; GDPR/DPDP deletion requests.*
7. How do you evaluate a RAG system? *Retrieval: recall@k, MRR, nDCG. Generation: faithfulness/groundedness, answer relevance, citation accuracy. Tools: RAGAS-style metrics, LLM-as-judge calibrated with humans.*
8. How do you prevent one tenant's data leaking to another? *Tenant ID filters enforced in retrieval layer, separate indexes/namespaces for strict isolation, tests that attempt cross-tenant retrieval.*
9. When would you choose GraphRAG? *Questions about relationships, multi-hop, "summarise themes across the corpus"; not worth it for simple FAQ lookup.*
10. Long context vs RAG: when is stuffing the whole document fine? *Small, single-document, low-volume tasks; RAG when corpus is large, permissions vary, or cost matters.*

## Module 5 — Agentic and multi-agent systems, MCP and A2A

*Handbook pages 12–15*

This is your strongest module: the Agentic SDLC platform is a real multi-agent system. Interviewers will push on when an agent is the wrong choice, how you bound autonomy, and how you make agents reliable and observable.

### Key concepts

- Workflow vs agent: a workflow has a fixed code path with LLM steps; an agent lets the model choose the next action in a loop. Prefer workflows unless the path truly cannot be known in advance.
- The agent loop: observe → think/plan → act (tool call) → observe result → repeat until done or budget hit.
- Tool design: clear names, narrow scope, typed schemas, good error messages, idempotency, pagination; fewer, better tools beat many overlapping ones.
- Memory: short-term (context window), working memory (scratchpad, task state), long-term (vector or structured store), episodic vs semantic memory.
- Planning: ReAct, plan-and-execute, tree/graph search, re-planning on failure.
- Multi-agent topologies: orchestrator-workers (supervisor), hierarchical, sequential pipeline, peer-to-peer / swarm, debate.
- State and durability: checkpointing, resumable runs, durable execution engines (Temporal, step functions, LangGraph checkpointers).
- Human-in-the-loop: approval gates on irreversible actions, escalation on low confidence, interrupts.
- Budgets and stop conditions: max steps, max tokens, max cost, wall-clock timeout, loop detection.
- **MCP (Model Context Protocol)**: open standard for connecting models to tools, resources and prompts, now governed under the Linux Foundation's Agentic AI Foundation. The current spec is version 2026-07-28, which moved MCP to a stateless protocol core so any request can be served by any server instance behind an ordinary load balancer. It also hardened authorization (for example, issuer validation against OAuth mix-up attacks) and added a feature lifecycle and deprecation policy. (MCP spec, release post)
- **A2A (Agent2Agent)**: open protocol for agents to discover each other (Agent Cards), delegate tasks and exchange results across vendors. Hosted by the Linux Foundation, since August 2026 inside its Agentic AI Foundation alongside MCP; at its one-year mark in April 2026 it reported 150+ supporting organisations and integration in major cloud platforms. (LF press release)
- MCP vs A2A in one line: MCP connects an agent to tools and data (vertical); A2A connects agents to other agents (horizontal). They are complementary.
- Frameworks to know by name: LangGraph, Claude Agent SDK, OpenAI Agents SDK, Google ADK, Microsoft Agent Framework (AutoGen + Semantic Kernel), CrewAI, LlamaIndex. Know one deeply, the rest at the level of trade-offs.

### Design patterns

| Pattern | Use when | Trade-off |
| --- | --- | --- |
| Prompt chaining workflow | Fixed, known steps | Predictable, testable; no flexibility |
| Router | Distinct request types need different handling | Simple specialisation; misroutes |
| Parallelisation (sectioning / voting) | Independent subtasks or need for consensus | Faster or more robust; more cost |
| Orchestrator-workers | Subtasks not known up front | Flexible; orchestrator is a single point of failure |
| Evaluator-optimizer | Clear quality criteria, iterative refinement helps | Higher quality; loops cost money |
| Single autonomous agent with tools | Open-ended tasks, tool-rich environment | Powerful; hardest to bound and test |
| Hierarchical multi-agent | Large tasks with specialist domains (your SDLC console) | Scales to complex work; coordination overhead, error compounding |
| Plan-and-execute | Long tasks where a plan helps | Cheaper executor model; plans go stale |
| Human approval gate | Irreversible or high-impact actions | Safety; slower, needs UX |
| Sub-agent with clean context | Deep research or large codebases | Keeps main context small; summary loses detail |
| Blackboard / shared state | Many agents contributing to one artefact | Loose coupling; conflicts and race conditions |
| Tool gateway (MCP gateway) | Many tools across teams | Central auth, audit, rate limits; extra hop |

### Interview questions

1. Workflow or agent: how do you decide? *Can you draw the flowchart? If yes, workflow. Agents for open-ended paths; consider cost, latency, testability, blast radius.*
2. Walk me through the architecture of a multi-agent system you built. *Use the Agentic SDLC story: agents, orchestration, state, tools, guardrails, eval, metrics, what failed and what you changed.*
3. Error compounds across agents: with 95% per-step reliability, a 10-step chain succeeds ~60%. How do you design for that? *Fewer steps, verification after each step, checkpoints, retries with idempotency, human gates, deterministic code where possible.*
4. How do you design good tools for an agent? *Narrow, well-named, typed, helpful errors, return only what is needed, idempotent, safe defaults, tested in evals.*
5. Explain MCP. Why did the 2026 spec go stateless and why does an architect care? *Horizontal scaling behind plain load balancers, serverless/edge deployment, no sticky sessions; simpler ops and multi-region.*
6. MCP vs A2A: when do you need each? *MCP for tool/data access; A2A when agents owned by different teams or vendors must collaborate.*
7. How do you secure an agent that can call internal APIs? *Least-privilege scoped credentials per tool, user-delegated OAuth, allow-lists, approval for writes, sandboxing, audit logs, rate limits.*
8. How do you stop an agent looping forever or burning ₹1 lakh overnight? *Step/token/cost budgets, loop detection, timeouts, kill switch, per-tenant quotas, alerting.*
9. How do you give an agent long-term memory without leaking data between users? *Per-user scoped stores, explicit write policies, retention limits, PII filtering, retrieval with user filters.*
10. How do you test an agent? *Scenario-based evals with expected outcomes, trajectory evaluation, tool-call mocks, sandboxed environments, regression suites, red-teaming.*

## Module 6 — Fine-tuning and model customization

*Handbook pages 15–16*

The architect's job is mostly to know when fine-tuning is the wrong answer. Default ladder: better prompts → few-shot → RAG → tool use → fine-tuning → continued pre-training → training from scratch. Each step up costs more and is harder to undo.

### Key concepts

- RAG adds knowledge; fine-tuning changes behaviour, format, style or narrow-task skill. Fine-tuning is a poor way to inject facts that change.
- Supervised fine-tuning (SFT) on input-output pairs; typical useful set: hundreds to a few thousand high-quality examples.
- Parameter-efficient fine-tuning (PEFT): LoRA (low-rank adapters), QLoRA (LoRA on 4-bit quantised base), adapters swappable per tenant or task.
- Preference and reinforcement tuning: RLHF (reward model + PPO), DPO (direct preference optimisation, simpler), and reinforcement fine-tuning with GRPO on verifiable rewards for reasoning tasks.
- Distillation: use a large teacher model to generate data that trains a small, cheap student for a narrow task.
- Catastrophic forgetting: fine-tuning can degrade general abilities; keep a general eval suite.
- Data quality beats quantity: dedupe, balance, remove PII, consistent labels, hold-out test set.
- Ops: base model versioning, adapter registry, re-tuning when the base model changes, licence terms for open-weight models.

### Design patterns

| Pattern | Use when | Trade-off |
| --- | --- | --- |
| RAG + base model | Knowledge-heavy, changing facts | No training; retrieval quality caps answers |
| LoRA adapter per task/tenant | Many narrow tasks on one base | Cheap to train and serve (multi-LoRA); base upgrades need retraining |
| Distil to small model | High-volume narrow task, cost or latency pressure | 5-20x cheaper inference; upfront data and eval work |
| RAG + fine-tuned generator | Domain format plus changing knowledge | Best of both; two things to maintain |
| Synthetic data generation | Little labelled data | Fast data; risk of bias and model collapse |
| Embedding model fine-tuning | Domain vocabulary retrieval is weak (medical, legal) | Big retrieval gains; re-embed corpus |

### Interview questions

1. The business wants to fine-tune a model on company documents so it "knows" them. What do you advise? *RAG for knowledge; fine-tuning for style/format; explain freshness, citations, access control and cost.*
2. Explain LoRA in simple terms and why it is cheap. *Freeze base weights, train small low-rank matrices; tiny files, fast training, many adapters on one base.*
3. When does distillation make sense? *Stable narrow task, high volume, large model already works; compute break-even on inference savings vs training cost.*
4. DPO vs RLHF? *DPO trains directly on preference pairs without a separate reward model or RL loop; simpler and more stable; RLHF more flexible.*
5. How much data do you need to fine-tune? *Depends on task; often 500-5,000 quality examples for SFT with LoRA; measure learning curve.*
6. How do you evaluate a fine-tuned model before deploying? *Task eval vs baseline, general capability regression, safety tests, latency/cost, shadow traffic.*
7. The base model vendor releases a new version. What happens to your fine-tunes? *Re-run training and evals; version pinning; plan the migration budget; this is a hidden ongoing cost.*

## Module 7 — LLMOps, serving, cost and latency

*Handbook pages 17–19*

Senior interviewers separate architects from prototype-builders here. Bring numbers: cost per request, p95 latency, GPU memory, cache hit rate, and how each design choice moves them.

### Key concepts

- Cost model: (input tokens × input price) + (output tokens × output price) per call × calls per task × tasks per day. Output tokens usually cost about 5x input tokens, and up to about 8x on some models.
- Latency anatomy: network + queue + prefill (TTFT) + decode (output tokens ÷ tokens/sec) + tool calls + retrieval. Output length is usually the biggest lever.
- Serving engines: vLLM (PagedAttention, continuous batching), SGLang, TensorRT-LLM, Ollama/llama.cpp for local; managed: Amazon Bedrock, Microsoft Foundry (formerly Azure AI Foundry), Gemini Enterprise Agent Platform (formerly Vertex AI).
- Throughput techniques: continuous batching, KV-cache paging, prefix caching, speculative decoding, tensor/pipeline parallelism.
- Quantisation: FP16 → FP8 / INT8 / INT4 (AWQ, GPTQ); memory and cost drop, small quality loss; always re-evaluate.
- GPU sizing rule of thumb: model weights ≈ parameters × bytes per parameter (70B at FP16 ≈ 140 GB, at INT4 ≈ 35-40 GB), plus KV cache that grows with batch size and context length.
- AI gateway: one entry point for auth, routing, rate limits, quotas, retries, fallbacks, caching, PII redaction, logging and cost attribution (LiteLLM, Portkey, Kong, cloud gateways).
- Caching layers: provider prompt caching, exact-match response cache, semantic cache.
- Reliability: timeouts, retries with backoff, circuit breakers, multi-provider failover, graceful degradation.
- Release management: prompt + model + retrieval config versioned together; canary, shadow, A/B; rollback in minutes.
- FinOps: cost per tenant / feature, budgets and alerts, batch APIs (often ~50% cheaper) for offline work.

### Design patterns

| Pattern | Use when | Trade-off |
| --- | --- | --- |
| AI gateway | More than one team or model | Central control and visibility; extra hop, platform to run |
| Model cascade / routing | Traffic mix of easy and hard | Large savings; quality risk on misroutes |
| Semantic cache | Repetitive queries (FAQ, support) | Cuts cost and latency; stale/incorrect hits |
| Streaming responses | User-facing chat | Better perceived latency; harder validation |
| Async / queue-based processing | Long tasks, batch, agent runs | Resilient, scalable; no instant answer |
| Batch API for offline jobs | Summaries, classification at volume | Cheaper; hours of latency |
| Multi-provider failover | High availability SLO | Resilience; behaviour differences between models |
| Speculative decoding | Self-hosted, latency-sensitive | Faster decode; needs a draft model |
| Multi-LoRA serving | Many fine-tunes on one base | High GPU utilisation; adapter management |

### Interview questions

1. Estimate monthly cost for 50,000 users, 10 chats/day each, 2K input + 500 output tokens per chat. *Show the arithmetic, then name 3 levers: caching, routing to smaller models, shorter outputs, RAG context trimming.*
2. p95 latency is 9 s and the SLO is 3 s. Where do you look? *Break down by stage with traces; output length, sequential tool calls, retrieval, cold starts, queueing; stream, parallelise, smaller model, cache.*
3. How much GPU memory do you need to serve a 70B model? *Weights by precision plus KV cache per concurrent request; explain tensor parallelism across GPUs.*
4. What does an AI gateway do and would you build or buy? *Auth, routing, quotas, fallback, caching, logging, cost; buy/open-source first, build only for unique policy needs.*
5. How do you release a new model version safely? *Offline eval gate, shadow traffic, canary 1-5%, online metrics, automated rollback, version pinning.*
6. Explain continuous batching and why vLLM is faster than naive serving. *Requests join and leave the batch per decode step; PagedAttention avoids KV-cache fragmentation; higher GPU utilisation.*
7. Your provider has an outage. What happens to your product? *Failover to secondary provider or self-hosted model, degraded mode, queued requests, status messaging; tested regularly.*
8. How do you attribute LLM cost to teams and customers? *Tag every call with tenant/feature at the gateway, cost dashboards, budgets, chargeback/showback.*

## Module 8 — Evaluation and observability

*Handbook pages 19–21*

"How do you know it works?" is the question that ends weak interviews. A strong answer describes an evaluation system that runs offline before release and online after, with metrics tied to business outcomes.

### Key concepts

- Eval-driven development: build the eval set before (or with) the feature; every change is measured against it.
- Golden datasets: 50-500 representative cases with expected answers or rubrics, including edge cases and adversarial inputs; grown from production failures.
- Metric types: exact/structural (JSON valid, fields correct), reference-based (similarity to gold), reference-free (LLM-as-judge with rubric), human ratings, business KPIs.
- RAG metrics: context precision/recall, faithfulness (groundedness), answer relevance, citation correctness.
- Agent metrics: task success rate, steps per task, tool-call accuracy, cost and time per task, trajectory quality, escalation rate.
- LLM-as-judge: pairwise comparison is more reliable than absolute scores; calibrate against human labels; watch position and verbosity bias; use a different model family if possible.
- Online signals: thumbs up/down, edits, copy rate, retries, abandonment, escalation to human, resolution rate.
- Observability: traces with spans for every LLM call, retrieval and tool call (OpenTelemetry GenAI semantic conventions); prompts, token counts, latency, cost, model version.
- Tools to name: LangSmith, Langfuse (now part of ClickHouse), Arize Phoenix (Arize is now part of Dynatrace), Braintrust, W&B Weave (now a CoreWeave product), MLflow, Datadog Agent Observability, Grafana.
- Drift: query distribution shift, new document types, model version changes from the vendor.

### Design patterns

| Pattern | Use when | Trade-off |
| --- | --- | --- |
| Eval gate in CI/CD | Any prompt, model or retrieval change | Prevents regressions; eval maintenance cost |
| LLM-as-judge with rubric | Open-ended outputs at scale | Cheap and fast; needs human calibration |
| Pairwise A/B judging | Comparing two versions | More reliable than scores; only relative |
| Shadow deployment | Risky model swap | Real traffic without user impact; double cost |
| Production-failure flywheel | Mature product | Eval set reflects reality; needs triage process |
| End-to-end tracing | Multi-step or agent systems | Debuggable; storage and PII handling |
| Sampling + human review | Regulated or high-stakes outputs | Quality assurance; reviewer cost |

### Interview questions

1. How do you evaluate a GenAI feature before launch? *Golden set, offline metrics by component, LLM-judge calibrated with humans, red-team set, success thresholds agreed with business.*
2. How do you trust an LLM-as-judge? *Measure agreement with human labels (e.g. Cohen's kappa), clear rubric, pairwise format, bias checks, periodic re-calibration.*
3. What would you put on the dashboard for an AI support assistant? *Resolution rate, escalation rate, CSAT, groundedness, latency p50/p95, cost per conversation, error rate, top failure categories.*
4. A vendor silently updated the model and quality dropped. How would you have caught it? *Pin model versions, scheduled eval runs against production config, online metric alerts.*
5. How do you evaluate an agent, not just a single answer? *Task success in sandboxed scenarios, trajectory checks, tool-call correctness, cost/steps, safety violations.*
6. How do you build an eval set when you have no data? *Domain experts write cases, synthetic generation reviewed by humans, logs from a pilot, adversarial cases; grow from failures.*
7. What do you log, and what must you NOT log? *Traces, tokens, latency, versions, feedback; redact PII and secrets, retention limits, access control on logs.*

## Module 9 — Security, safety, governance and regulation

*Handbook pages 21–24*

Every system design answer should include a security pass. The core idea: the model is not a security boundary. Enforce permissions, data access and action limits in code around the model.

### Key concepts

- **OWASP Top 10 for LLM Applications (2026)**: prompt injection, sensitive information disclosure, excessive agency, supply chain, data and model poisoning, unbounded consumption, misinformation, hidden context exposure, vector and embedding weaknesses, improper output handling.
- **OWASP Top 10 for Agentic Applications (2026)**: released in December 2025 by the OWASP GenAI Security Project; covers agent-specific risks such as goal hijacking, tool misuse, identity and privilege abuse, memory poisoning, insecure inter-agent communication and cascading failures. (OWASP)
- Prompt injection: direct (user types it) and indirect (hidden in a web page, email, PDF or tool result). No complete fix exists; defend in depth.
- The "lethal trifecta": an agent with access to private data + exposure to untrusted content + ability to send data out. Remove at least one leg.
- Data protection: PII detection and redaction, data residency, encryption, retention, training opt-out with vendors, tenant isolation.
- Identity for agents: act on behalf of the user (delegated OAuth), scoped short-lived tokens, never a shared super-user key.
- Guardrails: input filters, output filters, topic restrictions, PII scrubbing, safety and jailbreak classifiers (Llama Guard for content safety, Prompt Guard for jailbreaks and prompt injection, cloud content safety services), run by a guardrails framework such as NeMo Guardrails.
- Governance frameworks: NIST AI RMF, ISO/IEC 42001 (AI management system), model cards, AI risk register, AI review board.
- **EU AI Act**: risk tiers (prohibited, high-risk, limited/transparency, minimal) plus general-purpose AI model obligations. Under the Digital Omnibus on AI, adopted as Regulation (EU) 2026/1744 and in force since 27 July 2026, high-risk obligations for stand-alone Annex III systems apply from 2 December 2027 and for AI embedded in regulated products from 2 August 2028. (European Commission, European Parliament)
- **India**: Digital Personal Data Protection (DPDP) Act 2023 and its Rules (phased implementation): consent, purpose limitation, data principal rights, breach notification. Relevant for any Indian user data in prompts, logs or vector stores.

### Design patterns

| Pattern | Use when | Trade-off |
| --- | --- | --- |
| Defence in depth (input filter → model → output filter → action policy) | Every production system | Layered protection; latency and false positives |
| Least-privilege tools | Agents with tool access | Limits blast radius; more config |
| Dual-LLM / quarantine pattern | Processing untrusted content | Privileged model never sees raw untrusted text; complexity |
| Human approval for side effects | Payments, emails, deletes, deploys | Safety; slower |
| Sandboxed code execution | Agents that run code | Containment; infra cost |
| PII redaction at gateway | Regulated data | Compliance; may remove useful context |
| Retrieval-time ACL enforcement | Enterprise RAG | Correct access; index design effort |
| Red-team programme | Before launch and continuously | Finds real issues; needs ongoing investment |

### Interview questions

1. How do you defend against indirect prompt injection in an email-reading agent? *Treat content as data, separate privileged planner from content-processing model, restrict tools, no outbound actions without approval, output checks, monitoring.*
2. Explain the lethal trifecta and how you would break it in a design. *Private data + untrusted input + exfiltration channel; remove one: no external send, no untrusted content, or no sensitive data access.*
3. How do you stop the model revealing documents a user is not allowed to see? *Filter at retrieval with ACL metadata; never rely on instructions; test with cross-permission queries.*
4. Your CISO asks whether customer data goes to the model vendor. How do you answer and design? *Vendor data terms (no training, retention), regional endpoints, private networking, redaction, self-hosting for highest sensitivity.*
5. What does the EU AI Act mean for an HR screening tool? *Employment is high-risk (Annex III): risk management, data governance, logging, human oversight, transparency, conformity assessment; note the revised timeline.*
6. How would you set up AI governance in a company with no policy today? *Use-case intake and risk tiering, approved model list, review board, model cards, eval and red-team requirements, incident process, training.*
7. How do you prevent unbounded consumption (denial of wallet)? *Rate limits, quotas per user/tenant, max tokens, cost budgets, anomaly alerts, auth on every endpoint.*

## Module 10 — Data architecture for AI

*Handbook pages 24–25*

AI quality is capped by data quality. Architects are expected to connect GenAI to the existing data estate: warehouses, lakes, operational databases and document stores, with lineage and governance intact.

### Key concepts

- Lakehouse (Databricks, Snowflake, BigQuery, Microsoft Fabric): one governed store for structured and unstructured data; open table formats (Delta, Iceberg).
- Batch vs streaming ingestion (Kafka, Kinesis, Pub/Sub); change data capture (Debezium) to keep indexes fresh.
- Unstructured data pipeline: document parsing, OCR, metadata extraction, dedupe, classification, PII tagging before indexing.
- Feature stores (Feast, Databricks Feature Store, which absorbed Tecton in 2025) for classical ML: online/offline consistency.
- Semantic layer and data catalogue (dbt Semantic Layer, Unity Catalog, Purview): business definitions that make text-to-SQL reliable.
- Data contracts between producers and AI consumers: schema, freshness, quality SLAs.
- Lineage and provenance: which source document produced which answer; needed for audit and deletion.
- Embedding lifecycle: model versioning, re-embedding cost, dual-index migration.

### Design patterns

| Pattern | Use when | Trade-off |
| --- | --- | --- |
| Medallion (bronze/silver/gold) for AI corpora | Many raw sources feed RAG | Clean, reprocessable; storage and pipeline cost |
| CDC-driven index refresh | Source data changes often | Fresh answers; pipeline complexity |
| Text-to-SQL over semantic layer | Analytics questions in natural language | Correct numbers; semantic layer must exist |
| Dual-index (blue/green) re-embedding | Changing embedding model | Zero-downtime migration; double storage briefly |
| Data mesh with AI-ready data products | Large org, domain-owned data | Scales ownership; governance coordination |
| Event-driven AI pipelines | Process documents or events as they arrive | Near real-time; ordering and retries to handle |

### Interview questions

1. Design the ingestion pipeline for 10 years of mixed PDFs, emails and spreadsheets. *Parsing by type, OCR, dedupe, metadata, PII tagging, chunking, embedding, idempotent jobs, error queue, lineage.*
2. How do you let business users ask questions over the data warehouse in natural language? *Text-to-SQL grounded in semantic layer, schema retrieval, query validation, read-only roles, row limits, show the SQL, eval set of questions.*
3. You need to change embedding models on a 50M-chunk index. How? *Dual index, backfill in batches, compare retrieval metrics, switch traffic, retire old index; estimate cost and time.*
4. How do you handle a DPDP/GDPR deletion request across a RAG system? *Lineage from person → documents → chunks → vectors → caches → logs; delete and verify; avoid PII in fine-tuning data.*
5. Where should AI-generated data (summaries, extracted fields) live? *Back in governed stores with provenance flags, versioned, so downstream users know it is machine-generated.*

## Reference architecture: enterprise GenAI platform

*Handbook pages 25–26*

Memorise this picture and draw it in the first 10 minutes of any design round, then zoom into the layer the question is really about.

**Figure: Every request passes the gateway; permissions are enforced outside the model.** The figure is headed "Every request passes the gateway; permissions are enforced outside the model". It shows five full-width layer boxes stacked top to bottom, each joined to the next by a downward arrow, and below them a separate cross-cutting panel that no arrow connects to. Box 1 is "Channels": Web and mobile apps, embeddable chat widget, IDE plugin, Slack and Teams, partner APIs. An arrow points down to box 2, "AI gateway and policy layer", which is the only highlighted box (light blue fill with a blue border); its first line reads: Auth and user identity, quotas and rate limits, model routing and failover, response and semantic cache; its second line reads: Input and output guardrails, PII redaction, prompt-injection filters, cost tagging per tenant. An arrow points down to box 3, "Orchestration"; its first line reads: Workflows and agents, prompt registry, context assembly, session and long-term memory; its second line reads: Durable state and checkpoints, step and cost budgets, human approval gates. An arrow points down to box 4, "Capabilities", which contains three inner boxes side by side, left to right: "Retrieval" (Hybrid index + reranker; ACL pre-filter, citations), "Tools via MCP" (Business APIs, SQL, search; Sandboxed code execution) and "Models" (Frontier APIs, open-weight on vLLM, LoRA adapters). An arrow points down to box 5, "Data foundation"; its first line reads: Lakehouse and document stores, ingestion and CDC pipelines, vector database, embedding versions; its second line reads: Semantic layer and catalogue, lineage from answer to source, retention and deletion. Beneath the stack, a grey panel with a dashed border is labelled "Cross-cutting, wired into every layer above" and contains three boxes side by side, left to right: "Evaluation" (Golden sets, LLM judges; Eval gate in CI/CD), "Observability" (Traces per call and tool; Latency, cost, feedback) and "Governance" (Model registry, audit logs; Risk tiers, red-teaming).

*Enterprise GenAI platform · 5 layers + cross-cutting concerns*

The gateway is highlighted because it is where routing, quotas, guardrails and cost tagging live for every team; if a design has no gateway, interviewers will ask why. Map any case study onto these layers to make sure you have not skipped evaluation, observability or governance.

## System design case studies

*Handbook pages 27–29*

Use the same 8-step framework for every design question, and spend the first 5-8 minutes on requirements. Interviewers mark you down for jumping to a vector database in minute one.

### The 8-step answer framework (45-60 minutes)

1. **Clarify** (5-8 min): users, use cases, success metric, scale (users, QPS, corpus size), latency SLO, budget, data sensitivity, regions.
2. **Decide if AI is needed** and which kind: rules, classical ML, LLM workflow, or agent.
3. **High-level architecture**: draw the layers (client → gateway → orchestration → retrieval/tools → models → data → observability).
4. **Deep-dive the hardest component** (usually retrieval, agent control or serving).
5. **Evaluation plan**: offline golden set, online metrics, business KPI.
6. **Security and governance**: access control, injection defence, PII, audit.
7. **Scale, cost and latency**: back-of-envelope numbers, caching, routing, failure modes.
8. **Roll-out and evolution**: MVP → v2, what you would build first, what you deliberately skip.

### Case 1 — Enterprise knowledge assistant ("ChatGPT for our company")

- **Requirements**: 20K employees, SharePoint + Confluence + Jira, permissions must be respected, cited answers, <5 s p95.
- **Design**: connectors with ACL sync → parsing and chunking → hybrid index with ACL metadata → query rewrite → permission pre-filter → rerank → generate with citations → feedback.
- **Key trade-offs**: per-user filtering vs per-group indexes; freshness (CDC) vs cost; one large model vs router.
- **Watch-outs**: stale ACLs, duplicate documents, tables in PDFs, "I don't know" behaviour.

### Case 2 — Customer support agent with actions (refunds, order changes)

- **Requirements**: 1M conversations/month, resolve 40% without humans, never issue unauthorised refunds.
- **Design**: intent router → RAG for policy answers → tool-calling agent for order lookups → policy engine (code) decides refund eligibility → human approval above a threshold → handoff with summary.
- **Key trade-offs**: autonomy vs risk; workflow for refunds (deterministic) vs agent for open questions.
- **Watch-outs**: prompt injection via customer messages, tone, multilingual support, cost per resolved ticket.

### Case 3 — Natural-language-to-PR coding platform (your Agentic SDLC story)

- **Requirements**: developer describes a change in plain language; system produces a tested pull request against the right repos.
- **Design**: requirement agent → planner → code-context retrieval (repo map, embeddings, symbol search) → coder agents in sandboxes → test runner → reviewer agent → PR with human review; MCP for tools (Git, Jira, CI).
- **Key trade-offs**: one agent vs specialised agents; how much context per agent; when to stop and ask a human.
- **Watch-outs**: compounding errors, flaky tests, secrets in code, cost per PR, measuring acceptance rate and rework.

### Case 4 — Multi-tenant AI SaaS (e.g. embeddable chat widget for colleges or hotels)

- **Requirements**: 500 tenants, each with own documents and branding, strict isolation, per-tenant billing.
- **Design**: tenant-aware gateway → namespace-per-tenant vector index or shared index with tenant filter → per-tenant config (prompt, model tier) → usage metering → noisy-neighbour rate limits.
- **Key trade-offs**: shared vs isolated index (cost vs isolation), model tier per plan, BYO-key options.
- **Watch-outs**: cross-tenant leakage tests, onboarding pipeline, regional data residency.

### Case 5 — Document processing pipeline (invoices, claims, KYC)

- **Requirements**: 200K documents/day, extract 30 fields, 99% field accuracy, audit trail.
- **Design**: queue-based ingestion → classifier → vision-LLM or OCR + LLM extraction to schema → validation rules → confidence scoring → human review queue for low confidence → write to system of record.
- **Key trade-offs**: batch API cost savings vs latency; distil to a small model once volume is stable.
- **Watch-outs**: handwriting, multi-page tables, PII retention, reprocessing after model upgrades.

**More practice prompts:** AI code reviewer for a 500-engineer org; voice agent for hotel bookings; AI analyst over a data warehouse; personalised learning tutor for medical students; fraud triage copilot for analysts; meeting-notes summariser with action items pushed to Jira.

## Design patterns catalog

*Handbook pages 29–30*

Forty-plus patterns on one page. In an interview, name the pattern, say when you would use it, and give one trade-off. That three-part answer signals architect-level thinking.

| Category | Patterns to name | The one-line rule |
| --- | --- | --- |
| Model usage | Router, cascade, small-first with large fallback, reasoning-planner + fast-executor, ensemble/voting | Pay for intelligence only where the task needs it |
| Prompt / context | Template registry, dynamic few-shot, chaining, generator-critic, cache-friendly layout, compaction, structured output + repair | Context is a budget; spend it deliberately |
| Retrieval | Naive RAG, hybrid + rerank, parent-child, metadata pre-filter, multi-index router, agentic RAG, GraphRAG, corrective RAG, HyDE, multi-query, text-to-SQL | Fix retrieval before blaming the model |
| Agent control | Workflow, router, parallelisation, orchestrator-workers, evaluator-optimizer, plan-and-execute, ReAct, sub-agents, blackboard | Use the least autonomy that solves the problem |
| Agent safety | Human approval gate, least-privilege tools, sandbox, budgets and kill switch, dual-LLM quarantine | The model is not a security boundary |
| Integration | MCP servers, MCP/tool gateway, A2A delegation, event-driven agents, async job queue | Standard protocols over bespoke glue |
| Serving / ops | AI gateway, semantic cache, prompt caching, streaming, batch API, multi-provider failover, multi-LoRA, speculative decoding, quantisation | Measure cost and latency per request, always |
| Customisation | RAG-first, LoRA per task, distillation, embedding fine-tune, synthetic data | Knowledge → RAG; behaviour → fine-tune |
| Quality | Eval gate in CI, LLM-as-judge, pairwise A/B, shadow deploy, failure flywheel, end-to-end tracing | No eval, no release |
| Data | Medallion corpus, CDC index refresh, dual-index migration, semantic layer, lineage | Every answer traceable to a source |
| Classic architecture still applies | Strangler fig (migrate legacy to AI gradually), anti-corruption layer, CQRS, saga for multi-step actions, circuit breaker, bulkhead | AI systems are distributed systems |

**Common anti-patterns to call out** (interviewers love these):

- Agent for a problem a 5-step workflow solves.
- Asking the model to enforce permissions ("don't show confidential docs").
- Fine-tuning to add facts that change weekly.
- No eval set, judging quality by "looks good in the demo".
- One giant prompt with 40 tools attached.
- Unbounded agent loops with no cost ceiling.
- Logging full prompts with customer PII and no retention policy.
- Hard-wiring one vendor's SDK everywhere instead of a gateway or abstraction.

## Behavioral and leadership round

*Handbook pages 31–32*

Prepare six STAR stories (Situation, Task, Action, Result) of about 2 minutes each, with a number in every Result. Map each to several questions so you are never caught without one.

| Story | Draw from | Answers questions about |
| --- | --- | --- |
| Designing a multi-agent platform from zero | Agentic SDLC platform at Circana: 17 pillars, 19 agents, NL-to-PR | Architecture ownership, ambiguity, technical vision |
| Selling an AI initiative to a sceptical stakeholder | Getting buy-in from Prakash and leadership for the agentic SDLC work | Influence without authority, business case |
| A design that failed or had to change | An agent or RAG approach you replaced after evals or production issues | Failure, learning, data-driven decisions |
| Leading multiple teams through change | UI leadership at Circana, migrating teams to AI-assisted workflows | People leadership, change management |
| Multi-tenant AI product | WebMind embeddable chat for engineering colleges | Isolation, scale, product thinking |
| Saying no / descoping | Choosing a simpler workflow over a full agent, or cutting scope to hit a date | Judgment, trade-offs, pragmatism |

### Behavioral questions to rehearse

1. Tell me about the most complex AI system you have designed.
2. Describe a time you chose a simpler solution over a more impressive one.
3. How do you handle a stakeholder who wants "AI" for a problem that does not need it?
4. Tell me about a production incident in an AI system and what you changed.
5. How do you keep your team current when the field changes every month?
6. Describe a disagreement with a data scientist or engineer about an approach. How was it resolved?
7. How do you document and communicate architecture decisions? *Mention ADRs, C4 diagrams, review boards; your SAFe Architect background fits here.*
8. How do you measure the ROI of an AI initiative?
9. What would you do in your first 90 days as our AI Architect? *Listen and map use cases, establish platform basics (gateway, eval, governance), ship one visible win, publish a reference architecture.*

**Your transition narrative (30 seconds).** "I've spent 14 years building production software across retail, healthcare, oil and gas and travel, and leading UI engineering teams. For the last couple of years I've been designing agentic AI systems, most recently a natural-language-to-PR platform with 19 specialised agents. I bring the combination of AI depth and real software engineering discipline: evals, release management, security and team scale."

### Questions to ask the interviewer

- Which AI use cases are in production today, and which are stuck in pilot? Why?
- Is there a central AI platform team, or does each product team build its own stack?
- How do you evaluate AI quality today, and who owns that?
- What is the policy on model vendors, data residency and self-hosting?
- What would make this role a clear success after 12 months?

## Final-week cheat sheet and resources

*Handbook pages 32–34*

Re-read this section the night before. If you can explain every line in your own words, you are ready.

### Ten sentences that win interviews

1. "Before choosing a model, I'd agree on the eval set and the success metric."
2. "I'd start with a workflow and only add agent autonomy where the path can't be known in advance."
3. "Permissions are enforced at retrieval and in the tool layer, never by the prompt."
4. "Knowledge goes in RAG; behaviour and format go in fine-tuning."
5. "Hybrid search plus a reranker is my default before anything fancier."
6. "Every agent gets a step, token and cost budget plus a kill switch."
7. "I'd put an AI gateway in front of all models for routing, quotas, logging and failover."
8. "Prompt, model and retrieval config are versioned and released together, behind an eval gate."
9. "Let's estimate cost: tokens per request times requests per day times price."
10. "For the MVP I'd deliberately skip X; here's when we'd add it."

**Numbers to know** (orders of magnitude; check current vendor pricing before quoting)

| Item | Rule of thumb |
| --- | --- |
| 1 token | ~4 English characters, ~0.75 words; Indic scripts cost more |
| Output vs input price | Output usually about 5x input per token, up to about 8x |
| Chunk size starting point | 300-800 tokens, 10-20% overlap |
| Rerank stage | Retrieve 20-100, keep 3-8 |
| Model memory | Parameters × bytes (FP16 = 2, INT8 = 1, INT4 = 0.5) + KV cache |
| Agent reliability | 0.95^10 ≈ 0.60: ten 95%-reliable steps succeed ~60% of the time |
| Batch APIs | Often ~50% cheaper, results within hours |
| Golden eval set | 50-500 cases to start, growing from production failures |

### Resources

- Anthropic — Building effective agents: the clearest write-up of workflow vs agent patterns.
- Model Context Protocol specification and A2A protocol.
- OWASP GenAI Security Project: LLM Top 10 and Agentic Top 10.
- *Designing Machine Learning Systems* and *AI Engineering* by Chip Huyen: production ML and GenAI engineering.
- *Designing Data-Intensive Applications* by Martin Kleppmann: the distributed-systems foundation behind every AI platform.
- NIST AI Risk Management Framework for governance vocabulary.
- Cloud reference architectures: Amazon Bedrock, Microsoft Foundry (formerly Azure AI Foundry) and Google's Gemini Enterprise Agent Platform (formerly Vertex AI) architecture guides. Know the one your target company uses.

### Sources used for current facts in this handbook

- MCP 2026-07-28 release post
- Linux Foundation: A2A one-year milestones (Apr 2026)
- OWASP Top 10 for Agentic Applications
- European Commission: AI Omnibus in force (Jul 2026)

## Appendix: the 12-week preparation path as a table

The handbook shows this plan as a figure on page 3. This is the same plan, phase by phase.

### 12-week preparation path

Twelve weeks: foundations and builds first, timed system design last

| Weeks | Phase | Topics | Build or milestone |
| --- | --- | --- | --- |
| Weeks 1-2 | Foundations: Modules 1-2 | ML basics, transformers, tokens, KV cache, sampling, reasoning models, model selection | Milestone: explain a transformer and choose a model with a cost estimate |
| Weeks 3-4 | Retrieval and context: Modules 3-4 | Context engineering, chunking, embeddings, hybrid search, reranking, RAG evals | Build: hybrid RAG + reranker on your own docs, scored on a 50-question golden set |
| Weeks 5-7 | Agents and customisation: Modules 5-6 | Agent patterns, tool design, memory, multi-agent, MCP, A2A, LoRA, distillation | Build: an MCP server plus an agent with budgets and a human approval gate |
| Weeks 8-9 | Production: Modules 7-10 | Serving, gateway, caching, cost math, evals, tracing, security, regulation, data | Build: tracing and an eval gate on your RAG; threat-model your agent against OWASP |
| Weeks 10-11 | System design practice: 5 case studies + patterns catalog (highlighted: carries the most weight) | Two timed 45-minute designs a week with the 8-step framework, out loud | Milestone: name a pattern, its use and one trade-off for every row of the catalog |
| Week 12 | Mock interviews and polish | Three full mock loops, six STAR stories with numbers, re-read the cheat sheet | Milestone: 30-second narrative and Agentic SDLC deep-dive rehearsed until smooth |

Plan for 8-10 hours a week: about 60% reading and building, 40% answering questions out loud. The system design phase is highlighted because it carries the most weight in AI Architect loops.

Every build in weeks 3-9 doubles as a fresh interview story. If your interview is sooner, compress weeks 1-2 into a weekend (you know most of it) and protect weeks 10-12.
