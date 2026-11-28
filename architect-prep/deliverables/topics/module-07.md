# Module 7 — LLMOps, serving, cost and latency: visual topics

11 topics. Each has a short explanation, a design diagram you can paste anywhere Mermaid is drawn, and a scenario that walks the diagram step by step. The scenarios are illustrations written for study, not real cases.

## Token cost model

Every LLM call is billed for input tokens and output tokens at separate prices. Multiply the cost per call by calls per task and tasks per day; output tokens cost about five times input, so a short answer can cost more than a long prompt.

```mermaid
flowchart LR
  n_app["Chat app<br/>50,000 users x 10 chats a day"]
  n_prompt[("Prompt<br/>2,000 input tokens")]
  n_llm["LLM<br/>e.g. $3 in, $15 out per 1M"]
  n_answer[("Answer<br/>500 output tokens")]
  n_meter["Cost per call<br/>in x price + out x price"]
  n_bill["Monthly bill<br/>x calls/task x tasks/day x 30 days"]
  n_app -->|"one call per chat"| n_prompt
  n_prompt -->|"input tokens"| n_llm
  n_llm -->|"output tokens"| n_answer
  n_prompt -.->|"x input price"| n_meter
  n_answer -.->|"x output price"| n_meter
  n_meter --> n_bill
```

**Scenario: The bill nobody estimated.** An online grocer plans a shopping assistant for 50,000 users at 10 chats a day. Example prices: $3 per 1M input tokens, $15 per 1M output. The budget is $125,000 a month.

1. **Chat app**: 50,000 users x 10 chats, one LLM call each, is 500,000 calls a day: about 15 million a month.
2. **Prompt, LLM**: Each chat sends 2,000 input tokens: 2,000 x $3 per 1M = $0.006.
3. **Answer, Cost per call**: The 500-token answer costs 500 x $15 per 1M = $0.0075: a fifth of the tokens, but 56% of the $0.0135 per chat.
4. **Monthly bill** *(what goes wrong)*: $0.0135 x 15M chats = $202,500 a month, far over budget.
5. **Prompt, Answer** *(the design answers)*: They trim the prompt to 1,200 tokens by retrieving less, and cap answers at 300: $0.0036 + $0.0045 = $0.0081 per chat.

**Result.** The estimate falls to $121,500 a month, a 40% cut and inside budget, before caching or routing easy chats to a smaller model.

> Say it in the interview: Let's estimate cost: tokens per request times requests per day times price; output tokens cost about 5x input.

## Latency anatomy

Response time is a sum of stages: network, queue, prefill up to the first token (TTFT, time to first token), decode, tool calls and retrieval. Decode time is output tokens divided by tokens per second, so long answers are slow answers.

```mermaid
flowchart LR
  n_user["User<br/>SLO: p95 under 3 s"]
  n_gw["Gateway<br/>network + queue"]
  n_retr[("Retrieval<br/>search + rerank")]
  n_prefill["Prefill<br/>reads prompt, sets TTFT"]
  n_decode["Decode<br/>output tokens / tokens per sec"]
  n_tools["Tool calls<br/>one round trip each"]
  n_trace["Trace<br/>time per stage"]
  n_user -->|"request"| n_gw
  n_gw --> n_retr
  n_retr -->|"context"| n_prefill
  n_prefill -->|"first token"| n_decode
  n_decode -->|"tool request"| n_tools
  n_tools -->|"results"| n_prefill
  n_gw -.->|"spans"| n_trace
```

**Scenario: Nine seconds against a three-second SLO.** A travel site's booking assistant serves 20,000 chats a day. Its p95 latency is 9 s against a 3 s SLO, on a model that generates 100 tokens per second.

1. **User, Gateway, Trace**: Instead of guessing, the team opens the trace of a p95 request and reads the time spent in each stage.
2. **Gateway, Retrieval, Prefill**: Network and queue 0.1 s, retrieval 0.3 s and prefill 0.4 s add up to only 0.8 s of the 9 s.
3. **Decode** *(what goes wrong)*: The answer is 520 tokens. At 100 tokens per second that is 5.2 s of decode, the biggest stage.
4. **Tool calls** *(what goes wrong)*: Three lookups (fare, seats, baggage) run one after another at 1.0 s each: 3.0 s.
5. **Tool calls, Decode** *(the design answers)*: The lookups now run in parallel (1.0 s) and the answer is capped at 100 tokens (1.0 s), streamed as it is written.

**Result.** p95 falls from 9.0 s to 2.8 s on the same model: 0.8 s fixed stages, 1.0 s tools, 1.0 s decode.

> Say it in the interview: I break latency down by stage with traces; output length is usually the biggest lever.

## Choosing a serving engine

A serving engine is the software that loads a model onto GPUs and answers requests. The real choice is who runs it: a managed service (Amazon Bedrock, Microsoft Foundry, Google's Agent Platform), your own cluster on vLLM or SGLang, or one machine on Ollama or llama.cpp.

```mermaid
flowchart LR
  n_work["Workload<br/>volume, privacy, latency"]
  n_pick{"Who runs the GPUs?"}
  n_managed["Managed API<br/>Bedrock, Foundry, Agent Platform"]
  n_vllm["vLLM cluster<br/>or SGLang, TensorRT-LLM"]
  n_local["Ollama / llama.cpp<br/>one machine: dev, offline"]
  n_weights["Open-weight model<br/>you own ops and upgrades"]
  n_work --> n_pick
  n_pick -->|"vendor runs them"| n_managed
  n_pick -->|"we run them"| n_vllm
  n_pick -->|"local only"| n_local
  n_vllm -->|"serves"| n_weights
  n_local -->|"serves"| n_weights
```

**Scenario: From workstation demo to hospital ward.** A hospital group wants discharge-note summaries for 3,000 clinicians, about 40,000 notes a day. Policy says patient data may not leave its own data centre.

1. **Workload, Who runs the GPUs?**: The architect lists what decides the engine: data must stay in-house, volume is steady at 40,000 notes a day, and a platform team exists.
2. **Managed API** *(what goes wrong)*: A managed API would be the fastest start with no GPUs to run, but policy forbids sending patient notes outside.
3. **Ollama / llama.cpp, Open-weight model** *(what goes wrong)*: The demo ran an open-weight model on Ollama on one workstation. With 30 clinicians at once, requests wait in line and p95 passes 40 s.
4. **vLLM cluster, Open-weight model** *(the design answers)*: The same model moves to vLLM on two data-centre GPUs, where continuous batching serves many requests in each pass.

**Result.** p95 falls from 40 s to 4 s at 30 concurrent users and no patient text leaves the building. The price: a team now owns GPUs and upgrades.

> Say it in the interview: I self-host for data residency, steady high volume or customisation; the price is owning GPUs, ops and upgrades.

## Serving throughput techniques

A GPU pays for itself only while it is busy. Continuous batching lets requests join and leave the batch at every decode step; KV-cache paging, prefix caching, speculative decoding and tensor or pipeline parallelism squeeze out the rest.

```mermaid
flowchart LR
  n_reqs["Requests<br/>arrive at random times"]
  n_sched["Batch scheduler<br/>continuous batching"]
  n_prefix[("Prefix cache<br/>shared system prompt")]
  n_gpu["Model on GPUs<br/>tensor parallel across GPUs"]
  n_kv[("Paged KV cache<br/>fixed blocks, no fragmentation")]
  n_draft["Draft model<br/>speculative decoding"]
  n_out["Token streams<br/>each leaves when done"]
  n_reqs --> n_sched
  n_sched -->|"new batch each step"| n_gpu
  n_prefix -.->|"reused prefill"| n_gpu
  n_gpu -->|"blocks per request"| n_kv
  n_draft -->|"proposes tokens"| n_gpu
  n_gpu -->|"tokens"| n_out
  n_out -.->|"slot freed"| n_sched
```

**Scenario: The short request stuck behind the long one.** A software company self-hosts a code assistant for 400 developers on one GPU. Most answers are under 100 tokens, but a few run to 800.

1. **Requests, Batch scheduler** *(what goes wrong)*: The first server uses fixed batches: it waits up to 2 s to collect 8 requests, then runs them together.
2. **Model on GPUs, Token streams** *(what goes wrong)*: A 20-token completion is done early but returns only when the 800-token answer in its batch ends, and its GPU slot idles meanwhile. p95 is 12 s.
3. **Batch scheduler, Paged KV cache** *(the design answers)*: Continuous batching admits waiting requests at every decode step and frees a slot when an answer ends; paged KV blocks are allocated only as tokens arrive.
4. **Prefix cache, Model on GPUs**: Every request starts with the same 1,500-token system prompt, so its prefill is computed once and reused.
5. **Draft model, Model on GPUs**: For autocomplete, a small draft model proposes several tokens and the big model verifies them in one pass.

**Result.** The same GPU and model serve about 3x the requests per second, and p95 falls from 12 s to 3 s.

> Say it in the interview: Requests join and leave the batch at every decode step and KV memory is paged, so the GPU stays full.

## Model quantisation

Quantisation stores each weight in fewer bits: FP16 is 2 bytes, INT8 is 1 and INT4 is half a byte, using methods such as AWQ or GPTQ. Memory and cost drop for a small quality loss, which you must measure on your own eval set.

```mermaid
flowchart LR
  n_fp16["FP16 model<br/>70B x 2 bytes = 140 GB"]
  n_quant["Quantiser<br/>AWQ or GPTQ"]
  n_small["Quantised model<br/>INT8 70 GB, INT4 35-40 GB"]
  n_golden[("Golden eval set<br/>your own task")]
  n_gate["Eval gate<br/>quality loss within limit?"]
  n_serve["Serving<br/>fewer GPUs, lower cost"]
  n_fp16 -->|"weights"| n_quant
  n_quant -->|"fewer bits"| n_small
  n_small -->|"candidate"| n_gate
  n_fp16 -.->|"baseline"| n_gate
  n_golden -.->|"same cases"| n_gate
  n_gate -->|"pass"| n_serve
  n_gate -.->|"fail: more bits"| n_quant
```

**Scenario: The cheap model that failed one language group.** An insurer self-hosts a 70B model that triages 60,000 claim emails a day in four languages. Its GPUs are the largest line in the project budget.

1. **FP16 model**: At FP16, 2 bytes per parameter, 70B weights take 140 GB. With room for KV cache that means four 48 GB GPUs.
2. **Quantiser, Quantised model**: AWQ rewrites the weights as INT4, about half a byte each: 35-40 GB, which just fits on one 48 GB GPU.
3. **Golden eval set, Eval gate** *(what goes wrong)*: On the 300-case golden set overall accuracy slips from 94% to 92%, but the 50 non-English cases fall from 92% to 86%.
4. **Quantiser, Quantised model** *(the design answers)*: The gate sends it back. INT8, at 1 byte per parameter and 70 GB, stays within 1 point of FP16 on every slice.
5. **Eval gate, Serving**: INT8 passes the gate and ships on two 48 GB GPUs instead of four.

**Result.** GPU count halves from four to two, and the eval gate stopped a 6-point regression for non-English customers from shipping.

> Say it in the interview: Quantisation cuts memory and cost for a small quality loss, so I always re-evaluate before shipping.

## GPU memory sizing

Weights need parameters times bytes per parameter: 70B at FP16 is about 140 GB, at INT4 about 35-40 GB. On top comes the KV cache, the stored attention keys and values of every token in flight, which grows with batch size and context length.

```mermaid
flowchart LR
  n_reqs["Concurrent requests<br/>batch size x context length"]
  n_limit["Admission limit<br/>max requests, max context"]
  n_engine["Serving engine<br/>tensor parallel across GPUs"]
  n_weights[("Model weights<br/>params x bytes per param")]
  n_kv[("KV cache<br/>grows with batch + context")]
  n_vram["GPU memory<br/>weights + KV cache must fit"]
  n_reqs --> n_limit
  n_limit -->|"admitted"| n_engine
  n_engine -->|"loaded once"| n_weights
  n_engine -->|"per request"| n_kv
  n_weights -->|"fixed"| n_vram
  n_kv -->|"grows"| n_vram
  n_vram -.->|"headroom"| n_limit
```

**Scenario: The quote that forgot the KV cache.** A tax agency must run a 70B open-weight model on its own hardware for 200 caseworkers. The first quote sizes for the weights alone: two 80 GB GPUs.

1. **Serving engine, Model weights, GPU memory**: Weights: 70B parameters x 2 bytes at FP16 = 140 GB. Two 80 GB GPUs give 160 GB, so the quote looks sufficient.
2. **Concurrent requests, KV cache** *(what goes wrong)*: Each request carrying an 8,000-token case file needs about 2.5 GB of KV cache, and the peak is 32 at once: 80 GB.
3. **GPU memory** *(what goes wrong)*: 140 + 80 = 220 GB against 160 GB. In load tests the server runs out of memory at the ninth concurrent request.
4. **Serving engine, Model weights** *(the design answers)*: After re-running evals they serve INT4 weights, about 40 GB, split across both GPUs by tensor parallelism. 120 GB is left for KV cache.
5. **Admission limit, Serving engine** *(the design answers)*: The engine admits at most 40 requests of 8,000 tokens (100 GB of KV cache); extra requests queue instead of crashing it.

**Result.** The 32-request peak now uses about 120 GB of 160 GB on the same two GPUs, with no out-of-memory errors.

> Say it in the interview: GPU memory is parameters times bytes per parameter, plus a KV cache that grows with batch size and context length.

## AI gateway

An AI gateway is one entry point between every app and every model. It does auth, routing, rate limits, quotas, retries, fallbacks, caching, PII redaction, logging and cost attribution once, instead of in every team's code.

```mermaid
flowchart LR
  n_apps["Team apps<br/>6 teams, one API"]
  n_gw["AI gateway<br/>buy or open-source first"]
  n_redact["PII redaction<br/>before any vendor call"]
  n_a["Provider A<br/>primary route"]
  n_b["Provider B<br/>fallback route"]
  n_own["Self-hosted model<br/>sensitive workloads"]
  n_log["Logs + cost tags<br/>team, feature, tokens, cost"]
  n_apps -->|"key, quota, rate limit"| n_gw
  n_gw --> n_redact
  n_redact -->|"route"| n_a
  n_redact -->|"fallback"| n_b
  n_gw -->|"stays in-house"| n_own
  n_gw -.->|"every call"| n_log
  n_apps -.-x|"blocked: direct calls"| n_a
```

**Scenario: Six teams, three vendors, one unexplained bill.** A regional bank has 6 teams calling three LLM vendors, each with its own keys and SDKs. Spend is $90,000 a month and nobody can say who spent it.

1. **Team apps, Provider A** *(what goes wrong)*: Each team hard-codes a vendor SDK and key. One team's looping batch job spends $12,000 in a weekend and nobody sees it.
2. **AI gateway** *(the design answers)*: All calls now go through one gateway. Each team and batch job gets its own key, a rate limit and a monthly quota.
3. **PII redaction**: Account numbers are masked at the gateway before any prompt leaves the bank.
4. **Provider A, Provider B**: Provider A returns errors for 20 minutes. The gateway retries, then routes to provider B, and no app changes a line.
5. **AI gateway, Self-hosted model**: Prompts tagged as sensitive, such as fraud case notes, are routed to the self-hosted model and never leave the bank's network.
6. **Logs + cost tags**: Every call is logged with team, feature, model and tokens, so finance sees cost per team.

**Result.** All $90,000 of monthly spend is attributed to a team, a repeat of the runaway job would stop at its $2,000 quota, and a vendor switch is a config change.

> Say it in the interview: I'd put an AI gateway in front of all models for routing, quotas, logging and failover; the price is one extra hop.

## Caching layers

Three caches stack. Provider prompt caching bills a repeated prompt prefix at a discount, an exact-match cache returns the stored answer to an identical request, and a semantic cache returns it for a question with the same meaning.

```mermaid
flowchart LR
  n_user["Customer"]
  n_exact[("Exact-match cache<br/>key: hash of the request")]
  n_sem[("Semantic cache<br/>same meaning, over threshold")]
  n_llm["LLM<br/>only on a double miss"]
  n_pc[("Provider prompt cache<br/>stable prefix billed lower")]
  n_rules["Cache rules<br/>TTL, purge, no personal data"]
  n_ans["Answer"]
  n_user -->|"question"| n_exact
  n_exact -->|"miss"| n_sem
  n_sem -->|"miss"| n_llm
  n_exact -->|"hit"| n_ans
  n_sem -->|"hit"| n_ans
  n_llm --> n_ans
  n_pc -.->|"prefix reused"| n_llm
  n_rules -.->|"expire"| n_exact
  n_rules -.->|"expire"| n_sem
```

**Scenario: Last month's roaming price.** A telecom support bot answers 100,000 questions a day, about a third of them repeats such as "how do I activate roaming?". Every call carries a 3,000-token policy prefix.

1. **Customer, Exact-match cache**: "How do I activate roaming?" arrives word for word as before. The exact-match cache answers in 50 ms with zero tokens.
2. **Semantic cache**: "Turn on roaming abroad?" is worded differently but means the same, so the semantic cache returns the stored answer.
3. **LLM, Provider prompt cache**: A new question reaches the LLM. Its 3,000-token prefix is identical on every call, so the provider bills it at the cached rate.
4. **Semantic cache, Answer** *(what goes wrong)*: Roaming prices change on the 1st, yet the semantic cache serves last month's price for two days until a customer complains.
5. **Cache rules, Exact-match cache, Semantic cache** *(the design answers)*: Entries now expire after 24 hours and are purged when the pricing document changes. Account-specific answers are never cached.

**Result.** 32% of questions never reach the LLM and return in under 100 ms, and a stale price can no longer outlive its source document.

> Say it in the interview: Prompt caching is safe, exact-match needs a TTL, and a semantic cache saves more but can return a wrong or stale hit.

## Reliability and failover

Providers time out, rate-limit and go down. Wrap every call in a timeout, retries with backoff, a circuit breaker (stop calling a failing service for a while) and a fallback, and decide in advance what the degraded product does.

```mermaid
flowchart LR
  n_app["Product<br/>status banner if degraded"]
  n_gw["Gateway<br/>timeout, retries with backoff"]
  n_cb["Circuit breaker<br/>opens after repeated failures"]
  n_a["Primary provider"]
  n_b["Secondary provider<br/>prompts evaluated here too"]
  n_queue[("Request queue<br/>non-urgent work waits")]
  n_degraded["Degraded mode<br/>cached answers, help articles"]
  n_drill["Failover drill<br/>run regularly"]
  n_app --> n_gw
  n_gw --> n_cb
  n_cb -->|"closed: normal"| n_a
  n_cb -->|"open: fail over"| n_b
  n_cb -->|"both down"| n_degraded
  n_gw -->|"can wait"| n_queue
  n_drill -.->|"tests it"| n_cb
```

**Scenario: The provider goes down at dinner time.** A food-delivery app's support assistant handles 8,000 chats an hour at dinner peak. At 19:10 its primary LLM provider starts returning errors.

1. **Product, Gateway**: The gateway gives each failing call 10 s, then retries twice with exponential backoff and jitter.
2. **Circuit breaker, Primary provider** *(what goes wrong)*: Retries alone make it worse: 8,000 chats an hour, each retrying, keep hammering a provider that is already down.
3. **Circuit breaker, Secondary provider** *(the design answers)*: After 5 straight failures the breaker opens. Calls skip the primary and go to the secondary; a probe every 30 s checks if it is back.
4. **Request queue**: Order-summary emails can wait, so they sit in a queue and run when capacity returns.
5. **Degraded mode**: Had the secondary failed too, the app would show help articles and a status banner, not an error page.
6. **Failover drill, Circuit breaker**: None of this was new on the night: the team fails over on purpose every month.

**Result.** During the 45-minute outage 97% of chats were still answered, with p95 up from 3 s to 5 s.

> Say it in the interview: Assume the provider fails: timeouts, backoff, a circuit breaker, a second provider and a degraded mode, tested regularly.

## Release management

A release is a bundle of prompt, model version and retrieval config, because changing any one changes behaviour. Ship it in stages: offline eval gate, shadow traffic, a 1-5% canary or A/B split, then everyone, with rollback in minutes.

```mermaid
flowchart LR
  n_bundle[("Release bundle<br/>prompt + model + retrieval")]
  n_gate["Offline eval gate<br/>golden set thresholds"]
  n_shadow["Shadow traffic<br/>real requests, answers hidden"]
  n_canary["Canary or A/B<br/>1-5% of users first"]
  n_online["Online metrics<br/>errors, latency, feedback"]
  n_full["Full rollout<br/>100% of users"]
  n_rollback["Auto rollback<br/>previous version, in minutes"]
  n_bundle --> n_gate
  n_gate -->|"pass"| n_shadow
  n_shadow -->|"no regression"| n_canary
  n_canary -->|"metrics hold"| n_full
  n_canary -.->|"watched"| n_online
  n_online -.->|"threshold broken"| n_rollback
  n_rollback -.->|"last good version"| n_bundle
```

**Scenario: The upgrade that shoppers disliked.** A fashion retailer's product-question assistant serves 300,000 requests a day. The team wants to move to a new model version and adjust the prompt.

1. **Release bundle**: Release v42 pins three things together: prompt v18, the new model version and the retrieval config (top-k 6).
2. **Offline eval gate**: The offline gate runs the 400-case golden set: v42 scores 91% against 89% for v41, so it passes.
3. **Shadow traffic**: For two days v42 answers a copy of live traffic in shadow, at double the model cost. Shoppers still see only v41.
4. **Canary or A/B, Online metrics** *(what goes wrong)*: At a 5% canary, thumbs-down doubles from 2% to 4%: the new model writes long paragraphs that shoppers do not read.
5. **Auto rollback, Release bundle** *(the design answers)*: The alert trips automatic rollback. Within 3 minutes all traffic is back on pinned v41.
6. **Canary or A/B, Full rollout**: A week later v43, with a shorter answer format, passes the gate and shadow. Its canary holds thumbs-down at 2%, so it goes to 100% of users.

**Result.** Only about 600 requests saw v42 during its hour at 5%. v43 passed the same four stages a week later and now serves all 300,000 requests a day.

> Say it in the interview: Prompt, model and retrieval config are versioned and released together, behind an eval gate, with rollback in minutes.

## FinOps and cost attribution

FinOps means knowing who spends what on AI and acting on it. Tag every call with tenant and feature at the gateway, set budgets and alerts, and move work that can wait onto batch APIs, which are often about 50% cheaper.

```mermaid
flowchart LR
  n_apps["Product features<br/>chat, search, nightly summaries"]
  n_gw["AI gateway<br/>tags: tenant + feature"]
  n_rt["Real-time API<br/>answers in seconds"]
  n_batch["Batch API<br/>often ~50% cheaper, in hours"]
  n_ledger[("Usage ledger<br/>tokens x price per tag")]
  n_dash["Cost dashboard<br/>showback by tenant, feature"]
  n_budget["Budgets + alerts<br/>alert at 80%, cap at 100%"]
  n_apps --> n_gw
  n_gw -->|"interactive"| n_rt
  n_gw -->|"can wait"| n_batch
  n_gw -.->|"usage record"| n_ledger
  n_ledger --> n_dash
  n_dash --> n_budget
  n_budget -.->|"throttle"| n_gw
```

**Scenario: Who spent the extra $30,000?.** A B2B software company runs AI features for 400 customer tenants. The LLM bill jumped from $40,000 to $70,000 in one month and nobody knows why.

1. **Product features, AI gateway, Real-time API** *(what goes wrong)*: Calls carry no tags, so the invoice is one number: $70,000, with no way to see which tenant or feature caused the jump.
2. **AI gateway, Usage ledger** *(the design answers)*: The gateway now stamps every call with tenant and feature and writes its tokens and cost to a usage ledger.
3. **Cost dashboard**: The dashboard shows two culprits: nightly account summaries, up from $9,000 to $30,000, and one tenant's looping integration at $9,000.
4. **Batch API** *(the design answers)*: Summaries can wait until morning, so they move to the batch API at about half price: $30,000 becomes $15,000.
5. **Budgets + alerts**: Every tenant gets a budget with an alert at 80% and a throttle at 100%. The looping tenant now stops at $1,000.

**Result.** The bill falls from $70,000 to about $47,000 a month: $15,000 saved by batch, $8,000 by the cap, and every dollar has an owner.

> Say it in the interview: Tag every call with tenant and feature at the gateway, set budgets and alerts, and send offline work to batch APIs.
