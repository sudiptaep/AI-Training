# Module 10 — Data architecture for AI: visual topics

8 topics. Each has a short explanation, a design diagram you can paste anywhere Mermaid is drawn, and a scenario that walks the diagram step by step. The scenarios are illustrations written for study, not real cases.

## Lakehouse and medallion layers

A lakehouse keeps structured tables and unstructured files in one governed store, with the tables in an open table format (Delta, Iceberg) that many engines can read. For AI, the RAG corpus and the BI tables then share one catalogue, one permission model and one lineage.

```mermaid
flowchart LR
  n_sources["Source systems<br/>40 systems, files + tables"]
  n_silo[("Team's own bucket<br/>no ACLs, goes stale")]
  n_bronze[("Bronze<br/>raw copies, never edited")]
  n_silver[("Silver<br/>parsed, deduped, tagged")]
  n_gold[("Gold<br/>AI-ready chunks, metrics")]
  n_catalog["Catalogue<br/>permissions, lineage"]
  n_bi["SQL and BI"]
  n_index[("Vector index<br/>built from gold")]
  n_sources -->|"land raw"| n_bronze
  n_sources -.-x|"blocked: side copy"| n_silo
  n_bronze -->|"clean"| n_silver
  n_silver -->|"curate"| n_gold
  n_gold -->|"SQL"| n_bi
  n_gold -->|"embed"| n_index
  n_catalog -.-> n_bronze
  n_catalog -.->|"governs"| n_silver
  n_catalog -.-> n_gold
```

**Scenario: A parser bug fixed without a re-crawl.** An airline's engineering assistant answers from 3 million maintenance-manual pages and the parts tables, collected from 40 systems.

1. **Source systems, Team's own bucket** *(what goes wrong)*: The RAG team first copied PDFs into its own bucket. Permissions did not come along, and revised manuals arrived weeks late.
2. **Source systems, Bronze** *(the design answers)*: Now everything lands once, raw, in bronze: PDFs as files, parts data as Iceberg tables. Nothing there is ever edited.
3. **Silver, Gold**: Silver holds parsed, deduplicated pages. Gold holds what consumers use: chunks with metadata for RAG, clean parts tables for BI.
4. **Catalogue, Gold**: One catalogue applies the same access rules to files and tables, and records which gold chunk came from which raw file.
5. **Bronze, Silver** *(the design answers)*: A parser bug had garbled the tables on 200,000 pages. Because bronze kept the originals, those pages are re-parsed and re-embedded in 9 hours, with no re-crawl.
6. **Gold, Vector index, SQL and BI**: The vector index and the BI dashboards both pick up the corrected data from the same gold layer.

**Result.** One governed copy with one permission model, and a reprocess in 9 hours instead of a 2-week re-collection. The price: about 40% more storage for the extra layers.

> Say it in the interview: One governed store with bronze, silver and gold layers: clean and reprocessable, paid for in storage and pipelines.

## Batch vs streaming ingestion

Batch jobs reload data on a schedule; streaming moves each change as it happens through a log such as Kafka. Change data capture (CDC) reads the database's own change log, so an index can follow inserts, updates and deletes within seconds.

```mermaid
flowchart LR
  n_db[("Product database<br/>prices, stock, recalls")]
  n_batch["Batch job<br/>nightly: up to 24 h stale"]
  n_cdc["CDC connector<br/>Debezium reads the DB log"]
  n_topic[("Kafka topic<br/>replayable change events")]
  n_indexer["Indexer<br/>embed, upsert, delete"]
  n_index[("Search index<br/>under 2 min behind")]
  n_shopper["Shopper"]
  n_assistant["Shopping assistant<br/>RAG over the index"]
  n_db -->|"change log"| n_cdc
  n_cdc -->|"events"| n_topic
  n_topic --> n_indexer
  n_indexer -->|"upsert, delete"| n_index
  n_db -->|"full export"| n_batch
  n_batch -->|"reconcile"| n_index
  n_shopper -->|"question"| n_assistant
  n_assistant -->|"retrieves"| n_index
```

**Scenario: The recalled product still on offer.** An online grocer's assistant answers 50,000 questions a day about 80,000 products whose prices and stock change all day.

1. **Product database, Batch job, Search index** *(what goes wrong)*: The index was rebuilt by a nightly batch. At 10:00 a product is recalled and removed from the database; the index keeps it until 02:00.
2. **Shopper, Shopping assistant, Search index** *(what goes wrong)*: At 15:00 a shopper asks for a snack idea and the assistant recommends the recalled item at yesterday's price.
3. **Product database, CDC connector, Kafka topic** *(the design answers)*: A CDC connector now reads the database's change log and publishes every insert, update and delete to a Kafka topic within seconds.
4. **Indexer, Search index** *(the design answers)*: The indexer re-embeds only the changed rows, upserts by product ID and removes deleted ones. Writes are idempotent, so a replayed event is harmless.
5. **Batch job, Search index**: The batch job stays, now as a weekly reconciliation that catches anything the stream missed.

**Result.** Index lag drops from up to 24 hours to under 2 minutes at p95. Embedding spend falls too: about 3% of rows change per day, not 100% reloaded.

> Say it in the interview: Batch is the simple default; use CDC-driven refresh when sources change often and accept the pipeline complexity.

## Unstructured data pipeline

Before indexing, every document is parsed (with OCR for scans), deduplicated, given metadata, classified and tagged for PII. Skip these steps and RAG answers come out wrong, repeated or leaking personal data.

```mermaid
flowchart TD
  n_raw[("Raw files<br/>PDFs, emails, spreadsheets")]
  n_parse["Parse by type<br/>OCR for scans"]
  n_errors[("Error queue<br/>retry, then a person")]
  n_dedupe["Dedupe<br/>content hash"]
  n_meta["Metadata + classify<br/>project, date, doc type"]
  n_pii["PII tagging<br/>before indexing"]
  n_index[("Chunk, embed, index<br/>chunks keep source file ID")]
  n_raw --> n_parse
  n_parse -.->|"failed files"| n_errors
  n_parse -->|"text + layout"| n_dedupe
  n_dedupe -->|"unique docs"| n_meta
  n_meta --> n_pii
  n_pii -->|"tagged docs"| n_index
```

**Scenario: Ten years of project files, one clean index.** A construction group loads 10 years of project records for a RAG assistant: 4 million PDFs, emails and spreadsheets, a third of them scans.

1. **Raw files, Parse by type**: Each file goes to the parser for its type. Scanned letters and drawings pass through OCR first.
2. **Parse by type** *(what goes wrong)*: The first run crashed on a password-locked PDF at file 310,000 and had to start again from zero.
3. **Error queue** *(the design answers)*: Now a failed file goes to the error queue and the job carries on. Jobs are idempotent, so a rerun never indexes a file twice. 60,000 files end up there.
4. **Dedupe**: The same contract was emailed 30 times. Content hashing drops 38% of documents as duplicates, so answers stop citing five copies.
5. **Metadata + classify, PII tagging**: Each document gets project, date and type. The PII tagger marks 210,000 payroll sheets and ID scans so they are restricted before indexing.
6. **Chunk, embed, index**: Only clean, unique, tagged documents are chunked and embedded, and every chunk keeps its source file ID for lineage.

**Result.** 2.4 million unique documents are indexed in 6 days, 1.5% wait in the error queue for a person, and duplicate citations fall from 22% to under 1%.

> Say it in the interview: Parse, dedupe, classify and tag PII before indexing, in idempotent jobs with an error queue and lineage.

## Feature store consistency

A feature is a model input computed from raw data, such as "payments in the last 24 hours". A feature store defines each one once and serves it two ways: offline history for training, and an online store for low-latency live scoring.

```mermaid
flowchart LR
  n_events[("Payment events")]
  n_defs["Feature definitions<br/>one definition, in code"]
  n_offline[("Offline store<br/>history, point-in-time")]
  n_online[("Online store<br/>latest values, ~5 ms")]
  n_app["Payment service<br/>asks for a fraud score"]
  n_model["Fraud model<br/>classical ML"]
  n_skew["Skew monitor<br/>online vs offline values"]
  n_events --> n_defs
  n_defs -->|"backfill"| n_offline
  n_defs -->|"materialise"| n_online
  n_offline -->|"training set"| n_model
  n_online -->|"live features"| n_model
  n_app -->|"score request"| n_model
  n_events -.-x|"blocked: own feature code"| n_app
  n_offline -.-> n_skew
  n_online -.->|"compare"| n_skew
```

**Scenario: Same feature name, two different numbers.** A digital wallet scores 1,500 payments a second for fraud. The model was trained in the warehouse and served from the payment service.

1. **Offline store, Fraud model**: Data scientists compute "payments in the last 24 hours" in warehouse SQL and train a model that catches 91% of fraud in offline tests.
2. **Payment events, Payment service, Fraud model** *(what goes wrong)*: In production the payment service recomputes that feature in its own code, counting since midnight instead. Live recall drops to 74%.
3. **Feature definitions** *(the design answers)*: The feature is now defined once in the feature store, and that one definition fills both stores.
4. **Offline store, Fraud model**: Training reads point-in-time values: the feature as it stood at each past payment, so no future data leaks into the training set.
5. **Online store, Payment service, Fraud model**: At scoring time the latest value is fetched by wallet ID from the online store in about 5 ms. The payment service computes nothing itself.
6. **Skew monitor**: A monitor compares online and offline values every day and alerts if more than 1% of them differ.

**Result.** Live recall returns to 90% at the same false-positive rate, and the next 12 features ship with no serving-side code.

> Say it in the interview: One feature definition feeds both training and serving, so the model sees in production what it learned from.

## Semantic layer for text-to-SQL

A semantic layer holds governed business definitions, such as what "net revenue" means and how tables join; a data catalogue describes the tables and their owners. Text-to-SQL is reliable only when the model uses these instead of guessing.

```mermaid
flowchart LR
  n_manager["Business user"]
  n_semantic[("Semantic layer<br/>metrics, joins, synonyms")]
  n_evals["Eval question set<br/>120 known answers"]
  n_llm["Text-to-SQL model"]
  n_rawtables[("Raw tables<br/>400 tables, cryptic names")]
  n_validator["Query validator<br/>read-only, row limit"]
  n_warehouse[("Warehouse")]
  n_answer["Answer + SQL shown"]
  n_manager -->|"question"| n_llm
  n_semantic -->|"definitions"| n_llm
  n_evals -.->|"regression test"| n_llm
  n_llm -.-x|"blocked: guessed joins"| n_rawtables
  n_llm -->|"SQL"| n_validator
  n_validator -->|"safe query"| n_warehouse
  n_warehouse -->|"rows"| n_answer
```

**Scenario: Net revenue that was 9% too high.** A pharmacy chain with 600 stores lets 300 managers question a 400-table warehouse in plain English.

1. **Business user, Text-to-SQL model**: A regional manager asks: "What was net revenue in the north last quarter?"
2. **Text-to-SQL model, Raw tables** *(what goes wrong)*: Given only raw schemas, the model sums order totals, refunds and tax included. The figure is 9% too high and looks entirely plausible.
3. **Semantic layer, Text-to-SQL model** *(the design answers)*: Schema retrieval now hands the model the governed metric net_revenue and the region mapping, so it queries the metric, not the raw tables.
4. **Query validator, Warehouse**: The validator parses the SQL, rejects anything but SELECT, adds a row limit and runs it under a read-only role.
5. **Answer + SQL shown**: The manager sees the number, the metric's definition and the SQL, so finance can check how it was computed.
6. **Eval question set, Text-to-SQL model**: A set of 120 questions with known answers runs whenever a prompt or a metric definition changes.

**Result.** Correct answers on the eval set rise from 58% to 93%. What still fails are questions about metrics nobody has defined yet.

> Say it in the interview: Text-to-SQL over a semantic layer gives correct numbers, but the semantic layer must exist first.

## Data contracts

A data contract is a tested promise from the team producing a dataset to the teams consuming it: its schema, its freshness and its quality level. AI pipelines fail silently when upstream data changes; a contract makes the break loud.

```mermaid
flowchart LR
  n_producer["Producer team<br/>owns the listings feed"]
  n_ci["Contract check in CI<br/>schema, breaking changes"]
  n_product[("Listings table<br/>the data product")]
  n_runtime["Freshness + quality<br/><1 h old, <1% nulls"]
  n_alert["Alert to owner<br/>bad batch is held"]
  n_indexer["RAG indexer<br/>AI consumer: embeds text"]
  n_producer -->|"schema change"| n_ci
  n_ci -->|"compatible"| n_product
  n_producer -.-x|"blocked: unchecked change"| n_product
  n_product -->|"hourly batch"| n_runtime
  n_product -.-x|"blocked: unchecked batch"| n_indexer
  n_runtime -->|"meets SLA"| n_indexer
  n_runtime -.->|"breach"| n_alert
```

**Scenario: The renamed column nobody announced.** A hotel-booking site's assistant answers from 1.2 million listings, refreshed every hour by another team's feed.

1. **Producer team, Listings table** *(what goes wrong)*: The listings team renames the column "description" to "desc_text" in a routine refactor. Their own tests pass.
2. **Listings table, RAG indexer** *(what goes wrong)*: The indexer reads the old column, gets nulls and embeds 1.2 million empty descriptions. No error is raised; answers turn vague for 3 days.
3. **Producer team, Contract check in CI** *(the design answers)*: With a contract the rename is a breaking change: the producer's CI fails and names the consumer. They add the new column and keep the old one for 30 days.
4. **Listings table, Freshness + quality, Alert to owner** *(the design answers)*: Each hourly batch is also checked: under 1 hour old, under 1% null descriptions. A bad batch is held and the owning team is paged.
5. **RAG indexer**: Only batches that meet the contract are embedded, so the index keeps its last good data in the meantime.

**Result.** The next three schema changes are caught in CI before release, and bad data is detected in under 10 minutes instead of 3 days.

> Say it in the interview: A contract on schema, freshness and quality turns a silent upstream change into a failed check, not a wrong answer.

## Lineage and provenance

Lineage records the chain from a source document to its chunks, vectors, cached answers and logs. You need it to show which source produced an answer (audit) and to remove every derived copy when something must be deleted.

```mermaid
flowchart LR
  n_customer["Former customer<br/>deletion request"]
  n_lineage[("Lineage map<br/>person > docs > chunks")]
  n_deleter["Deletion job<br/>delete, then verify"]
  n_doc[("Source document<br/>stable doc ID")]
  n_chunks[("Chunks + vectors<br/>each carries the doc ID")]
  n_derived[("Caches + logs<br/>answers record chunk IDs")]
  n_verify["Verification search<br/>must find nothing"]
  n_customer -->|"letters, call notes"| n_doc
  n_doc -->|"chunk, embed"| n_chunks
  n_chunks -->|"answers cite"| n_derived
  n_customer -->|"delete my data"| n_deleter
  n_lineage -->|"every derived ID"| n_deleter
  n_deleter -.-> n_doc
  n_deleter -.->|"delete"| n_chunks
  n_deleter -.-> n_derived
  n_deleter -->|"then check"| n_verify
```

**Scenario: Deleted from the store, alive in the index.** A regional bank's assistant indexes 8 million customer letters and call notes. A former customer asks for all their data to be deleted.

1. **Former customer**: The request arrives. The bank's own policy gives it 30 days to delete the data and to prove it.
2. **Source document, Chunks + vectors** *(what goes wrong)*: First attempt: the team deletes the customer's 14 documents from the document store. The 96 chunks and vectors cut from them stay in the index.
3. **Chunks + vectors, Caches + logs** *(what goes wrong)*: A week later the assistant quotes the customer's old address to a branch employee. Cached answers and logs hold the text too.
4. **Lineage map, Deletion job** *(the design answers)*: Every chunk, cache entry and log line carries its source doc ID. The lineage map resolves the person to 14 documents, 96 chunks, 5 cached answers and 31 log lines.
5. **Source document, Chunks + vectors, Caches + logs** *(the design answers)*: The job deletes each of them and records what was removed and when.
6. **Verification search**: A verification search for the customer's name and account number comes back empty in all four stores.

**Result.** The request closes in 2 days with proof of deletion. The same map answers the auditor's question: which document produced this answer?

> Say it in the interview: Every answer traces to a source, and every source to its chunks, vectors, caches and logs; without that you cannot delete.

## Embedding model migration

Vectors from two embedding models cannot be compared, so changing the model means re-embedding every chunk. Version every vector, build the new index beside the old one, and switch traffic only when retrieval metrics hold up.

```mermaid
flowchart LR
  n_query["Search query"]
  n_alias["Index alias<br/>switches index + query model"]
  n_chunks[("Chunk store<br/>50M chunks")]
  n_backfill["Backfill job<br/>batches, resumable"]
  n_embed["New embedding model<br/>vectors tagged v2"]
  n_v1[("Index v1<br/>old model, live")]
  n_v2[("Index v2<br/>new model, backfilling")]
  n_evals["Retrieval eval<br/>recall@10 on golden set"]
  n_query --> n_alias
  n_alias -->|"until cut-over"| n_v1
  n_alias -->|"after eval passes"| n_v2
  n_chunks --> n_backfill
  n_backfill -->|"batches"| n_embed
  n_embed -->|"new vectors"| n_v2
  n_embed -.-x|"blocked: never mix"| n_v1
  n_v2 -.->|"compare with v1"| n_evals
  n_evals -.->|"go / no-go"| n_alias
```

**Scenario: Swapping the embedding model under 50M chunks.** A scientific publisher's search holds 50 million chunks of about 500 tokens each. A newer embedding model handles formulas better.

1. **Search query, Index alias, Index v1**: Today each query is embedded with the old model and served from index v1, reached through an alias.
2. **New embedding model, Index v1** *(what goes wrong)*: In staging someone switches only the query embedder. New-model queries against old-model vectors: recall@10 falls from 82% to near zero.
3. **Chunk store, Backfill job, New embedding model** *(the design answers)*: A resumable backfill re-embeds all 50M chunks in batches: 25 billion tokens, about $1,250 at $0.10 per million less a 50% batch discount, in 4 days.
4. **Index v2, Retrieval eval**: Index v2 fills beside v1, and new documents are written to both. On a 400-query golden set recall@10 is 82% on v1 and 88% on v2.
5. **Index alias, Index v2**: The alias moves 10% of traffic to v2 with the new query embedder, then 100%. v1 stays two weeks as the rollback, then is retired.

**Result.** Zero downtime and recall@10 up 6 points, for about $1,250 of embedding and three weeks of double storage.

> Say it in the interview: Dual-index (blue/green) re-embedding: zero-downtime migration, at the cost of double storage for a while.
