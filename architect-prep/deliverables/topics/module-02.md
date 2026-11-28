# Module 2 — LLM fundamentals and model selection: visual topics

12 topics. Each has a short explanation, a design diagram you can paste anywhere Mermaid is drawn, and a scenario that walks the diagram step by step. The scenarios are illustrations written for study, not real cases.

## Tokenisation and token cost

A tokeniser cuts text into sub-word pieces (BPE is the usual algorithm), and those pieces are all the model sees. Cost and context limits are counted in tokens, and non-English text such as Hindi or Bengali needs noticeably more of them.

```mermaid
flowchart LR
  n_msg["Citizen<br/>asks in English or Hindi"]
  n_passages[("Retrieved passages<br/>scheme rules")]
  n_tok["Tokeniser<br/>BPE / SentencePiece"]
  n_budget["Token budget<br/>count tokens, trim to fit"]
  n_llm["LLM<br/>limits are in tokens"]
  n_bill["Token bill<br/>input + output tokens"]
  n_msg --> n_tok
  n_passages --> n_tok
  n_tok -->|"token count"| n_budget
  n_budget -->|"within limit"| n_llm
  n_llm -->|"tokens used"| n_bill
```

**Scenario: The Hindi answers that stopped mid-sentence.** A public-services portal answers 100,000 chats a day about benefit schemes; 40% are in Hindi. Its limits were sized from English tests.

1. **Citizen, Tokeniser**: A question that takes 75 tokens in English takes about 220 in Hindi: the tokeniser splits Devanagari words into many small pieces.
2. **Token budget, LLM** *(what goes wrong)*: Passages are trimmed by characters and answers are capped at 300 tokens, enough for English. Hindi answers hit the cap and stop mid-sentence.
3. **Token bill** *(what goes wrong)*: 18% of Hindi answers are cut off, and each Hindi chat costs about 3x an English one.
4. **Tokeniser, Retrieved passages, Token budget** *(the design answers)*: The app now counts with the model's own tokeniser, trims passages to a token budget and sets the answer cap per language.
5. **Token bill**: The forecast is redone in tokens: 60% English at 1x plus 40% Hindi at 3x comes to 1.8x the English-only estimate.

**Result.** Cut-off Hindi answers fell from 18% to under 1%, and the token-based forecast matched the first month's bill within 5%.

> Say it in the interview: Budget in tokens, not characters: about 4 English characters per token, more for Indic scripts, measured per model.

## Transformer and self-attention

In self-attention each token scores every other token (its query against their keys) and takes a weighted mix of their values, so every word is read in context. Because all tokens look at all others, the cost of attention grows with the square of the length.

```mermaid
flowchart TD
  n_tokens[("Prompt tokens<br/>n tokens")]
  n_embed["Token embeddings<br/>one vector per token"]
  n_pos["Position (RoPE)<br/>rotates Q and K by position"]
  n_attn["Multi-head attention<br/>Q·K scores, mix of V"]
  n_ffn["Feed-forward layer<br/>refines each token"]
  n_norm["Residual + layer norm<br/>around every sub-layer"]
  n_out[("Next-token scores<br/>one per vocabulary token")]
  n_cost["Attention cost<br/>n x n token pairs"]
  n_tokens --> n_embed
  n_embed --> n_attn
  n_pos -.->|"word order"| n_attn
  n_attn --> n_ffn
  n_ffn --> n_norm
  n_norm -->|"after N layers"| n_out
  n_attn -.->|"n squared"| n_cost
```

**Scenario: Eight times the tokens, twelve times the wait.** A law firm reviews contracts with an open-weight model on its own GPUs. Lawyers start pasting whole 32,000-token contracts instead of 4,000-token clauses.

1. **Prompt tokens, Token embeddings, Position (RoPE)**: Each token becomes a vector, and RoPE marks its position inside attention so that word order survives.
2. **Multi-head attention**: In clause 14, "the Supplier" has to find its definition 20,000 tokens back. Its query matches that definition's key and pulls in the value.
3. **Feed-forward layer, Residual + layer norm, Next-token scores**: Feed-forward layers refine each token, residuals with layer norm keep the signal stable through dozens of layers, and the last layer scores the next token.
4. **Multi-head attention, Attention cost** *(what goes wrong)*: Eight times the tokens is 64 times the token pairs in every attention layer, while the rest of the model grows 8x. Time to first token goes from 0.5 s to about 6 s.
5. **Prompt tokens, Token embeddings** *(the design answers)*: The app now sends only the clauses under review plus the definitions section: about 6,000 tokens per request.
6. **Multi-head attention, Attention cost** *(the design answers)*: 6,000 tokens make about 28 times fewer token pairs than 32,000 did, so every attention layer is cheap again.

**Result.** Time to first token came back under 1 s and GPU time per review fell by about 80%, with the same findings on 120 test contracts.

> Say it in the interview: Each token weighs every other token to build context, so attention cost grows quadratically with sequence length.

## LLM training stages

An LLM is built in three stages: pre-training on raw text to predict the next token, supervised fine-tuning to follow instructions, then preference tuning (RLHF, DPO) to favour the answers people rate higher. Teams adapt the later stages; they almost never pre-train.

```mermaid
flowchart TD
  n_corpus[("Raw text<br/>trillions of tokens")]
  n_pretrain["Pre-training<br/>next-token prediction"]
  n_base["Base model<br/>can only continue text"]
  n_sft["Supervised fine-tuning<br/>instruction pairs"]
  n_pref["Preference tuning<br/>RLHF, DPO, constitutional"]
  n_raters["Human raters<br/>pick the better answer"]
  n_chat["Assistant model<br/>follows instructions"]
  n_corpus --> n_pretrain
  n_pretrain --> n_base
  n_base --> n_sft
  n_sft -->|"instruct model"| n_pref
  n_raters -.->|"A-vs-B choices"| n_pref
  n_pref --> n_chat
```

**Scenario: The base model that kept writing the record.** A hospital group wants an open-weight model to draft discharge summaries across 12 hospitals. Its ML team first downloads the base checkpoint.

1. **Raw text, Pre-training, Base model**: Pre-training on raw text gave the base model broad knowledge but only one skill: continuing whatever text it is given.
2. **Base model** *(what goes wrong)*: Asked to "Summarise this record", it adds more made-up notes to the record. It was never taught that a prompt is an instruction.
3. **Supervised fine-tuning** *(the design answers)*: The team switches to the instruction-tuned checkpoint and fine-tunes it on 3,000 record-summary pairs in the house format.
4. **Human raters, Preference tuning**: Clinicians pick the better of two drafts for 1,500 records, and DPO shifts the model toward the style they chose.
5. **Assistant model**: The finished assistant follows the instruction, keeps the format and prefers short, cautious wording.

**Result.** Summaries in the required format went from 61% with the stock instruct model to 97%, and clinicians preferred the tuned drafts in 78% of blind comparisons.

> Say it in the interview: Pre-training gives knowledge, fine-tuning gives instruction following, preference tuning gives the behaviour people prefer.

## Prefill, decode and KV cache

Inference has two phases: prefill reads the whole prompt in one parallel pass, then decode emits one token at a time. The KV cache stores the keys and values of past tokens so decode does not recompute them, at the price of GPU memory.

```mermaid
flowchart LR
  n_prompt[("Prompt<br/>rules, policies, history")]
  n_prefill["Prefill<br/>parallel, compute-bound"]
  n_kv[("KV cache<br/>keys/values of past tokens")]
  n_decode["Decode loop<br/>serial, memory-bandwidth-bound"]
  n_stream["Streamed answer"]
  n_ttft["Time to first token<br/>set by prompt length"]
  n_tps["Tokens per second<br/>set by decode speed"]
  n_prompt --> n_prefill
  n_prefill -->|"fills"| n_kv
  n_kv -->|"reused"| n_decode
  n_decode -->|"one by one"| n_stream
  n_prefill -.-> n_ttft
  n_decode -.-> n_tps
  n_decode -.->|"appends"| n_kv
```

**Scenario: Nine seconds of spinner.** A food-delivery app's support chat sends a 6,000-token prompt on every turn: rules, policies and history. It serves 50,000 chats a day.

1. **Prompt, Prefill**: Prefill has to process all 6,000 tokens before the first word of the answer can appear.
2. **Time to first token** *(what goes wrong)*: Time to first token is 2.8 s, and the app waits for the complete answer, so customers watch a spinner for about 9 s.
3. **KV cache, Prefill** *(the design answers)*: Prompt caching keeps the KV state of the 5,000-token prefix that never changes, so prefill computes only the 1,000 new tokens.
4. **Decode loop, KV cache, Streamed answer** *(the design answers)*: Decode reuses the cache and adds each new token to it, and the answer is now streamed as it is produced, at about 60 tokens per second.
5. **Tokens per second**: The nightly job that summarises the day's 50,000 closed chats ignores first-token time: it goes to a batch API, built for throughput and cost.

**Result.** Time to first token fell from 2.8 s to 0.6 s and the spinner is gone. The nightly summaries run at roughly half the per-token cost.

> Say it in the interview: Chat optimises time to first token and streams; batch work optimises throughput and cost, so it goes to a batch API.

## Sampling and temperature

The model gives a probability to every possible next token; temperature, top-p and top-k control how one is chosen. Temperature 0 always takes the likeliest token, yet results can still differ across hardware and batches.

```mermaid
flowchart TD
  n_llm["LLM forward pass<br/>a score for every vocab token"]
  n_temp["Temperature<br/>0 = greedy, higher = flatter"]
  n_filter["Top-p / top-k<br/>drop the unlikely tail"]
  n_pick{"Pick next token<br/>then repeat for the next one"}
  n_validate["Output validator<br/>schema + business rules"]
  n_store[("Result store<br/>keyed by document hash")]
  n_llm -->|"logits"| n_temp
  n_temp --> n_filter
  n_filter --> n_pick
  n_pick -->|"finished output"| n_validate
  n_validate -->|"first valid result"| n_store
  n_pick -.->|"append, repeat"| n_llm
```

**Scenario: Temperature 0, two different answers.** An insurer extracts 12 fields from 30,000 claim forms a month at temperature 0 and expects every rerun to match.

1. **LLM forward pass**: For each form the model scores every possible next token, one step at a time.
2. **Temperature, Top-p / top-k, Pick next token**: At temperature 0 the sampler takes the top token every time, so top-p and top-k have nothing left to cut.
3. **LLM forward pass, Pick next token** *(what goes wrong)*: An audit reruns the month and 1.3% of outputs differ: float rounding in a different GPU batch tips a near-tie, and every later token follows the new one.
4. **Output validator** *(the design answers)*: Every output is now checked against a JSON schema and business rules, the same checks on every run.
5. **Result store** *(the design answers)*: The first valid result is stored under the document's hash, and a rerun of the same form returns it.

**Result.** The next audit found 0 mismatched field values across 30,000 forms. Repeatability came from the design, not from temperature.

> Say it in the interview: Temperature 0 is not fully deterministic: I validate every output and make the actions that follow idempotent.

## Effective context window

The context window is how many tokens a model accepts; effective context is how much of that it actually uses well. Long-context models still miss facts placed in the middle of a long prompt, an effect called lost in the middle.

```mermaid
flowchart LR
  n_user["Engineer"]
  n_docs[("Maintenance manual<br/>600,000 tokens")]
  n_retr["Retrieve + rerank<br/>fetch 50, keep top 5"]
  n_ctx[("Short context<br/>about 4,000 tokens")]
  n_llm["Long-context LLM<br/>1M-token window"]
  n_test["Position test<br/>facts at start, middle, end"]
  n_user -->|"question"| n_retr
  n_docs --> n_retr
  n_retr -->|"top chunks"| n_ctx
  n_ctx --> n_llm
  n_docs -.-x|"blocked: whole manual"| n_llm
  n_llm -.->|"by depth"| n_test
```

**Scenario: The rule buried at token 300,000.** An airline's engineering team sends its full 600,000-token maintenance manual with every question, because the model's window allows 1M tokens.

1. **Engineer, Maintenance manual, Long-context LLM**: Each question travels with the whole manual. It fits, so the team assumes the model reads all of it equally well.
2. **Long-context LLM** *(what goes wrong)*: Answers that hinge on a rule deep inside the manual are wrong about a third of the time, and each call takes 40 s.
3. **Position test**: A test plants 60 known facts at different depths: recall is 96% near the start and end but 68% in the middle.
4. **Engineer, Maintenance manual, Retrieve + rerank** *(the design answers)*: Each question now goes to a retriever first: it fetches the 50 closest chunks of the manual and reranks them.
5. **Short context, Long-context LLM** *(the design answers)*: Only the top 5 chunks reach the model: about 4,000 tokens, chosen for relevance.
6. **Long-context LLM, Position test**: The position test is rerun at the new length and on every model upgrade; the weak middle is gone.

**Result.** Accuracy on 150 test questions rose from 74% to 93%, latency fell from 40 s to 3 s, and tokens per call dropped by over 99%.

> Say it in the interview: Long-context models still lose recall in the middle, so test retrieval at your real prompt lengths.

## Reasoning models

A reasoning model spends extra tokens thinking before it answers, which means more compute at inference time. It does better on multi-step problems but is slower and pricier, so you send it only the hard work and bound it with an effort setting and an output cap.

```mermaid
flowchart LR
  n_req["Client question"]
  n_route{"Multi-step?<br/>logic, planning, code, math"}
  n_fast["Fast model<br/>lookups, extraction, chat"]
  n_reason["Reasoning model<br/>thinks, then answers"]
  n_budget["Effort setting<br/>depth of thinking, output cap"]
  n_answer["Answer in the app"]
  n_req --> n_route
  n_route -->|"simple"| n_fast
  n_route -->|"multi-step"| n_reason
  n_budget -.->|"caps"| n_reason
  n_fast -->|"about 1 s"| n_answer
  n_reason -->|"slower"| n_answer
```

**Scenario: Paying for thinking only where it counts.** A tax-advisory firm's assistant answers 20,000 questions a day. 85% are simple lookups; 15% need a calculation over several steps.

1. **Client question, Multi-step?, Fast model**: At launch the route is fixed: every question goes to the fast model, which answers lookups well in about 1 s.
2. **Fast model, Answer in the app** *(what goes wrong)*: Multi-step questions, such as capital gains across three tax years, come back wrong 30% of the time.
3. **Multi-step?, Reasoning model** *(what goes wrong)*: Sending everything to a reasoning model fixes the accuracy, but p95 latency climbs to 25 s and cost per question is about 5x.
4. **Multi-step?** *(the design answers)*: The route becomes a real decision: only the questions that need calculation or planning, about 15%, go to the reasoning model.
5. **Effort setting, Reasoning model, Answer in the app** *(the design answers)*: An effort setting and a cap on output tokens bound the reasoning per question, so a hard case cannot run on without limit.

**Result.** Errors on multi-step questions fell from 30% to 6%, 85% of answers still arrive in about 1 s, and total cost is 1.6x launch instead of 5x.

> Say it in the interview: Reasoning models for multi-step logic, planning, code and math; not for simple extraction or latency-critical chat.

## Structured output

When code consumes a model's answer, free text is not enough. JSON mode gives valid JSON but not necessarily your fields, schema-constrained decoding only lets the model emit tokens that fit your schema, and tool calling returns a function name with typed arguments.

```mermaid
flowchart LR
  n_doc[("Supplier invoice")]
  n_llm["LLM"]
  n_schema[("JSON schema<br/>fields, types, enums")]
  n_decoder["Constrained decoding<br/>schema-valid tokens"]
  n_validate["Business checks<br/>do line items sum to the total?"]
  n_code["ERP posting code<br/>expects typed fields"]
  n_doc --> n_llm
  n_llm --> n_decoder
  n_schema -.->|"defines"| n_decoder
  n_decoder -->|"valid JSON"| n_validate
  n_validate -->|"passes"| n_code
  n_llm -.-x|"blocked: free text"| n_code
```

**Scenario: 240 invoices a week that would not parse.** A wholesale distributor extracts fields from 8,000 supplier invoices a week and posts them to its ERP. The prompt just says "reply in JSON".

1. **Supplier invoice, LLM**: Most replies are clean JSON, so the pipeline parses the model's text directly.
2. **LLM, ERP posting code** *(what goes wrong)*: 3% of replies break the parser: a markdown fence, a sentence after the JSON, a date as free text. That is 240 failed postings a week.
3. **JSON schema, Constrained decoding** *(the design answers)*: The team supplies a JSON schema and turns on constrained decoding, so the model can only emit tokens that fit it.
4. **Constrained decoding**: Every reply now parses, with the right field names, types and enum values.
5. **Business checks, ERP posting code** *(the design answers)*: A schema fixes shape, not truth, so a validator checks that line items sum to the total before anything is posted.

**Result.** Parse failures went from 240 a week to 0. The validator still holds back about 120 invoices a week whose numbers do not add up.

> Say it in the interview: When LLM output feeds code I enforce a schema: it guarantees the shape, never the values, so I still validate.

## Mixture-of-Experts models

A Mixture-of-Experts model replaces each feed-forward block with several parallel "experts" and a router that picks a few of them per token. It holds many parameters but computes only a fraction of them per token, so inference is cheaper per quality point.

```mermaid
flowchart LR
  n_token[("Token vector<br/>after attention")]
  n_router{"Gating router<br/>keeps top 2 of 8 experts"}
  n_ea["Expert 3<br/>active"]
  n_eb["Expert 6<br/>active"]
  n_idle["6 other experts<br/>in memory, not computed"]
  n_sum["Weighted sum<br/>on to the next layer"]
  n_token --> n_router
  n_router -->|"weight 0.7"| n_ea
  n_router -->|"weight 0.3"| n_eb
  n_router -.-x|"blocked: skipped"| n_idle
  n_ea --> n_sum
  n_eb --> n_sum
```

**Scenario: The bigger model that ran faster.** A software company self-hosts an LLM for 2 million requests a day. It compares a 70B dense model with a 120B MoE model that uses about 30B parameters per token.

1. **Token vector, Gating router**: In every layer a small router scores the 8 experts for each token and keeps the top 2.
2. **Expert 3, Expert 6, Weighted sum**: Only those two experts run; their outputs are blended by the router's weights and passed to the next layer.
3. **6 other experts**: The other 6 do no work for this token, so compute per token is close to a 30B model's, not a 120B model's.
4. **6 other experts** *(what goes wrong)*: But every expert must stay loaded: 120B parameters at FP16 need about 240 GB, against 140 GB for the 70B dense model.
5. **Expert 3, Expert 6, 6 other experts** *(the design answers)*: The team sizes GPU memory by total parameters and throughput by active ones, then lets its eval set pick the model.

**Result.** The MoE model scored 3 points higher on the team's eval set at about 2x the tokens per second, for 240 GB of weights instead of 140 GB.

> Say it in the interview: MoE: many parameters, few active per token. Speed follows the active ones; memory must hold them all.

## Multimodal document understanding

A multimodal model accepts images, audio or whole document pages as input, not only text. For PDFs this allows OCR-free parsing: the model reads the page image itself, so tables, stamps and layout are not lost on the way in.

```mermaid
flowchart LR
  n_pdf[("Shipping documents<br/>scans, tables, stamps")]
  n_triage{"Page triage<br/>does layout carry meaning?"}
  n_ocr["OCR + text LLM<br/>cheap, loses layout"]
  n_vlm["Vision-language model<br/>reads the page image"]
  n_check["Field validator<br/>weights and totals agree"]
  n_human["Reviewer<br/>failed checks only"]
  n_sys["Customs system<br/>structured fields"]
  n_pdf --> n_triage
  n_triage -->|"plain page"| n_ocr
  n_triage -->|"complex page"| n_vlm
  n_ocr -->|"fields"| n_check
  n_vlm -->|"fields"| n_check
  n_check -->|"passes"| n_sys
  n_check -->|"fails"| n_human
```

**Scenario: The weight that landed in the wrong column.** A freight forwarder extracts 20 fields from 15,000 customs documents a day: bills of lading, packing lists and stamped certificates.

1. **Shipping documents, Page triage, OCR + text LLM**: At first every page takes the OCR path, whatever it looks like, and the text is sent to an LLM that fills in the 20 fields.
2. **OCR + text LLM** *(what goes wrong)*: OCR flattens tables into a stream of words, so weights end up in the quantity column. 11% of documents have a wrong field.
3. **Vision-language model** *(the design answers)*: Pages are sent as images to a vision-language model, which sees rows, columns and stamps as they were printed.
4. **Page triage, OCR + text LLM, Vision-language model** *(the design answers)*: A page image costs about 3x the tokens of its text, so triage keeps the 60% of plain pages on the cheap path.
5. **Field validator, Reviewer, Customs system**: A validator confirms that weights and totals agree; the 3% that fail go to a reviewer and the rest post to the customs system.

**Result.** Field errors fell from 11% to 2%, and cost per document rose 1.8x instead of 3x because only 40% of pages take the vision path.

> Say it in the interview: Send pages as images when layout carries the meaning; it costs more tokens, so keep plain pages on the text path.

## Hallucination and mitigations

A hallucination is a fluent answer that the facts do not support. It comes from gaps in training data, from decoding that always produces some next token, and from missing grounding, so the fixes supply sources and check the answer against them.

```mermaid
flowchart LR
  n_user["Customer"]
  n_kb[("Policy documents")]
  n_retr["Retriever<br/>grounding passages"]
  n_llm["LLM<br/>answer only from passages"]
  n_verify["Claim verifier<br/>is each claim in its source?"]
  n_cited["Answer + citations"]
  n_abstain["'I don't know'<br/>hand off to an agent"]
  n_user -->|"question"| n_retr
  n_kb --> n_retr
  n_retr -->|"passages"| n_llm
  n_llm -->|"cited draft"| n_verify
  n_verify -->|"supported"| n_cited
  n_verify -->|"unsupported"| n_abstain
  n_user -.-x|"blocked: memory only"| n_llm
```

**Scenario: The 60-day return policy that never existed.** A furniture retailer's support bot handles 5,000 chats a day. Its return window is 30 days, and the bot answers from the model's memory alone.

1. **Customer, LLM** *(what goes wrong)*: A customer asks about returning a sofa. With no source in the prompt, the model writes a confident "60-day free returns" answer.
2. **Policy documents, Retriever** *(the design answers)*: Each question now first retrieves the matching passages from the retailer's policy documents.
3. **LLM**: The model is told to answer only from those passages and to cite the passage behind every claim.
4. **Claim verifier, Answer + citations** *(the design answers)*: A verifier checks each sentence against its cited passage; only supported answers are shown, with their citations.
5. **"I don't know"**: Asked about a product line the policies do not cover, the bot says it does not know and offers a human agent.

**Result.** On a 300-question golden set, unsupported claims fell from 14% to 1%, and the bot now abstains on 6% of questions instead of guessing.

> Say it in the interview: Ground answers in retrieved sources, cite them, verify each claim, and give the model a way to say it does not know.

## Model selection framework

Score candidate models on your own requirements, not on a leaderboard. Data residency and deployment, licence and context length usually act as pass/fail gates; quality on your eval set, tool-use reliability, latency, cost per 1K requests and vendor risk rank the rest.

```mermaid
flowchart LR
  n_cands["Candidate models<br/>A, B and C on the shortlist"]
  n_reqs[("Requirements<br/>quality bar, SLO, data rules")]
  n_gate["Hard constraints<br/>residency, licence, context"]
  n_quality["Quality on your eval set<br/>task score, tool-call success"]
  n_latency["Latency<br/>TTFT and p95 at real load"]
  n_cost["Cost per 1K requests<br/>(in x price + out x price) x 1K"]
  n_score{"Scorecard<br/>bars first, then cost and risk"}
  n_pick["Chosen model<br/>fallback kept for vendor risk"]
  n_cands --> n_gate
  n_reqs -.->|"must-haves"| n_gate
  n_gate --> n_cost
  n_gate -->|"survivors"| n_latency
  n_gate --> n_quality
  n_cost --> n_score
  n_latency --> n_score
  n_quality --> n_score
  n_score -->|"cheapest passing"| n_pick
```

**Scenario: Model A tops the leaderboard, model B gets the job.** A health insurer plans a claims-help assistant: 40,000 requests a day, one LLM call each, about 3,000 input and 400 output tokens. Member data must stay in the EU.

1. **Candidate models** *(what goes wrong)*: The sponsor wants model A because it tops a public leaderboard. Nobody has tested it on claims questions or priced it at 40,000 requests a day.
2. **Requirements, Hard constraints** *(the design answers)*: The team scores three candidates instead. Gates first: all fit the 3,400-token request and their licences allow the use, but C has no EU deployment and is out.
3. **Quality on your eval set, Latency**: On the team's own 200-case eval set A scores 93% and B 90%; the agreed bar is 85%. p95 for a full answer is 5.2 s on A and 2.3 s on B; the SLO is 6 s.
4. **Cost per 1K requests**: Example prices per 1M tokens: A $3 in, $15 out; B $0.50 in, $2 out. One request costs 3,000 x $3/1M + 400 x $15/1M = $0.015 on A, and $0.0023 on B.
5. **Quality on your eval set, Latency, Cost per 1K requests**: Side by side: A is 3 points better and slower, at $15 per 1K requests against $2.30 for B. Over a 30-day month that is $18,000 against $2,760.
6. **Scorecard, Chosen model** *(the design answers)*: Both clear every bar, so the cheaper one wins: B is chosen. A's 3 extra points are not worth 6.5 times the price here.

**Result.** Model B went live at about $2,760 a month, not $18,000. Model A stays behind the gateway as a fallback against vendor risk, and both are re-scored when prices or models change.

> Say it in the interview: Before choosing a model, agree on the eval set and the bars; then take the cheapest candidate that clears every one.
