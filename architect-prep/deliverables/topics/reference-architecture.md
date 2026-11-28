# Reference architecture: enterprise GenAI platform: visual topics

2 topics. Each has a short explanation, a design diagram you can paste anywhere Mermaid is drawn, and a scenario that walks the diagram step by step. The scenarios are illustrations written for study, not real cases.

## Five layers and three cross-cutting concerns

An enterprise GenAI platform is five layers: channels, an AI gateway and policy layer, orchestration, capabilities (retrieval, tools, models) and the data foundation. Evaluation, observability and governance are wired into every one of them.

```mermaid
flowchart TD
  n_channels["Channels<br/>web, widget, IDE, Slack, APIs"]
  n_gateway["AI gateway and policy layer<br/>auth, quotas, routing, guardrails"]
  n_orch["Orchestration<br/>workflows, agents, memory, budgets"]
  n_retrieval[("Retrieval<br/>hybrid index, ACL pre-filter")]
  n_tools["Tools via MCP<br/>business APIs, SQL, sandbox"]
  n_models["Models<br/>frontier, open-weight, LoRA"]
  n_data[("Data foundation<br/>lakehouse, CDC, vectors, lineage")]
  n_cross["Cross-cutting<br/>eval, observability, governance"]
  n_channels -->|"every request"| n_gateway
  n_gateway --> n_orch
  n_orch --> n_retrieval
  n_orch --> n_tools
  n_orch --> n_models
  n_retrieval --> n_data
  n_tools --> n_data
  n_channels -.-x|"blocked: direct call"| n_models
  n_gateway -.->|"traces, cost tags"| n_cross
  n_orch -.->|"evals, audit"| n_cross
```

**Scenario: One platform behind thirty apps.** A 12,000-person insurer runs one GenAI platform behind 30 internal apps. A claims handler asks the Teams bot whether a storm-damage claim is covered.

1. **Channels, AI gateway and policy layer**: The question leaves the Teams bot. Like every request from all 30 apps, it enters the platform through the one gateway.
2. **AI gateway and policy layer, Orchestration**: The gateway checks who is asking and the team's quota, redacts a policy number, tags the cost to the claims team and hands the request to orchestration.
3. **Orchestration, Retrieval, Data foundation**: Orchestration assembles the context. Retrieval runs a hybrid search over the data foundation, pre-filtered to what this handler may read.
4. **Orchestration, Tools via MCP, Models**: Orchestration calls a claims API through MCP for the policy's status, then the routed model answers with citations in 3.1 s.
5. **Channels, Models** *(what goes wrong)*: A new team wires its app straight to a model API to ship faster: no quota, no redaction, no cost tag. Its $9,000 month shows on nobody's dashboard.
6. **AI gateway and policy layer, Cross-cutting** *(the design answers)*: The direct route is closed. Through the gateway, every call leaves a trace and a cost tag, and prompt changes pass the eval gate before release.

**Result.** All 30 apps share one path: quotas, redaction and cost tags apply to every call, and the one direct integration, $9,000 a month unseen, now sits behind the gateway.

> Say it in the interview: Every request passes the gateway, and permissions are enforced outside the model: that is the picture I draw first.

## Draw it first, then zoom in

In a design round, draw the reference picture in the first 10 minutes, then zoom into the layer the question is really about. Mapping the case onto every layer shows what you skipped: usually evaluation, observability or governance.

```mermaid
flowchart LR
  n_prompt["Design prompt<br/>45-60 minutes"]
  n_picture["Reference picture<br/>five layers, three concerns"]
  n_map["Map the case<br/>each part gets a layer"]
  n_cross["Cross-cutting check<br/>eval, observability, governance"]
  n_zoom{"Which layer is it about?"}
  n_deep["Deep-dive<br/>the layer that carries the risk"]
  n_others["Other layers<br/>one line each"]
  n_prompt -->|"first 10 minutes"| n_picture
  n_picture --> n_map
  n_map -.->|"anything skipped?"| n_cross
  n_map --> n_zoom
  n_zoom -->|"go deep"| n_deep
  n_zoom --> n_others
```

**Scenario: Three empty boxes at minute ten.** A 45-minute round. The prompt: a support agent that issues refunds for a retailer with 1 million conversations a month.

1. **Design prompt, Reference picture**: After 8 minutes of requirements the candidate draws the five layers and the cross-cutting strip, before any detail.
2. **Reference picture, Map the case**: Each part of the case gets a place: the intent router and the refund agent in orchestration, policy answers in retrieval, order lookups as tools.
3. **Map the case, Cross-cutting check** *(what goes wrong)*: The map shows three empty boxes: no eval set for refund decisions, no trace per tool call, no audit log. "How do you know it works?" has no answer.
4. **Map the case, Cross-cutting check** *(the design answers)*: One line fills each: a golden set of 300 past refund cases, a trace for every call, an audit log of every approval.
5. **Which layer is it about?, Deep-dive, Other layers**: The question is really about control of the refund action, so the deep-dive goes to orchestration. Every other layer keeps its one line.

**Result.** With the picture drawn by minute 10, the candidate spends 15 minutes on the one hard layer and still names an eval set, traces and an audit log.

> Say it in the interview: Let me draw the layers first; then I will go deep on the one this question is really about.
