// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { VERDICT_WORDS, factCheckOrder, factCheckToMarkdown, longDay } from "../../../shared/render.ts";
import { correctionsIn, factCheck, flagged, getSection, needsCare, sections, wasCorrected } from "../../lib/content.ts";
import { search } from "../../lib/handbookSearch.ts";
import { FactCheckPage } from "./FactCheckPage.tsx";
import { countsOf, filtersFor, shown } from "./factModel.ts";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLDivElement;
let root: Root;

beforeEach(() => {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

const mount = async (path = "/fact-check") => {
  await act(async () => {
    root.render(
      <MemoryRouter initialEntries={[path]}>
        <FactCheckPage />
      </MemoryRouter>,
    );
  });
};
const cards = () => Array.from(host.querySelectorAll<HTMLElement>('article[id^="fc-"]'));
const press = async (name: string) => {
  const button = Array.from(host.querySelectorAll("button")).find((b) => b.textContent?.startsWith(name));
  if (!button) throw new Error(`no button "${name}"`);
  await act(async () => button.click());
};
const plain = (text: string) => text.toLowerCase().replace(/[*`]/g, "").replace(/\s+/g, " ").trim();
/** Every string of a section, joined: what the reader shows of it. */
const textOf = (value: unknown): string =>
  typeof value === "string" ? value : Array.isArray(value) ? value.map(textOf).join("\n") : value && typeof value === "object" ? Object.values(value).map(textOf).join("\n") : "";

describe("the fact check as content", () => {
  it("exists, and every statement names a real section", () => {
    expect(factCheck).not.toBeNull();
    for (const item of factCheck!.items) expect(getSection(item.sectionId), item.id).toBeDefined();
  });

  it("puts what was flagged before what holds", () => {
    const order = factCheckOrder(factCheck!).map((item) => item.verdict);
    const firstHold = order.indexOf("holds");
    expect(order.slice(firstHold).every((verdict) => verdict === "holds")).toBe(true);
    expect(order.slice(0, firstHold).some((verdict) => verdict === "holds")).toBe(false);
  });

  it("writes a day in words", () => {
    expect(longDay("2026-11-27")).toBe("27 November 2026");
    expect(longDay("soon")).toBe("soon");
  });

  it("renders to Markdown with every statement, its verdict, its sources and its correction", () => {
    const markdown = factCheckToMarkdown(factCheck!);
    for (const item of factCheck!.items) {
      expect(markdown).toContain(`## ${item.topic}`);
      expect(markdown).toContain(`> ${item.handbook}`);
      if (item.corrected) expect(markdown).toContain(`> ${item.corrected}`);
      for (const source of item.sources) expect(markdown).toContain(`](${source.url})`);
    }
    expect(markdown).toContain(`**${VERDICT_WORDS.outdated}.**`);
  });
});

describe("the corrections", () => {
  const corrected = factCheck!.items.filter(wasCorrected);

  it("leave no flagged statement open", () => {
    expect(factCheck!.items.filter(needsCare)).toEqual([]);
    expect(corrected.length).toBe(factCheck!.items.filter(flagged).length);
    expect(factCheck!.correctedOn).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it("are what the handbook in the app now says, word for word", () => {
    for (const item of corrected) {
      const section = sections.find((entry) => entry.id === item.sectionId)!;
      expect(plain(textOf(section)), item.id).toContain(plain(item.corrected!));
    }
  });

  it("are never attached to a statement that holds", () => {
    for (const item of factCheck!.items.filter((entry) => !flagged(entry))) expect(item.corrected, item.id).toBeUndefined();
  });

  it("can be found again from the passage that carries them", () => {
    const serving = corrected.find((item) => item.id === "fc-tgi")!;
    expect(correctionsIn(serving.corrected!).map((item) => item.id)).toEqual(expect.arrayContaining(["fc-tgi", "fc-cloud-platform-names"]));
    // Bold markers in the handbook's text do not hide a correction.
    expect(correctionsIn(`**Serving engines**: ${serving.corrected!.replace("Serving engines: ", "")}`).length).toBeGreaterThan(0);
    expect(correctionsIn("A sentence the check never touched.")).toEqual([]);
  });
});

describe("counting and filtering", () => {
  const items = [{ verdict: "holds" }, { verdict: "imprecise", corrected: "x" }, { verdict: "outdated" }, { verdict: "holds" }] as const;

  it("counts each verdict", () => {
    expect(countsOf([...items])).toEqual({ holds: 2, imprecise: 1, outdated: 1, wrong: 0, unconfirmed: 0 });
  });

  it("splits what holds, what was corrected and what is still open", () => {
    expect(shown([...items], "all")).toHaveLength(4);
    expect(shown([...items], "holds")).toHaveLength(2);
    expect(shown([...items], "corrected").map((item) => item.verdict)).toEqual(["imprecise"]);
    expect(shown([...items], "open").map((item) => item.verdict)).toEqual(["outdated"]);
  });

  it("offers no filter that would show nothing", () => {
    expect(filtersFor([...items]).map((entry) => entry.id)).toEqual(["all", "corrected", "open", "holds"]);
    expect(filtersFor([{ verdict: "holds" }, { verdict: "wrong", corrected: "x" }]).map((entry) => entry.id)).toEqual(["all", "corrected", "holds"]);
  });
});

describe("the fact-check page", () => {
  it("shows every statement with the PDF's words, the corrected words, what is true now and what to say", async () => {
    await mount();
    expect(host.querySelector("h1")?.textContent).toBe("Handbook fact check");
    expect(cards()).toHaveLength(factCheck!.items.length);
    const first = factCheckOrder(factCheck!)[0]!;
    const card = host.querySelector(`#${first.id}`)!;
    const quotes = Array.from(card.querySelectorAll("blockquote")).map((quote) => quote.textContent);
    expect(quotes).toEqual([first.handbook, first.corrected]);
    expect(card.textContent).toContain("Corrected in the handbook");
    expect(card.textContent).toContain(first.now);
    expect(card.textContent).toContain(first.say);
    expect(card.querySelector(`a[href="/handbook/${first.sectionId}?view=text"]`)).not.toBeNull();
  });

  it("shows one quotation for a statement that holds", async () => {
    await mount();
    const holds = factCheck!.items.find((item) => item.verdict === "holds")!;
    const card = host.querySelector(`#${holds.id}`)!;
    expect(card.querySelectorAll("blockquote")).toHaveLength(1);
    expect(card.textContent).not.toContain("Corrected in the handbook");
  });

  it("opens each source in a new tab, and says so", async () => {
    await mount();
    const link = host.querySelector<HTMLAnchorElement>('article a[target="_blank"]')!;
    expect(link.rel).toBe("noreferrer");
    expect(link.textContent).toContain("opens in a new tab");
  });

  it("filters to what was corrected, and back", async () => {
    await mount();
    const corrected = factCheck!.items.filter(wasCorrected).length;
    await press("Corrected");
    expect(cards()).toHaveLength(corrected);
    expect(host.querySelector('[role="status"]')?.textContent).toContain(`Showing ${corrected} of ${factCheck!.items.length}`);
    await press("Holds");
    expect(cards()).toHaveLength(factCheck!.items.length - corrected);
    await press("All");
    expect(cards()).toHaveLength(factCheck!.items.length);
    // With nothing left open, there is no button for it.
    expect(Array.from(host.querySelectorAll("button")).some((button) => button.textContent?.startsWith("Still to correct"))).toBe(false);
  });

  it("gives every statement an id that a link can land on", async () => {
    const target = factCheck!.items.find((item) => item.verdict === "holds")!;
    await mount(`/fact-check#${target.id}`);
    expect(host.querySelector(`#${target.id}`)).not.toBeNull();
  });
});

describe("the fact check in handbook search", () => {
  it("is found beside the handbook's own passage, with a link to the statement", () => {
    const results = search("Digital Omnibus provisional agreement high-risk obligations", { limit: 8 });
    const hit = results.find((result) => result.passage.group === "fact-check");
    expect(hit, "a fact-check passage among the results").toBeDefined();
    expect(hit!.passage.href).toMatch(/^\/fact-check#fc-/);
    expect(hit!.passage.body).toContain("The handbook in the app now says");
  });
});
