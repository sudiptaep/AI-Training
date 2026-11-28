# Module 6 — Fine-tuning and model customization: visual topics

8 topics. Each has a short explanation, a design diagram you can paste anywhere Mermaid is drawn, and a scenario that walks the diagram step by step. The scenarios are illustrations written for study, not real cases.

## RAG vs fine-tuning

RAG hands the model documents at question time; fine-tuning changes its weights to shape behaviour, format, style or a narrow skill. Changing facts belong in RAG, which stays fresh, cites sources and respects access rights.

```mermaid
flowchart LR
  n_user["Question"]
  n_retriever["Retriever<br/>filters by user access"]
  n_docs[("Document index<br/>knowledge: updated daily")]
  n_model["Generator<br/>base or fine-tuned"]
  n_answer["Answer<br/>current, with citations"]
  n_examples[("Example pairs<br/>format, style, tone")]
  n_train["Fine-tuning<br/>behaviour: set in advance"]
  n_user -->|"question"| n_retriever
  n_retriever -->|"search"| n_docs
  n_retriever -->|"question + chunks"| n_model
  n_model --> n_answer
  n_examples --> n_train
  n_train -.->|"changes weights"| n_model
```

**Scenario: "Fine-tune it so it knows our policies".** A retailer wants a staff assistant over 3,000 policy and pricing documents. A director asks the team to fine-tune a model so it "knows" them.

1. **Fine-tuning, Generator** *(what goes wrong)*: Plan A fine-tunes the model on all 3,000 documents. Two weeks later the returns window changes from 30 to 45 days, and the model still says 30.
2. **Retriever, Document index** *(the design answers)*: Plan B leaves the weights alone and indexes the documents. The policy team edits one page and the index picks it up that night.
3. **Question, Retriever, Generator**: A store manager asks about shoe returns. The retriever passes the current policy page, filtered by her access rights, to the base model.
4. **Generator, Answer**: The model answers "45 days" and cites the page, so she can check it herself.
5. **Example pairs, Fine-tuning, Generator**: Fine-tuning returns later for what it is good at: 800 example answers teach the model the company's short, bulleted reply format.

**Result.** A policy change shows up in answers within 24 hours with no retraining, and 96% of answers on a 150-question test set cite the right page.

> Say it in the interview: RAG adds knowledge, fine-tuning changes behaviour; fine-tuning is a poor way to inject facts that change.

## Supervised fine-tuning (SFT)

SFT shows the model input-output pairs for one task and adjusts its weights until it reproduces the outputs. Hundreds to a few thousand high-quality examples are usually enough, so measure before collecting more.

```mermaid
flowchart LR
  n_pairs[("Input-output pairs<br/>500-5,000, high quality")]
  n_base["Base model"]
  n_train["Fine-tuning job<br/>learns to copy the outputs"]
  n_tuned["Tuned model"]
  n_holdout[("Hold-out test set<br/>never trained on")]
  n_curve["Learning curve<br/>score vs examples used"]
  n_more{"Label more data?<br/>only if still climbing"}
  n_pairs -->|"training set"| n_train
  n_base -->|"starting weights"| n_train
  n_train --> n_tuned
  n_pairs -->|"set aside"| n_holdout
  n_tuned -->|"scored"| n_curve
  n_holdout --> n_curve
  n_curve --> n_more
```

**Scenario: Do we really need 20,000 more examples?.** An online marketplace turns 40,000 seller listings a day into a 12-field product record. Prompting alone gets 88% of records fully correct.

1. **Input-output pairs**: Reviewers correct 2,400 model outputs by hand. That gives 2,400 pairs: raw listing in, perfect record out.
2. **Input-output pairs, Hold-out test set**: 400 of the pairs are set aside as a hold-out test set that training never sees.
3. **Base model, Fine-tuning job, Tuned model**: The job fine-tunes the base model three times: on 500 of the pairs, then 1,000, then all 2,000.
4. **Tuned model, Hold-out test set, Learning curve**: Scored on the hold-out set: 93% with 500 pairs, 96% with 1,000 and 96.5% with 2,000.
5. **Label more data?** *(what goes wrong)*: The product lead asks for 20,000 more labelled pairs, about three months of reviewer time.
6. **Learning curve, Label more data?** *(the design answers)*: The learning curve says no: it flattened near 1,000. The team ships the 2,000-pair model and labels only the listing types that still fail.

**Result.** Fully correct records rise from 88% to 96.5% on 2,000 training examples, and three months of labelling is avoided.

> Say it in the interview: SFT often needs only 500 to 5,000 quality examples; I plot the learning curve and stop when it flattens.

## LoRA and PEFT

PEFT freezes the base model and trains a small add-on. LoRA's add-on is a set of small low-rank matrices (often under 1% of the weights), QLoRA does the same on a 4-bit quantised base, and adapters can be swapped per tenant or task.

```mermaid
flowchart LR
  n_data[("Tenant examples<br/>about 1,000 per tenant")]
  n_train["LoRA training<br/>base frozen; 4-bit with QLoRA"]
  n_registry[("Adapter registry<br/>one small file per tenant")]
  n_req["Tenant request"]
  n_router["Adapter router<br/>picks adapter by tenant"]
  n_base["Frozen base model<br/>one copy, shared by all"]
  n_data --> n_train
  n_train -->|"new adapter"| n_registry
  n_req --> n_router
  n_router -.->|"looks up"| n_registry
  n_router -->|"prompt"| n_base
  n_registry -->|"adapter applied"| n_base
```

**Scenario: Sixty clients, one base model.** A support-software vendor serves 60 client companies from one open-weight model. Each client wants replies in its own tone and format.

1. **Tenant examples** *(what goes wrong)*: Plan A is a full fine-tune per client: 60 complete 15 GB copies of the model, each needing its own GPU. The hosting bill kills it.
2. **LoRA training, Adapter registry** *(the design answers)*: Plan B freezes the base, loaded in 4-bit (QLoRA) to fit one GPU, and trains one LoRA adapter per client from about 1,000 examples: 40 MB, not 15 GB.
3. **Tenant request, Adapter router, Adapter registry**: A request arrives tagged with its client. The router looks up that client's adapter in the registry.
4. **Adapter router, Frozen base model**: The adapter is applied on top of the one shared base model for this request. The next request may use a different adapter.
5. **Tenant examples, LoRA training, Adapter registry**: A style-guide change retrains only that client's adapter, in about an hour. A base-model upgrade is the costly case: all 60 adapters are retrained against it.

**Result.** 60 clients run on 2 GPUs instead of 60, and onboarding a new client is one training run of about an hour.

> Say it in the interview: LoRA freezes the base and trains tiny adapters, so one base serves many tenants; a base upgrade means retraining them.

## Preference tuning: DPO vs RLHF

Preference tuning steers a model towards the answers people prefer when there is no single right output. RLHF trains a reward model then runs RL (PPO), DPO learns straight from the pairs, and reasoning tasks use RL such as GRPO on rewards a program can verify.

```mermaid
flowchart LR
  n_raters["Human raters<br/>pick the better answer"]
  n_pairs[("Preference pairs<br/>prompt, chosen, rejected")]
  n_dpo["DPO training<br/>direct: no reward model"]
  n_reward["Reward model<br/>RLHF: learns to score"]
  n_checker["Program checker<br/>verifiable reward"]
  n_rl["RL loop<br/>PPO (RLHF), GRPO (verifiable)"]
  n_tuned["Tuned model"]
  n_raters --> n_pairs
  n_pairs --> n_dpo
  n_pairs -->|"trains"| n_reward
  n_reward -->|"learned score"| n_rl
  n_checker -->|"checked score"| n_rl
  n_dpo --> n_tuned
  n_rl --> n_tuned
```

**Scenario: Correct answers that sound cold.** A streaming service's help assistant handles 30,000 chats a week. Its answers are correct, but customers call them cold; there is no one right reply to copy.

1. **Human raters, Preference pairs**: Support leads compare two drafts for the same question and pick the better one, 6,000 times. That gives 6,000 preference pairs.
2. **Reward model, RL loop** *(what goes wrong)*: Plan A is RLHF: train a reward model on the pairs, then run PPO against it. The model learns to game the scorer by stacking apologies.
3. **Preference pairs, DPO training** *(the design answers)*: Plan B is DPO: one training run directly on the pairs, pulling the model towards chosen answers and away from rejected ones.
4. **DPO training, Tuned model**: With no reward model and no RL loop there are fewer moving parts, and training is stable on the first run.
5. **Program checker, RL loop**: Their refund-calculation model is a different case: a program can check every answer, so RL on that verifiable reward, for example with GRPO, fits there.

**Result.** In a blind test on 500 chats, raters prefer the DPO-tuned replies 68% of the time, from one training run instead of two stages.

> Say it in the interview: DPO trains directly on preference pairs with no reward model or RL loop: simpler and more stable; RLHF is more flexible.

## Model distillation

Distillation has a large teacher model label real inputs, then trains a small student on those labels for one narrow task. It pays when the task is stable and high-volume and the large model already does it well.

```mermaid
flowchart LR
  n_inputs[("Real inputs<br/>unlabelled, from production")]
  n_teacher["Teacher<br/>large model, already works"]
  n_labels[("Teacher-labelled set")]
  n_student["Student<br/>small, 5-20x cheaper"]
  n_evals["Eval vs teacher<br/>human-checked test set"]
  n_prod["Production traffic<br/>high volume, narrow task"]
  n_inputs --> n_teacher
  n_teacher -->|"labels them"| n_labels
  n_labels -->|"trains"| n_student
  n_student --> n_evals
  n_teacher -.->|"baseline"| n_evals
  n_prod -->|"live traffic"| n_student
```

**Scenario: Three million calls a day to a large model.** A payments company sorts 3 million transaction descriptions a day into 60 merchant categories. A large model does it at 96% accuracy.

1. **Teacher** *(what goes wrong)*: The large model is accurate, but 3 million calls a day cost too much and take 900 ms each.
2. **Real inputs, Teacher, Teacher-labelled set**: The team has the teacher label 200,000 real transaction descriptions. The large model writes the training set.
3. **Teacher-labelled set, Student** *(the design answers)*: A small student model is trained on those labels for this one task and nothing else.
4. **Student, Eval vs teacher** *(what goes wrong)*: On a 5,000-item human-checked test set the student scores 94% overall, but only 81% on rare categories the teacher labelled few of.
5. **Teacher, Teacher-labelled set, Student** *(the design answers)*: They pull more rare-category inputs, have the teacher label them and retrain. Rare-category accuracy rises to 92%.
6. **Production traffic, Student**: The student takes the production traffic. The teacher stays as the baseline in the monthly eval.

**Result.** The student reaches 95% against the teacher's 96%, at one-twelfth of the inference cost and 60 ms instead of 900 ms.

> Say it in the interview: Distil a stable, high-volume narrow task: 5-20x cheaper inference in return for upfront data and eval work.

## Catastrophic forgetting

Fine-tuning hard on one narrow task can quietly damage what the model could already do, such as reasoning, other languages or refusing unsafe requests. The task metric will not show it, so every tuned model also runs a general eval suite.

```mermaid
flowchart LR
  n_train["Fine-tuning<br/>narrow task data"]
  n_tuned["Tuned model"]
  n_base["Base model"]
  n_task_eval["Task eval<br/>the new skill"]
  n_general_eval["General eval suite<br/>reasoning, languages, safety"]
  n_gate{"Release gate<br/>general: within 1 point of base"}
  n_prod["Production<br/>after shadow traffic"]
  n_retune["Retune, lighter<br/>fewer epochs, mixed data"]
  n_train --> n_tuned
  n_tuned --> n_task_eval
  n_tuned --> n_general_eval
  n_base -.->|"baseline"| n_general_eval
  n_task_eval --> n_gate
  n_general_eval --> n_gate
  n_gate -->|"pass"| n_prod
  n_gate -->|"regressed"| n_retune
```

**Scenario: Better summaries, worse Spanish.** A hospital group fine-tunes a model on 3,000 discharge summaries to learn its house format. The same model also answers staff questions in two languages.

1. **Fine-tuning, Tuned model**: The team trains for 5 epochs on the 3,000 summaries.
2. **Tuned model, Task eval**: The task eval looks excellent: summaries in the correct format rise from 72% to 95%.
3. **Base model, General eval suite** *(what goes wrong)*: The general suite disagrees. Against the base model, Spanish answers fall from 90% to 68% and dose-calculation questions from 88% to 74%.
4. **Release gate, Retune, lighter** *(the design answers)*: The release gate blocks it. The team retunes with 2 epochs instead of 5, a lower learning rate and some general examples mixed in.
5. **Task eval, General eval suite, Release gate**: Second try: format 93%, Spanish 89%, dose questions 88%. Both evals clear the gate.
6. **Release gate, Production**: The model runs on shadow traffic for a week and then goes to production.

**Result.** The shipped model gives up 2 points of format score (93% against 95%) and keeps every general score within 1 point of the base model.

> Say it in the interview: A fine-tune ships only if the task eval beats the baseline and the general and safety evals do not regress.

## Training data quality

A fine-tuned model copies its training set, flaws included: duplicates are over-weighted, rare classes ignored, inconsistent labels learned as noise and personal data memorised. A small clean set beats a big dirty one.

```mermaid
flowchart LR
  n_raw[("Raw examples<br/>tickets, logs, exports")]
  n_dedupe["Dedupe<br/>exact and near copies"]
  n_pii["PII scrub<br/>names, addresses, phones"]
  n_review["Label review<br/>one written guideline"]
  n_train[("Training set<br/>balanced across classes")]
  n_test[("Hold-out test set<br/>never trained on")]
  n_raw --> n_dedupe
  n_dedupe --> n_pii
  n_pii --> n_review
  n_review --> n_train
  n_review -->|"held out"| n_test
```

**Scenario: 97% in testing, 78% in production.** A city council fine-tunes a complaint classifier on 50,000 past tickets. It scores 97% in testing and 78% in its first week live.

1. **Raw examples, Dedupe** *(what goes wrong)*: 40% of the tickets are near-copies of a few templates, and copies sit on both sides of the train/test split, so the 97% was inflated.
2. **Dedupe, PII scrub** *(the design answers)*: Deduping leaves 30,000 tickets. The PII scrub then masks names, addresses and phone numbers so the model cannot memorise them.
3. **Label review** *(what goes wrong)*: Two labelling teams used "missed collection" and "bin not emptied" for the same complaint, teaching the model a difference that does not exist.
4. **Label review, Hold-out test set** *(the design answers)*: Reviewers relabel against one written guideline. Then 1,500 tickets are held out before any training starts.
5. **Training set**: Parking made up 70% of what was left, so the training set is cut to 6,000 tickets balanced across the 12 classes.

**Result.** Trained on 6,000 clean tickets instead of 50,000 raw ones, the classifier scores 92% on the hold-out set and 91% live: the test now predicts production.

> Say it in the interview: Data quality beats quantity: dedupe, balance, remove PII, make labels consistent and hold out a test set.

## Operating fine-tuned models

A fine-tune is tied to the exact base model it was trained on. When that base is upgraded or retired, every adapter must be retrained and re-evaluated, so pin versions, keep an adapter registry and check open-weight licence terms.

```mermaid
flowchart LR
  n_release["New base model<br/>v2 out, v1 retires"]
  n_licence["Licence check<br/>open-weight terms"]
  n_registry[("Adapter registry<br/>adapter, base ID, data, scores")]
  n_retrain["Re-tuning pipeline<br/>same data, new base"]
  n_evals["Eval suite<br/>task + general, vs old"]
  n_prod["Production<br/>pinned base + adapter"]
  n_release -->|"new base"| n_licence
  n_licence -->|"allowed"| n_retrain
  n_registry -->|"what to retrain"| n_retrain
  n_retrain -->|"new adapters"| n_evals
  n_evals -->|"pass: promote"| n_prod
  n_registry -.->|"pinned versions"| n_prod
```

**Scenario: Base model v1 retires in 90 days.** A recruitment platform runs 14 LoRA adapters, one per regional job market, on an open-weight base model served by a hosting provider.

1. **New base model** *(what goes wrong)*: The provider announces that base v1 will be switched off in 90 days. Adapters trained on v1 do not work on v2.
2. **Adapter registry, Production**: Nothing breaks today: production is pinned to the exact v1 ID, and the registry lists each adapter with its base, dataset and scores.
3. **New base model, Licence check**: Before adopting v2, the team checks its licence. The open-weight terms still allow their commercial use.
4. **Adapter registry, Re-tuning pipeline** *(the design answers)*: Because the registry holds every dataset and training config, the pipeline retrains all 14 adapters on v2 in two days.
5. **Re-tuning pipeline, Eval suite** *(what goes wrong)*: 12 adapters match or beat their old scores. Two fall by more than 3 points and need new settings before they pass.
6. **Eval suite, Production**: Adapters are promoted one at a time as they pass, each pinned to the v2 base ID.

**Result.** All 14 adapters reach v2 in 3 weeks, well inside the 90 days. The team now budgets about 3 engineer-weeks for every base model release.

> Say it in the interview: A new base model means re-running training and evals for every fine-tune; pin versions and budget for the migration.
