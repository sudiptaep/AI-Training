# Diagrams

8 flowcharts from the app's Diagrams page, each with its walkthrough. Every diagram is also in this folder as a Mermaid source file. Paste a block into any Markdown viewer that renders Mermaid, or open the .mmd file in a Mermaid editor.

## 12-week preparation path

The six phases of the handbook's 12-week plan, in order, each with the build or milestone that closes it. Use it to check which phase you are in and what you must be able to show before the next one.

```mermaid
flowchart TD
  subgraph phase_1["Weeks 1-2"]
    direction LR
    foundations["Foundations<br/>Modules 1-2"]
    foundations_milestone["Milestone:<br/>explain a<br/>transformer,<br/>choose a model,<br/>estimate cost"]
    foundations --> foundations_milestone
  end
  subgraph phase_2["Weeks 3-4"]
    direction LR
    retrieval_context["Retrieval and<br/>context<br/>Modules 3-4"]
    rag_build["Build:<br/>hybrid RAG +<br/>reranker, with<br/>a 50-question<br/>golden set"]
    retrieval_context --> rag_build
  end
  subgraph phase_3["Weeks 5-7"]
    direction LR
    agents_customisation["Agents and<br/>customisation<br/>Modules 5-6"]
    agent_build["Build: an MCP<br/>server plus an<br/>agent with<br/>budgets and an<br/>approval gate"]
    agents_customisation --> agent_build
  end
  subgraph phase_4["Weeks 8-9"]
    direction LR
    production["Production<br/>Modules 7-10"]
    production_build["Build: tracing,<br/>eval gate on<br/>your RAG, and<br/>OWASP threat<br/>model of agent"]
    production --> production_build
  end
  subgraph phase_5["Weeks 10-11"]
    direction LR
    system_design["System design<br/>practice<br/>5 case studies,<br/>patterns catalog"]
    catalog_milestone["Milestone:<br/>pattern, use,<br/>trade-off for<br/>every row of<br/>the catalog"]
    system_design --> catalog_milestone
  end
  subgraph phase_6["Week 12"]
    direction LR
    mock_interviews["Mock interviews<br/>and polish"]
    narrative_milestone["Milestone:<br/>narrative and<br/>Agentic SDLC<br/>deep-dive<br/>rehearsed"]
    mock_interviews --> narrative_milestone
  end
  phase_1 --> phase_2
  phase_2 --> phase_3
  phase_3 --> phase_4
  phase_4 --> phase_5
  phase_5 --> phase_6
```

Walkthrough:

1. **Weeks 1-2: foundations.** Start with Modules 1-2: ML basics, transformers, tokens, KV cache, sampling, reasoning models and model selection. Across the whole path, plan for 8-10 hours a week, about 60% reading and building and 40% answering questions out loud.
2. **Milestone: explain a transformer, choose a model.** You finish the phase when you can explain a transformer and choose a model with a cost estimate. Module 2 sets the bar: a 2-minute explanation and a model pick backed by numbers. If your interview is sooner, compress these two weeks into a weekend.
3. **Weeks 3-4: retrieval and context.** Modules 3-4 cover context engineering, chunking, embeddings, hybrid search, reranking and RAG evals. The handbook calls RAG the most-asked topic in AI Architect interviews and expects you to design one end to end, then defend every choice.
4. **Build: hybrid RAG with a reranker.** Build hybrid RAG plus a reranker on your own documents and score it on a 50-question golden set. Every build in weeks 3-9 doubles as a fresh interview story, and the handbook wants a number in every story's result, so keep the scores.
5. **Weeks 5-7: agents and customisation.** Modules 5-6 cover agent patterns, tool design, memory, multi-agent systems, MCP, A2A, LoRA and distillation. This is the only three-week phase in the plan. Both modules turn on judgment: when an agent is the wrong choice, and when fine-tuning is the wrong answer.
6. **Build: an MCP server and a bounded agent.** Build an MCP server plus an agent with budgets and a human approval gate. Budgets and the gate are how you bound autonomy, which is what interviewers push on in the agent round.
7. **Weeks 8-9: production.** Modules 7-10 cover serving, the gateway, caching, cost math, evals, tracing, security, regulation and data. Module 7 is where senior interviewers separate architects from prototype-builders, so bring numbers: cost per request, p95 latency, cache hit rate.
8. **Build: tracing, an eval gate and a threat model.** Add tracing and an eval gate to the RAG system you built in weeks 3-4, then threat-model your agent from weeks 5-7 against OWASP. You harden the two earlier builds instead of starting a third.
9. **Weeks 10-11: system design practice.** Do two timed 45-minute designs a week with the 8-step framework, out loud, using the 5 case studies and the patterns catalog. The handbook highlights this phase because system design carries the most weight in AI Architect loops.
10. **Milestone: every row of the catalog.** For every row of the patterns catalog, name a pattern, say when you would use it and give one trade-off. The handbook says that three-part answer signals architect-level thinking.
11. **Week 12: mock interviews and polish.** Run three full mock loops, prepare six STAR stories with numbers and re-read the cheat sheet. If you have to compress the plan, weeks 10-12 are the ones to protect.
12. **Milestone: narrative and deep-dive rehearsed.** Rehearse your 30-second narrative and the Agentic SDLC deep-dive until both are smooth. The Agentic SDLC platform is the flagship architecture story the handbook tells you to lead with.

Source file: `study-plan.mmd`  
Illustrates: How to use this handbook

## 8-step answer framework for a design round

The order in which to answer a system design question in a 45-60 minute round, with the time guidance the handbook gives. Use the same eight steps for every design question.

```mermaid
flowchart TD
  question["Design question<br/>45-60 minutes"]
  subgraph first_ten["First 10 minutes"]
    clarify["Step 1<br/>Clarify<br/>5-8 minutes"]
    decide_ai["Step 2<br/>Decide if AI<br/>is needed"]
    architecture["Step 3<br/>High-level<br/>architecture"]
    clarify --> decide_ai
    decide_ai --> architecture
  end
  subgraph rest_of_round["Rest of the round"]
    deep_dive["Step 4<br/>Deep-dive<br/>the hardest<br/>component"]
    evaluation["Step 5<br/>Evaluation plan"]
    security["Step 6<br/>Security and<br/>governance"]
    scale_cost["Step 7<br/>Scale, cost<br/>and latency"]
    rollout["Step 8<br/>Roll-out and<br/>evolution"]
    deep_dive --> evaluation
    evaluation --> security
    security --> scale_cost
    scale_cost --> rollout
  end
  question --> first_ten
  first_ten --> rest_of_round
```

Walkthrough:

1. **One framework for every design question.** A system design round is 45-60 minutes on a whiteboard. Use the same 8 steps whatever the question is, for example an enterprise knowledge assistant or a multi-agent workflow.
2. **Step 1: clarify for 5-8 minutes.** Ask about users, use cases, the success metric, scale (users, QPS, corpus size), latency SLO, budget, data sensitivity and regions. Spend the first 5-8 minutes here: interviewers mark you down for jumping to a vector database in minute one.
3. **Step 2: decide if AI is needed.** Say whether the problem needs AI at all, and which kind: rules, classical ML, an LLM workflow or an agent. Choose the least autonomy that solves the problem.
4. **Step 3: draw the high-level architecture.** Draw the layers: client, gateway, orchestration, retrieval and tools, models, data, observability. The handbook tells you to have this picture on the board in the first 10 minutes of any design round.
5. **Step 4: deep-dive the hardest component.** Zoom into the layer the question is really about. It is usually retrieval, agent control or serving.
6. **Step 5: evaluation plan.** Say how you will know the system works: an offline golden set, online metrics and a business KPI.
7. **Step 6: security and governance.** Cover access control, injection defence, PII and audit. Every system design answer should include a security pass, because the model is not a security boundary.
8. **Step 7: scale, cost and latency.** Give back-of-envelope numbers, then cover caching, routing and failure modes. For cost, multiply tokens per request by requests per day by price.
9. **Step 8: roll-out and evolution.** Finish with the path from MVP to v2: what you would build first and what you deliberately skip. One of the handbook's ten winning sentences is "For the MVP I'd deliberately skip X; here's when we'd add it."

Source file: `design-answer-framework.mmd`  
Illustrates: System design case studies; Reference architecture: enterprise GenAI platform

## RAG ingestion and query pipelines

The two pipelines of a RAG system: ingestion builds the index, and the query pipeline searches it to answer a question. Draw it when you are asked to design a RAG system end to end.

```mermaid
flowchart LR
  subgraph ingest["Ingestion pipeline"]
    direction TB
    load["Load"]
    parse["Parse<br/>PDFs, tables,<br/>scans, slides"]
    clean["Clean"]
    chunk["Chunk<br/>300-800 tokens,<br/>10-20% overlap"]
    enrich["Enrich metadata<br/>document ACLs"]
    embed["Embed"]
    index_docs["Index"]
    load --> parse
    parse --> clean
    clean --> chunk
    chunk --> enrich
    enrich --> embed
    embed --> index_docs
  end
  index_store["Hybrid index<br/>BM25 + vectors,<br/>ACL metadata"]
  subgraph query["Query pipeline"]
    direction TB
    rewrite["Rewrite<br/>the query"]
    filter["Pre-filter<br/>on ACLs"]
    retrieve["Retrieve<br/>from the index"]
    rerank["Rerank<br/>top 20-100,<br/>keep 3-8"]
    assemble["Assemble<br/>context"]
    generate["Generate"]
    cite["Cite"]
    validate["Validate"]
    rewrite --> filter
    filter --> retrieve
    retrieve --> rerank
    rerank --> assemble
    assemble --> generate
    generate --> cite
    cite --> validate
  end
  ingest --> index_store
  index_store --> query
```

Walkthrough:

1. **Ingestion: load the documents.** Ingestion is the first of the two pipelines: load, parse, clean, chunk, enrich metadata, embed, index. It starts by loading the source documents, for example SharePoint, Confluence and Jira in the handbook's knowledge-assistant case.
2. **Parse and clean.** Parsing has to handle PDFs, tables, scanned documents (with OCR or vision models) and slides, and the parsed text is cleaned before it is chunked. Layout-aware parsing is often the biggest quality lever in the whole system.
3. **Chunk.** Split the cleaned text into chunks. A typical start is 300-800 tokens with 10-20% overlap. Parent-child chunking retrieves on small chunks and passes the larger parent as context.
4. **Enrich metadata.** Attach metadata to every chunk, including document-level ACLs. The query pipeline uses it later to filter results by permission, tenant or time range.
5. **Embed.** Turn each chunk into a vector. Weigh dimension against cost and check multilingual and domain fit, because changing the embedding model later means paying to re-embed the corpus.
6. **The index connects the two pipelines.** The index step, the last one in ingestion, writes chunks, vectors and metadata into the index. The retrieve step in the query pipeline reads from it. In most production systems it is a hybrid index: BM25 for keywords, IDs and codes, plus dense vectors for meaning.
7. **Query: rewrite.** The query pipeline runs for every question: rewrite, retrieve with permission and metadata pre-filters, rerank, assemble context, generate, cite, validate. Query transformation covers rewriting, multi-query, HyDE and decomposition for multi-hop questions.
8. **Pre-filter on ACLs.** Enforce access control here, before anything is ranked: the ACLs carried as metadata are a condition inside the search, so only chunks this user may read are candidates. Never do it by asking the model to hide things.
9. **Retrieve.** Search the permitted part of the index with BM25 and dense vectors, then fuse the two result lists with Reciprocal Rank Fusion. BM25 catches exact terms, product codes, names and acronyms that dense models blur.
10. **Rerank.** Run a cross-encoder or an LLM reranker over the top 20-100 results and keep the top 3-8. It is usually the cheapest big quality gain. Hybrid search plus a reranker gives the best quality per rupee, for an extra 50-200 ms.
11. **Assemble context and generate.** Put the 3-8 chunks you kept into the prompt and generate the answer from them. Context is a budget: every token costs money and attention, so you do not pass everything you retrieved.
12. **Cite and validate.** The answer cites the sources it used and is validated before it goes back to the user. The handbook's one-line rule for data is that every answer is traceable to a source.

Source file: `rag-pipeline.mmd`  
Illustrates: Module 4 — RAG architecture

## Debugging wrong RAG answers

A decision flow that finds whether a wrong answer comes from ingestion, retrieval or generation. Use it when you are asked "Your RAG answers are wrong. How do you debug?"

```mermaid
flowchart TD
  wrong_answers["RAG answers<br/>are wrong"]
  separate["Separate<br/>retrieval from<br/>generation"]
  retrieval_check{"Recall@k and<br/>context<br/>relevance OK?"}
  inspect_chunks["Inspect parsing<br/>and chunks"]
  chunk_check{"Answer in a<br/>usable chunk?"}
  fix_ingestion["Fix parsing<br/>and chunking"]
  fix_retrieval["Fix retrieval<br/>before blaming<br/>the model"]
  faithfulness_check{"Faithful to<br/>the context?"}
  fix_generation["Fix generation:<br/>ground answer<br/>in the context"]
  answer_check["Check answer<br/>relevance and<br/>citations"]
  golden_set["Add the case to<br/>the golden set<br/>and re-run"]
  wrong_answers --> separate
  separate --> retrieval_check
  retrieval_check -- "no" --> inspect_chunks
  inspect_chunks --> chunk_check
  chunk_check -- "no" --> fix_ingestion
  chunk_check -- "yes" --> fix_retrieval
  retrieval_check -- "yes" --> faithfulness_check
  faithfulness_check -- "no" --> fix_generation
  faithfulness_check -- "yes" --> answer_check
  fix_ingestion --> golden_set
  fix_retrieval --> golden_set
  fix_generation --> golden_set
  answer_check --> golden_set
```

Walkthrough:

1. **Start from the wrong answers.** Collect the questions the system answered wrongly. Do not swap the model yet: the handbook's rule for retrieval is to fix retrieval before blaming the model.
2. **Separate retrieval from generation.** For each failing question, look at two things separately: the context that was retrieved, and the answer generated from it. The fix is different depending on which half failed.
3. **Check retrieval first.** Measure recall@k and context relevance: did the chunks that hold the answer come back in the top k, and are the retrieved chunks about the question? Module 8 lists the same pair as context precision and recall.
4. **Retrieval failed: inspect parsing and chunks.** Open the parsed text and the chunks of the source document. Look hardest at tables, scanned pages and slides: tables in PDFs are a named watch-out, and layout-aware parsing is often the biggest quality lever.
5. **Is the answer in a usable chunk?** Look for the passage that answers the question. It may be missing, garbled by the parser, or split so that no single chunk carries it.
6. **No: fix parsing and chunking.** Fix the parser for that document type or change the chunking. Start from 300-800 tokens with 10-20% overlap and run experiments on retrieval metrics. Parent-child chunking decouples retrieval size from context size.
7. **Yes: fix retrieval.** The chunk exists but search did not return it. Add BM25 next to dense vectors for exact terms, codes and names, and rerank the top 20-100. Hybrid search plus a reranker is the handbook's default before anything fancier.
8. **Retrieval is fine: check faithfulness.** Now look at generation. Faithfulness, also called groundedness, asks whether the answer is supported by the context that was retrieved.
9. **Not faithful: fix generation.** The right context was there and the answer did not stick to it. Work on the generation half: how the context is assembled, citations to the provided text, and an "I don't know" when the context has no answer.
10. **Faithful: check relevance and citations.** The remaining generation metrics are answer relevance and citation correctness. Does the answer address the question that was asked, and do its citations point to the chunks that support it?
11. **Add the case to the golden set.** Add each failing question, with its expected answer, to the golden set and re-run the set after the fix. A golden set starts at 50-500 cases and grows from production failures, and every change is measured against it.

Source file: `rag-debugging.mmd`  
Illustrates: Module 4 — RAG architecture; Module 8 — Evaluation and observability

## Agent loop with budgets and an approval gate

The loop an agent runs (observe, think and plan, act, observe the result) with the checks that bound it: a human approval gate before irreversible actions, and budgets that stop the run. Draw it when you are asked how you bound an agent's autonomy.

```mermaid
flowchart TD
  budgets["Set budgets:<br/>steps, tokens,<br/>cost, timeout"]
  observe["Observe"]
  plan["Think and plan<br/>the next action"]
  irreversible_check{"Irreversible<br/>action?"}
  approval_gate{"Human<br/>approves?"}
  act["Act<br/>tool call"]
  observe_result["Observe<br/>the result"]
  done_check{"Task done?"}
  budget_check{"Budget hit or<br/>loop detected?"}
  finish["Done"]
  stop_run["Stop the run<br/>kill switch,<br/>alerting"]
  budgets --> observe
  observe --> plan
  plan --> irreversible_check
  irreversible_check -- "no" --> act
  irreversible_check -- "yes" --> approval_gate
  approval_gate -- "approved" --> act
  approval_gate -- "rejected" --> observe_result
  act --> observe_result
  observe_result --> done_check
  done_check -- "yes" --> finish
  done_check -- "no" --> budget_check
  budget_check -- "no, repeat" --> plan
  budget_check -- "yes" --> stop_run
```

Walkthrough:

1. **Give the run its budgets.** Before the loop starts, set max steps, max tokens, max cost and a wall-clock timeout. Every agent gets a step, token and cost budget plus a kill switch. Without them, one run can loop forever or burn ₹1 lakh overnight.
2. **Observe.** The agent loop is observe, think and plan, act, observe the result, then repeat until done or a budget is hit. It starts by taking in the task and the current state.
3. **Think and plan.** The model chooses the next action. That is the difference from a workflow: a workflow has a fixed code path with LLM steps, an agent lets the model choose the next action in a loop.
4. **Is the action irreversible?** Before the tool call, check in code whether the action is irreversible or high-impact: payments, emails, deletes, deploys. The check sits outside the model because the model is not a security boundary.
5. **Human approval gate.** An irreversible action waits until a person approves it. You gain safety and pay for it in speed, and the approver needs a UX. The handbook does not say what a rejection does: in this diagram the tool is not called and the rejection is the result the agent observes, so the next attempt still passes the budget check.
6. **Act: the tool call.** The agent calls the tool. Good tools are narrow, typed and idempotent, so a retry after a failure does not repeat the side effect.
7. **Observe the result.** The tool result, or the approver's rejection, goes back to the model for the next round. Verify each step and checkpoint state here: with 95% per-step reliability, a 10-step chain succeeds only about 60% of the time.
8. **Is the task done?** The loop repeats until the task is done or a budget is hit, so ask this after every result. If the task is not done, the run checks its budget before it goes round again.
9. **Done.** The loop ends and the agent returns its result. Record what the run took: Module 8 lists task success rate, steps per task, and cost and time per task among the agent metrics.
10. **Budget hit or loop detected?** Compare the run with its stop conditions: max steps, max tokens, max cost, wall-clock timeout and loop detection. Inside the budget, the loop repeats from think and plan. Every way back to planning passes this check, which is what keeps the loop bounded.
11. **Stop the run.** When a budget is hit or a loop is detected, the run stops. A kill switch ends it, alerting tells a person, and per-tenant quotas cap the spend across runs.

Source file: `agent-loop.mmd`  
Illustrates: Module 5 — Agentic and multi-agent systems, MCP and A2A

## Choosing rules, classical ML, an LLM workflow or an agent

A decision flow for step 2 of the design framework: it tries rules, classical ML, an LLM workflow and an agent in that order, least autonomy first, and stops at the first one that solves the problem. Draw it when you are asked when you would not use an LLM, or how you decide between a workflow and an agent.

```mermaid
flowchart TD
  problem["Decide if AI<br/>is needed and<br/>which kind"]
  rules_check{"Deterministic<br/>rules solve it?"}
  rules["Rules<br/>no model"]
  tabular_check{"Tabular<br/>prediction with<br/>labelled data?"}
  constraints_check{"Strict latency,<br/>explainability<br/>or high volume?"}
  classical_ml["Classical ML"]
  flowchart_check{"Can you draw<br/>the flowchart?"}
  workflow["LLM workflow<br/>fixed code path"]
  agent["Agent<br/>model chooses<br/>the next action"]
  least_autonomy["Least autonomy<br/>that solves<br/>the problem"]
  problem --> rules_check
  rules_check -- "yes" --> rules
  rules_check -- "no" --> tabular_check
  tabular_check -- "yes" --> classical_ml
  tabular_check -- "no" --> constraints_check
  constraints_check -- "yes" --> classical_ml
  constraints_check -- "no" --> flowchart_check
  flowchart_check -- "yes" --> workflow
  flowchart_check -- "no" --> agent
  rules --> least_autonomy
  classical_ml --> least_autonomy
  workflow --> least_autonomy
  agent --> least_autonomy
```

Walkthrough:

1. **Step 2 of the design framework.** After you clarify requirements, decide if AI is needed and which kind: rules, classical ML, an LLM workflow or an agent. Go through them in that order, from least to most autonomy.
2. **Do deterministic rules solve it?** Deterministic rules are on the handbook's list of cases where you would not use an LLM. In the customer support case study, a policy engine written in code decides refund eligibility, not the model.
3. **Rules.** Write the rules as plain code and use no model. The handbook gives the same advice for reliable agents: deterministic code where possible.
4. **Tabular prediction with labelled data?** Forecasting, churn and fraud are structured prediction problems. If you have labelled tabular data, the pattern is classical ML first.
5. **Strict latency, explainability or high volume?** The handbook gives three more reasons not to use an LLM: strict latency under 50 ms, a regulated decision that needs explainability, and very high volume where cost per call dominates. It does not name the alternative. With rules already ruled out, this diagram sends all three to classical ML, which the handbook credits with lower cost, lower latency and explainability.
6. **Classical ML.** Gradient-boosted trees such as XGBoost and LightGBM beat LLMs on cost, latency and explainability for tabular data. For high-volume text classification, an embedding plus a classifier is fast and cheap at inference.
7. **Can you draw the flowchart?** The problem needs an LLM, so the choice is now workflow or agent. If you can draw the flowchart, the path is known in advance and a workflow is enough.
8. **LLM workflow.** A workflow has a fixed code path with LLM steps, so it is predictable and testable. It is the handbook's default: start with a workflow and only add agent autonomy where the path cannot be known in advance.
9. **Agent.** Use an agent for open-ended paths, where the model has to choose the next action in a loop. Weigh cost, latency, testability and blast radius first: a single autonomous agent is powerful, and the hardest pattern to bound and test.
10. **The least autonomy that solves the problem.** Every branch ends on the same rule: use the least autonomy that solves the problem. The anti-pattern interviewers listen for is an agent for a problem a 5-step workflow solves.

Source file: `choose-the-approach.mmd`  
Illustrates: Module 1 — ML and deep learning foundations; Module 5 — Agentic and multi-agent systems, MCP and A2A; System design case studies; Design patterns catalog

## Releasing a new model or prompt version safely

The release path for a prompt, model or retrieval change: offline eval gate, shadow traffic, a 1-5% canary watched on online metrics, then automated rollback or a pinned version. Draw it when you are asked how you release a new model version safely.

```mermaid
flowchart TD
  new_version["New version<br/>prompt + model<br/>+ retrieval<br/>config"]
  eval_gate{"Passes offline<br/>eval gate?"}
  no_release["No release<br/>fix and re-run<br/>the evals"]
  shadow["Shadow traffic<br/>no user impact"]
  shadow_check{"As good as the<br/>current one?"}
  canary["Canary<br/>1-5% of traffic"]
  metrics_check{"Online metrics<br/>hold up?"}
  rollback["Automated<br/>rollback"]
  pin_version["Pin the version"]
  new_version --> eval_gate
  eval_gate -- "no" --> no_release
  eval_gate -- "yes" --> shadow
  shadow --> shadow_check
  shadow_check -- "no" --> no_release
  shadow_check -- "yes" --> canary
  canary --> metrics_check
  metrics_check -- "no" --> rollback
  metrics_check -- "yes" --> pin_version
```

Walkthrough:

1. **Version the change as one unit.** Prompt, model and retrieval config are versioned and released together. A change to any one of the three is a new version and takes the same path.
2. **Offline eval gate.** Run the golden set in CI/CD and compare the new version with the current one. The gate applies to any prompt, model or retrieval change. It prevents regressions, and the price is maintaining the eval set.
3. **Fail: no release.** A version that fails does not ship. The handbook's one-line rule for quality is "No eval, no release". Fix the regression and run the evals again.
4. **Shadow traffic.** Send real production requests to the new version without showing its answers to users. You see how it behaves on real traffic with no user impact, at double the cost while it runs. Use it for a risky model swap.
5. **Compare with the current version.** Judge the shadow outputs against the current version's outputs. Pairwise A/B judging is more reliable than absolute scores when you compare two versions.
6. **Canary at 1-5%.** Give the new version 1-5% of live traffic. If it is worse than the evals and the shadow run suggested, only a small share of users see it.
7. **Watch online metrics.** Watch the online signals for the canary: thumbs up and down, edits, retries, abandonment, escalation to a human and resolution rate, next to latency and cost.
8. **Automated rollback.** If the metrics drop, roll back automatically. Because prompt, model and retrieval config are versioned together, you can be back on the previous version in minutes.
9. **Pin the version.** When the metrics hold, pin the version you released. Pinning stops a vendor's silent model update from changing behaviour, and scheduled eval runs against the production config plus online metric alerts catch it if quality drops later.

Source file: `safe-release.mmd`  
Illustrates: Module 7 — LLMOps, serving, cost and latency; Module 8 — Evaluation and observability

## Reference architecture: enterprise GenAI platform

The handbook's reference picture: five layers from channels down to the data foundation, plus three cross-cutting concerns. Draw it in the first 10 minutes of any design round, then zoom into the layer the question is really about.

```mermaid
flowchart TD
  channels["Channels<br/>web, mobile,<br/>chat widget,<br/>IDE, Slack,<br/>partner APIs"]
  gateway["AI gateway and<br/>policy layer<br/>auth, quotas,<br/>routing, cache,<br/>guardrails"]
  orchestration["Orchestration<br/>workflows,<br/>agents, memory,<br/>budgets,<br/>approval gates"]
  subgraph capabilities["Capabilities"]
    direction LR
    retrieval["Retrieval<br/>hybrid index,<br/>reranker, ACL<br/>pre-filter"]
    tools["Tools via MCP<br/>business APIs,<br/>SQL, search,<br/>sandboxed code"]
    models["Models<br/>frontier APIs,<br/>open-weight,<br/>LoRA adapters"]
    retrieval ~~~ tools
    tools ~~~ models
  end
  data_foundation["Data foundation<br/>lakehouse,<br/>CDC pipelines,<br/>vector database<br/>and lineage"]
  subgraph cross_cutting["Cross-cutting, wired into every layer above"]
    direction LR
    evaluation["Evaluation<br/>golden sets,<br/>LLM judges,<br/>eval gate"]
    observability["Observability<br/>traces, latency,<br/>cost, feedback"]
    governance["Governance<br/>model registry,<br/>audit logs,<br/>risk tiers"]
    evaluation ~~~ observability
    observability ~~~ governance
  end
  channels --> gateway
  gateway --> orchestration
  orchestration --> capabilities
  capabilities --> data_foundation
  data_foundation ~~~ cross_cutting
```

Walkthrough:

1. **Channels.** Requests arrive from web and mobile apps, an embeddable chat widget, an IDE plugin, Slack and Teams, and partner APIs. Whatever the channel, every request passes the gateway.
2. **AI gateway and policy layer.** The gateway handles auth and user identity, quotas and rate limits, model routing and failover, response and semantic caching, input and output guardrails, PII redaction, prompt-injection filters and cost tagging per tenant. If a design has no gateway, interviewers will ask why.
3. **Orchestration.** This layer runs the workflows and agents. It holds the prompt registry, context assembly, session and long-term memory, durable state and checkpoints, step and cost budgets, and human approval gates.
4. **Capabilities: retrieval.** Retrieval is a hybrid index plus a reranker, with an ACL pre-filter and citations. This is where permissions are enforced, outside the model.
5. **Capabilities: tools via MCP.** Tools reach business APIs, SQL and search through MCP. Code execution runs in a sandbox.
6. **Capabilities: models.** The model layer mixes frontier APIs, open-weight models served on vLLM and LoRA adapters. The gateway above it routes each request to one of them.
7. **Data foundation.** Underneath sit the lakehouse and document stores, ingestion and CDC pipelines, the vector database and embedding versions, the semantic layer and catalogue, lineage from answer to source, and retention and deletion.
8. **Cross-cutting: evaluation.** Evaluation is wired into every layer above: golden sets, LLM judges and an eval gate in CI/CD.
9. **Cross-cutting: observability.** Observability means traces per call and per tool, with latency, cost and feedback recorded for each.
10. **Cross-cutting: governance.** Governance covers the model registry, audit logs, risk tiers and red-teaming. Map any case study onto these layers to check you have not skipped evaluation, observability or governance.

Source file: `reference-architecture.mmd`  
Illustrates: Reference architecture: enterprise GenAI platform
