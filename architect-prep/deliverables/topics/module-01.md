# Module 1 — ML and deep learning foundations: visual topics

8 topics. Each has a short explanation, a design diagram you can paste anywhere Mermaid is drawn, and a scenario that walks the diagram step by step. The scenarios are illustrations written for study, not real cases.

## Four learning paradigms

Supervised learning uses labels, unsupervised finds structure without them, self-supervised takes its labels from the data itself, and reinforcement learning follows a reward. One GenAI stack uses all four, each at a different stage.

```mermaid
flowchart TD
  n_corpus[("Raw text<br/>no labels")]
  n_pretrain["Pre-training<br/>self-supervised: next token"]
  n_sft["Fine-tuning<br/>supervised: labelled pairs"]
  n_rlhf["RLHF<br/>reinforcement: reward signal"]
  n_raters["Human raters"]
  n_llm["Chat model"]
  n_logs[("Chat logs<br/>unlabelled")]
  n_cluster["Clustering<br/>unsupervised: find themes"]
  n_corpus --> n_pretrain
  n_pretrain -->|"base model"| n_sft
  n_sft --> n_rlhf
  n_raters -.->|"preferences"| n_rlhf
  n_rlhf --> n_llm
  n_llm -->|"live chats"| n_logs
  n_logs --> n_cluster
  n_cluster -.->|"new labelled data"| n_sft
```

**Scenario: Why 9% of chats ended in a handoff.** A travel booking site runs an open-weight chat model for 30,000 chats a month. 9% end in a handoff to a human agent, and nobody knows why.

1. **Raw text, Pre-training**: The model first learned language from raw text by predicting the next token: self-supervised, because the text is its own label.
2. **Fine-tuning, Human raters, RLHF**: Labelled instruction-answer pairs (supervised) and a reward learned from rater preferences (RL) then made it a helpful assistant.
3. **Chat model, Chat logs** *(what goes wrong)*: The 2,700 failed chats a month carry no labels, so there is nothing to train a supervised model on yet.
4. **Clustering** *(the design answers)*: Clustering the failed chats' embeddings needs no labels. One cluster holds 40%: refunds where the bot never asks for the booking reference.
5. **Fine-tuning**: Staff write 800 corrected refund dialogues from that cluster and the model is fine-tuned on them: supervised learning again.

**Result.** Handoffs fell from 9% to 6% in a month. Each step used the learning type that matched the signal on hand: raw text, labels, preferences or none.

> Say it in the interview: Pre-training is self-supervised, fine-tuning is supervised, RLHF is RL: the signal you have picks the method.

## Bias-variance trade-off

A model that is too simple misses the pattern (high bias); one that is too flexible memorises noise in its training data (high variance, or overfitting). Regularisation (L1/L2 penalties, dropout, early stopping) holds the flexible model back.

```mermaid
flowchart LR
  n_train[("Training set")]
  n_trainer["Training loop<br/>L2 penalty + dropout"]
  n_model["Model checkpoint<br/>saved every epoch"]
  n_val[("Validation set<br/>never trained on")]
  n_monitor["Loss curves<br/>train vs validation gap"]
  n_stop["Early stopping<br/>halt, keep the best checkpoint"]
  n_train --> n_trainer
  n_trainer -->|"each epoch"| n_model
  n_model -->|"scored"| n_monitor
  n_val -->|"held out"| n_monitor
  n_monitor -.->|"gap widens"| n_stop
  n_stop -.->|"halt"| n_trainer
```

**Scenario: 99% in training, 82% on new photos.** An agritech firm trains a crop-disease classifier on 6,000 labelled leaf photos, holding out 1,000 more for validation.

1. **Training set, Training loop**: The network trains for 60 epochs and its training loss keeps falling toward zero.
2. **Model checkpoint, Loss curves** *(what goes wrong)*: Training accuracy reaches 99% but validation accuracy sticks at 82%: the model has memorised the 6,000 photos.
3. **Validation set, Loss curves**: The curves show when it happened: validation loss bottomed out at epoch 14, then climbed while training loss kept dropping.
4. **Training loop** *(the design answers)*: Dropout of 0.3 and an L2 penalty on the weights make it harder for the network to memorise single photos.
5. **Loss curves, Early stopping, Training loop** *(the design answers)*: Early stopping halts training once validation loss has not improved for 5 epochs and keeps the best checkpoint.

**Result.** Training accuracy fell to 94% and validation rose from 82% to 90%: a little more bias bought much less variance. The gap closed from 17 points to 4; that gap is the number to ask for.

> Say it in the interview: High error on training and validation alike is bias; a wide gap between them is variance: regularise, stop early or add data.

## Data splits and leakage

Train fits the model, validation tunes it and test scores it once at the end; cross-validation rotates the folds when data is scarce. Leakage is future or target information slipping into training, so offline scores beat what production will see.

```mermaid
flowchart LR
  n_raw[("Sales history<br/>24 months")]
  n_split["Temporal split<br/>cut by date, not at random"]
  n_train[("Train<br/>months 1-18: fit")]
  n_val[("Validation<br/>months 19-21: tune")]
  n_test[("Test<br/>months 22-24: score once")]
  n_future[("Future data<br/>later days, target proxies")]
  n_model["Forecast model"]
  n_report["Reported error<br/>should match production"]
  n_raw --> n_split
  n_split --> n_train
  n_split --> n_val
  n_split --> n_test
  n_train -->|"fit"| n_model
  n_val -.->|"tune"| n_model
  n_test -.->|"score once"| n_model
  n_model --> n_report
  n_future -.-x|"blocked: kept out"| n_train
```

**Scenario: The forecast that had seen the future.** An online grocer forecasts daily demand for 3,000 products from 24 months of sales. The first model reports a 6% error offline.

1. **Sales history, Temporal split**: The first split is a random 80/20 over all days, the default in most tutorials.
2. **Future data, Train, Test** *(what goes wrong)*: Training days now sit on both sides of every test day, and a rolling-average feature includes the day being predicted.
3. **Forecast model, Reported error** *(what goes wrong)*: Offline error is 6%, but the first month in production comes in at 19%: the model was graded on days it had half-seen.
4. **Temporal split, Train, Validation** *(the design answers)*: The split is redone by date: fit on months 1-18, tune on 19-21, and build rolling features from past days only.
5. **Test, Forecast model, Reported error**: Months 22-24 are scored once, at the end. The error is 14%: worse on paper, but honest.

**Result.** Offline error of 14% against 15% live: the offline score now predicts production. The earlier 6% was leakage, not skill.

> Say it in the interview: Split time-series by time, never at random; a score that looks too good is leakage until proven otherwise.

## Choosing an evaluation metric

Precision: how many flagged cases are real. Recall: how many real cases you catch. F1 balances the two. With rare positives, accuracy and ROC-AUC flatter the model, so use PR-AUC. For numbers use MAE or RMSE, and check calibration when a score is read as a probability.

```mermaid
flowchart LR
  n_items[("Inspected boards<br/>2% defective")]
  n_model["Defect model<br/>score 0 to 1, calibrated"]
  n_eval["PR curve, PR-AUC<br/>judge here, not on accuracy"]
  n_thr{"Threshold<br/>set by error costs"}
  n_review["Re-inspection<br/>precision = real / flagged"]
  n_pass["Shipped<br/>missed defects lower recall"]
  n_items --> n_model
  n_model -->|"score"| n_thr
  n_model -.->|"scores vs labels"| n_eval
  n_eval -.->|"pick point"| n_thr
  n_thr -->|"above: flag"| n_review
  n_thr -->|"below: pass"| n_pass
```

**Scenario: 98% accurate and useless.** An electronics plant inspects 50,000 circuit boards a month; about 1,000 (2%) are defective. The new defect model reports 98% accuracy.

1. **Inspected boards, Defect model**: The model scores every board, and on paper it is right 98 times in 100.
2. **Threshold, Shipped** *(what goes wrong)*: At the default threshold it passes almost everything and catches only 50 of the 1,000 defects. Recall is 5%; accuracy is high because 49,000 boards are fine.
3. **PR curve, PR-AUC** *(the design answers)*: The team switches to a confusion matrix and PR-AUC. Precision and recall never count the easy good boards, so the 950 misses stand out.
4. **PR curve, PR-AUC, Threshold** *(the design answers)*: A shipped defect costs about 20 re-inspections, so they lower the threshold along the PR curve until the re-inspection bench is nearly full.
5. **Re-inspection, Shipped**: The model now flags 2,400 boards a month and inspectors confirm 800 as defective: 80% recall at 33% precision.

**Result.** Recall rose from 5% to 80% inside the bench's 2,500-board capacity, while accuracy fell to 96.4%. Accuracy was the wrong metric.

> Say it in the interview: Use PR-AUC for imbalanced data, then set the threshold from the cost of a miss versus a false alarm.

## Backpropagation and gradient descent

A network learns by repeating one loop: predict on a batch, measure the loss, backpropagate a gradient to every weight, and let an optimiser such as Adam nudge the weights. Learning rate and batch size decide whether that loop converges.

```mermaid
flowchart TD
  n_batch[("Mini-batch<br/>e.g. 32 examples")]
  n_net["Forward pass<br/>embeddings, then layers"]
  n_loss["Loss<br/>prediction vs label"]
  n_backprop["Backpropagation<br/>gradient for every weight"]
  n_sched["Learning-rate schedule<br/>warm up, then decay"]
  n_opt["Adam optimiser<br/>per-weight adaptive step"]
  n_weights[("Updated weights<br/>used by the next batch")]
  n_batch --> n_net
  n_net -->|"prediction"| n_loss
  n_loss --> n_backprop
  n_backprop -->|"gradients"| n_opt
  n_sched -.->|"learning rate"| n_opt
  n_opt -->|"small step"| n_weights
  n_weights -.->|"next batch"| n_net
```

**Scenario: The loss that would not come down.** A job board fine-tunes a small pre-trained text model on 40,000 labelled job adverts to sort them into 12 categories, 32 adverts per batch.

1. **Mini-batch, Forward pass**: Each step takes 32 adverts. Embeddings turn their tokens into vectors and the layers predict a category for each advert.
2. **Loss**: The loss measures how far the 32 predictions are from the true categories.
3. **Backpropagation, Adam optimiser, Updated weights**: Backpropagation works out a gradient for every weight, embeddings included, and Adam moves each weight a small step against it.
4. **Adam optimiser, Updated weights, Forward pass** *(what goes wrong)*: With a fixed learning rate of 1e-3 the steps overshoot and wreck the pre-trained weights, so each next batch starts worse: the loss swings and never settles.
5. **Learning-rate schedule, Adam optimiser** *(the design answers)*: A schedule warms the rate up to 2e-5 over the first 400 steps, then decays it linearly to zero.

**Result.** The loss fell smoothly and validation F1 reached 0.91 after 3 epochs (3,750 steps). Nothing changed except the learning rate.

> Say it in the interview: When training will not converge, look at the learning rate first: warm it up, then decay it.

## Choosing a model architecture

Transformers have replaced RNN/LSTMs for sequences and now compete with CNNs in vision. The choice that remains is the Transformer's shape: an encoder to understand text, a decoder to generate it, an encoder-decoder to turn one sequence into another.

```mermaid
flowchart LR
  n_ticket[("Support ticket")]
  n_enc["Encoder<br/>BERT-style, reads both ways"]
  n_encdec["Encoder-decoder<br/>T5-style, sequence in and out"]
  n_dec["Decoder<br/>GPT-style, writes left to right"]
  n_label[("Intent label<br/>classify, embed, search")]
  n_trans[("English version<br/>translate, summarise")]
  n_draft[("Draft reply<br/>chat, code, free text")]
  n_ticket -->|"understand"| n_enc
  n_ticket -->|"transform"| n_encdec
  n_ticket -->|"generate"| n_dec
  n_enc --> n_label
  n_encdec --> n_trans
  n_dec --> n_draft
  n_dec -.-x|"blocked: tagging at volume"| n_label
```

**Scenario: A label does not need a chat model.** A telecom support desk must tag 200,000 tickets a day with one of 40 intents. 5% of the tickets arrive in Spanish.

1. **Support ticket, Decoder** *(what goes wrong)*: The first build prompts a large decoder LLM to tag every ticket: 1.2 s each, and a bill that grows with every ticket.
2. **Encoder, Intent label** *(the design answers)*: Tagging needs a label, not prose. A BERT-style encoder fine-tuned on 20,000 labelled tickets tags each one in 15 ms.
3. **Support ticket, Encoder-decoder, English version**: The 10,000 Spanish tickets a day go through an encoder-decoder, which turns each one into an English version for the agents.
4. **Support ticket, Decoder, Draft reply**: The decoder is kept for what it is built for: drafting replies for the 8% of tickets that need a custom answer.

**Result.** Tagging latency fell from 1.2 s to 15 ms with intent accuracy steady at 93%, and LLM calls dropped from 200,000 a day to 16,000.

> Say it in the interview: Encoders for embeddings and classification, decoders for generation, encoder-decoders for translation and summarisation.

## Embedding similarity metrics

An embedding is a vector that places similar meanings close together. Closeness is measured by cosine (angle only), dot product (angle and length) or Euclidean distance; on vectors scaled to length 1, cosine and dot product are the same number.

```mermaid
flowchart LR
  n_docs[("Product listings<br/>3 million")]
  n_query["Shopper query"]
  n_embed["Embedding model<br/>trained with cosine"]
  n_norm["Normalise<br/>scale each vector to length 1"]
  n_card[("Model card<br/>names the metric to use")]
  n_index[("Vector index<br/>metric: dot product")]
  n_top[("Nearest listings<br/>top 10")]
  n_docs --> n_embed
  n_query --> n_embed
  n_embed -->|"raw vectors"| n_norm
  n_norm -->|"unit vectors"| n_index
  n_card -.->|"metric"| n_index
  n_index -->|"top-k"| n_top
```

**Scenario: The same ten listings for every search.** An online marketplace builds "similar items" search over 3 million listings. Its embedding model was trained with cosine similarity.

1. **Product listings, Embedding model**: Every listing is embedded once; the vectors come out with different lengths.
2. **Model card, Vector index** *(what goes wrong)*: The model card says cosine, but the index was created with raw dot product. Length now counts: large-norm vectors score high on any query.
3. **Shopper query, Embedding model, Nearest listings** *(what goes wrong)*: Shoppers keep seeing the same few listings, and recall@10 on a 300-query golden set is only 71%.
4. **Normalise** *(the design answers)*: The pipeline now scales every vector to length 1, both when indexing listings and when embedding a query.
5. **Vector index, Nearest listings**: On unit vectors dot product equals cosine, so the index keeps the faster metric and ranks by angle alone.

**Result.** Recall@10 rose from 71% to 89% with search latency unchanged at 12 ms. The model card names the metric; the index must match it.

> Say it in the interview: On normalised vectors cosine and dot product are equivalent and dot is faster; match the metric the model was trained with.

## Classical ML first

For labelled rows and columns, gradient-boosted trees such as XGBoost and LightGBM beat LLMs on cost, latency and explainability. An LLM earns a place only upstream, turning unstructured text into features for the trees.

```mermaid
flowchart LR
  n_row[("Payment row<br/>60 numeric features")]
  n_text[("Merchant text<br/>free-text descriptions")]
  n_llm["LLM extractor<br/>nightly batch"]
  n_feats[("Feature store<br/>merchant risk category")]
  n_gbt["Gradient-boosted trees<br/>LightGBM, ~4 ms on CPU"]
  n_shap["SHAP reasons<br/>top 3 per decision, logged"]
  n_decide{"Approve or decline<br/>budget: 50 ms"}
  n_row -->|"live features"| n_gbt
  n_text --> n_llm
  n_llm -->|"text feature"| n_feats
  n_feats -->|"precomputed"| n_gbt
  n_gbt -->|"fraud score"| n_decide
  n_gbt -->|"explain"| n_shap
  n_row -.-x|"blocked: not per call"| n_llm
```

**Scenario: Fraud scoring inside 50 ms.** A regional bank must approve or decline up to 400 card payments a second, each within 50 ms, and explain every decline to its regulator.

1. **Payment row, LLM extractor** *(what goes wrong)*: A proof of concept sends each payment to an LLM: about 900 ms per call, answers that vary between runs, and no reason code.
2. **Payment row, Gradient-boosted trees** *(the design answers)*: A LightGBM model trained on two years of labelled payments scores each row in about 4 ms on a CPU.
3. **SHAP reasons, Approve or decline**: SHAP values give the top three reasons behind every decline, and they are written to the decision log.
4. **Merchant text, LLM extractor, Feature store**: The LLM still helps, offline: a nightly batch turns merchant descriptions into a risk-category feature for the trees.
5. **Gradient-boosted trees**: At scoring time the trees read that feature from the feature store like any other column, so no LLM call sits on the live path.

**Result.** p99 scoring latency is 12 ms against the 50 ms budget, the text feature added 3 points of fraud recall, and every decline has logged reasons.

> Say it in the interview: Classical ML first for tabular prediction: cheap and explainable, at the price of feature engineering.
