// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { sections } from "../../lib/content.ts";
import { plainText } from "../../ui/index.ts";
import { PatternCards } from "./PatternCards.tsx";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

/** Every pattern table of the handbook, with the section it is in. */
const tables = sections.flatMap((section) => {
  const rows = section.blocks.flatMap((block) => (block.type === "patterns" ? block.rows : []));
  return rows.length > 0 ? [{ id: section.id, rows }] : [];
});

let host: HTMLDivElement;
let root: Root;

const show = (rows: (typeof tables)[number]["rows"], key?: string) => act(async () => root.render(<PatternCards key={key} rows={rows} />));
const cards = () => Array.from(host.querySelectorAll<HTMLButtonElement>("h3 > button"));
const turned = () => cards().map((card) => card.getAttribute("aria-expanded") === "true");
const count = () => host.querySelector("[role='status']")?.textContent;
const button = (name: string) => Array.from(host.querySelectorAll<HTMLButtonElement>("button")).find((candidate) => candidate.textContent?.trim() === name)!;
const press = (element: HTMLElement) => act(async () => element.click());
/** What a turned card shows under its name. */
const answer = (card: HTMLButtonElement) => document.getElementById(card.getAttribute("aria-controls") ?? "");

beforeEach(() => {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});

afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
});

describe("PatternCards", () => {
  it("has the handbook's pattern tables to work with", () => {
    expect(tables.length).toBeGreaterThan(0);
    for (const table of tables) expect(table.rows.length, table.id).toBeGreaterThan(1);
  });

  it("shows only the names until a card is turned", async () => {
    for (const { id, rows } of tables) {
      await show(rows, id);
      expect(cards().length, id).toBe(rows.length);
      expect(turned().some(Boolean), id).toBe(false);
      expect(count(), id).toBe(`0 of ${rows.length} cards turned`);
      rows.forEach((row, i) => {
        // The name of the button is the pattern; "Turn" beside it is for the eye, the state is in aria-expanded.
        expect(cards()[i]!.querySelector("span:not([aria-hidden])")?.textContent, id).toBe(plainText(row.pattern));
        expect(host.textContent, `${id}: ${row.pattern}`).not.toContain(plainText(row.useWhen));
        expect(host.textContent, `${id}: ${row.pattern}`).not.toContain(plainText(row.tradeOff));
      });
      expect(host.querySelector("dl")).toBeNull();
    }
  });

  it("turns a card to its two labelled faces, and keeps it turned while others are turned", async () => {
    const { rows } = tables[0]!;
    await show(rows);

    await press(cards()[1]!);
    expect(turned()).toEqual(rows.map((_, i) => i === 1));
    expect(count()).toBe(`1 of ${rows.length} cards turned`);
    const faces = Array.from(answer(cards()[1]!)!.querySelectorAll("dl > div"));
    expect(faces.map((face) => face.querySelector("dt")?.textContent)).toEqual(["Use when", "Trade-off"]);
    expect(faces.map((face) => face.querySelector("dd")?.textContent)).toEqual([plainText(rows[1]!.useWhen), plainText(rows[1]!.tradeOff)]);
    for (const face of faces) expect(face.querySelector("dt svg[aria-hidden='true']")).not.toBeNull();

    await press(cards()[0]!);
    expect(turned()).toEqual(rows.map((_, i) => i < 2));
    expect(count()).toBe(`2 of ${rows.length} cards turned`);

    // The same button covers the card again, and takes its answer out of the page.
    await press(cards()[1]!);
    expect(turned()).toEqual(rows.map((_, i) => i === 0));
    expect(host.textContent).not.toContain(plainText(rows[1]!.tradeOff));
    expect(host.textContent).toContain(plainText(rows[0]!.tradeOff));
  });

  it("shows all and covers all, and says how many are turned", async () => {
    for (const { id, rows } of tables) {
      await show(rows, id);
      expect(button("Cover all").getAttribute("aria-disabled"), id).toBe("true");
      expect(button("Show all").getAttribute("aria-disabled"), id).toBe("false");

      await press(button("Show all"));
      expect(turned().every(Boolean), id).toBe(true);
      expect(count(), id).toBe(`${rows.length} of ${rows.length} cards turned`);
      expect(host.querySelector("[role='img']")?.getAttribute("aria-label"), id).toBe(`Turned: ${rows.length} of ${rows.length}`);
      expect(button("Show all").getAttribute("aria-disabled"), id).toBe("true");
      // Every row of the handbook's table is on its card, word for word.
      rows.forEach((row, i) => {
        expect(answer(cards()[i]!)?.textContent, `${id}: ${row.pattern}`).toBe(`Use when${plainText(row.useWhen)}Trade-off${plainText(row.tradeOff)}`);
      });

      await press(button("Cover all"));
      expect(turned().some(Boolean), id).toBe(false);
      expect(count(), id).toBe(`0 of ${rows.length} cards turned`);
    }
  });

  it("leaves a card as it is when one of the two buttons has nothing to do", async () => {
    const { rows } = tables[0]!;
    await show(rows);
    await press(button("Cover all"));
    expect(turned().some(Boolean)).toBe(false);
    await press(cards()[2]!);
    await press(button("Cover all"));
    await press(button("Show all"));
    await press(button("Show all"));
    expect(turned().every(Boolean)).toBe(true);
  });
});
