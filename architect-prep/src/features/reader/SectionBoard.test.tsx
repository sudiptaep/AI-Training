// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getSection, type Section } from "../../lib/content.ts";
import { plainText } from "../../ui/index.ts";
import { SectionBoard } from "./SectionBoard.tsx";
import { boardFor, type Zone } from "./boards.ts";

// The real component needs a browser to lay the drawing out. The stand-in shows what it was asked to draw.
vi.mock("../../ui/MermaidDiagram.tsx", () => ({
  MermaidDiagram(props: { title: string }) {
    return <div data-testid="diagram" aria-label={props.title} />;
  },
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

type ZoneOf<K extends Zone["kind"]> = Extract<Zone, { kind: K }>;

let host: HTMLDivElement;
let root: Root;

/** Draws the board of a real section, and hands back what it was drawn from. */
async function show(id: string): Promise<{ section: Section; zones: Zone[] }> {
  const section = getSection(id);
  const zones = section ? boardFor(section) : null;
  if (!section || !zones) throw new Error(`${id} has no board`);
  await act(async () => {
    root.render(
      <MemoryRouter>
        <SectionBoard section={section} zones={zones} />
      </MemoryRouter>,
    );
  });
  return { section, zones };
}

const only = <K extends Zone["kind"]>(zones: Zone[], kind: K) => zones.filter((zone): zone is ZoneOf<K> => zone.kind === kind);
const all = <T extends Element = HTMLElement>(selector: string, within: ParentNode = host) => Array.from(within.querySelectorAll<T>(selector));
const text = (element: Element | null | undefined) => element?.textContent ?? "";
const press = (element: Element | undefined) =>
  act(async () => {
    if (!element) throw new Error("Nothing to press");
    (element as HTMLElement).click();
  });
/** The zone of the board under a heading. */
const zoneNamed = (title: string) => {
  const heading = all("h2").find((candidate) => text(candidate) === plainText(title));
  if (!heading) throw new Error(`No zone named ${title}`);
  return heading.closest("section")!;
};
const buttonNamed = (name: string, within: ParentNode = host) => all<HTMLButtonElement>("button", within).find((button) => text(button).trim() === name);
/** What a turned card or line shows. */
const answerOf = (button: Element) => document.getElementById(button.getAttribute("aria-controls") ?? "");

beforeEach(() => {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});

afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
});

describe("the cheat sheet board", () => {
  it("covers each rule of thumb until its tile is turned, then shows its figure large", async () => {
    const { zones } = await show("cheat-sheet");
    const [numbers] = only(zones, "tiles");
    const zone = zoneNamed(numbers!.title);
    const tiles = () => all<HTMLButtonElement>("h3 > button", zone);
    const status = () => text(zone.querySelector("[role='status']"));

    expect(text(zone.querySelector("header p"))).toBe(plainText(numbers!.note));
    expect(tiles().map((tile) => text(tile.querySelector("span:not([aria-hidden])")))).toEqual(numbers!.tiles.map((tile) => plainText(tile.prompt)));
    expect(tiles().every((tile) => tile.getAttribute("aria-expanded") === "false")).toBe(true);
    expect(status()).toBe(`0 of ${numbers!.tiles.length} tiles turned`);
    for (const tile of numbers!.tiles) expect(text(zone), tile.prompt).not.toContain(plainText(tile.figure?.after || tile.answer));

    const index = numbers!.tiles.findIndex((tile) => tile.figure?.before && tile.figure.after);
    const { figure } = numbers!.tiles[index]!;
    await press(tiles()[index]);
    expect(status()).toBe(`1 of ${numbers!.tiles.length} tiles turned`);
    const spans = all(":scope > p > span", answerOf(tiles()[index]!)!);
    // Three lines to the eye; read through, the rule in the handbook's order.
    expect(spans.map((span) => text(span).trim())).toEqual([plainText(figure!.before), figure!.figure, plainText(figure!.after)]);
    expect(text(answerOf(tiles()[index]!))).toBe(`${plainText(figure!.before)} ${figure!.figure} ${plainText(figure!.after)}`);

    await press(buttonNamed("Show all", zone));
    expect(status()).toBe(`${numbers!.tiles.length} of ${numbers!.tiles.length} tiles turned`);
    numbers!.tiles.forEach((tile, i) => {
      const shown = text(answerOf(tiles()[i]!));
      // A rule with no leading figure is shown whole.
      if (tile.figure) expect(shown).toContain(tile.figure.figure);
      else expect(shown).toBe(plainText(tile.answer));
    });
    await press(buttonNamed("Cover all", zone));
    expect(tiles().every((tile) => tile.getAttribute("aria-expanded") === "false")).toBe(true);
  });

  it("numbers the sentences and shelves the reading lists", async () => {
    const { zones } = await show("cheat-sheet");
    for (const cards of only(zones, "cards")) {
      const zone = zoneNamed(cards.title);
      const list = zone.querySelector(cards.style === "numbered" ? "ol" : "ul")!;
      expect(all(":scope > li", list).map((item) => text(item.querySelector("p")))).toEqual(cards.items.map((item) => plainText(item.lead ? `${item.lead}: ${item.rest}` : item.rest)));
      // The balloons repeat the numbers the list already gives a screen reader.
      expect(all(":scope > li > span", list).every((balloon) => balloon.getAttribute("aria-hidden") === "true")).toBe(true);
    }
    // Every heading on the board is one of the handbook's.
    expect(all("h2").map(text)).toEqual(zones.flatMap((zone) => ("title" in zone && zone.title ? [plainText(zone.title)] : [])));
  });
});

describe("the patterns catalog board", () => {
  it("maps each category with its patterns as chips, its count and its one-line rule", async () => {
    const { zones } = await show("patterns-catalog");
    const [map] = only(zones, "map");
    const plots = all("ol > li > article");
    expect(plots.length).toBe(map!.categories.length);
    plots.forEach((plot, i) => {
      const category = map!.categories[i]!;
      expect(text(plot.querySelector("h3"))).toBe(plainText(category.name));
      expect(all("ul > li", plot).map((chip) => text(chip))).toEqual(category.chips.map((chip) => plainText(chip.name)));
      expect(text(plot.querySelector("header > span:last-child"))).toBe(`${plainText(map!.labels.names)}: ${category.chips.length}`);
      expect(text(plot.querySelector(":scope > p"))).toBe(`${plainText(map!.labels.rule)}${plainText(category.rule)}`);
    });
    // The totals above the map, under the handbook's own column names.
    expect(text(host)).toContain(`${plainText(map!.labels.category)}${map!.categories.length}`);
    expect(text(host)).toContain(`${plainText(map!.labels.names)}${map!.total}`);
  });

  it("opens a chip only where the catalog says more about the pattern", async () => {
    const { zones } = await show("patterns-catalog");
    const [map] = only(zones, "map");
    const chips = map!.categories.flatMap((category) => category.chips);
    const glossed = chips.filter((chip) => chip.gloss);
    const buttons = all<HTMLButtonElement>("article ul button");
    expect(buttons.map((button) => text(button))).toEqual(glossed.map((chip) => plainText(chip.name)));
    expect(all("article ul > li").length).toBe(chips.length);

    for (const [i, chip] of glossed.entries()) {
      expect(text(host)).not.toContain(plainText(chip.gloss));
      expect(buttons[i]!.getAttribute("aria-expanded")).toBe("false");
      await press(buttons[i]);
      expect(buttons[i]!.getAttribute("aria-expanded")).toBe("true");
      // The first letter is raised for the eye; the words are the handbook's.
      expect(text(answerOf(buttons[i]!)).toLowerCase()).toBe(`the handbook adds${plainText(chip.gloss)}`.toLowerCase());
      await press(buttons[i]);
      expect(text(host)).not.toContain(plainText(chip.gloss));
    }
  });

  it("draws the anti-patterns as a list in redline", async () => {
    const { zones } = await show("patterns-catalog");
    const [cards] = only(zones, "cards");
    const list = zoneNamed(cards!.title).querySelector("ul")!;
    expect(list.getAttribute("data-style")).toBe("redline");
    expect(all(":scope > li", list).map((item) => text(item))).toEqual(cards!.items.map((item) => plainText(item.rest)));
    expect(all(":scope > li > svg[aria-hidden='true']", list).length).toBe(cards!.items.length);
  });
});

describe("the behavioral board", () => {
  const TOOL = "a[href='/practice/stories']";

  it("draws the answer structure as a strip of its four parts", async () => {
    const { zones } = await show("behavioral");
    const [structure] = only(zones, "structure");
    const strip = zoneNamed("Answer structure").querySelector("ol")!;
    expect(strip.getAttribute("aria-label")).toContain(structure!.acronym);
    const parts = all(":scope > li", strip);
    expect(parts.length).toBe(4);
    expect(parts.map((part) => text(part.querySelector("span:not([aria-hidden])")))).toEqual(structure!.parts);
    expect(parts.map((part) => text(part.querySelector("span[aria-hidden='true']"))).join("")).toBe(structure!.acronym);
  });

  it("gives each story a card with what it answers and a link to the practice tool", async () => {
    const { zones } = await show("behavioral");
    const [stories] = only(zones, "stories");
    const cards = all("ol > li > article");
    expect(cards.length).toBe(stories!.stories.length);
    cards.forEach((card, i) => {
      const story = stories!.stories[i]!;
      expect(text(card.querySelector("h3 > span:not([aria-hidden])"))).toBe(plainText(story.title));
      expect(all("ul > li", card).map((chip) => text(chip).toLowerCase())).toEqual(story.answers.map((answer) => plainText(answer).toLowerCase()));
      const link = card.querySelector(TOOL)!;
      expect(text(link)).toBe("Write this story");
      // A screen reader hears which story the link and the covered note belong to.
      expect(link.getAttribute("aria-describedby")).toBe(card.querySelector("h3")!.id);
      expect(card.querySelector("button")!.getAttribute("aria-describedby")).toBe(card.querySelector("h3")!.id);
    });
  });

  it("keeps the handbook's personal advice covered, and shows it only as a quotation", async () => {
    const { zones } = await show("behavioral");
    const [stories] = only(zones, "stories");
    const notes = only(zones, "note");
    const personal = [...stories!.stories.map((story) => story.source), ...notes.map((note) => note.text)].map(plainText);
    expect(personal.length).toBeGreaterThan(stories!.stories.length);
    // Nothing of it is on the board as it opens: not in a heading, a chip, a label or a link.
    for (const words of personal) expect(text(host)).not.toContain(words);
    expect(host.querySelector("blockquote")).toBeNull();

    const cards = all("ol > li > article");
    for (const [i, story] of stories!.stories.entries()) {
      const toggle = cards[i]!.querySelector("button")!;
      // The button is named by the handbook's own column heading.
      expect(text(toggle.querySelector("span:not([aria-hidden])"))).toBe(plainText(stories!.labels.source));
      await press(toggle);
      expect(text(answerOf(toggle)!.querySelector("blockquote"))).toBe(plainText(story.source));
      expect(text(answerOf(toggle)!.querySelector("figcaption"))).toBe("The handbook's words");
    }
    for (const note of notes) {
      const toggle = all<HTMLButtonElement>("h2 > button").find((button) => text(button.querySelector("span:not([aria-hidden])")) === plainText(note.label))!;
      expect(toggle.getAttribute("aria-expanded")).toBe("false");
      await press(toggle);
      expect(text(answerOf(toggle)!.querySelector("blockquote"))).toBe(plainText(note.text));
    }
    // Outside the quotations the board still says none of it.
    const outside = host.cloneNode(true) as HTMLElement;
    for (const quotation of all("blockquote", outside)) quotation.remove();
    for (const words of personal) expect(text(outside)).not.toContain(words);
  });

  it("gives each question a card, its answer pointer covered, and a link to the practice tool", async () => {
    const { zones } = await show("behavioral");
    const [questions] = only(zones, "questions");
    const zone = zoneNamed(questions!.title);
    const cards = all(":scope > ol > li", zone);
    expect(cards.length).toBe(questions!.items.length);
    for (const [i, item] of questions!.items.entries()) {
      const card = cards[i]!;
      const question = card.querySelector("p")!;
      expect(text(question)).toBe(plainText(item.question));
      expect(card.querySelector(TOOL)?.getAttribute("aria-describedby")).toBe(question.id);
      const toggle = card.querySelector("button");
      expect(Boolean(toggle), item.id).toBe(Boolean(item.pointer));
      if (!toggle) continue;
      expect(text(card)).not.toContain(plainText(item.pointer));
      await press(toggle);
      expect(text(answerOf(toggle))).toBe(plainText(item.pointer));
    }
    const [stories] = only(zones, "stories");
    expect(all(TOOL).length).toBe(stories!.stories.length + questions!.items.length);
  });
});

describe("the intro board", () => {
  it("draws the interview loop and the study method as numbered stops, in the handbook's order", async () => {
    const { zones } = await show("intro");
    const sequences = only(zones, "sequence");
    expect(sequences.length).toBe(2);
    for (const sequence of sequences) {
      const zone = zoneNamed(sequence.title);
      const stops = all(":scope > ol > li", zone);
      expect(stops.length).toBe(sequence.steps.length);
      stops.forEach((stop, i) => {
        const step = sequence.steps[i]!;
        expect(text(stop.querySelector("span[aria-hidden='true']"))).toBe(String(i + 1));
        expect(text(stop.querySelector("h3"))).toBe(plainText(step.lead));
        expect(text(stop.querySelector("p")).toLowerCase()).toBe(plainText(step.rest).toLowerCase());
      });
      // What the handbook says after listing the steps comes after them on the board too.
      expect(text(zone.querySelector(":scope > ol + p"))).toBe(plainText(sequence.after));
    }
  });

  it("draws what is judged with a gauge for its weight, and the plan as the handbook's own figure", async () => {
    const { section, zones } = await show("intro");
    const [criteria] = only(zones, "criteria");
    const rows = all(":scope > ul > li", zoneNamed(criteria!.title));
    expect(rows.length).toBe(criteria!.rows.length);
    rows.forEach((row, i) => {
      const criterion = criteria!.rows[i]!;
      expect(text(row.querySelector("h3"))).toBe(plainText(criterion.name));
      const [weight, shows] = all(":scope > p", row);
      expect(text(weight)).toBe(`${plainText(criteria!.labels.weight)}${plainText(criterion.weight)}`);
      expect(text(shows)).toBe(`${plainText(criteria!.labels.shows)}${plainText(criterion.shows)}`);
      // The gauge is the weight word again as a length, so it is for the eye only.
      const gauge = weight!.querySelector("span[aria-hidden='true']")!;
      const filled = all<HTMLElement>(":scope > span > span", gauge).reduce((sum, cell) => sum + Number.parseFloat(cell.style.width) / 100, 0);
      expect(filled).toBe(criterion.level);
    });

    const figures = section.blocks.filter((block) => block.type === "figure");
    expect(all("[data-testid='diagram']").length).toBe(figures.length);
    // The advice on positioning is personal: it stays covered until asked for.
    for (const note of only(zones, "note")) expect(text(host)).not.toContain(plainText(note.text));
  });
});
