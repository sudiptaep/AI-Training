# Handbook fact check

42 statements of the handbook, checked against current sources on 27 November 2026: 18 holds, 12 imprecise, 9 out of date, 1 wrong, 2 could not be confirmed. Prices, product names, protocol versions and regulations move, so check again before an interview.

24 of them have been corrected in the app's handbook on 28 November 2026. The PDF file itself still has the old wording, which is quoted below.

## Llama Guard and NeMo Guardrails as jailbreak classifiers

**Wrong.** Handbook page 22, confidence high.

The PDF says:

> Guardrails: input filters, output filters, topic restrictions, PII scrubbing, jailbreak classifiers (Llama Guard, NeMo Guardrails, cloud content safety services).

The handbook in the app now says:

> Guardrails: input filters, output filters, topic restrictions, PII scrubbing, safety and jailbreak classifiers (Llama Guard for content safety, Prompt Guard for jailbreaks and prompt injection, cloud content safety services), run by a guardrails framework such as NeMo Guardrails.

Neither is a jailbreak classifier. Llama Guard is a content-safety classifier: it labels prompts and responses safe or unsafe against 14 hazard categories, none of which is jailbreaking. Meta's classifier for jailbreaks and prompt injection is Llama Prompt Guard. NeMo Guardrails is not a classifier at all: it is NVIDIA's open-source framework for programming checks on inputs, outputs, retrieval, dialogue and tool calls, and jailbreak detection is one of the checks it can run.

**Say it like this:** Llama Guard is a content-safety classifier for inputs and outputs; for jailbreak and prompt-injection detection Meta ships Prompt Guard, and NeMo Guardrails is the framework that orchestrates such checks.

- [Llama Guard 4 model card](https://github.com/meta-llama/PurpleLlama/blob/main/Llama-Guard4/12B/MODEL_CARD.md), Meta, PurpleLlama repository
- [Llama Prompt Guard 2 model card](https://github.com/meta-llama/PurpleLlama/blob/main/Llama-Prompt-Guard-2/86M/MODEL_CARD.md), Meta, PurpleLlama repository
- [NeMo Guardrails](https://github.com/NVIDIA-NeMo/Guardrails), NVIDIA repository
- [NeMo Guardrails documentation](https://docs.nvidia.com/nemo/guardrails/latest/index.html), NVIDIA

## Vector stores: two renamed

**Out of date.** Handbook page 10, confidence high.

The PDF says:

> Vector stores: pgvector, OpenSearch/Elasticsearch, Pinecone, Weaviate, Qdrant, Milvus, Azure AI Search, Vertex AI Vector Search.

The handbook in the app now says:

> Vector stores: pgvector, OpenSearch/Elasticsearch, Pinecone, Weaviate, Qdrant, Milvus, Foundry IQ (formerly Azure AI Search), Vector Search on Gemini Enterprise Agent Platform (formerly Vertex AI Vector Search).

Two names have changed and the services have not. Microsoft renamed Azure AI Search to Foundry IQ in November 2026; its documentation shows it as "Foundry IQ (Azure AI Search)" and says the service, features and APIs are unchanged. Google now calls its managed index Vector Search on Gemini Enterprise Agent Platform. pgvector, OpenSearch, Elasticsearch, Pinecone, Weaviate, Qdrant and Milvus are as the handbook has them.

**Say it like this:** Azure AI Search was renamed Foundry IQ in November 2026, the same service and APIs, and Google's managed index is now Vector Search on Gemini Enterprise Agent Platform.

- [What's new in Foundry IQ (Azure AI Search)](https://learn.microsoft.com/en-us/azure/search/whats-new), Microsoft Learn, 2026
- [Gemini Enterprise Agent Platform name changes](https://docs.cloud.google.com/gemini-enterprise-agent-platform/vertex-ai-name-changes), Google Cloud documentation

## TGI among the serving engines

**Out of date.** Handbook page 17, confidence high.

The PDF says:

> Serving engines: vLLM (PagedAttention, continuous batching), SGLang, TensorRT-LLM, TGI, Ollama/llama.cpp for local; managed: Bedrock, Azure AI Foundry, Vertex AI.

The handbook in the app now says:

> Serving engines: vLLM (PagedAttention, continuous batching), SGLang, TensorRT-LLM, Ollama/llama.cpp for local; managed: Amazon Bedrock, Microsoft Foundry (formerly Azure AI Foundry), Gemini Enterprise Agent Platform (formerly Vertex AI).

Hugging Face put Text Generation Inference in maintenance mode on 11 December 2025 and archived its repository in March 2026; the last release is from December 2025. Hugging Face itself recommends vLLM or SGLang instead, and llama.cpp or MLX for local use. The rest of the list stands: vLLM still gets its throughput from PagedAttention and continuous batching, SGLang and TensorRT-LLM are active, and Ollama now has a hosted option as well as local.

**Say it like this:** For self-hosted serving I'd name vLLM or SGLang; TGI is in maintenance mode and its repository is archived, and Hugging Face itself points people to those two.

- [Text Generation Inference (TGI)](https://huggingface.co/docs/inference-endpoints/en/engines/tgi), Hugging Face Inference Endpoints documentation
- [text-generation-inference](https://github.com/huggingface/text-generation-inference), Hugging Face repository
- [vLLM documentation](https://docs.vllm.ai/en/latest/), vLLM project

## The cloud AI platforms' names

**Out of date.** Handbook page 17, confidence high (No Microsoft page states the day of the rename; November 2025 is the first official use of the new name.).

The PDF says:

> Serving engines: vLLM (PagedAttention, continuous batching), SGLang, TensorRT-LLM, TGI, Ollama/llama.cpp for local; managed: Bedrock, Azure AI Foundry, Vertex AI.

The handbook in the app now says:

> Serving engines: vLLM (PagedAttention, continuous batching), SGLang, TensorRT-LLM, Ollama/llama.cpp for local; managed: Amazon Bedrock, Microsoft Foundry (formerly Azure AI Foundry), Gemini Enterprise Agent Platform (formerly Vertex AI).

Two of the three names have changed. Azure AI Foundry is now Microsoft Foundry, a name that first appeared at Ignite in November 2025. Vertex AI became Gemini Enterprise Agent Platform on 22 April 2026: Google calls it the evolution of Vertex AI and delivers every Vertex AI service through it. Amazon Bedrock is unchanged, and AWS writes it "Amazon Bedrock", not "AWS Bedrock".

**Say it like this:** The managed platforms are Amazon Bedrock, Microsoft Foundry, which was Azure AI Foundry until late 2025, and Google's Gemini Enterprise Agent Platform, which replaced the Vertex AI name in April 2026.

- [What is Microsoft Foundry?](https://learn.microsoft.com/en-us/azure/foundry/what-is-foundry), Microsoft Learn, 2026
- [Introducing Gemini Enterprise Agent Platform](https://cloud.google.com/blog/products/ai-machine-learning/introducing-gemini-enterprise-agent-platform), Google Cloud Blog, 2026
- [Gemini Enterprise Agent Platform name changes](https://docs.cloud.google.com/gemini-enterprise-agent-platform/vertex-ai-name-changes), Google Cloud documentation
- [Amazon Bedrock](https://aws.amazon.com/bedrock/), AWS

## OWASP Top 10 for LLM Applications: a 2026 edition

**Out of date.** Handbook page 21, confidence high (That hidden context exposure is a renaming of system prompt leakage is inferred from comparing the two lists.).

The PDF says:

> OWASP Top 10 for LLM Applications (2025): prompt injection, sensitive information disclosure, supply chain, data and model poisoning, improper output handling, excessive agency, system prompt leakage, vector and embedding weaknesses, misinformation, unbounded consumption.

The handbook in the app now says:

> OWASP Top 10 for LLM Applications (2026): prompt injection, sensitive information disclosure, excessive agency, supply chain, data and model poisoning, unbounded consumption, misinformation, hidden context exposure, vector and embedding weaknesses, improper output handling.

The handbook's list matches the 2025 edition exactly, but a 2026 edition was published on 4 August 2026. Its order is: prompt injection, sensitive information disclosure, excessive agency (was sixth), supply chain, data and model poisoning, unbounded consumption (was tenth), misinformation, hidden context exposure, vector and embedding weaknesses, improper output handling (was fifth). "System prompt leakage" is gone and "hidden context exposure" is the one new name. Both numberings are still in circulation.

**Say it like this:** The current OWASP LLM Top 10 is the 2026 edition: prompt injection and sensitive information disclosure are still first and second, excessive agency is now third, and system prompt leakage has become hidden context exposure.

- [OWASP Top 10 for LLM Applications 2026](https://github.com/GenAI-Security-Project/GenAI-LLM-Top10/blob/main/2026/README.md), OWASP GenAI Security Project repository, 2026
- [2026 Top 10 Critical Security Risks for LLM Applications](https://genai.owasp.org/top-10-for-llm-applications-2026/), OWASP GenAI Security Project, 2026
- [OWASP GenAI Security Project Unveils 2026 Top 10 for LLM Applications](https://genai.owasp.org/2026/09/01/owasp-genai-security-project-unveils-2026-top-10-for-llm-applications-new-agent-control-standard-and-sponsors-as-community-tops-30000-members/), OWASP GenAI Security Project, 2026

## EU AI Act: the Digital Omnibus is no longer provisional

**Out of date.** Handbook page 22, confidence high (EUR-Lex itself would not open; the number and dates come from the Parliament's own record, the Commission and the adopted text.).

The PDF says:

> Under the Digital Omnibus provisional agreement of May 2026, high-risk obligations for stand-alone Annex III systems move to 2 December 2027 and for AI embedded in regulated products to 2 August 2028; confirm final adoption status before your interview.

The handbook in the app now says:

> Under the Digital Omnibus on AI, adopted as Regulation (EU) 2026/1744 and in force since 27 July 2026, high-risk obligations for stand-alone Annex III systems apply from 2 December 2027 and for AI embedded in regulated products from 2 August 2028. (European Commission, European Parliament)

The Digital Omnibus on AI is adopted law: Regulation (EU) 2026/1744. Parliament voted on 16 June 2026, the Council adopted it on 29 June, it was published in the Official Journal on 24 July and has been in force since 27 July 2026. Both dates the handbook gives are in the final text and are fixed: high-risk obligations apply from 2 December 2027 for Annex III use cases and from 2 August 2028 for AI built into Annex I regulated products. Only the word "provisional" is out of date.

**Say it like this:** The Digital Omnibus on AI is now law as Regulation (EU) 2026/1744, in force since 27 July 2026: high-risk obligations apply from 2 December 2027 for Annex III use cases and from 2 August 2028 for AI built into regulated products.

- [2025/0359(COD) Digital Omnibus on AI (Omnibus VII)](https://oeil.europarl.europa.eu/oeil/en/procedure-file?reference=2025/0359(COD)), European Parliament Legislative Observatory, 2026
- [AI Act: shaping Europe's digital future](https://digital-strategy.ec.europa.eu/en/policies/regulatory-framework-ai), European Commission, 2026
- [The Digital Omnibus on AI enters into force today](https://www.lewissilkin.com/insights/2026/07/27/the-digital-omnibus-on-ai-enters-into-force-today-102nedo), Lewis Silkin, 2026
- [PE-CONS 30/26: final text of the Digital Omnibus on AI](https://data.consilium.europa.eu/doc/document/PE-30-2026-INIT/en/pdf), European Parliament and Council, 2026
- [Article 113](https://ai-act-service-desk.ec.europa.eu/en/ai-act/article-113), AI Act Service Desk, European Commission

## Tecton as a feature store

**Out of date.** Handbook page 24, confidence high (Whether Tecton can still be bought on its own was not confirmed: no end-of-sale notice was found.).

The PDF says:

> Feature stores (Feast, Tecton, Databricks) for classical ML: online/offline consistency.

The handbook in the app now says:

> Feature stores (Feast, Databricks Feature Store, which absorbed Tecton in 2025) for classical ML: online/offline consistency.

Databricks announced that Tecton was joining it on 22 August 2025, and Tecton's website now redirects to Databricks. Tecton's real-time feature serving is being folded into the Databricks Feature Store. Feast and Databricks remain the names to use.

**Say it like this:** Tecton was acquired by Databricks in August 2025, so today I'd name Feast and the Databricks Feature Store, with Tecton's real-time serving folded into Databricks.

- [Tecton is Joining Databricks to Power Real-Time Data for Personalized AI Agents](https://www.databricks.com/blog/tecton-joining-databricks-power-real-time-data-personalized-ai-agents), Databricks, 2025
- [What is a Feature Store?](https://www.databricks.com/blog/what-is-a-feature-store), Databricks
- [Feature Store](https://docs.databricks.com/aws/en/machine-learning/feature-store/), Databricks documentation, 2026

## "dbt metrics" as the semantic layer

**Out of date.** Handbook page 24, confidence high.

The PDF says:

> Semantic layer and data catalogue (dbt metrics, Unity Catalog, Purview): business definitions that make text-to-SQL reliable.

The handbook in the app now says:

> Semantic layer and data catalogue (dbt Semantic Layer, Unity Catalog, Purview): business definitions that make text-to-SQL reliable.

The dbt_metrics package was deprecated with dbt-core 1.6 in July 2023. The current feature is the dbt Semantic Layer, powered by MetricFlow, which has been open source under Apache 2.0 since October 2025. dbt Labs completed a merger with Fivetran in June 2026; the dbt product names continue. Unity Catalog and Purview are unchanged.

**Say it like this:** I'd ground text-to-SQL in the dbt Semantic Layer, where metrics are defined with MetricFlow, alongside a catalogue such as Unity Catalog or Purview.

- [Why we're deprecating the dbt_metrics package](https://docs.getdbt.com/blog/deprecating-dbt-metrics), dbt Developer Blog, 2023
- [dbt Semantic Layer](https://docs.getdbt.com/docs/use-dbt-semantic-layer/dbt-sl), dbt documentation, 2026
- [About MetricFlow](https://docs.getdbt.com/docs/build/about-metricflow), dbt documentation, 2026

## Cheat sheet: the cloud platforms' names

**Out of date.** Handbook page 33, confidence high (No Microsoft page states the day of the rename; November 2025 is the first official use of the new name.).

The PDF says:

> Cloud reference architectures: AWS Bedrock, Azure AI Foundry, Google Vertex AI generative AI architecture guides.

The handbook in the app now says:

> Cloud reference architectures: Amazon Bedrock, Microsoft Foundry (formerly Azure AI Foundry) and Google's Gemini Enterprise Agent Platform (formerly Vertex AI) architecture guides.

Two of the three names have changed. Azure AI Foundry is now Microsoft Foundry, a name that first appeared at Ignite in November 2025. Vertex AI became Gemini Enterprise Agent Platform on 22 April 2026: Google calls it the evolution of Vertex AI and delivers every Vertex AI service through it. Amazon Bedrock is unchanged, and AWS writes it "Amazon Bedrock", not "AWS Bedrock".

**Say it like this:** The managed platforms are Amazon Bedrock, Microsoft Foundry, which was Azure AI Foundry until late 2025, and Google's Gemini Enterprise Agent Platform, which replaced the Vertex AI name in April 2026.

- [What is Microsoft Foundry?](https://learn.microsoft.com/en-us/azure/foundry/what-is-foundry), Microsoft Learn, 2026
- [Introducing Gemini Enterprise Agent Platform](https://cloud.google.com/blog/products/ai-machine-learning/introducing-gemini-enterprise-agent-platform), Google Cloud Blog, 2026
- [Gemini Enterprise Agent Platform name changes](https://docs.cloud.google.com/gemini-enterprise-agent-platform/vertex-ai-name-changes), Google Cloud documentation
- [Amazon Bedrock](https://aws.amazon.com/bedrock/), AWS

## Cheat sheet: the source for the EU AI Act dates

**Out of date.** Handbook page 34, confidence high.

The PDF says:

> Gibson Dunn: EU AI Act Omnibus agreement

The handbook in the app now says:

> European Commission: AI Omnibus in force (Jul 2026)

The alert this line cites describes a provisional agreement. The Omnibus has since been adopted and is in force, so the source to cite for the dates is the European Commission's own notice of 27 July 2026, or the regulation itself, Regulation (EU) 2026/1744.

**Say it like this:** For the AI Act's revised dates I'd cite the regulation itself, Regulation (EU) 2026/1744, in force since 27 July 2026.

- [AI Omnibus enters into force](https://digital-strategy.ec.europa.eu/en/news/ai-omnibus-enters-force), European Commission, 2026

## "Transformers (everything now)"

**Imprecise.** Handbook page 4, confidence high.

The PDF says:

> Architectures: CNNs (vision), RNN/LSTM (legacy sequence), Transformers (everything now), encoder vs decoder vs encoder-decoder.

The handbook in the app now says:

> Architectures: CNNs (vision), RNN/LSTM (legacy sequence), Transformers (the default for language, and increasingly for vision and speech), encoder vs decoder vs encoder-decoder.

Shorthand that overstates, and it sits oddly beside the same list's own point that classical ML still wins on tabular data. Transformers are the default for language and increasingly for vision, speech and multimodal models. Tree-based models remain the state of the art on medium-sized tabular data, and CNNs are still widely used in vision, especially on small devices.

**Say it like this:** Transformers are the default for language and increasingly vision, speech and multimodal work, but gradient-boosted trees still lead on typical tabular data and CNNs remain common in vision.

- [Why do tree-based models still outperform deep learning on tabular data?](https://arxiv.org/abs/2207.08815), Grinsztajn, Oyallon and Varoquaux, 2022

## BPE and SentencePiece named side by side

**Imprecise.** Handbook page 5, confidence high.

The PDF says:

> Tokenisation (BPE, SentencePiece): cost and context limits are in tokens; non-English text such as Hindi or Bengali often costs 2-4x more tokens than English.

The handbook in the app now says:

> Tokenisation (BPE and similar subword algorithms, via libraries such as SentencePiece): cost and context limits are in tokens; non-English text such as Hindi or Bengali costs noticeably more tokens than English, so measure it on the target model.

A small category mix. BPE is a subword algorithm; SentencePiece is Google's tokenizer library, which implements BPE and the unigram language model. Like-for-like lists would be BPE, WordPiece and Unigram (algorithms), or SentencePiece, tiktoken and Hugging Face tokenizers (libraries). The rest of the line stands.

**Say it like this:** BPE is a subword algorithm and SentencePiece is a tokenizer library that implements BPE and unigram; cost and context limits are counted in the tokens they produce.

- [SentencePiece](https://github.com/google/sentencepiece), Google

## The cost of structured output

**Imprecise.** Handbook page 6, confidence high (Medium on the size of any quality loss: the two papers disagree.).

The PDF says:

> Reliable parsing; slightly lower creativity

The handbook in the app now says:

> Reliable parsing; schema limits, and values still need validating

"Slightly lower creativity" is not the real cost. JSON mode guarantees valid JSON syntax only; schema-constrained decoding guarantees the shape. The real costs are that the values can still be wrong, only a subset of JSON Schema is supported, the first request with a new schema is slower, refusals and truncation still need handling, and reasoning quality may drop when the format leaves no room to think (the literature disagrees on how much).

**Say it like this:** JSON mode only guarantees valid JSON; schema-constrained decoding guarantees the shape within the vendor's supported schema subset but never the values, so I still validate, handle refusals and truncation, and let the model reason before it fills the fields.

- [Structured model outputs](https://developers.openai.com/api/docs/guides/structured-outputs), OpenAI, 2026
- [Let Me Speak Freely? A Study on the Impact of Format Restrictions on Performance of Large Language Models](https://arxiv.org/abs/2408.02442), Tam et al., 2024
- [Say What You Mean: A Response to 'Let Me Speak Freely'](https://blog.dottxt.ai/say-what-you-mean.html), .txt

## Controlling a reasoning model with a thinking budget

**Imprecise.** Handbook page 6, confidence high (Medium for OpenAI, read from one summarised page.).

The PDF says:

> control with a thinking budget

The handbook in the app now says:

> control with an effort or thinking-level setting and a cap on output tokens

Current APIs steer reasoning with a level, not a token budget. Anthropic's documentation says you do not set a thinking token budget: the controls are an effort setting and the maximum output tokens. Google's main control is a thinking level, and OpenAI lists reasoning-effort levels per model.

**Say it like this:** You control reasoning depth with an effort or thinking-level setting and cap spend with the maximum output tokens.

- [Steering thinking](https://platform.claude.com/docs/en/build-with-claude/thinking-steering-and-cost), Anthropic, 2026
- [Thinking](https://aistudio.google.com/docs/thinking), Google Gemini API documentation, 2026
- [Models](https://developers.openai.com/api/docs/models), OpenAI, 2026

## The KV cache "dominates GPU memory"

**Imprecise.** Handbook page 7, confidence high.

The PDF says:

> Stores keys/values of past tokens so decode doesn't recompute; dominates GPU memory; drives batching limits and prompt-caching discounts.

The handbook in the app now says:

> Stores keys/values of past tokens so decode doesn't recompute; grows with batch size and context, on top of the fixed weights; drives batching limits and prompt-caching discounts.

Model weights are the fixed floor and usually the larger share. In the vLLM paper's example (a 13B model on a 40 GB GPU) weights take about 65% and the KV cache about 30%. The cache is the part that grows, with concurrent sequences times context length, so it is what limits batch size, and it overtakes the weights at high concurrency, with long contexts, or when the weights are quantised. Module 7's sizing rule (weights plus a KV cache that grows with batch and context) has it right.

**Say it like this:** GPU memory is the weights, a fixed floor, plus a KV cache that grows with concurrent sequences times context length; the weights are usually the larger share, but the cache is what caps batch size and can overtake them at high concurrency or long context.

- [Efficient Memory Management for Large Language Model Serving with PagedAttention](https://arxiv.org/abs/2309.06180), Kwon et al., SOSP, 2023

## Why temperature 0 still varies

**Imprecise.** Handbook page 7, confidence high (Medium for mixture-of-experts routing in hosted models: vendors do not disclose how they serve.).

The PDF says:

> Floating-point non-associativity, batch composition, MoE routing; design for idempotent validation instead.

The handbook in the app now says:

> Floating-point non-associativity, triggered by batch composition and hardware; validate every output and make downstream actions idempotent instead of expecting identical text.

Floating-point non-associativity is the mechanism: tiny differences in the scores flip a near-tied token and the text then diverges. Batch composition and hardware are not separate causes but its triggers, because kernels change their order of operations with batch size and device. MoE routing is not an independent source in standard per-token routing. "Idempotent validation" is not a meaningful term: idempotency is a property of actions. The sound advice is to validate every output and make the actions that follow idempotent.

**Say it like this:** Temperature 0 is greedy decoding, but floating-point sums depend on the order of operations, which changes with batch size and hardware, so a near-tie flips one token and the outputs diverge; I pin versions, validate every output and make downstream actions idempotent.

- [Defeating Nondeterminism in LLM Inference](https://thinkingmachines.ai/blog/defeating-nondeterminism-in-llm-inference/), Thinking Machines Lab, 2025
- [Reproducibility](https://docs.pytorch.org/docs/2.15/notes/randomness.html), PyTorch documentation, 2026

## Retrieve, then filter, against the permission pre-filter

**Imprecise.** Handbook page 9, confidence high.

The PDF says:

> (rewrite → retrieve → filter → rerank → assemble context → generate → cite → validate)

The handbook in the app now says:

> (rewrite → retrieve with permission and metadata pre-filters → rerank → assemble context → generate → cite → validate)

Read literally, the pipeline filters after retrieval, which conflicts with the handbook's own rule on the next page that access control is enforced at retrieval time as a pre-filter. For permissions the pre-filter is right: the filter runs inside the vector search, so the top k are chosen only from chunks the user may read. A filter applied afterwards can return fewer than k results, or none, and lets unauthorised chunks travel further down the pipeline. The pipeline's "filter" only makes sense as a relevance step such as de-duplication or a score threshold.

**Say it like this:** Permissions are a filter inside the retrieval query, so the search only ranks chunks the user may see; reranking works on that permitted set, and any later filter is for relevance or a second check.

- [Vector query filters](https://learn.microsoft.com/en-us/azure/search/vector-search-filters), Microsoft Learn, Azure AI Search, 2026

## Who hosts A2A

**Imprecise.** Handbook page 13, confidence high.

The PDF says:

> Hosted by the Linux Foundation

The handbook in the app now says:

> Hosted by the Linux Foundation, since August 2026 inside its Agentic AI Foundation alongside MCP

Still true, but it misses a move. In August 2026 A2A was accepted as a project of the Agentic AI Foundation, which the Linux Foundation directs. A2A and MCP therefore now share one neutral home, which is worth saying when asked to compare them.

**Say it like this:** A2A is a Linux Foundation project that moved into the Foundation's Agentic AI Foundation in August 2026, so it now sits alongside MCP under one neutral home.

- [A2A joins AAIF's open agentic stack](https://aaif.io/blog/a2a-joins-aaif), Agentic AI Foundation, 2026
- [A New Chapter for A2A: Joining the Agentic AI Foundation](https://a2a-protocol.org/latest/blog/2026/08/27/a-new-chapter-for-a2a-joining-the-agentic-ai-foundation/), A2A project blog, 2026

## GRPO listed under preference tuning

**Imprecise.** Handbook page 15, confidence high.

The PDF says:

> Preference tuning: RLHF (reward model + PPO), DPO (direct preference optimisation, simpler), GRPO and RL from verifiable rewards for reasoning tasks.

The handbook in the app now says:

> Preference and reinforcement tuning: RLHF (reward model + PPO), DPO (direct preference optimisation, simpler), and reinforcement fine-tuning with GRPO on verifiable rewards for reasoning tasks.

GRPO (Group Relative Policy Optimization) is a policy-gradient reinforcement-learning algorithm, introduced as a variant of PPO. It drops the learned value network and uses the average reward of a group of sampled answers to the same prompt as the baseline. It optimises whatever reward it is given, so it sits in PPO's place, not beside DPO. The handbook's pairing with RL from verifiable rewards is right; only the heading is too narrow.

**Say it like this:** GRPO is a PPO-style RL algorithm that replaces the critic with the mean reward of a group of sampled answers; DeepSeek used it with rule-based, verifiable rewards to train R1's reasoning, so it is reinforcement fine-tuning, not a preference method like DPO.

- [DeepSeekMath: Pushing the Limits of Mathematical Reasoning in Open Language Models](https://arxiv.org/abs/2402.03300), Shao et al., 2024
- [DeepSeek-R1: Incentivizing Reasoning Capability in LLMs via Reinforcement Learning](https://arxiv.org/abs/2501.12948), DeepSeek-AI, 2025

## Output tokens cost 3-5x input

**Imprecise.** Handbook page 17, confidence high (High for Anthropic's table; medium for the OpenAI and Google figures, which were read through a summary of their pricing pages.).

The PDF says:

> Output tokens usually cost 3-5x input tokens.

The handbook in the app now says:

> Output tokens usually cost about 5x input tokens, and up to about 8x on some models.

On today's list prices five times is typical and the range runs from about four to about eight times. Every current Anthropic model is exactly five times (for example $4 in and $20 out per million tokens); OpenAI's and Google's current models run from about four to about eight times. So "about 5x, sometimes more" is closer than "3-5x".

**Say it like this:** Output tokens cost roughly five times input on current list prices, and up to about eight times on some models, so I cap output length before I trim the prompt.

- [Pricing](https://platform.claude.com/docs/en/about-claude/pricing), Anthropic, 2026
- [Pricing](https://developers.openai.com/api/docs/pricing), OpenAI, 2026
- [Gemini API pricing](https://aistudio.google.com/docs/pricing), Google, 2026

## Evaluation and observability tools to name

**Imprecise.** Handbook page 20, confidence medium (The dates of Datadog's renaming are not confirmed, and CoreWeave describes Agent Lens both as Weave's successor and as a complement to it.).

The PDF says:

> Tools to name: LangSmith, Langfuse, Arize Phoenix, Braintrust, Weights & Biases Weave, MLflow, Datadog/Grafana LLM observability.

The handbook in the app now says:

> Tools to name: LangSmith, Langfuse (now part of ClickHouse), Arize Phoenix (Arize is now part of Dynatrace), Braintrust, W&B Weave (now a CoreWeave product), MLflow, Datadog Agent Observability, Grafana.

The names can still be said, but four have new owners or new product names. Langfuse has belonged to ClickHouse since January 2026 and stays open source. Arize, the maker of Phoenix, has been part of Dynatrace since October 2026. Weights & Biases is a CoreWeave company, and CoreWeave positions a newer product, Agent Lens, as Weave's successor. Datadog's product is now called Agent Observability. LangSmith, Braintrust and MLflow are unchanged.

**Say it like this:** For tracing and evaluation I'd name LangSmith, Langfuse, which is open source and now owned by ClickHouse, Phoenix from Arize, now part of Dynatrace, Braintrust and MLflow.

- [ClickHouse welcomes Langfuse](https://clickhouse.com/blog/clickhouse-acquires-langfuse-open-source-llm-observability), ClickHouse, 2026
- [Dynatrace Completes Acquisition of Arize](https://www.dynatrace.com/news/press-release/dynatrace-completes-acquisition-of-arize/), Dynatrace, 2026
- [What is Weave?](https://docs.coreweave.com/products/wandb/weave/concepts/what-is-weave), CoreWeave documentation
- [LLM Observability](https://docs.datadoghq.com/llm_observability/), Datadog documentation

## Cheat sheet: output is 3-5x input

**Imprecise.** Handbook page 33, confidence high (High for Anthropic's table; medium for the OpenAI and Google figures, which were read through a summary of their pricing pages.).

The PDF says:

> Output usually 3-5x input per token

The handbook in the app now says:

> Output usually about 5x input per token, up to about 8x

On today's list prices five times is typical and the range runs from about four to about eight times. Every current Anthropic model is exactly five times (for example $4 in and $20 out per million tokens); OpenAI's and Google's current models run from about four to about eight times. So "about 5x, sometimes more" is closer than "3-5x".

**Say it like this:** Output tokens cost roughly five times input on current list prices, and up to about eight times on some models, so I cap output length before I trim the prompt.

- [Pricing](https://platform.claude.com/docs/en/about-claude/pricing), Anthropic, 2026
- [Pricing](https://developers.openai.com/api/docs/pricing), OpenAI, 2026
- [Gemini API pricing](https://aistudio.google.com/docs/pricing), Google, 2026

## Hindi or Bengali costs 2-4x the tokens

**Could not be confirmed.** Handbook page 5, confidence low (No source settles the number.).

The PDF says:

> non-English text such as Hindi or Bengali often costs 2-4x more tokens than English.

The handbook in the app now says:

> Tokenisation (BPE and similar subword algorithms, via libraries such as SentencePiece): cost and context limits are in tokens; non-English text such as Hindi or Bengali costs noticeably more tokens than English, so measure it on the target model.

The direction is right; the number could not be confirmed. No vendor page gives a multiplier for Indic scripts: OpenAI says only that other languages have different relationships between characters, words and tokens. The figure depends on the tokenizer, and tokenizers change between model generations, so it has to be measured.

**Say it like this:** Indic-script text costs noticeably more tokens than English, and I'd measure the multiplier with the target model's own token counter.

- [What are tokens and how to count them?](https://help.openai.com/en/articles/4936856-what-are-tokens-and-how-to-count-them), OpenAI Help Center, 2026

## A router saves 40-70%

**Could not be confirmed.** Handbook page 6, confidence low (No source that settles it was found.).

The PDF says:

> Big cost savings (often 40-70%); router itself can misroute

The handbook in the app now says:

> Big cost savings (measure them on your own traffic mix); router itself can misroute

No vendor or project source settles a general 40-70% range. The saving depends on how much of the traffic is easy enough for the cheaper model, so it is a number to measure on your own traffic mix, not one to quote.

**Say it like this:** Routing easy traffic to a cheaper model can cut cost substantially; I'd quote a number only from our own traffic mix.

## Adam, where AdamW is the standard

**Holds.** Handbook page 4, confidence high.

> Neural network basics: embeddings, backpropagation, gradient descent, Adam, learning-rate schedules, batch size.

The line lists a basic concept and makes no claim about transformers, so it stands. Worth knowing beside it: the optimiser actually used to train and fine-tune transformers is AdamW, which applies weight decay directly to the weights instead of through Adam's adaptive scaling. The difference matters only when weight decay is not zero.

**Say it like this:** Transformers are trained and fine-tuned with AdamW, which is Adam with weight decay decoupled from the adaptive step, usually with warm-up and a decaying learning rate.

- [Decoupled Weight Decay Regularization](https://arxiv.org/abs/1711.05101), Loshchilov and Hutter, 2019
- [Trainer](https://huggingface.co/docs/transformers/main_classes/trainer), Hugging Face Transformers documentation, 2026

## PR-AUC for imbalanced data

**Holds.** Handbook page 4, confidence high.

> Metrics: precision, recall, F1, ROC-AUC, PR-AUC (use PR-AUC for imbalanced data), MAE/RMSE, calibration.

Sound as a rule of thumb when positives are rare and the positive class is what you care about. Three things to add: PR-AUC's baseline is the positive rate, not 0.5, so it cannot be compared across datasets with different base rates; it is still threshold-free, so an operating point must be chosen from the cost of each error; and a 2024 NeurIPS paper shows it is not generally superior under imbalance, so report it beside ROC-AUC.

**Say it like this:** With rare positives I report PR-AUC alongside ROC-AUC, because its baseline is the positive rate, not 0.5, and then I pick a threshold from the cost of false positives versus false negatives and check calibration.

- [The Precision-Recall Plot Is More Informative than the ROC Plot When Evaluating Binary Classifiers on Imbalanced Datasets](https://journals.plos.org/plosone/article?id=10.1371/journal.pone.0118432), Saito and Rehmsmeier, PLOS ONE, 2015
- [A Closer Look at AUROC and AUPRC under Class Imbalance](https://arxiv.org/abs/2401.06091), McDermott et al., NeurIPS, 2024

## Attention cost grows quadratically

**Holds.** Handbook page 5, confidence high.

> Attention cost grows quadratically with sequence length.

True of the attention compute for a whole sequence, which is what processing an n-token prompt pays. With a KV cache each new output token costs time proportional to the context so far, not its square, and the cache's memory grows linearly with tokens. At ordinary prompt lengths the feed-forward layers, which are linear in length, are a large share of the work.

**Say it like this:** Self-attention compares every token with every other, so processing n prompt tokens costs on the order of n squared in attention; with a KV cache each new token costs on the order of n, and the cache grows linearly.

- [Attention Is All You Need](https://arxiv.org/html/1706.03762v7), Vaswani et al., 2017

## Dot product is faster than cosine

**Holds.** Handbook page 5, confidence high.

> Equivalent on normalised vectors; dot product is faster; check what the embedding model was trained with.

True, but the saving is small. Cosine is a dot product divided by the two vector lengths; once vectors are normalised at ingestion, cosine is a dot product and the difference vanishes. On unit vectors Euclidean distance gives the same ranking too. The part that matters is the handbook's last clause: use the metric the embedding model was trained with.

**Say it like this:** On unit-length vectors cosine and dot product give the same ranking, so I normalise once at ingestion and use dot product, a small saving, and I use the metric the embedding model was trained with.

- [Vector embeddings: which distance function should I use?](https://developers.openai.com/api/docs/guides/embeddings), OpenAI, 2026
- [MetricType and distances](https://github.com/facebookresearch/faiss/wiki/MetricType-and-distances), FAISS wiki, Meta

## Mixture-of-experts and memory

**Holds.** Handbook page 6, confidence high.

> Mixture-of-Experts (MoE): many parameters, few active per token; cheaper inference per quality point.

Nothing in it is wrong. It leaves out the memory side: each token runs only a few experts, so compute follows the active parameters, but every expert must be loaded, so memory follows the total. Mixtral 8x7B has 46.7B parameters and uses 12.9B per token: about 93 GB at FP16 by the handbook's own sizing rule, for the speed of a 13B model.

**Say it like this:** A mixture-of-experts model runs only a few experts per token, so compute follows the active parameters, but all experts sit in memory, so GPU memory follows the total.

- [Mixtral of experts](https://mistral.ai/news/mixtral-of-experts), Mistral AI, 2023

## A one-million-token context exists

**Holds.** Handbook page 7, confidence high.

> 1M-token context exists, so why do we need RAG?

More true than when written. Anthropic's current models include the full one-million-token window at standard pricing, and OpenAI's current flagship models show a context window of about 1.05 million tokens. The question's point is unchanged: retrieval still wins on cost, latency, permissions and freshness.

**Say it like this:** Million-token context windows are now standard on frontier models, but RAG still wins on cost, latency, permissions and freshness.

- [Pricing](https://platform.claude.com/docs/en/about-claude/pricing), Anthropic, 2026
- [Models](https://developers.openai.com/api/docs/models), OpenAI, 2026

## The current MCP specification

**Holds.** Handbook page 12, confidence high.

> The current spec is version 2026-07-28, which moved MCP to a stateless protocol core so any request can be served by any server instance behind an ordinary load balancer.

Confirmed on the specification site and in the release post of 28 July 2026: the initialize handshake and the session ID are retired, so any request can land on any server instance behind a plain load balancer; clients must validate the issuer, which closes an authorisation-server mix-up hole; and there is a formal deprecation policy with a twelve-month minimum window. No later release exists.

**Say it like this:** MCP's current specification is 2026-07-28, which made the protocol stateless, with no initialize handshake or session ID, so any request can be served by any instance behind a plain load balancer.

- [Versioning](https://modelcontextprotocol.io/specification/versioning), Model Context Protocol
- [The 2026-07-28 Specification](https://blog.modelcontextprotocol.io/posts/2026-07-28/), Model Context Protocol blog, 2026
- [Releases](https://github.com/modelcontextprotocol/modelcontextprotocol/releases), modelcontextprotocol repository

## Who governs MCP

**Holds.** Handbook page 12, confidence high.

> now governed under the Linux Foundation's Agentic AI Foundation

Anthropic donated MCP to the Agentic AI Foundation, formed under the Linux Foundation on 9 December 2025. Worth knowing beside it: technical decisions stay with MCP's own maintainers through its Specification Enhancement Proposal process; the foundation is the neutral home, not the editor of the specification.

**Say it like this:** MCP has been a Linux Foundation project inside the Agentic AI Foundation since December 2025, while its own maintainers still set technical direction through the SEP process.

- [Linux Foundation Announces the Formation of the Agentic AI Foundation (AAIF)](https://www.linuxfoundation.org/press/linux-foundation-announces-the-formation-of-the-agentic-ai-foundation), Linux Foundation, 2025
- [MCP joins the Agentic AI Foundation](https://blog.modelcontextprotocol.io/posts/2025-12-09-mcp-joins-agentic-ai-foundation/), Model Context Protocol blog, 2025
- [Governance and Stewardship](https://modelcontextprotocol.io/community/governance), Model Context Protocol

## A2A adoption

**Holds.** Handbook page 13, confidence high.

> at its one-year mark in April 2026 it reported 150+ supporting organisations and integration in major cloud platforms.

Right as a dated statement: the Linux Foundation's release of 9 April 2026 says more than 150 organisations support the standard, with integration in the major cloud agent platforms. The project's own page now shows 170+ community partners and six official SDKs, on a stable v1.0 specification (March 2026; v1.0.1 in May).

**Say it like this:** A2A reported more than 150 supporting organisations at its first anniversary in April 2026, and its site now lists 170+ community partners on a stable v1.0 specification.

- [A2A Protocol Surpasses 150 Organizations, Lands in Major Cloud Platforms, and Sees Enterprise Production Use in First Year](https://www.linuxfoundation.org/press/a2a-protocol-surpasses-150-organizations-lands-in-major-cloud-platforms-and-sees-enterprise-production-use-in-first-year), Linux Foundation, 2026
- [A2A Protocol](https://a2a-protocol.org/latest/), A2A project, 2026
- [Releases](https://github.com/a2aproject/A2A/releases), a2aproject/A2A repository

## The cost formula gives a daily figure

**Holds.** Handbook page 17, confidence high.

> (input tokens × input price) + (output tokens × output price) per call × calls per task × tasks per day.

The formula is right, and what it computes is cost per day. A monthly figure, which the handbook's own practice question asks for, needs one more multiplication by about 30.

**Say it like this:** Daily cost is input tokens times input price plus output tokens times output price per call, times calls per task, times tasks per day; I multiply by 30 for the month.

- [Pricing](https://platform.claude.com/docs/en/about-claude/pricing), Anthropic, 2026

## Batch APIs are about half price

**Holds.** Handbook page 17, confidence high.

> batch APIs (often ~50% cheaper) for offline work

All three major vendors give a 50% discount on batch work. Anthropic says most batches finish in under an hour; OpenAI promises completion within 24 hours and often sooner.

**Say it like this:** Batch APIs are 50% cheaper at all three major vendors, with a 24-hour window that usually finishes much sooner.

- [Batch processing](https://platform.claude.com/docs/en/build-with-claude/batch-processing), Anthropic, 2026
- [Batch API](https://developers.openai.com/api/docs/guides/batch), OpenAI, 2026
- [Gemini API pricing](https://aistudio.google.com/docs/pricing), Google, 2026

## AI gateways to name

**Holds.** Handbook page 17, confidence high (LiteLLM and Kong were not checked.).

> (LiteLLM, Portkey, Kong, cloud gateways)

The names still stand, with one change of owner: Palo Alto Networks completed its acquisition of Portkey on 29 May 2026 and is building it into its Prisma AIRS AI Gateway. Whether Portkey's open-source gateway continues on its own was not stated.

**Say it like this:** For an AI gateway I'd name LiteLLM, Kong or a cloud gateway, and note that Portkey is now part of Palo Alto Networks.

- [Securing and governing AI agents at scale through a unified AI gateway](https://www.paloaltonetworks.com/blog/ai-security/securing-and-governing-ai-agents-at-scale-through-a-unified-ai-gateway/), Palo Alto Networks, 2026

## OpenTelemetry GenAI semantic conventions

**Holds.** Handbook page 20, confidence medium (Whether the conventions are marked stable yet was not confirmed.).

> (OpenTelemetry GenAI semantic conventions)

The name is unchanged. The conventions have moved out of the main semantic-conventions specification into a repository of their own.

**Say it like this:** I'd instrument every LLM call, retrieval and tool call with the OpenTelemetry GenAI semantic conventions, which now have their own repository.

- [Semantic conventions for generative AI systems](https://opentelemetry.io/docs/specs/semconv/gen-ai/), OpenTelemetry
- [semantic-conventions-genai](https://github.com/open-telemetry/semantic-conventions-genai), OpenTelemetry repository

## OWASP Top 10 for Agentic Applications

**Holds.** Handbook page 21, confidence high.

> released in December 2025 by the OWASP GenAI Security Project

Published on 9 December 2025 and still the current list. The ten run from ASI01 Agent Goal Hijack through Tool Misuse and Exploitation, Identity and Privilege Abuse, Agentic Supply Chain Vulnerabilities, Unexpected Code Execution, Memory and Context Poisoning, Insecure Inter-Agent Communication, Cascading Failures and Human-Agent Trust Exploitation to ASI10 Rogue Agents. The six risks the handbook names are fair paraphrases of six of them.

**Say it like this:** OWASP's Top 10 for Agentic Applications 2026, published 9 December 2025, runs from ASI01 Agent Goal Hijack to ASI10 Rogue Agents.

- [OWASP Top 10 for Agentic Applications for 2026](https://genai.owasp.org/resource/owasp-top-10-for-agentic-applications-for-2026/), OWASP GenAI Security Project, 2025
- [Top 10 For Agentic Applications 2026](https://genai.owasp.org/top-10-for-agentic-applications-2026/), OWASP GenAI Security Project

## EU AI Act: the risk tiers and what applies when

**Holds.** Handbook page 22, confidence high.

> risk tiers (prohibited, high-risk, limited/transparency, minimal) plus general-purpose AI model obligations.

The Commission still describes four risk levels plus rules for providers of general-purpose AI models. Dates to have ready: prohibitions have applied since 2 February 2025 and general-purpose AI duties since 2 August 2025; transparency duties applied from 2 August 2026, with generative systems already on the market given until 2 December 2026 to mark their outputs; a new prohibition on AI-generated non-consensual intimate material applies from 2 December 2026. Fines run up to EUR 35 million or 7% of turnover for prohibited practices. Employment is still Annex III, so a recruitment tool is high-risk from 2 December 2027.

**Say it like this:** The AI Act has four risk levels plus separate duties for general-purpose AI models; bans have applied since February 2025, general-purpose AI duties since August 2025, and a recruitment tool is Annex III high-risk from 2 December 2027.

- [AI Act: shaping Europe's digital future](https://digital-strategy.ec.europa.eu/en/policies/regulatory-framework-ai), European Commission, 2026
- [Article 113](https://ai-act-service-desk.ec.europa.eu/en/ai-act/article-113), AI Act Service Desk, European Commission
- [Article 99](https://ai-act-service-desk.ec.europa.eu/en/ai-act/article-99), AI Act Service Desk, European Commission
- [Annex III](https://ai-act-service-desk.ec.europa.eu/en/ai-act/annex-3), AI Act Service Desk, European Commission

## India's DPDP Act: what is in force

**Holds.** Handbook page 22, confidence medium (The Gazette text would not open, and the sources give the 12th, 13th and 14th for the phase dates.).

> Digital Personal Data Protection (DPDP) Act 2023 and its Rules (phased implementation): consent, purpose limitation, data principal rights, breach notification.

Right as written, and the four duties it lists are not enforceable yet. The DPDP Rules 2025 were notified in mid-November 2025 in three phases: the Data Protection Board and the definitions have been in force since November 2025; Consent Manager registration since November 2026; the main duties (notice, consent, security safeguards, breach notification, data principal rights, children's data, cross-border rules and penalties) apply from mid-May 2027.

**Say it like this:** India's DPDP Act is being phased in: the Board and definitions since November 2025, Consent Manager registration since November 2026, and the main duties (notice, consent, security, breach notification, data principal rights) from mid-May 2027.

- [India's Digital Personal Data Protection Act: Phased Rollout and Key Compliance Milestones](https://www.azbpartners.com/bank/indias-digital-personal-data-protection-act-phased-rollout-and-key-compliance-milestones/), AZB & Partners, 2025
- [Enforcement of the DPDP Act and notification of the DPDP rules](https://www.amsshardul.com/insight/enforcement-of-the-dpdp-act-and-notification-of-the-dpdp-rules/), Shardul Amarchand Mangaldas & Co, 2025
- [Consent Manager registration framework under DPDP Act operationalised](https://www.scconline.com/blog/post/2026/11/27/consent-manager-registration-framework-dpdp-act-2026/), SCC Online, 2026
- [DPDP Rules, 2025 Notified: A Citizen-Centric Framework for Privacy Protection and Responsible Data Use](https://static.pib.gov.in/WriteReadData/specificdocs/documents/2025/nov/doc20251117695301.pdf), Press Information Bureau, Government of India, 2025

## NIST AI RMF and ISO/IEC 42001

**Holds.** Handbook page 22, confidence medium (iso.org would not open; the ISO point rests on the British standards body's catalogue.).

> Governance frameworks: NIST AI RMF, ISO/IEC 42001 (AI management system), model cards, AI risk register, AI review board.

The handbook gives no version, so nothing is wrong. For reference: NIST AI RMF 1.0, from January 2023, is still the current version, with a revision under way, and its Generative AI Profile (NIST AI 600-1) was added in July 2024. ISO/IEC 42001 is still in its first edition of 2023; Europe adopted it unchanged as EN ISO/IEC 42001:2026, which is a re-badge and not a revision.

**Say it like this:** NIST AI RMF 1.0 from January 2023 is still current, with a Generative AI Profile added in July 2024, and ISO/IEC 42001 is the AI management system standard, still in its 2023 first edition.

- [AI Risk Management Framework](https://www.nist.gov/itl/ai-risk-management-framework), NIST
- [BS ISO/IEC 42001:2023 Information technology. Artificial intelligence. Management system](https://knowledge.bsigroup.com/products/information-technology-artificial-intelligence-management-system), BSI Knowledge, 2023

## One token is about four characters

**Holds.** Handbook page 33, confidence high.

> ~4 English characters, ~0.75 words; Indic scripts cost more

OpenAI still gives one token as about four characters, or three-quarters of a word, for English. Tokenizers differ, though: Anthropic says the tokenizer of its recent models produces about 30% more tokens for the same text, so count with the model you will use.

**Say it like this:** A token is about four English characters or three-quarters of a word, but it varies by tokenizer, so I'd count on the target model.

- [What are tokens and how to count them?](https://help.openai.com/en/articles/4936856-what-are-tokens-and-how-to-count-them), OpenAI Help Center, 2026
- [Pricing](https://platform.claude.com/docs/en/about-claude/pricing), Anthropic, 2026
