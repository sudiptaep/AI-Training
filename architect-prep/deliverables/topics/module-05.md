# Module 5 — Agentic and multi-agent systems, MCP and A2A: visual topics

13 topics. Each has a short explanation, a design diagram you can paste anywhere Mermaid is drawn, and a scenario that walks the diagram step by step. The scenarios are illustrations written for study, not real cases.

## Workflow vs agent

A workflow is a fixed code path with LLM steps in it. An agent lets the model choose the next action in a loop, which costs more, runs slower and is harder to test.

```mermaid
flowchart LR
  n_task["Task"]
  n_choice{"Path known up front?<br/>can you draw the flowchart?"}
  n_workflow["Workflow<br/>code fixes the order"]
  n_llm["LLM step<br/>extract, classify, draft"]
  n_agent["Agent<br/>model picks next action"]
  n_tools["Tools"]
  n_result[("Result")]
  n_task --> n_choice
  n_choice -->|"yes"| n_workflow
  n_choice -->|"no"| n_agent
  n_workflow -->|"calls"| n_llm
  n_agent -->|"loop"| n_tools
  n_workflow --> n_result
  n_agent --> n_result
```

**Scenario: The claims agent that skipped a check.** An insurer handles 6,000 motor claims a day. Its first build sends every claim to an agent that decides for itself what to do next.

1. **Task, Agent, Tools** *(what goes wrong)*: Every claim goes to the agent. It takes about 9 model calls and 40 seconds, and in 4% of runs it skips the policy check.
2. **Path known up front?**: The architect asks: can we draw the flowchart? For 95% of claims, yes: extract fields, check the policy, compute the payout, draft the letter.
3. **Workflow, LLM step** *(the design answers)*: Those claims move to a workflow. Code fixes the order and runs the policy check; an LLM only extracts fields and drafts the letter.
4. **Path known up front?, Agent, Tools**: The other 5%, such as claims with a third party or a police report, go to the agent. It picks its own tools, but code still runs the policy check before any payout.
5. **Result**: Both paths write the same result record, so downstream systems do not care which one ran.

**Result.** Median handling time falls from 40 s to 8 s and cost per claim by about 70%. The policy check is never skipped, because code runs it.

> Say it in the interview: If I can draw the flowchart it is a workflow; agents are for paths that truly cannot be known in advance.

## The agent loop

An agent is a loop: the model reads the context, picks an action, a tool runs it, and the result goes back into the context. It ends when the task is done or a budget is hit, so cost and latency vary from run to run.

```mermaid
flowchart TD
  n_task["Task"]
  n_context[("Context window<br/>task + results so far")]
  n_llm["LLM<br/>think, choose next action"]
  n_check{"Done or budget hit?<br/>e.g. max 15 steps"}
  n_tool["Tool call<br/>act"]
  n_answer["Final answer"]
  n_task --> n_context
  n_context -->|"observe"| n_llm
  n_llm -->|"proposed action"| n_check
  n_check -->|"continue"| n_tool
  n_tool -->|"result"| n_context
  n_check -->|"stop"| n_answer
```

**Scenario: Wi-Fi keeps dropping in the library.** A university IT helpdesk agent handles 1,200 tickets a week. A student writes: "Wi-Fi keeps dropping in the library."

1. **Task, Context window**: The ticket goes into the context, next to the descriptions of the tools the agent may call.
2. **LLM, Done or budget hit?, Tool call**: Think: is it the laptop or the network? Act: the model asks for get_device_status, the step count is fine, and the tool runs.
3. **Context window** *(what goes wrong)*: The tool returns an error: device not registered. Nothing crashes; the error text enters the context as the next observation.
4. **LLM, Done or budget hit?, Tool call** *(the design answers)*: The model reads the error and changes course: it calls get_access_point_health, which reports 2 of the library's 6 access points down.
5. **Context window, LLM**: That result is the last observation the model needs: this is a network fault, not the student's laptop.
6. **Done or budget hit?, Final answer**: No further tool call is proposed, so the loop stops after 2 tool calls, well inside its 15-step budget, and the agent replies.

**Result.** The ticket closes in 20 seconds. Nobody scripted that path: the model chose each action from the result of the one before.

> Say it in the interview: Observe, think, act, observe the result, and repeat until the task is done or the budget is hit.

## Tool design

A tool is a function the agent may call, described to the model by a name, a typed schema and a short description. The model sees only that description, so vague or overlapping tools cause wrong calls.

```mermaid
flowchart LR
  n_catalog[("Tool catalog<br/>8 clear tools, not 40")]
  n_agent["Agent"]
  n_schema["Typed schema check<br/>rejects bad arguments"]
  n_tool["refund_order<br/>one job, returns few fields"]
  n_idem[("Idempotency keys<br/>retry returns first result")]
  n_api["Payments API"]
  n_catalog -->|"names + descriptions"| n_agent
  n_agent -->|"tool call"| n_schema
  n_schema -->|"valid"| n_tool
  n_schema -.->|"helpful error"| n_agent
  n_tool -.->|"check key"| n_idem
  n_tool -->|"refund"| n_api
```

**Scenario: Forty tools and a double refund.** An online grocer's support agent handles 3,000 refund requests a day. It started with 40 tools copied one-to-one from internal APIs.

1. **Tool catalog, Agent** *(what goes wrong)*: Three different tools look up an order. The agent picks the wrong one in 12% of runs and gets 4,000 tokens of raw JSON back.
2. **Tool catalog, Agent** *(the design answers)*: The team cuts the catalog to 8 tools: one clear name per job, each returning only the fields the agent needs.
3. **Agent, Typed schema check**: The agent calls refund_order with amount "18,40". The schema check rejects it and says why: amount must be a number such as 18.40.
4. **refund_order, Payments API** *(what goes wrong)*: The corrected call passes, but the payments API times out. The agent cannot tell whether the money moved, so it calls again.
5. **refund_order, Idempotency keys** *(the design answers)*: Both calls carry the same idempotency key, built from the ticket and order IDs, so the tool finds the first refund and returns it instead of paying twice.

**Result.** Wrong-tool calls fall from 12% to 2%, tokens per ticket halve, and duplicate refunds drop to zero.

> Say it in the interview: Fewer, better tools beat many overlapping ones: narrow, well named, typed, idempotent, with errors the model can act on.

## Agent memory

Short-term memory is the context window, working memory is a scratchpad of task state, and long-term memory is a store that outlives the session: episodic (what happened) and semantic (facts). Scope it per user, or one user's data leaks to another.

```mermaid
flowchart LR
  n_user["User A"]
  n_agent["Agent<br/>context window: short-term"]
  n_scratch[("Scratchpad<br/>working: task state")]
  n_policy["Write policy<br/>what to keep, PII filtered"]
  n_filter["User filter<br/>user_id = A only"]
  n_store[("Long-term store<br/>episodic + semantic")]
  n_other[("User B's memories")]
  n_user -->|"message"| n_agent
  n_agent -->|"task state"| n_scratch
  n_agent -->|"recall"| n_filter
  n_filter -->|"user A only"| n_store
  n_agent -->|"save this?"| n_policy
  n_policy -->|"write"| n_store
  n_other -.-x|"blocked: denied"| n_filter
```

**Scenario: "Same as last time, please".** A hotel chain's booking assistant talks to 50,000 guests a month. A returning guest opens a chat and types: "Same as last time, please."

1. **User A, Agent**: Nothing in this session's context window says what "last time" was. The agent has to recall it from long-term memory.
2. **Agent, User filter** *(what goes wrong)*: Version one had no user filter: it searched the whole store by similarity alone. A test query for one guest brought back another guest's room preferences.
3. **User filter, Long-term store, User B's memories** *(the design answers)*: Now every recall passes the user filter first: only memories tagged with this guest's ID can be candidates.
4. **Long-term store, Agent, Scratchpad**: The agent recalls "quiet room, feather-free pillows" and keeps dates, hotel and price in its scratchpad while it books.
5. **Write policy, Long-term store**: Afterwards the write policy saves the stay as a new episode and refuses to keep the card number the guest typed.

**Result.** A 200-case cross-user test returns zero foreign memories, and repeat guests finish a booking in 3 turns instead of 7.

> Say it in the interview: Long-term memory is a per-user scoped store with an explicit write policy, and every recall filters by user.

## Planning and re-planning

ReAct thinks and acts one step at a time; plan-and-execute writes the whole plan first so a cheaper model can run the steps; tree search tries several branches. Plans go stale, so a failed step must go back to the planner.

```mermaid
flowchart LR
  n_goal["Goal"]
  n_planner["Planner<br/>large model, writes the plan"]
  n_plan[("Plan<br/>ordered step list")]
  n_executor["Executor<br/>small model, one step"]
  n_tools["Tools"]
  n_check{"Step worked?"}
  n_goal --> n_planner
  n_planner -->|"writes"| n_plan
  n_plan -->|"next step"| n_executor
  n_executor -->|"calls"| n_tools
  n_executor -->|"step result"| n_check
  n_check -.->|"yes: continue"| n_plan
  n_check -.->|"no: re-plan"| n_planner
```

**Scenario: The annual report that had moved.** A market research firm's agent builds competitor briefings. One briefing takes about 15 steps: search, download, extract, compare, write.

1. **Goal, Planner, Plan**: An analyst asks for a briefing on three rivals. The large planner model writes a 15-step plan in a single call.
2. **Executor, Tools**: A small, cheap executor model takes the steps one at a time, calling search and download tools.
3. **Tools, Step worked?** *(what goes wrong)*: Step 6, download rival B's annual report, fails: the page has moved. Steps 7 to 9 assume that file exists.
4. **Step worked?, Planner** *(the design answers)*: The failure goes back to the planner, which rewrites steps 6 to 9 to use the regulator's filing instead.
5. **Plan, Executor, Step worked?**: The executor runs the revised steps. Each one passes its check, and the briefing covers all three rivals.

**Result.** Two planner calls plus about 15 cheap executor calls cost roughly 60% less than the large model at every step, and no briefing ships with a rival missing.

> Say it in the interview: Plan-and-execute buys a cheaper executor for long tasks, but plans go stale, so I re-plan on failure.

## Multi-agent topologies

A topology is who talks to whom: a supervisor handing subtasks to workers, a hierarchy of supervisors, a fixed pipeline, peers in a swarm, or agents that debate. Every hand-off adds cost and a chance of error, so use the fewest agents that work.

```mermaid
flowchart LR
  n_request["Request"]
  n_orch["Orchestrator<br/>splits work, merges results"]
  n_w1["Clause worker<br/>own clean context"]
  n_w2["Risk worker"]
  n_w3["Precedent worker"]
  n_verify["Verifier<br/>checks every result"]
  n_request -->|"task"| n_orch
  n_orch -->|"subtask"| n_w1
  n_orch -->|"subtask"| n_w2
  n_orch -->|"subtask"| n_w3
  n_w1 --> n_verify
  n_w2 --> n_verify
  n_w3 -->|"summary"| n_verify
  n_verify -.->|"pass or retry"| n_orch
```

**Scenario: Ten agents in a row, 60% right.** A law firm reviews 400 supplier contracts a month. Its first design chained 10 agents; at 95% per hand-off only about 60% of memos came out right.

1. **Request, Orchestrator**: In the redesign a lawyer uploads a 90-page contract, and one orchestrator splits the review into three independent subtasks.
2. **Clause worker, Risk worker, Precedent worker** *(the design answers)*: Three specialist workers run in parallel, each in its own clean context. A result is now 3 hops from the lawyer, not 10.
3. **Precedent worker, Verifier** *(what goes wrong)*: The precedent worker cites a case that does not exist. Its summary reads well, so the orchestrator alone would accept it.
4. **Verifier, Orchestrator, Precedent worker** *(the design answers)*: The verifier checks each citation against the case database and fails the result. The orchestrator re-runs only that worker.
5. **Verifier, Orchestrator**: All three results pass, and the orchestrator merges them into one memo for the lawyer.

**Result.** Memos passing partner review rise from about 60% to 94%. The price: extra tokens for the checks, and an orchestrator that is a single point of failure.

> Say it in the interview: At 95% per step a 10-step chain succeeds about 60% of the time, so I use fewer hops and verify after each one.

## State and durability

A long agent run saves its state after every step, so a crash, a deploy or a timeout resumes from the last checkpoint instead of starting again. Durable execution engines (Temporal, step functions, LangGraph checkpointers) do this for you.

```mermaid
flowchart LR
  n_request["Run request<br/>long job, many steps"]
  n_engine["Durable engine<br/>Temporal, step functions"]
  n_worker["Agent worker<br/>holds no state itself"]
  n_llm["LLM"]
  n_tools["Tools<br/>idempotent side effects"]
  n_store[("Checkpoint store<br/>state after every step")]
  n_request -->|"start run"| n_engine
  n_engine -->|"run next step"| n_worker
  n_worker --> n_llm
  n_worker --> n_tools
  n_worker -->|"checkpoint"| n_store
  n_store -.->|"resume point"| n_engine
```

**Scenario: The deploy that hit step 23.** A pharmaceutical company's literature-review agent reads 300 papers per run. One run is 40 steps and takes about 3.5 hours.

1. **Run request, Durable engine, Agent worker**: A scientist starts a review. The engine hands the run to a worker, one step at a time.
2. **Agent worker, LLM, Checkpoint store**: After each step, such as reading a batch of papers with the LLM, the worker saves its state: notes so far and the next step number.
3. **Agent worker** *(what goes wrong)*: At step 23, two hours in, a routine deploy kills the worker. With state held only in memory, the run would start again from zero.
4. **Checkpoint store, Durable engine, Agent worker** *(the design answers)*: The engine sees that step 23 never finished, reads the step-22 checkpoint and schedules step 23 on a fresh worker.
5. **Agent worker, Tools**: Step 23 had already written one results row before the crash. The write carries an idempotency key, so repeating it changes nothing.

**Result.** The run finishes about 5 minutes late instead of 2 hours late, with none of the first 22 steps repeated and no duplicate rows.

> Say it in the interview: Checkpoint after every step and keep side effects idempotent, so a run can resume without redoing or repeating work.

## Human-in-the-loop approval

The agent pauses and asks a person before an action that cannot be undone, or when its confidence is low. The gate buys safety but slows the run and needs a good approval screen, so place it only where a mistake is costly.

```mermaid
flowchart LR
  n_agent["Agent<br/>proposes an action"]
  n_risk{"Irreversible or unsure?"}
  n_auto["Reversible action<br/>draft, look up, label"]
  n_gate["Approval gate<br/>run paused, state saved"]
  n_approver["Approver<br/>approve, edit or reject"]
  n_write["Irreversible action<br/>pay, send, delete"]
  n_audit[("Audit log")]
  n_agent -->|"proposed action"| n_risk
  n_risk -->|"no"| n_auto
  n_risk -->|"yes"| n_gate
  n_gate -->|"review request"| n_approver
  n_approver -->|"approve"| n_write
  n_approver -.->|"reject + reason"| n_agent
  n_approver -.->|"decision"| n_audit
```

**Scenario: The bank details that changed yesterday.** A logistics company's accounts-payable agent handles 900 supplier invoices a week: it matches them to purchase orders and prepares payments.

1. **Agent, Irreversible or unsure?, Reversible action**: The agent matches an invoice to its purchase order and drafts a payment entry. A draft can be undone, so it runs with no wait.
2. **Agent, Irreversible or unsure?** *(what goes wrong)*: Next it proposes paying 48,000 to a supplier whose bank details changed yesterday. A sent payment cannot be pulled back.
3. **Approval gate, Approver** *(the design answers)*: Payments are irreversible, so the run pauses at the gate. The approver sees the invoice, the changed details and the agent's reasoning.
4. **Approver, Agent**: She rejects it with a reason: confirm the new account by phone first. The agent resumes from its saved state with that instruction.
5. **Approver, Audit log**: The call shows the change request was fraud. Nothing is paid, and the log records who rejected the payment and why.
6. **Approver, Irreversible action**: Genuine payments wait at the same gate. When she approves one, the payment tool runs at once.

**Result.** About 6% of actions wait for a person, for a median of 4 minutes; the rest run straight through. A fraudulent 48,000 payment never left the account.

> Say it in the interview: Approval gates go on irreversible actions and low-confidence cases; everything else runs without waiting.

## Budgets and stop conditions

An agent loop has no guaranteed end, so the runtime enforces hard limits outside the model: maximum steps, tokens, cost and wall-clock time, plus detection of repeated actions. Without them, one stuck run can burn money all night.

```mermaid
flowchart LR
  n_agent["Agent loop<br/>proposes next action"]
  n_budget["Budget check<br/>steps, tokens, cost, time"]
  n_loop["Loop detector<br/>same call repeated"]
  n_tool["Tool call"]
  n_stop["Stop run<br/>partial result + reason"]
  n_alert["Alerts<br/>spend and stopped runs"]
  n_operator["Operator<br/>kill switch"]
  n_agent -->|"next action"| n_budget
  n_budget -->|"within limits"| n_loop
  n_loop -->|"not a repeat"| n_tool
  n_tool -->|"result"| n_agent
  n_budget -->|"limit hit"| n_stop
  n_loop -->|"loop found"| n_stop
  n_stop -.->|"notify"| n_alert
  n_operator -.->|"kill switch"| n_stop
```

**Scenario: The lookup that never came back.** A telecom runs a billing-dispute agent over 8,000 cases each night. A normal case takes 6 steps and costs about 2 cents.

1. **Agent loop, Tool call** *(what goes wrong)*: Case 3,112 has a mistyped account number, so the lookup returns nothing and the agent repeats the same call. Unchecked, one such run once reached 400 steps.
2. **Agent loop, Budget check**: Now every proposed action first passes the budget check, which runs in the runtime and not in the model. Step 3 of 20: within limits.
3. **Loop detector**: Next the loop detector compares the call with recent ones. It is the third identical lookup in a row.
4. **Stop run** *(the design answers)*: The detector trips and the run stops with a reason: repeated lookup, no new information.
5. **Budget check, Stop run**: Had the calls differed slightly, the budget would still have ended it: each case is capped at 20 steps, 50,000 tokens, 20 cents and 5 minutes.
6. **Stop run, Alerts, Operator**: The case goes to a human queue with its partial findings. A spike in stopped runs raises an alert, and the operator can kill the whole batch.

**Result.** The worst case now costs 20 cents, ten times a normal one, instead of an open-ended bill. About 0.4% of cases stop on a limit and go to people.

> Say it in the interview: Every run has step, token, cost and time budgets plus loop detection, enforced in code, with alerts and a kill switch.

## MCP: Model Context Protocol

MCP is an open standard for connecting models to tools, resources and prompts: build a server once and any MCP client can use it. The 2026-07-28 spec made the protocol core stateless, so any server instance can serve any request.

```mermaid
flowchart LR
  n_host["Agent host<br/>MCP client inside"]
  n_authz["OAuth server<br/>scoped token, issuer checked"]
  n_lb["Load balancer<br/>no sticky sessions"]
  n_s1["MCP server 1<br/>tools, resources, prompts"]
  n_s2["MCP server 2<br/>same code, no session state"]
  n_backend[("Booking system")]
  n_host -.->|"gets token"| n_authz
  n_host -->|"request + token"| n_lb
  n_lb -->|"any request"| n_s1
  n_lb -->|"any request"| n_s2
  n_s1 --> n_backend
  n_s2 --> n_backend
```

**Scenario: The storm that cancelled 300 flights.** An airline exposes its booking system to support agents through an MCP server. Normal load is 50 tool calls a second on 4 instances.

1. **Agent host, OAuth server**: A rebooking agent's MCP client gets an access token scoped to bookings, and checks that it came from the issuer it expected.
2. **Agent host, Load balancer, MCP server 1**: The agent calls the search_flights tool. The load balancer hands the request to instance 1.
3. **Load balancer, MCP server 1** *(what goes wrong)*: A storm cancels 300 flights and calls jump tenfold. In a session-based design each client stays pinned to its instance, so new instances sit idle.
4. **Load balancer, MCP server 2** *(the design answers)*: With the stateless core any instance can serve any request, so the balancer can send the very next call to a newly started instance.
5. **MCP server 2, Booking system**: Instance 1 is recycled mid-conversation. The agent's next call lands on instance 2, which reaches the same booking system; nothing is lost.

**Result.** The fleet scales from 4 to 40 instances behind an ordinary load balancer, and failed tool calls stay under 0.1% through the surge.

> Say it in the interview: Stateless MCP scales behind a plain load balancer: no sticky sessions, simpler ops, serverless and multi-region.

## A2A: Agent2Agent protocol

A2A is an open protocol that lets agents from different teams or vendors work together. Each agent publishes an Agent Card saying what it can do; another agent discovers it, delegates a task and gets the result back.

```mermaid
flowchart LR
  n_buyer["Buyer"]
  n_ours["Our agent<br/>A2A client"]
  n_card[("Agent Card<br/>skills, endpoint, auth")]
  n_theirs["Supplier's agent<br/>other vendor, A2A server"]
  n_internals["Its private tools<br/>never exposed to us"]
  n_buyer -->|"request"| n_ours
  n_ours -.->|"discovers"| n_card
  n_theirs -.->|"publishes"| n_card
  n_ours -->|"delegates task"| n_theirs
  n_theirs -->|"status + result"| n_ours
  n_theirs -->|"uses"| n_internals
```

**Scenario: Thirty suppliers, thirty frameworks.** A car maker's procurement agent needs quotes from 30 suppliers. Each supplier runs its own agent, built by a different vendor.

1. **Buyer, Our agent**: A buyer asks our procurement agent for quotes on 10,000 brake pads from the approved suppliers.
2. **Our agent** *(what goes wrong)*: Our agent must reach 30 supplier agents, each with its own framework and API. A custom integration per supplier used to take about 3 weeks.
3. **Agent Card** *(the design answers)*: With A2A each supplier's agent publishes an Agent Card. Ours reads it to learn the agent's skills, its endpoint and how to authenticate.
4. **Our agent, Supplier's agent**: Our agent delegates a task, "quote 10,000 pads, delivery by Friday", and gets a task ID back while the supplier's agent works.
5. **Supplier's agent, Its private tools**: The supplier's agent uses its own pricing tools and stock data. We never see them: A2A carries only the task, its status and the result.
6. **Supplier's agent, Our agent**: The finished task returns the quote. Our agent ranks all 30 and shows the buyer the best three.

**Result.** Adding a supplier drops from about 3 weeks of integration work to under a day, and 30 quotes arrive in 20 minutes instead of 2 days.

> Say it in the interview: A2A is for agents owned by different teams or vendors: discover by Agent Card, delegate a task, exchange results.

## MCP vs A2A

MCP connects one agent down to its own tools and data. A2A connects that agent across to other agents, and the two are complementary: A2A between teams or vendors, MCP inside each agent.

```mermaid
flowchart LR
  n_user["Customer"]
  n_agent["Our agent"]
  n_tools["Core banking tools<br/>our MCP server"]
  n_kb[("Lending policies<br/>our MCP server")]
  n_partner["Partner's agent<br/>another company"]
  n_ptools["Partner's tools<br/>their MCP servers"]
  n_user --> n_agent
  n_agent -->|"MCP"| n_tools
  n_agent -->|"MCP"| n_kb
  n_agent -->|"A2A"| n_partner
  n_partner -->|"MCP"| n_ptools
```

**Scenario: A mortgage offer that needs a valuation.** A regional bank's mortgage agent prepares 250 offers a week. Each offer needs the bank's own data and a valuation from an outside firm.

1. **Customer, Our agent**: A customer asks the bank's mortgage agent for an offer on a house priced at 320,000.
2. **Our agent, Core banking tools, Lending policies**: The agent pulls the customer's income from core banking and the lending rules from the policy store, both through MCP servers the bank runs.
3. **Partner's agent, Partner's tools** *(what goes wrong)*: It also needs a valuation. The valuation firm will not expose its property database and pricing model as tools to another company.
4. **Our agent, Partner's agent** *(the design answers)*: The firm offers an agent over A2A instead. The bank's agent delegates "value this property" as a task and tracks its status.
5. **Partner's agent, Partner's tools**: Inside the firm, its agent reaches its own systems through its own MCP servers. The bank sees only the finished valuation.

**Result.** The offer goes out in 15 minutes instead of 3 days. The bank runs 2 MCP servers and one A2A link, and neither company exposes its internal systems.

> Say it in the interview: MCP connects an agent to tools and data (vertical); A2A connects agents to other agents (horizontal); they are complementary.

## Choosing an agent framework

A framework supplies the agent loop, state handling, tool wiring and tracing. They differ in how much control they give (explicit graphs), how tied they are to one vendor's models and how fast you can start, so choose on those trade-offs.

```mermaid
flowchart LR
  n_app["Your product"]
  n_framework["Agent framework<br/>loop, state, tracing"]
  n_gateway["Model gateway<br/>your seam to any LLM"]
  n_llm["LLM"]
  n_tools["Tools via MCP<br/>work with any framework"]
  n_state[("Checkpoints<br/>run state, approvals")]
  n_evals["Eval suite<br/>outlives the framework"]
  n_app -->|"task"| n_framework
  n_framework -->|"model calls"| n_gateway
  n_gateway --> n_llm
  n_framework -->|"tool calls"| n_tools
  n_framework -->|"saves state"| n_state
  n_evals -.->|"regression tests"| n_framework
```

**Scenario: The demo framework that could not pause.** An energy utility builds an outage-triage agent for 200 control-room staff. The team has 6 weeks and must pick a framework.

1. **Your product, Agent framework**: For the demo the team picks a role-based framework, because three agents with roles can be running in two days.
2. **Agent framework, Checkpoints** *(what goes wrong)*: Production needs runs that pause for a supervisor's approval and survive a restart. The demo setup keeps its state in memory only.
3. **Agent framework, Checkpoints** *(the design answers)*: They move to a graph framework such as LangGraph, where the flow is an explicit state machine with checkpoints and approval interrupts built in.
4. **Tools via MCP, Model gateway, LLM**: The move is cheap because the seams were theirs: tools sit behind MCP servers and models behind a gateway, so neither is rewritten.
5. **Eval suite, Agent framework**: The same 120-scenario eval suite runs against the old and the new build, so the team can see that nothing regressed.

**Result.** The switch takes 8 working days instead of a rewrite, and task success holds at 91% on the 120-scenario suite.

> Say it in the interview: Know one framework deeply and the rest by trade-off, and keep tools, models and evals behind seams you own.
