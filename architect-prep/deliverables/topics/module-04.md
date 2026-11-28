# Module 4 — RAG architecture: visual topics

12 topics. Each has a short explanation, a design diagram you can paste anywhere Mermaid is drawn, and a scenario that walks the diagram step by step. The scenarios are illustrations written for study, not real cases.

## Ingestion and query pipelines

RAG is two pipelines that meet at the index. Ingestion runs offline (load, parse, clean, chunk, add metadata, embed, index); the query pipeline runs per question (rewrite, pre-filter, retrieve, rerank, assemble, generate, cite, validate).

```mermaid
flowchart LR
  n_sources[("Source documents")]
  n_prep["Parse, clean, chunk<br/>adds metadata"]
  n_embed["Embedding model"]
  n_index[("Index<br/>vectors + metadata")]
  n_user["User question"]
  n_retrieve["Rewrite and retrieve<br/>filter on metadata"]
  n_rerank["Reranker<br/>keep top 3-8"]
  n_llm["LLM<br/>generate, cite, validate"]
  n_sources -->|"load"| n_prep
  n_prep -->|"chunks"| n_embed
  n_embed -->|"vectors"| n_index
  n_user -->|"question"| n_retrieve
  n_retrieve -->|"search"| n_index
  n_index -->|"candidates"| n_rerank
  n_rerank -->|"context"| n_llm
```

**Scenario: A bigger model did not help.** An energy utility's field assistant answers from 60,000 maintenance manuals. Engineers report that about one answer in three is wrong.

1. **LLM** *(what goes wrong)*: The team first swaps in a larger LLM. Cost per answer doubles and the error rate does not move.
2. **User question, Rewrite and retrieve, Index**: They then test retrieval on its own: for 200 golden questions, is the right chunk in the top 10? Only 70% of the time.
3. **Source documents, Parse, clean, chunk, Embedding model** *(what goes wrong)*: Tracing back into ingestion: every chunk starts with the same 90-token legal header and page footer, so chunks look alike to the embedder.
4. **Parse, clean, chunk, Embedding model, Index** *(the design answers)*: A cleaning step strips headers and footers, then the corpus is re-chunked, re-embedded and re-indexed.
5. **Reranker, LLM**: With the right chunks arriving, the reranker keeps the best 5 and the original, cheaper LLM answers with citations.

**Result.** Recall@10 rises from 70% to 93% and wrong answers fall from 33% to 9% on the golden set, with the original LLM.

> Say it in the interview: RAG is two pipelines joined at the index; when answers are wrong, check retrieval before blaming the model.

## Layout-aware parsing

Parsing turns PDFs, slides and scans into clean text before chunking. A layout-aware parser keeps headings, tables and reading order, where a plain text dump scrambles them and no later stage can repair the damage.

```mermaid
flowchart LR
  n_files[("Source files<br/>PDFs, slides, scans")]
  n_route{"Route by file type"}
  n_layout["Layout-aware parser<br/>headings, tables, columns"]
  n_vision["OCR / vision model<br/>scanned pages"]
  n_structured[("Structured text<br/>Markdown, tables intact")]
  n_chunker["Chunker<br/>splits on headings"]
  n_check["Parse spot-check<br/>pages vs parsed output"]
  n_files --> n_route
  n_route -->|"digital"| n_layout
  n_route -->|"scanned"| n_vision
  n_layout --> n_structured
  n_vision --> n_structured
  n_structured --> n_chunker
  n_structured -.->|"sample"| n_check
```

**Scenario: The dose table that became a line of numbers.** A hospital group indexes 18,000 clinical policy PDFs for a staff assistant. A third are scans, and most dosing rules sit in tables.

1. **Source files** *(what goes wrong)*: The first pipeline dumped raw text. A two-column page was read straight across, and a dose table became one line of numbers with no headers.
2. **Route by file type, Layout-aware parser** *(the design answers)*: Files are now routed by type. Digital PDFs go to a layout-aware parser that keeps reading order and emits each table as rows under its headers.
3. **OCR / vision model** *(the design answers)*: The 6,000 scanned PDFs, which had produced no text at all, go through OCR, with a vision model for pages that hold complex tables.
4. **Structured text, Chunker**: The output is Markdown with headings and whole tables, so the chunker can split on headings and never cut a table in half.
5. **Parse spot-check**: At each release, 50 sampled pages are compared with their parsed text before anything is re-embedded.

**Result.** Table questions answered correctly rise from 41% to 88% on the golden set, with the same embedding model, retriever and LLM.

> Say it in the interview: Layout-aware parsing is often the biggest quality lever in RAG, so I inspect parsed output before tuning anything else.

## Chunking strategy

Chunking splits each document into the pieces that get embedded and retrieved. Small chunks match a question precisely but lack context, so parent-child retrieval searches small chunks and hands the model the larger section they came from.

```mermaid
flowchart LR
  n_doc[("Parsed document")]
  n_splitter["Structure splitter<br/>by heading, then by size"]
  n_parents[("Parent sections<br/>whole clause or section")]
  n_children[("Child chunks<br/>300-800 tokens, 10-20% overlap")]
  n_index[("Vector index<br/>child chunks only")]
  n_question["Question"]
  n_lookup["Parent lookup<br/>child ID to parent"]
  n_llm["LLM<br/>reads the parent"]
  n_doc --> n_splitter
  n_splitter -->|"sections"| n_parents
  n_splitter -->|"small chunks"| n_children
  n_children -->|"embed"| n_index
  n_question -->|"search"| n_index
  n_index -->|"matched child"| n_lookup
  n_parents -->|"full section"| n_lookup
  n_lookup -->|"context"| n_llm
```

**Scenario: The clause that needed its neighbours.** A law firm searches 90,000 contracts. Lawyers ask precise questions such as "what is the notice period for termination?"

1. **Parsed document, Structure splitter, Child chunks** *(what goes wrong)*: Fixed 1,500-token chunks each mix two or three clauses. The embedding is a blur of all of them, and the termination clause ranks low.
2. **Structure splitter, Child chunks** *(the design answers)*: The splitter now cuts at clause headings, then into 400-token children with 15% overlap. A child about notice periods matches strongly.
3. **Question, Vector index, Parent lookup** *(what goes wrong)*: But the matched child says only "the period in clause 12.1 applies". The number itself sits in the sentences around it.
4. **Parent sections, Parent lookup, LLM** *(the design answers)*: Parent lookup swaps each matched child for its whole parent clause, so the model reads all of clause 12 and answers "90 days".

**Result.** Recall@5 rises from 58% to 86% on 150 test questions. The price is about 30% more storage for the parent copies.

> Say it in the interview: Start at 300-800 tokens with 10-20% overlap, tune on retrieval metrics, and use parent-child to split match size from context.

## Choosing an embedding model

An embedding model turns text into a vector so that similar meanings sit close together. The choice fixes storage cost (dimensions), language coverage and domain fit, and changing it later means re-embedding the whole corpus.

```mermaid
flowchart LR
  n_golden[("Golden queries<br/>own domain and languages")]
  n_candidates["Candidate models<br/>dims, languages, price"]
  n_evalm["Retrieval eval<br/>recall@10 per model"]
  n_embedder["Chosen embedder<br/>Matryoshka: truncatable"]
  n_corpus[("Corpus chunks<br/>all re-embedded on change")]
  n_query["User query<br/>same model as the corpus"]
  n_index[("Vector index<br/>size = vectors × dims × 4 bytes")]
  n_golden -->|"test queries"| n_candidates
  n_candidates -->|"rankings"| n_evalm
  n_evalm -.->|"pick"| n_embedder
  n_corpus -->|"embed all"| n_embedder
  n_query -->|"embed"| n_embedder
  n_embedder -->|"vectors"| n_index
```

**Scenario: Top of the leaderboard, wrong for Polish.** A furniture retailer sells in 6 languages and indexes 12 million product and help chunks. It picked the top English leaderboard model, 3,072 dimensions.

1. **User query, Chosen embedder, Vector index** *(what goes wrong)*: Shoppers asking in Polish or Portuguese get poor results: recall@10 is 48% for them against 85% for English.
2. **Golden queries, Candidate models, Retrieval eval** *(the design answers)*: The team writes 300 golden queries across all 6 languages and scores three candidates. A multilingual model averages 83% over all six.
3. **Chosen embedder, Vector index** *(the design answers)*: It is a Matryoshka model, so its 1,024-dim vectors can be cut to 512. Recall drops 2 points and vector storage falls from 147 GB to 25 GB.
4. **Corpus chunks, Chosen embedder**: Vectors from two models cannot be mixed, so the switch means re-embedding all 12 million chunks: a planned weekend batch run.

**Result.** Non-English recall@10 rises from 48% to 81% and vectors shrink from 147 GB to 25 GB. The model name and version are now stored with every vector.

> Say it in the interview: Pick the embedding model on your own retrieval eval, weigh dimensions against cost, and budget for re-embedding.

## Choosing a vector index

A vector index finds the nearest vectors without comparing the query to every one (approximate nearest neighbour search). HNSW is a fast graph held in memory, IVF searches only the closest partitions, and PQ compresses vectors to save memory.

```mermaid
flowchart LR
  n_query["Query vector"]
  n_fit{"Index choice<br/>do the vectors fit in RAM?"}
  n_hnsw[("HNSW graph<br/>fast, memory-heavy")]
  n_ivf[("IVF partitions<br/>probe the nearest few")]
  n_pq[("PQ codes<br/>compressed vectors")]
  n_rescore["Rescore<br/>full vectors from disk"]
  n_topk[("Top-k neighbours")]
  n_bench["Recall benchmark<br/>against exact search"]
  n_query --> n_fit
  n_fit -->|"yes"| n_hnsw
  n_fit -->|"no"| n_ivf
  n_ivf -->|"scan codes"| n_pq
  n_pq -->|"candidates"| n_rescore
  n_hnsw --> n_topk
  n_rescore --> n_topk
  n_topk -.->|"measure"| n_bench
```

**Scenario: 600 GB of RAM for an archive search.** A news publisher wants semantic search over 200 million archive paragraphs, stored as 768-dim vectors, with a p95 budget of 100 ms.

1. **Query vector, Index choice, HNSW graph**: On a 10-million-vector pilot HNSW is excellent: 97% recall in 15 ms.
2. **Index choice, HNSW graph** *(what goes wrong)*: At full size the raw vectors alone are 200M × 768 × 4 bytes = 614 GB, plus the graph, all in RAM. The hardware bill kills the plan.
3. **IVF partitions, PQ codes** *(the design answers)*: IVF clusters the vectors and probes only the nearest partitions. PQ shrinks each vector from 3,072 bytes to 64: about 13 GB in memory.
4. **PQ codes, Top-k neighbours, Recall benchmark** *(what goes wrong)*: Compression is lossy. The benchmark against exact search shows recall@10 has fallen to 80%.
5. **Rescore, Top-k neighbours** *(the design answers)*: The top 200 candidates are rescored with their full vectors read from disk, which restores the ordering.

**Result.** Memory falls from over 600 GB to about 13 GB, recall@10 is 95% against exact search and p95 is 60 ms. Recall is re-measured after every index change.

> Say it in the interview: HNSW while it fits in memory, IVF plus quantisation beyond that; every index trades recall, latency and memory.

## Choosing a vector store

A vector store holds the vectors, their metadata and the index, and answers filtered similarity queries. Choose one on scale, metadata filtering, hybrid search support and operating model; the database you already run is often enough.

```mermaid
flowchart LR
  n_svc["RAG service"]
  n_pick{"Which store?<br/>scale, filters, hybrid, ops"}
  n_pg[("Postgres + pgvector<br/>under ~10-50M vectors")]
  n_tables[("Business tables<br/>tenants, ACLs: same database")]
  n_engine[("Search engine<br/>keyword + vector search")]
  n_vdb[("Dedicated vector DB<br/>very large scale")]
  n_sync["Sync pipeline<br/>one more system to run"]
  n_svc -->|"query"| n_pick
  n_pick -->|"have Postgres"| n_pg
  n_tables -->|"SQL joins"| n_pg
  n_pick -->|"keyword-heavy"| n_engine
  n_pick -->|"huge scale"| n_vdb
  n_tables -->|"changes"| n_sync
  n_sync -->|"copies"| n_vdb
  n_sync --> n_engine
```

**Scenario: A new database nobody needed.** An HR software provider adds document search for 3,000 customer tenants: 8 million chunks, growing by 2 million a year. Its 6 engineers already run Postgres.

1. **RAG service, Which store?**: The team scores the options on four things: scale, filtering, hybrid support and who will operate the store.
2. **Dedicated vector DB, Sync pipeline** *(what goes wrong)*: A dedicated vector DB means a new cluster to patch and back up, plus a sync pipeline. While sync lags, a removed user can still retrieve.
3. **Search engine, Sync pipeline** *(what goes wrong)*: A search engine with vector support would add strong keyword search, but it is a second system too, fed by the same sync pipeline.
4. **Postgres + pgvector, Business tables** *(the design answers)*: With pgvector the vectors sit beside the tenant and permission tables. One SQL query filters by tenant and joins the ACLs, always consistent.
5. **Which store?**: They write down the exit rule: revisit a dedicated store past 50 million vectors, or when p95 retrieval passes 150 ms.

**Result.** p95 retrieval is 45 ms at 8 million vectors with no new system on call. Retrieval sits behind one interface, so the store can be swapped later.

> Say it in the interview: pgvector under roughly 10-50M vectors if we already run Postgres; a dedicated vector DB for very large scale or advanced features.

## Hybrid search

Run two searches over the same question: BM25 for exact words and codes, dense vectors for meaning. Fuse the two ranked lists with Reciprocal Rank Fusion.

```mermaid
flowchart LR
  n_question["Question"]
  n_bm25["BM25 search<br/>keywords, IDs, codes"]
  n_dense["Dense vector search<br/>meaning"]
  n_rrf["RRF fusion<br/>merge two rankings"]
  n_top[("Top candidates<br/>20-100 chunks")]
  n_question --> n_bm25
  n_question --> n_dense
  n_bm25 -->|"rank list"| n_rrf
  n_dense -->|"rank list"| n_rrf
  n_rrf --> n_top
```

**Scenario: The part number nobody could find.** A spare-parts support bot for a truck maker answers 4,000 questions a day. Mechanics type part codes such as "KX-4471-B".

1. **Question**: A mechanic asks: "torque spec for KX-4471-B".
2. **Dense vector search** *(what goes wrong)*: Vector search returns pages about torque in general. The code is a rare token, so the embedding blurs it.
3. **BM25 search** *(the design answers)*: BM25 matches the exact string "KX-4471-B" and ranks the right service bulletin first.
4. **RRF fusion, Top candidates**: RRF merges both lists by rank. The bulletin is now among the top candidates, next to the general pages, ready for the reranker.

**Result.** Answers that cite the right bulletin went from 61% to 93% on the 200-question golden set, for about 30 ms more per query.

> Say it in the interview: Hybrid search plus a reranker is my default before anything fancier.

## Reranking stage

First-stage retrieval is fast but rough. A reranker, usually a cross-encoder that reads the question and a chunk together, re-scores the top 20-100 candidates so that only the best 3-8 reach the LLM.

```mermaid
flowchart LR
  n_question["Question"]
  n_retriever["Hybrid retriever<br/>fast, rough ranking"]
  n_candidates[("Candidates<br/>top 20-100")]
  n_reranker["Cross-encoder reranker<br/>reads question + chunk"]
  n_kept[("Kept context<br/>top 3-8")]
  n_llm["LLM"]
  n_question --> n_retriever
  n_retriever --> n_candidates
  n_candidates -->|"each chunk"| n_reranker
  n_question -->|"question text"| n_reranker
  n_reranker -->|"re-scored"| n_kept
  n_kept -->|"context"| n_llm
```

**Scenario: The right paragraph was at rank 17.** A government benefits helpline assistant searches 400,000 guidance pages. The LLM is given the top 5 chunks.

1. **Question, Hybrid retriever**: A caller asks: "Can I claim housing support while studying part-time?" The retriever returns 50 candidates in 40 ms.
2. **Candidates** *(what goes wrong)*: The paragraph with the part-time study rule sits at rank 17, below general pages on housing and on students. The top 5 miss it.
3. **Cross-encoder reranker** *(the design answers)*: The cross-encoder reads the question against each of the 50 chunks and moves the part-time rule to rank 1. It takes 120 ms.
4. **Kept context, LLM**: Only the best 5 chunks reach the LLM, so the prompt stays short and the answer cites the right rule.

**Result.** The right chunk is in the top 5 for 90% of 300 test questions, up from 64%, for 120 ms more per query.

> Say it in the interview: Retrieve 20-100, rerank, keep 3-8: usually the cheapest big quality gain, at a cost of 50-200 ms.

## Query transformation

A model rewrites the user's question before retrieval, because raw questions are short, vague or depend on earlier turns. Variants: several phrasings (multi-query), embedding a hypothetical answer (HyDE), and splitting multi-hop questions into sub-questions.

```mermaid
flowchart LR
  n_user["Customer<br/>short follow-up question"]
  n_history[("Chat history")]
  n_rewriter["Query rewriter<br/>small, fast LLM"]
  n_queries[("Search queries<br/>standalone, one or several")]
  n_retriever["Retriever<br/>runs each query"]
  n_merged[("Merged results<br/>deduplicated")]
  n_llm["LLM<br/>answers the original question"]
  n_user -->|"raw question"| n_rewriter
  n_history -->|"earlier turns"| n_rewriter
  n_rewriter -->|"rewrites"| n_queries
  n_queries -->|"in parallel"| n_retriever
  n_retriever -->|"result lists"| n_merged
  n_merged -->|"context"| n_llm
```

**Scenario: "Does it work with the older one?".** An electronics retailer's support chat handles 25,000 conversations a day, and about 40% of messages are follow-ups that lean on earlier turns.

1. **Customer, Chat history**: A customer who asked about the X200 mesh router three messages ago now types: "does it work with the older one?"
2. **Search queries, Retriever, Merged results** *(what goes wrong)*: Searched as typed, the query names no product. The retriever returns generic compatibility pages.
3. **Query rewriter, Search queries** *(the design answers)*: The rewriter reads the history and emits a standalone query: "Is the X200 mesh router compatible with the X100 extender?"
4. **Search queries, Retriever, Merged results**: Next the customer asks which of two routers is cheaper to run. The rewriter splits that into one query per router, and the results are merged.
5. **LLM**: The LLM answers the customer's own wording from the merged context.

**Result.** Follow-ups answered from the right page rise from 55% to 87% on 250 test conversations. The rewrite adds one small-model call, about 150 ms.

> Say it in the interview: Transform the query when questions are vague, conversational or multi-hop; each rewrite costs an extra model call.

## Access control at retrieval

Each chunk carries its document's permissions as metadata. The retriever filters on them before anything reaches the model, so the model never sees what the user may not.

```mermaid
flowchart LR
  n_user["Employee<br/>groups: sales, emea"]
  n_filter["ACL pre-filter<br/>user groups vs chunk ACL"]
  n_index[("Hybrid index<br/>chunks + ACL metadata")]
  n_rerank["Reranker"]
  n_model["LLM<br/>answers with citations"]
  n_hr[("HR documents<br/>ACL: hr only")]
  n_user -->|"question"| n_filter
  n_filter -->|"allowed only"| n_index
  n_index --> n_rerank
  n_rerank --> n_model
  n_hr -.-x|"blocked: denied"| n_filter
```

**Scenario: The salary sheet that stayed hidden.** A 20,000-person company puts SharePoint and Confluence behind one assistant. A sales rep asks about pay bands.

1. **Employee**: The rep asks: "What is the pay band for a senior engineer?"
2. **HR documents** *(what goes wrong)*: The best-matching chunk is in an HR-only spreadsheet. A prompt rule saying "do not reveal HR data" would be one jailbreak away from leaking it.
3. **ACL pre-filter, Hybrid index** *(the design answers)*: The pre-filter drops every chunk whose ACL the rep's groups do not match, before ranking.
4. **Reranker, LLM**: Only the public careers page reaches the model, which answers from it and cites it.

**Result.** A test suite of 150 cross-permission queries returns zero forbidden chunks, and it runs on every release.

> Say it in the interview: Permissions are enforced at retrieval and in the tool layer, never by the prompt.

## Index freshness and deletes

Source documents change and get deleted, and the index must follow or the assistant answers from stale text. Change-data-capture (CDC) streams every change, and stable document IDs let you replace or remove exactly that document's chunks.

```mermaid
flowchart LR
  n_source[("Source system<br/>docs created, edited, deleted")]
  n_cdc["CDC stream<br/>one event per change"]
  n_worker["Ingestion worker<br/>re-embeds changed docs only"]
  n_map[("Doc-to-chunk map<br/>stable doc IDs")]
  n_index[("Index<br/>upserts and tombstones")]
  n_retriever["Retriever<br/>skips tombstoned chunks"]
  n_reconcile["Nightly reconciliation<br/>source vs index diff"]
  n_source -->|"create/update/delete"| n_cdc
  n_cdc -->|"events"| n_worker
  n_worker -->|"doc ID lookup"| n_map
  n_worker -->|"upsert / tombstone"| n_index
  n_index -->|"live chunks"| n_retriever
  n_source -.->|"ID list"| n_reconcile
  n_reconcile -.->|"repair drift"| n_index
```

**Scenario: The fee that changed on Tuesday.** An airline's agent-assist tool indexes 70,000 policy pages, and about 300 change each day. The whole index was rebuilt every Sunday.

1. **Index, Retriever** *(what goes wrong)*: On Tuesday the baggage fee page is edited and an old waiver page deleted. Until Sunday, agents are still quoted the old fee and the dead waiver.
2. **Source system, CDC stream** *(the design answers)*: Change-data-capture now emits an event for every create, update and delete within seconds.
3. **Ingestion worker, Doc-to-chunk map, Index** *(the design answers)*: The worker uses the page's stable ID to find its 12 chunks, re-embeds only those and upserts them in place.
4. **Index, Retriever** *(the design answers)*: The delete event writes a tombstone: the waiver's chunks vanish from retrieval at once and are purged at the next index clean-up.
5. **Nightly reconciliation**: A nightly job compares the source's list of IDs with the index and repairs anything a missed event left behind.

**Result.** Worst-case staleness drops from 7 days to under 5 minutes, and embedding work falls from 70,000 pages a week to about 300 a day.

> Say it in the interview: Stable doc IDs, CDC upserts, tombstones for deletes and periodic reconciliation; fresher answers cost pipeline complexity.

## GraphRAG and knowledge graphs

GraphRAG uses an LLM to extract entities and relations from the corpus into a knowledge graph, then summarises clusters of it. That answers multi-hop and whole-corpus questions that plain chunk retrieval handles poorly, but the graph is costly to build and maintain.

```mermaid
flowchart LR
  n_corpus[("Corpus")]
  n_extract["LLM extraction<br/>entities and relations"]
  n_graph[("Knowledge graph<br/>edges keep their sources")]
  n_summaries[("Community summaries<br/>themes per cluster")]
  n_analyst["Analyst"]
  n_router{"Question type?<br/>lookup, multi-hop, global"}
  n_vector[("Vector index<br/>simple lookups")]
  n_llm["LLM<br/>answers with sources"]
  n_corpus --> n_extract
  n_corpus -->|"chunks"| n_vector
  n_extract -->|"triples"| n_graph
  n_graph -->|"cluster, summarise"| n_summaries
  n_analyst -->|"question"| n_router
  n_router -->|"lookup"| n_vector
  n_router -->|"multi-hop"| n_graph
  n_router -->|"global"| n_summaries
  n_vector --> n_llm
  n_graph -->|"linked facts"| n_llm
  n_summaries -->|"themes"| n_llm
```

**Scenario: What keeps causing signal failures?.** A rail operator's safety team holds 80,000 incident reports. Analysts ask what connects incidents, not only what one report says.

1. **Analyst, Question type?**: An analyst asks: "What are the recurring causes of signal failures across the network?" That is a whole-corpus question.
2. **Vector index, LLM** *(what goes wrong)*: Vector RAG returns the 8 chunks most similar to "signal failure" and summarises eight reports. It cannot see a pattern spread over thousands.
3. **Corpus, LLM extraction, Knowledge graph** *(the design answers)*: Offline, an LLM reads every report and extracts components, suppliers, depots and causes as linked entities, each edge citing its report.
4. **Community summaries, LLM** *(the design answers)*: Clusters of the graph are summarised in advance. The answer is built from them: one relay model appears in 212 failures across 9 depots.
5. **Question type?, Vector index**: The graph is costly to build and to keep current, so the router still sends plain lookups, such as one depot's March incidents, to the vector index.

**Result.** Analysts rate 78% of cross-report answers useful, up from 22%. The graph build took 3 days of LLM calls against 1 hour for the vector index.

> Say it in the interview: GraphRAG for relationship-heavy or corpus-wide questions; not worth its indexing cost for simple FAQ lookup.
