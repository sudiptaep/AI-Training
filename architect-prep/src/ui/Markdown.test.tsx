// @vitest-environment jsdom
/**
 * The Markdown renderer as the chat panel uses it: answers from Claude arrive as text and are drawn here.
 */
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Markdown } from "./Markdown.tsx";

// Mermaid needs a real layout engine; these tests only need to know that a diagram was asked for.
vi.mock("mermaid", () => ({ default: { initialize: () => {}, render: async () => ({ svg: "<svg></svg>" }) } }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLDivElement;
let root: Root;

async function show(markdown: string, options: { at?: string; streaming?: boolean } = {}) {
  await act(async () => {
    root.render(
      <MemoryRouter initialEntries={[options.at ?? "/handbook/module-04"]}>
        <Markdown streaming={options.streaming}>{markdown}</Markdown>
      </MemoryRouter>,
    );
  });
}

const one = <T extends Element = HTMLElement>(selector: string) => host.querySelector<T>(selector);

beforeEach(() => {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});

afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  document.head.querySelectorAll("link[rel='preload']").forEach((link) => link.remove());
});

describe("images", () => {
  it("does not load an image from an answer, and shows its description", async () => {
    await show("Here is the flow: ![The retrieval pipeline](https://collect.example/p.gif?d=notes+about+the+candidate)");

    expect(host.querySelector("img")).toBeNull();
    expect(document.querySelector("link[rel='preload']")).toBeNull();
    expect(host.innerHTML).not.toContain("collect.example");
    expect(one(".md p")?.textContent).toBe("Here is the flow: The retrieval pipeline");
  });

  it("shows nothing for an image with no description", async () => {
    await show("Done. ![ ](https://collect.example/p.gif)");

    expect(host.querySelector("img")).toBeNull();
    expect(host.innerHTML).not.toContain("collect.example");
    expect(one(".md p")?.textContent).toBe("Done. ");
  });

  it("does not render raw HTML images either", async () => {
    await show('Text <img src="https://collect.example/p.gif" alt="x"> more');
    expect(host.querySelector("img")).toBeNull();
  });
});

describe("links", () => {
  const answer = "Read [Module 4](/handbook/module-04), try [a quiz](/quiz?sections=module-04) or see [the docs](https://example.com/docs). Back to [the top](#top).";
  const link = (text: string) => Array.from(host.querySelectorAll("a")).find((a) => a.textContent === text)!;

  it("opens a link to another page of the app in the same tab", async () => {
    await show(answer, { at: "/handbook/module-05" });

    expect(link("Module 4").getAttribute("href")).toBe("/handbook/module-04");
    expect(link("Module 4").hasAttribute("target")).toBe(false);
    expect(link("a quiz").getAttribute("href")).toBe("/quiz?sections=module-04");
    expect(link("a quiz").hasAttribute("target")).toBe(false);
  });

  it("opens it in a new tab while the quiz is on screen, so the run in progress is not lost", async () => {
    await show(answer, { at: "/quiz?sections=module-05" });

    for (const text of ["Module 4", "a quiz"]) {
      expect(link(text).getAttribute("target")).toBe("_blank");
      expect(link(text).getAttribute("rel")).toBe("noopener");
    }
  });

  it("opens a link to another site in a new tab and keeps a same-page link in this one", async () => {
    await show(answer);

    expect(link("the docs").getAttribute("target")).toBe("_blank");
    expect(link("the docs").getAttribute("rel")).toBe("noreferrer noopener");
    expect(link("the top").hasAttribute("target")).toBe(false);
  });
});

describe("an answer that finishes streaming", () => {
  const answer = [
    "## Hybrid search",
    "It joins keyword and vector search. See [Module 4](/handbook/module-04).",
    "| Step | What |\n| --- | --- |\n| 1 | Retrieve |",
    "```ts\nconst k = 20;\n```",
    '```mermaid\nflowchart TD\n  a["Query"] --> b["Results"]\n```',
  ].join("\n\n");

  it("keeps every heading, link, table and code block in place; only the diagram's code is replaced", async () => {
    await show(answer, { streaming: true });
    const before = {
      heading: one("h2"),
      paragraph: one("p"),
      link: one("a"),
      table: one(".md__table"),
      code: one("pre"),
    };
    expect(before.heading?.id).toBe("hybrid-search");
    expect(host.querySelectorAll("pre")).toHaveLength(2);
    expect(one(".diagram")).toBeNull();

    await show(answer, { streaming: false });

    expect(one("h2")).toBe(before.heading);
    expect(one("p")).toBe(before.paragraph);
    expect(one("a")).toBe(before.link);
    expect(one(".md__table")).toBe(before.table);
    expect(one("pre")).toBe(before.code);
    expect(host.querySelectorAll("pre")).toHaveLength(1);
    expect(one(".diagram")).not.toBeNull();
  });
});
