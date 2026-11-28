# Architect Prep

A local study app built around one document, the AI Architect Interview Handbook (34 pages). The handbook was transcribed into structured content. The app turns every key concept into a short explanation with a design diagram and a scenario that plays through it, runs the revised 12-week plan week by week, and gives each improvement of the plan critique a tool you can use. It also has a practice quiz and an Ask panel that answers from the handbook: with Claude when you give it an API key, and with the handbook's own passages when you do not. It runs on your machine: a Vite and React front end, and a small Express server that talks to the Claude API.

## What is in it

- **My plan** (the home page). The revised 12-week plan as a control panel: set the first day of week 1 and it shows the week you are in, that week's milestone, and the tools to use this week. Each line of the week's checkpoint is a meter read from your record (questions passed, builds at their finish line, design scores, loops done), or a tick box where only you can judge. Mark a week as lost and the weeks after it move back by one into the flex week; once that is spent, the page works out what to cut from your baseline scores. The handbook's original plan is one click away.
- **Blueprints.** Every module page, the case studies and the reference architecture open on their topics: 108 in all, one for each key concept of the ten modules, one for each of the five case studies, one for the 8-step answer framework and two for the reference architecture. A topic is two sentences of explanation, a design diagram you can drag and pan, a real-world scenario that lights its way through the diagram step by step (what goes wrong in red, the fix in green), and one line to say in the interview. The handbook's own text, the pattern table and the interview questions are the other tabs of the same page. The pattern table is a set of cards: each shows only the pattern's name until you turn it, then when to use it and its trade-off.
- **Boards.** The sections that have no design to draw (how to use the handbook, the pattern catalog, the behavioral round, the cheat sheet) open on a board built from their own lists and tables: the cheat sheet's numbers as tiles covered until you have said the rule, the catalog as a map of its categories, the interview loop as a line of stops. The handbook's text is the other tab.
- **Practice tools.** One for each thing the plan critique said was missing; each tile on the Practice page shows where you stand.
  - *Cold baseline*: 33 questions answered aloud before you read anything, repeated in week 11.
  - *Scoreboard*: every interview question, passed or missed, against the 80% mark per module, with one pass-or-fail line per study phase.
  - *Weekly re-ask*: your oldest misses, random questions and pattern names from the modules you have finished, with a strip of the weeks you kept it up. In weeks 10 and 11 it also holds the catalog check: 20 pattern names at 20 seconds each.
  - *Timed design round*: 45 or 60 minutes against the clock through the eight steps of the design-answer framework, scored out of 16. A round survives a reload, and a finished one can wait to be scored the next day.
  - *Critique drill*: 20 minutes reviewing a design as if someone else proposed it, and the one 30-minute code review of your own build.
  - *Narrative and stories*: the 30-second narrative on a stopwatch and six STAR stories with rehearsals.
  - *Mock loops*: the three loops in weeks 5, 9 and 12, with rounds, scores and what to fix, then the re-runs and outside-run designs that follow them.
  - *Builds*: the four builds with an hour cap and a finish line each, and your hours week by week in two columns, build and out loud.
- **Plan critique.** The review of the 12-week plan as graphics: a score radar, the original and revised calendars side by side, and each gap linked to the improvement that closes it and to the tool that carries it out.
- **Handbook fact check.** Statements of the handbook checked against current sources (the vendor, the standard, the paper): which hold, which are loose, which have gone out of date. Each shows the PDF's words, what is true on the day of the check, a sentence to say in an interview and the sources. Every statement that did not hold has been corrected in the app's handbook, and each corrected passage carries a small "Corrected" mark that leads back to what it said before. The PDF file itself is not changed.
- **Diagrams.** Mermaid flowcharts of the processes the handbook describes, each with a step-by-step walkthrough.
- **Practice quiz.** Multiple-choice questions written from the handbook. Each has an explanation and the handbook page and passage it rests on.
- **Complete module example.** Module 4 on RAG as a complete worked edition.
- **Ask panel.** Answers questions about the handbook and knows what you have on screen, including the open topic. With an API key it is Claude that answers ("Ask Claude"). Without one it is "Ask the handbook": a keyword search in your browser that returns the closest passages.

Topics and their scenarios are study aids written for this app. The organisations and numbers in a scenario are made up to illustrate the concept; the handbook's own wording is always on the "Handbook text" tab.

## Quick start

Node 22 (22.22.2 or later), Node 24 (24.15 or later) or Node 26. That is the range the tools in `package.json` declare between them. jsdom, which the validator and the front-end tests use, sets the floors.

```
npm install
npm run dev
```

Open http://localhost:5173. The API server listens on 127.0.0.1:8787 and Vite proxies `/api` to it.

### The API key is optional

Nothing in the app needs a key. The content is bundled into the front end and progress is kept in the browser.

Without a key the Ask panel is called "Ask the handbook". It searches the handbook sections, the diagrams' walkthroughs, the plan critique, the 12-week plan and the complete module example, in your browser (`src/lib/handbookSearch.ts`), and shows the closest passages with links. For an interview question it shows the answer pointer, for a quiz question the handbook passage behind it (as a hint before you check, with the explanation after), and for a diagram its steps. It does not explain or rephrase, and nothing is sent anywhere. The practice quiz is left out of the search so that questions do not give their own answers away. The same happens when the app's server is not running.

To have Claude answer instead, copy `.env.example` to `.env` (in cmd.exe use `copy`, elsewhere `cp`), paste an Anthropic API key after `ANTHROPIC_API_KEY=`, and restart `npm run dev`. The buttons then say "Ask Claude".

The server reads `.env` once, at startup. Restart `npm run dev` after you change it. A variable that is already set in your shell wins over the same variable in `.env`.

## Scripts

- `npm run dev` starts the API server (restarts when server code changes) and Vite, together.
- `npm run build` type-checks, validates the content, then builds the front end into `dist/`.
- `npm start` serves the built app and the API from one process at http://localhost:8787. Run `npm run build` first.
- `npm run typecheck` runs `tsc --noEmit`.
- `npm run validate` checks everything under `content/` (see Content).
- `npm run export` writes the study material as Markdown and Mermaid files into `deliverables/` (see Export).
- `npm test` runs the tests with Vitest. `npx vitest run server` runs only the server tests.

## Layout

```
content/        the study material: the only place facts live
  handbook/       one JSON file per handbook section
  quiz/           one JSON file of questions per section
  diagrams/       index.json plus one .mmd file per diagram
  topics/         one JSON file per section: explanation, diagram and scenario for each key concept
  study-plan.json, plan-critique.json, module-example.md
  source/pages.json   the text of each PDF page, used by the validator
shared/         code used by the server, the scripts and the front end
  schema.ts       zod schemas for all content and for the chat API
  render.ts       Markdown renderers for content
  sections.ts     the section ids, in handbook order
server/         the API
  index.ts        entry: loads .env, creates the app, listens on 127.0.0.1
  app.ts          the Express app: guardrails, /api/health, /api/chat
  claude.ts       prompt assembly and the streaming call to Claude
  content.ts      loads content/ and reloads it when files change
  *.test.ts, testing/   tests, with a local stub of the Messages API
scripts/
  validate.ts               npm run validate
  validate.test.ts          a test of the validator's modes
  export-deliverables.ts    npm run export
src/            the front end
  app/            shell and navigation
  features/       one folder per page, plus the chat panel
    home/, critique/          the plan and its critique
    reader/, topics/          module pages and the topic player
    practice/                 the practice tools (questions/, design/, story/)
  lib/            content access; the stores (quiz progress, practice record, chat); handbook search
    factcheck/                the handbook fact check
  ui/             shared components, written in Tailwind classes; ui/blueprint is the diagram canvas
  styles/app.css  the Tailwind theme: colours, fonts, the few rules that cannot be classes
deliverables/   written by npm run export
```

### How the interface is styled

The interface is built with **Tailwind CSS 4** (`tailwindcss` with its Vite plugin), in a light theme: white sheets on a pale gridded ground, cobalt for actions and progress, red for what is wrong or missed, green for what is right or done, ochre for caution.

- The whole theme is in `src/styles/app.css`: the colours (`canvas`, `paper`, `mist`, `ink`, `line`, `brand`, `redline`, `stamp`, `ochre`, `sky`, each signal colour with a `-tint` and a `-line`), the three fonts, the shadows and a few utilities of its own (`bg-grid`, `bg-hatch`, `no-scrollbar`). Tailwind's default palette is switched off, so a page can only use these.
- Three typefaces, each with one job: **Plus Jakarta Sans** for everything the app says, **Literata** for the handbook's own words read at length, **JetBrains Mono** for clocks, code and figures that must line up.
- Components carry their styles as Tailwind classes. `src/ui/cx.ts` has `cx()` to join classes, the tone lookup `TONE` and a few shared recipes (`ui.card`, `ui.band`, `ui.field`). Class names are always written whole, never built from pieces, so that Tailwind finds them.
- A stylesheet remains only where a rule must reach inside markup a library writes: the rendered Markdown and Mermaid's SVG (in `app.css`), and React Flow's canvas (`src/ui/blueprint/blueprint.css`).
- Recharts and Mermaid take colours as plain values, not classes: those come from `src/ui/chartTheme.ts`, which mirrors the theme.

### Libraries the interface is built on

- **React Flow** (`@xyflow/react`) draws the topic diagrams, and **dagre** places their boxes. No diagram carries coordinates: the content says what connects to what, `src/ui/blueprint/layout.ts` works out the positions and takes each line round so that it runs behind no box.
- **Motion** animates what answers an action: a scenario step, a tab, a dial.
- **Radix** (`radix-ui`) provides the tabs, dialogs, tooltips and toggle groups, with their keyboard handling.
- **Recharts** draws the charts (score radar, design-round record, mock-loop scores, baseline before and after).
- **Lucide** is the icon set. **Mermaid** still draws the eight process diagrams.

Each page's code is loaded when the page is first opened (`src/App.tsx`).

## How Ask Claude works

The browser posts the conversation to `POST /api/chat`. The server makes one streaming call to the Messages API through the official SDK (`@anthropic-ai/sdk`) and relays the answer. The code is in `server/claude.ts`.

### Prompt layout

```
system      tutor instructions
            the whole handbook
            the 12-week plan as a table
            the fact check of the handbook
            the plan critique
            the complete module example
            the diagrams with their walkthroughs        <- cache breakpoint
messages    the conversation so far
            your new question
            a note saying what you have on screen
                                                        <- automatic cache breakpoint, at the end
```

The order follows from how prompt caching works. The cache matches a prefix of the request byte for byte, so anything that changes must come after everything that does not. The system block is the same for every question until the content changes, so it is written to the cache once and read back on later questions at a fraction of the normal input price. The conversation grows at the end, and a second, automatic breakpoint follows it, so earlier turns are read from the cache too. Nothing that varies per request (a date, the page you are on) is ever put into the system block: `buildSystemPrompt` returns the same bytes for the same content, and a test holds it to that.

The quiz bank is not in the prompt. A quiz question reaches Claude only while it is on your screen, through the note described below.

The request uses adaptive thinking and sets no sampling parameters. The model, the effort and the answer length come from `.env`.

### Prompt caching and the cache lifetime

The system block is cached with a one-hour lifetime by default, and each read renews it. A one-hour entry costs more to write than a five-minute one (2x the normal input price, against 1.25x), and it is the cheaper choice when the pauses between questions are often longer than five minutes and shorter than an hour, as they are when you read between questions. If you ask in quick succession, set `TUTOR_CACHE_TTL=5m`. The setting applies to the system block only: the breakpoint at the end of the conversation always uses the five-minute lifetime. Editing the handbook, the plan, the critique, the module example or a diagram changes the system block, so the next question writes a new cache entry. Editing quiz questions does not.

The server logs one line per answer with the token counts. `cache_read` above zero on your second question means the cache is working. For example:

```
[chat] model=claude-opus-5-5 stop=end_turn in=18 out=540 cache_read=41873 cache_write=655
```

### The on-screen study context

Each page tells the chat panel what you are looking at: a section, a topic, an interview question, a quiz question, a diagram, the critique or the module example. The browser sends that as ids only, for example `{ "kind": "quiz-question", "questionId": "module-04-q07", "revealed": false }`. The schema drops any other field.

The server looks the ids up in its own copy of the content and writes the note itself (`renderContext`), then adds it as a system-role message directly after your question. Two reasons for doing it this way:

- No text from the browser can pose as an instruction. The note is built from server content, and it travels in the operator channel, which user text cannot imitate.
- The note comes after the cached prefix, so it never invalidates the cache.

For a quiz question you have not checked yet, the note gives Claude the correct option and tells it to help you reason without saying which option is right, unless you ask for the answer outright. After you check, the note includes the explanation and the handbook passage.

When several of your questions follow each other without an answer between them (after an error), only the last one carries a note, because the API requires a system-role message to be last or followed by an assistant turn. A model that does not accept system-role messages rejects the request with a 400. The server then retries once with the note placed at the start of your question instead.

### Streaming

The server relays the answer as server-sent events on the same HTTP response, one JSON object per `data:` line. The event types are in `shared/schema.ts` (`ChatEvent`): `start`, `thinking`, `text`, `fallback`, `done` with the token usage, and `error` with a code and a message. The browser reads the stream with `fetch`. Stop closes the connection, and the server cancels the request to Claude when it sees that.

### Refusal fallback

Requests carry `fallbacks: "default"` and the `server-side-fallback-2026-07-01` beta header. If the model's safety classifiers decline a question, the API runs it again on the fallback model Anthropic recommends, inside the same call, and the panel says which model answered. For about an hour afterwards the API may send that conversation's later questions straight to the fallback model; the panel then says the answer came from it because an earlier question was declined. If every model declines, the stream ends with stop reason `refusal`: the panel shows "Claude declined to answer this one" and discards any partial text. Set `TUTOR_REFUSAL_FALLBACK=off` if you route through a gateway that rejects the parameter.

### Settings in .env

- `ANTHROPIC_API_KEY`: required for Ask Claude. An `ANTHROPIC_AUTH_TOKEN`, or a profile from `ant auth login`, also works.
- `TUTOR_MODEL` (default `claude-opus-5-5`): the model that answers.
- `TUTOR_EFFORT` (default `medium`): `low`, `medium`, `high`, `xhigh` or `max`. Higher means more thinking, slower and costlier answers.
- `TUTOR_MAX_TOKENS` (default `20000`, minimum 1024): the ceiling for one answer, thinking included.
- `TUTOR_REFUSAL_FALLBACK` (default `on`): `off` removes the fallbacks parameter and its beta header.
- `TUTOR_CACHE_TTL` (default `1h`): `1h` or `5m`.
- `API_PORT` (default `8787`): the port of the API server. Vite reads it too, for its proxy.

Invalid values of the `TUTOR_` settings fall back to the defaults. The SDK also honours `ANTHROPIC_BASE_URL` if you send requests through a gateway. The web port is 5173 unless the `PORT` environment variable says otherwise.

`GET /api/health` reports the model and the effort in use, and with a key set the server prints them at startup. Check there if a setting seems to be ignored: a variable already set in the shell wins over `.env`. The `TUTOR_` names are this app's own, so no other tool sets them. The `ANTHROPIC_` names are shared with other tools. A shell started by Claude Code is one example: it sets `ANTHROPIC_BASE_URL`, the address the SDK sends requests to, and `CLAUDE_EFFORT`, which this app does not read. `/api/health` does not show that address. To see it, print the variable in the shell that starts the app: unset, or `https://api.anthropic.com`, means the Anthropic API.

### Guardrails in the server

The server holds your API key and is meant to be reachable from this machine only. The first rule below is in `server/index.ts`, the others in `server/app.ts`:

- It listens on 127.0.0.1, not on the network.
- The `Host` header must be localhost, 127.0.0.1 or [::1], on every route: the API and, under `npm start`, the app's own pages and files. This stops DNS rebinding.
- An `Origin` header, when present, must be a local origin. Another site open in your browser cannot call the API.
- A POST must be `application/json`. A cross-site form post cannot be.
- The request body is limited to 256 KB, a question to 12,000 characters, a conversation to 60 messages and 150,000 characters. Earlier answers have no limit of their own; the browser drops the oldest exchanges from what it sends when a conversation nears the total.
- At most 20 questions a minute, and two answers streaming at once.
- The key never reaches the browser. `GET /api/health` reports only whether credentials exist, the model, the effort and the content counts.

## Content

Everything the app shows comes from `content/`. The front end bundles those files at build time. The server reads them from disk and picks up changes within five seconds, so the tutor sees an edit without a restart.

`shared/schema.ts` defines the shape of every file as a zod schema. `npm run validate` checks all of it and exits with 1 on any error:

- every file against its schema, and file names against ids;
- handbook text against the PDF page text in `content/source/pages.json` (warnings for words that are not on the cited pages, apart from wording the fact check corrected);
- quiz questions: unique ids, four distinct options, no "all of the above", no reference to an option by letter or position, and the source quote found on the cited handbook page;
- diagrams: each `.mmd` parses as a Mermaid flowchart, carries no styling, and every walkthrough step points at a node that exists;
- the module example: one title, balanced code fences, well-formed tables, no raw HTML, valid Mermaid blocks;
- the fact check: every statement quoted is found word for word on the PDF page it names, every verdict other than "could not be confirmed" has a source, and every correction is really in the handbook content;
- topics: every key concept of a module (and every case study) is covered by a topic; every line joins boxes that exist and the diagram is one connected piece; every scenario step names boxes of the diagram; and warnings when a step lights no line, when a line would run behind a box in either orientation, or when a scenario walks less than most of its diagram.

To check one kind or one file: `npx tsx scripts/validate.ts quiz content/quiz/module-04.json`. The modes are `handbook`, `quiz`, `critique`, `diagrams`, `plan`, `markdown`, `topics`, `factcheck` and `all`. The mode comes first. If the first word is not a mode (a file path, or a misspelling), the script checks nothing, says so and exits with 2.

### Editing or adding quiz questions

Questions for a section live in `content/quiz/<section-id>.json`, for example `content/quiz/module-04.json`:

```json
{
  "sectionId": "module-04",
  "questions": [
    {
      "id": "module-04-q07",
      "sectionId": "module-04",
      "topic": "Hybrid search",
      "type": "application",
      "difficulty": 2,
      "stem": "The question, at most 420 characters.",
      "options": ["Four options", "of similar length,", "each at most", "240 characters"],
      "answerIndex": 0,
      "explanation": "Why the answer is right and why the most tempting wrong option is wrong. At most 700 characters.",
      "source": { "page": 10, "quote": "A phrase copied word for word from that handbook page." }
    }
  ]
}
```

- `id` is the section id, `-q` and two digits. Progress in the browser is stored per id, so keep the id when you edit a question and give a new question a new id.
- `type` is `recall`, `application` or `scenario`. `difficulty` is 1, 2 or 3.
- `answerIndex` counts from 0. The app shuffles the options every time, so no option or explanation may depend on order ("the first option", "B").
- `source.quote` must appear on the cited page or a page next to it. The validator rejects a question it cannot ground.
- Keep the correct option from being the longest in most questions of a file. The validator fails a file of six or more questions where it is the longest in more than half.

Then run `npm run validate`. While `npm run dev` is running, Vite picks the change up. `npm start` serves the content that was built into `dist/`, so run `npm run build` again and reload: until you do, the quiz shows the old question while Ask Claude, which reads `content/` from disk, is given the new one. The same goes for any other edit under `content/`. Then run `npm run export` to refresh `deliverables/`.

### Editing or adding a topic

Topics for a section live in `content/topics/<section-id>.json`. One topic:

```json
{
  "id": "module-04-t08",
  "title": "Reranking",
  "covers": ["Reranking"],
  "explanation": "Two sentences, at most 280 characters.",
  "takeaway": "The line to say in the interview, at most 130 characters.",
  "diagram": {
    "direction": "LR",
    "nodes": [
      { "id": "ask", "label": "Question", "kind": "user" },
      { "id": "retriever", "label": "Hybrid retriever", "kind": "service", "note": "fast, rough ranking" },
      { "id": "llm", "label": "LLM", "kind": "model" }
    ],
    "edges": [
      { "from": "ask", "to": "retriever" },
      { "from": "retriever", "to": "llm", "label": "top 20-100" }
    ]
  },
  "scenario": {
    "title": "A short title",
    "setting": "Who, at what load. Include a number.",
    "steps": [
      { "nodes": ["ask"], "text": "What happens here." },
      { "nodes": ["retriever"], "text": "What goes wrong.", "mood": "problem" },
      { "nodes": ["retriever", "llm"], "text": "What fixes it.", "mood": "fix" }
    ],
    "outcome": "The result, with a number."
  }
}
```

- `covers` names the key concept by the opening words of its bullet in the handbook section (for the case studies, "Case 1" and so on). It may also name a heading or a figure of the section, which is how the answer framework and the reference architecture have topics. The validator fails a section that leaves a key concept uncovered, and a topic whose `covers` matches nothing.
- A diagram has three to nine boxes. `kind` is one of `user`, `client`, `gateway`, `service`, `model`, `data`, `tool`, `guard`, `human`, `decision`, `external`, `metric`, and decides the icon and colour. A line's `style` is `flow` (the default), `control` (dashed: feedback, configuration, a retry) or `blocked` (red: the path the design stops).
- `direction` is the way the design reads best. The app turns it the other way when that fits the width better, so the validator checks both.
- A scenario has three to six steps. Each lights one to three boxes; a step after the first should light a box that a line reaches from the step before, or the story reads as a jump.
- Scenarios are illustrations: use a made-up organisation, never a real employer, project or person.

Then run `npx tsx scripts/validate.ts topics`.

### The fact check

`content/fact-check.json` holds the statements that were checked and the day they were checked (`checkedOn`). One statement:

```json
{
  "id": "fc-tgi",
  "sectionId": "module-07",
  "page": 17,
  "topic": "TGI among the serving engines",
  "handbook": "The handbook's own words, copied exactly.",
  "verdict": "outdated",
  "now": "What is true on the day of the check.",
  "say": "One sentence to say in an interview that is right today.",
  "sources": [{ "title": "Page title", "publisher": "Who published it", "year": "2026", "url": "https://..." }],
  "confidence": "high",
  "note": "Why the confidence is not high, or which part it does not cover.",
  "corrected": "The passage as the app's handbook now has it, once it has been corrected."
}
```

`verdict` is `holds`, `imprecise`, `outdated`, `wrong` or `unconfirmed`, and says what the check found in the PDF's wording; it stays as it is after a correction.

**Corrections.** A statement that did not hold is corrected in `content/handbook/`: the passage is rewritten there, the statement gets a `corrected` field with the new wording, and the file's `correctedOn` gives the day. From then on the handbook in the app differs from the PDF at that passage on purpose. The PDF's wording is not lost: it stays in the statement's `handbook` field and in `content/source/pages.json`, and the PDF file is never touched. The app shows a correction in four places: on the fact-check page (the PDF's words beside the new ones), in a notice at the top of the section, as a "Corrected" mark after the passage itself, and in the handbook search and the tutor's prompt. The quiz questions, topics, the RAG pipeline diagram and the module example that quoted an old wording were brought in line.

The validator holds all of this together: a corrected wording must be found word for word in the section's file, the old wording must be gone from it, and corrected wording counts as text of its page, so the handbook check and a quiz question that quotes it still pass.

Prices, product names, protocol versions and regulations keep moving. Before an interview, open the sources of the statements marked out of date or imprecise again. Where something has moved, change the passage in `content/handbook/`, the statement's `now`, `say` and `corrected`, and set `checkedOn` and `correctedOn` to that day. Then run `npm run validate`.

## Export

`npm run export` writes copy-pasteable files into `deliverables/`:

- `handbook.md`: every section in handbook order, then the 12-week plan as a table.
- `plan-critique.md`: the critique.
- `fact-check.md`: the handbook fact check, with its sources.
- `module-4-rag-architecture-complete.md`: the complete module example, copied as it is.
- `diagrams/<id>.mmd` for each diagram, and `diagrams/README.md` with every diagram, its description and its walkthrough.
- `topics/<section-id>.md`: every topic of the section, with its explanation, its diagram as a Mermaid flowchart, the scenario step by step and the takeaway.
- `practice-quiz.md`: every question, grouped by section, without answers.
- `practice-quiz-answer-key.md`: the same questions in the same order, with the answer, the explanation and the handbook page and passage.

The files are built from `content/` with the renderers in `shared/render.ts`, which also build the tutor's prompt, so they cannot say something the app does not. Content that does not exist yet is skipped with a message, and the script still exits with 0. Content that fails its schema is left out and reported as a problem, and the script exits with 1. Run the script again after you change content.

`deliverables/` is the script's output folder. So that nothing stale stays behind, each run removes the files named above that it did not write this time, and any `.mmd` in `deliverables/diagrams/` that is not a current diagram. It leaves other files in the folder alone, but keep your own edited copies somewhere else.

## Tests

`npx vitest run server` covers the Claude integration and the API. The tests start a small stand-in for the Messages API on a local port (`server/testing/anthropic-stub.ts`), point the SDK at it and use a dummy key, so they never call the real API and cost nothing.

`npx vitest run scripts` checks that the validator refuses a mode it does not know.

## Privacy

- Quiz progress, the practice record (start date, question marks, design rounds, stories, mock loops, builds) and the chat history stay in your browser's localStorage, under `architect-prep:progress:v1`, `architect-prep:study:v1` and `architect-prep:chat:v1`. A design round in progress is kept under `architect-prep:round:v1` until it is scored or discarded. If the practice record ever cannot be read, its text is kept once under `architect-prep:study:v1:unreadable` before a new record replaces it. Clearing site data for localhost erases them. They are not synced anywhere. The browser keeps them per address, host and port together, so http://localhost:5173 (`npm run dev`) and http://localhost:8787 (`npm start`) each have their own progress and chat, and so does 127.0.0.1 or a changed port. Switching address shows empty progress, but nothing is lost: it is still there under the address you used before. The app cannot move it across, so keep to one address.
- When you ask Claude a question, the server sends the Anthropic API the whole handbook text (including its notes about your own projects), the plan, the critique, the module example, the diagrams, the recent conversation (up to 40 turns) and the note about what is on your screen. Nothing is sent until you ask.
- The server stores nothing. It logs one line per answer (the model, the stop reason and the token counts) and one line per failed answer (the error).
- The API key stays in `.env` on this machine. `.env` is listed in `.gitignore`.

## Troubleshooting

By the message you see.

- **The panel says "Ask the handbook" and "No Claude key is set"**: this is the normal state without a key, not an error. For answers from Claude, copy `.env.example` to `.env`, add `ANTHROPIC_API_KEY` and restart `npm run dev`. If a key is set and the panel still says this, the server did not see it: check the server's startup lines.
- **"The app's server is not running"** (in the panel's note): the API server is down, so the panel answers from the handbook. Run `npm run dev` and read its output. The panel says the same when the app is opened under any name other than localhost (through a tunnel, for example), because the API answers only requests addressed to localhost.
- **"Port 8787 is already in use, so the API server did not start"** (in the terminal): another process has the port. Stop it, or set `API_PORT` in `.env` to a free port.
- **"Port 5173 is already in use"** (from Vite at startup): another dev server is running. Stop it, or start with a different `PORT` in the environment.
- **"Found another Vite dev process for this project"** (from Vite at startup): the app is already running in another terminal or window. Use that one, or stop it first. Vite allows one dev server per project folder.
- **"Claude rejected the API key"**: the key is wrong or revoked. Fix it in `.env` and restart. A key set in your shell overrides `.env`.
- **"This API key is not allowed to use the configured model"**: the key's workspace has no access to the model. Check the workspace in the Claude Console, or change `TUTOR_MODEL`.
- **"The model "..." was not found for this API key"**: `TUTOR_MODEL` names a model your organisation cannot use, or is misspelt.
- **"Claude's rate limit was reached"**: the limit is on the Anthropic account. Wait a minute.
- **"Too many questions in the last minute"** or **"Claude is still answering another question"**: the app's own limits, 20 questions a minute and two answers at once. Wait, or stop the running answer.
- **"Claude is overloaded right now"** or **"The Claude API returned a server error"**: a fault on the API side. Use "Try again" after a moment.
- **"Could not reach the Claude API"**, **"The connection to Claude closed before the answer finished"** or **"The connection closed before the answer finished"**: the network between this machine and the API. Check the connection, a VPN or a proxy, then use "Try again".
- **"Claude could not process the request: ..."** or **"The Claude API returned an error (...)"**: the API refused the request and the rest of the message says why. If you use a gateway, try `TUTOR_REFUSAL_FALLBACK=off`.
- **"Something went wrong while asking Claude"** or **"The app's server hit an error"**: a failure the server could not classify. The terminal where the server runs has the detail.
- **"Claude declined to answer this one"**: the safety classifiers declined on every model. Rephrase, or ask about a specific part of the handbook.
- **"This conversation is too long"**: start a new chat with "New chat".
- **"This answer reached the length limit"**: ask Claude to continue, or raise `TUTOR_MAX_TOKENS`.
- **"No build found. Run `npm run build` first."** (from `npm start`): there is no `dist/` folder yet.
- **A page says its content is missing**: the file for it under `content/` does not exist yet. Layout, above, lists the files.
