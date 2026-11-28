import { describe, expect, it } from "vitest";
import { getSection, interviewQuestions, sections, type Block, type Section } from "../../lib/content.ts";
import { TOP_LEVEL, acronymParts, boardFor, leadFigure, seriesSteps, splitGloss, splitLead, splitNames, weightLevel, zonesOf, type Zone } from "./boards.ts";

type ZoneOf<K extends Zone["kind"]> = Extract<Zone, { kind: K }>;
type BlockOf<T extends Block["type"]> = Extract<Block, { type: T }>;

/** The sections the board is built for. Each test reads the real file and compares the board with it. */
const BOARDED = ["intro", "patterns-catalog", "behavioral", "cheat-sheet"] as const;

function real(id: string): { section: Section; zones: Zone[] } {
  const section = getSection(id);
  if (!section) throw new Error(`content/handbook/${id}.json is missing`);
  const zones = boardFor(section);
  if (!zones) throw new Error(`${id} has no board`);
  return { section, zones };
}
const only = <K extends Zone["kind"]>(zones: Zone[], kind: K) => zones.filter((zone): zone is ZoneOf<K> => zone.kind === kind);
const blocksOf = <T extends Block["type"]>(section: Section, type: T) => section.blocks.filter((block): block is BlockOf<T> => block.type === type);
/** The block straight before another: the heading or lead-in that introduces it. */
const before = (section: Section, block: Block) => section.blocks[section.blocks.indexOf(block) - 1];

/** Every string a value holds, however deep. */
function strings(value: unknown): string[] {
  if (typeof value === "string") return [value];
  if (Array.isArray(value)) return value.flatMap(strings);
  if (value && typeof value === "object") return Object.values(value).flatMap(strings);
  return [];
}

describe("reading one line", () => {
  it("splits a list of names at its commas, but not inside parentheses", () => {
    expect(splitNames("Router, cascade,  ensemble/voting")).toEqual(["Router", "cascade", "ensemble/voting"]);
    expect(splitNames("CQRS, saga (for long, multi-step actions), bulkhead")).toEqual(["CQRS", "saga (for long, multi-step actions)", "bulkhead"]);
    expect(splitNames("One name")).toEqual(["One name"]);
    expect(splitNames(" , ")).toEqual([]);
  });

  it("takes what the handbook adds in parentheses off the end of a name", () => {
    expect(splitGloss("Strangler fig (move over gradually)")).toEqual({ name: "Strangler fig", gloss: "move over gradually" });
    expect(splitGloss("Plan-and-execute")).toEqual({ name: "Plan-and-execute", gloss: "" });
    // Parentheses in the middle are part of the name.
    expect(splitGloss("Medallion (bronze/silver/gold) corpus")).toEqual({ name: "Medallion (bronze/silver/gold) corpus", gloss: "" });
  });

  it("splits a named item at its colon", () => {
    expect(splitLead("System design (1-2 rounds): 45-60 minutes on a whiteboard.")).toEqual({ lead: "System design (1-2 rounds)", rest: "45-60 minutes on a whiteboard." });
    expect(splitLead("*Two Books* by an author: production engineering.")).toEqual({ lead: "*Two Books* by an author", rest: "production engineering." });
    expect(splitLead("No colon in this one.")).toBeNull();
    // A quotation, a whole sentence, or half of a bracket is not a name.
    expect(splitLead('"Let\'s estimate cost: tokens times requests."')).toBeNull();
    expect(splitLead("It failed. The reason: no eval set.")).toBeNull();
    expect(splitLead("Model memory (FP16: 2 bytes) grows with size")).toBeNull();
    expect(splitLead("Trailing colon:")).toBeNull();
  });

  it("finds the figure a rule of thumb leads with", () => {
    expect(leadFigure("300-800 tokens, 10-20% overlap")).toEqual({ before: "", figure: "300-800", after: "tokens, 10-20% overlap" });
    expect(leadFigure("Output usually 3-5x input per token")).toEqual({ before: "Output usually", figure: "3-5x", after: "input per token" });
    expect(leadFigure("Often ~50% cheaper, results within hours")).toEqual({ before: "Often", figure: "~50%", after: "cheaper, results within hours" });
    expect(leadFigure("Retrieve 20-100, keep 3-8")).toEqual({ before: "Retrieve", figure: "20-100", after: "keep 3-8" });
    expect(leadFigure("0.9^5 ≈ 0.59: five steps succeed about 59% of the time")).toEqual({ before: "", figure: "0.9^5 ≈ 0.59", after: "five steps succeed about 59% of the time" });
  });

  it("does not take a figure from inside a name or from an example in parentheses", () => {
    expect(leadFigure("Parameters × bytes (FP16 = 2, INT8 = 1) + KV cache")).toBeNull();
    expect(leadFigure("Use the p95, not the mean")).toBeNull();
    expect(leadFigure("No number here")).toBeNull();
  });

  it("reads an acronym the text spells out, and nothing looser", () => {
    expect(acronymParts("Answer with PAR (Problem, Action, Result) every time.")).toEqual({ acronym: "PAR", parts: ["Problem", "Action", "Result"] });
    expect(acronymParts("Six PAR stories (Problem, Action) each")).toBeNull();
    expect(acronymParts("Use RAG (retrieval, grounding, generation)")).toBeNull();
    expect(acronymParts("No acronym (just, a, list)")).toBeNull();
  });

  it("reads a weight on a low-medium-high scale", () => {
    expect(weightLevel("High")).toBe(TOP_LEVEL);
    expect(weightLevel("Medium")).toBe(2);
    expect(weightLevel("Medium-High")).toBe(2.5);
    expect(weightLevel("low to medium")).toBe(1.5);
    expect(weightLevel("Sometimes")).toBeNull();
    expect(weightLevel("High-High-High")).toBeNull();
    expect(weightLevel("")).toBeNull();
  });

  it("reads the steps of a sentence that lists them", () => {
    expect(seriesSteps("Read the notes, draw the design, then say it out loud. Each step takes ten minutes.")).toEqual({
      steps: ["Read the notes", "draw the design", "then say it out loud"],
      rest: "Each step takes ten minutes.",
    });
    expect(seriesSteps("Read, draw, and finally rehearse")).toEqual({ steps: ["Read", "draw", "and finally rehearse"], rest: "" });
    // A list of things is not a list of steps, and two clauses are not a sequence.
    expect(seriesSteps("I have worked in retail, healthcare, and travel.")).toBeNull();
    expect(seriesSteps("Read it, then say it.")).toBeNull();
  });
});

describe("the boards, against the handbook", () => {
  it("draws a board for the four sections that have no blueprints, and for no other", () => {
    expect(sections.length).toBeGreaterThan(0);
    expect(sections.filter((section) => boardFor(section)).map((section) => section.id)).toEqual([...BOARDED]);
  });

  it("puts nothing on a board that the section does not say", () => {
    for (const id of BOARDED) {
      const { section, zones } = real(id);
      const handbook = strings([section.summary, section.blocks]).join("\n");
      for (const zone of zones) {
        // "cards", "numbered", "redline": the kind and the style say how a zone is drawn; they are not words on the board.
        const drawn = new Set<string>([zone.kind, ...(zone.kind === "cards" ? [zone.style] : [])]);
        for (const text of strings(zone)) {
          if (!drawn.has(text)) expect(handbook, `${id} ${zone.kind}: "${text}"`).toContain(text);
        }
      }
    }
  });

  it("gives every table, list, lead-in and question list a zone", () => {
    for (const id of BOARDED) {
      const { section, zones } = real(id);
      const introduces = (block: Block) => {
        const next = section.blocks[section.blocks.indexOf(block) + 1];
        return next?.type === "table" || next?.type === "list";
      };
      const standalone = blocksOf(section, "callout").filter((block) => !introduces(block));
      expect(only(zones, "tiles").length + only(zones, "map").length + only(zones, "stories").length + only(zones, "criteria").length, `${id} tables`).toBe(blocksOf(section, "table").length);
      expect(only(zones, "cards").length + only(zones, "sequence").length + only(zones, "note").length, `${id} lists and lead-ins`).toBe(blocksOf(section, "list").length + standalone.length);
      expect(only(zones, "questions").flatMap((zone) => zone.items), `${id} questions`).toEqual(interviewQuestions(section));
      expect(only(zones, "blocks").flatMap((zone) => zone.blocks), `${id} paragraphs and figures`).toEqual(section.blocks.filter((block) => block.type === "paragraph" || block.type === "figure"));
      // The handbook's headings and lead-ins are the titles of the zones they introduce.
      const titles = zones.flatMap((zone) => ("title" in zone && zone.title ? [zone.title] : "label" in zone ? [zone.label] : []));
      expect(titles, `${id} titles`).toEqual(section.blocks.flatMap((block) => (block.type === "heading" ? [block.text] : block.type === "callout" ? [block.label] : [])));
    }
  });

  it("cheat sheet: a tile for each rule of thumb, with its figure pulled out", () => {
    const { section, zones } = real("cheat-sheet");
    const [table] = blocksOf(section, "table");
    const [tiles] = only(zones, "tiles");
    if (!table || !tiles) throw new Error("The cheat sheet needs its table of numbers");

    expect(tiles.tiles.map((tile) => [tile.prompt, tile.answer])).toEqual(table.rows);
    const lead = before(section, table);
    expect(lead?.type).toBe("callout");
    expect([tiles.title, tiles.note]).toEqual(lead?.type === "callout" ? [lead.label, lead.text] : []);

    const withFigure = tiles.tiles.filter((tile) => tile.figure);
    expect(withFigure.length).toBeGreaterThan(tiles.tiles.length / 2);
    for (const { answer, figure } of withFigure) {
      // The three parts are the rule in its own order: only the comma or colon after the figure is dropped.
      expect(answer.startsWith(figure!.before)).toBe(true);
      expect(answer.endsWith(figure!.after)).toBe(true);
      expect(answer.slice(figure!.before.length).trimStart().startsWith(figure!.figure)).toBe(true);
      expect(figure!.figure).toMatch(/^[~≈]?\d/);
    }
    // A rule that is a formula has no leading figure: the tile shows the rule whole.
    for (const tile of tiles.tiles.filter((candidate) => !candidate.figure)) expect(tile.answer).not.toMatch(/^[~≈]?\d/);
  });

  it("cheat sheet: the numbered sentences and the reading lists as cards", () => {
    const { section, zones } = real("cheat-sheet");
    const lists = blocksOf(section, "list");
    const cards = only(zones, "cards");
    expect(cards.length).toBe(lists.length);
    cards.forEach((zone, i) => {
      const list = lists[i]!;
      expect(zone.style).toBe(list.ordered ? "numbered" : "shelf");
      expect(zone.items.map((item) => (item.lead ? `${item.lead}: ${item.rest}` : item.rest))).toEqual(list.items);
      const heading = before(section, list);
      expect(zone.title).toBe(heading?.type === "heading" ? heading.text : "");
    });
    // A numbered sentence is shown whole, even when it has a colon in it.
    expect(cards.filter((zone) => zone.style === "numbered").flatMap((zone) => zone.items).every((item) => item.lead === "")).toBe(true);
    // At least one reference has a name and a note about it.
    expect(cards.filter((zone) => zone.style === "shelf").flatMap((zone) => zone.items).some((item) => item.lead)).toBe(true);
  });

  it("patterns catalog: a plot for each category, a chip for each pattern, and the count", () => {
    const { section, zones } = real("patterns-catalog");
    const [table] = blocksOf(section, "table");
    const [map] = only(zones, "map");
    if (!table || !map) throw new Error("The catalog needs its table of categories");

    expect([map.labels.category, map.labels.names, map.labels.rule]).toEqual(table.columns);
    expect(map.categories.map((category) => category.name)).toEqual(table.rows.map((row) => row[0]));
    expect(map.categories.map((category) => category.rule)).toEqual(table.rows.map((row) => row[2]));
    // Put back together, the chips of a category are the handbook's cell.
    expect(map.categories.map((category) => category.chips.map((chip) => (chip.gloss ? `${chip.name} (${chip.gloss})` : chip.name)).join(", "))).toEqual(table.rows.map((row) => row[1]));
    for (const category of map.categories) expect(category.chips.length, category.name).toBeGreaterThan(1);
    expect(map.total).toBe(map.categories.reduce((sum, category) => sum + category.chips.length, 0));
    expect(map.total).toBeGreaterThan(40);

    // A chip opens only where the catalog itself says more about the pattern.
    const glossed = map.categories.flatMap((category) => category.chips).filter((chip) => chip.gloss);
    const inParentheses = table.rows.reduce((sum, row) => sum + (row[1]!.match(/\([^()]+\)\s*(?=,|$)/g)?.length ?? 0), 0);
    expect(glossed.length).toBe(inParentheses);
  });

  it("patterns catalog: the anti-patterns in redline", () => {
    const { section, zones } = real("patterns-catalog");
    const [list] = blocksOf(section, "list");
    const [cards] = only(zones, "cards");
    if (!list || !cards) throw new Error("The catalog needs its list of anti-patterns");
    const lead = before(section, list);
    expect(cards.style).toBe("redline");
    expect(cards.items.map((item) => item.rest)).toEqual(list.items);
    expect([cards.title, cards.note]).toEqual(lead?.type === "callout" ? [lead.label, lead.text] : []);
  });

  it("behavioral: the answer structure, the stories and the questions", () => {
    const { section, zones } = real("behavioral");
    const [structure] = only(zones, "structure");
    expect(zones[0]).toBe(structure);
    expect(structure!.parts.length).toBe(4);
    expect(structure!.parts.map((part) => part[0]).join("")).toBe(structure!.acronym);
    expect(section.summary).toContain(`(${structure!.parts.join(", ")})`);

    const [table] = blocksOf(section, "table");
    const [stories] = only(zones, "stories");
    if (!table || !stories) throw new Error("The behavioral section needs its table of stories");
    expect([stories.labels.subject, stories.labels.source, stories.labels.answers]).toEqual(table.columns);
    expect(stories.stories.map((story) => [story.title, story.source, story.answers.join(", ")])).toEqual(table.rows);

    const [questions] = only(zones, "questions");
    expect(questions!.items).toEqual(interviewQuestions(section));
    expect(questions!.title).toBe(blocksOf(section, "heading")[0]!.text);

    // The narrative is a lead-in on its own: a note, in the handbook's words.
    const callouts = blocksOf(section, "callout");
    expect(only(zones, "note").map((note) => [note.label, note.text])).toEqual(callouts.map((callout) => [callout.label, callout.text]));
  });

  it("intro: the interview loop and the study method as sequences, the criteria by weight", () => {
    const { section, zones } = real("intro");
    const [table] = blocksOf(section, "table");
    const [criteria] = only(zones, "criteria");
    if (!table || !criteria) throw new Error("The intro needs its table of criteria");
    expect(criteria.rows.map((row) => [row.name, row.shows, row.weight])).toEqual(table.rows);
    expect([criteria.labels.name, criteria.labels.shows, criteria.labels.weight]).toEqual(table.columns);
    for (const row of criteria.rows) {
      expect(row.level, row.name).toBeGreaterThan(0);
      expect(row.level, row.name).toBeLessThanOrEqual(TOP_LEVEL);
    }
    // The same word always draws the same length of gauge.
    const byWord = new Map(criteria.rows.map((row) => [row.weight, row.level]));
    for (const row of criteria.rows) expect(byWord.get(row.weight)).toBe(row.level);
    expect(new Set(byWord.values()).size).toBe(byWord.size);

    const sequences = only(zones, "sequence");
    const [list] = blocksOf(section, "list").filter((block) => block.ordered);
    const loop = sequences.find((zone) => zone.steps.every((step) => step.lead));
    if (!list || !loop) throw new Error("The intro needs its interview loop");
    expect(loop.steps.map((step) => `${step.lead}: ${step.rest}`)).toEqual(list.items);

    // A lead-in that lists its steps is a sequence too; its other sentences stay beside it.
    const method = sequences.find((zone) => zone !== loop);
    const callout = blocksOf(section, "callout").find((block) => block.label === method?.title);
    if (!method || !callout) throw new Error("The intro needs a lead-in that lists its steps");
    expect(method.steps.length).toBeGreaterThanOrEqual(3);
    expect(`${method.steps.map((step) => step.rest).join(", ")}. ${method.after}`).toBe(callout.text);

    // The other lead-in is advice in prose: it stays a note, in the handbook's words.
    expect(only(zones, "note").length).toBe(blocksOf(section, "callout").length - 1);
  });

  it("leaves a section of plain text without a board", () => {
    const plain: Section = { id: "cheat-sheet", kind: "cheatsheet", title: "Text only", pages: [1, 1], summary: "Nothing to draw.", blocks: [{ type: "paragraph", text: "One paragraph." }, { type: "callout", label: "A note", text: "In prose." }] };
    expect(zonesOf(plain).map((zone) => zone.kind)).toEqual(["blocks", "note"]);
    expect(boardFor(plain)).toBeNull();
    // A table the board cannot read is left out; the zones around it are still drawn.
    const odd: Section = { ...plain, blocks: [{ type: "table", columns: ["A", "B", "C", "D"], rows: [["1", "2", "3", "4"]] }, { type: "heading", text: "Steps" }, { type: "list", ordered: true, items: ["First: do this.", "Second: do that."] }] };
    expect(boardFor(odd)?.map((zone) => zone.kind)).toEqual(["sequence"]);
  });
});
