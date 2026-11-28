// @vitest-environment jsdom
/*
 * The walkthrough on the real drawing.
 *
 * DiagramsPage.test.tsx puts a stand-in where the drawing goes, so it can only say which node the page asked
 * for. Nothing is replaced here: Mermaid draws the flowchart, and the tests read the marks that end up on
 * its nodes. They find a node by its label and never by its id, so they fail when Mermaid changes how it
 * names its nodes and the highlight can no longer find them.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import type { DiagramWithSource } from "../../lib/content.ts";
import { DiagramWalkthrough } from "./DiagramWalkthrough.tsx";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const release: DiagramWithSource = {
  id: "safe-release",
  title: "Releasing a new version safely",
  description: "How a new prompt or model version reaches users.",
  sectionIds: ["module-07"],
  steps: [
    { node: "new_version", title: "Start from a new version", detail: "A version is the prompt, the model and the retrieval config together." },
    { node: "eval_gate", title: "Offline eval gate", detail: "It has to pass the golden set before any traffic sees it." },
    { node: "canary", title: "Canary", detail: "Send 1-5% of traffic and watch the online metrics." },
    { node: "pin_version", title: "Pin the version", detail: "Pin it so that nothing changes underneath you." },
  ],
  // "shadow" is a node that no step names. Two nodes sit in a subgraph, as they do in half of the handbook's diagrams.
  source: [
    "flowchart TD",
    '  new_version["New version"]',
    '  eval_gate{"Passes the eval gate?"}',
    '  subgraph rollout["Roll-out"]',
    '    shadow["Shadow traffic"]',
    '    canary["Canary"]',
    "  end",
    '  pin_version["Pin the version"]',
    "  new_version --> eval_gate",
    '  eval_gate -- "yes" --> shadow',
    "  shadow --> canary",
    "  canary --> pin_version",
    "",
  ].join("\n"),
};

/* ---- What jsdom lacks ---- */

const tokens = document.createElement("style");

beforeAll(() => {
  // jsdom has no layout, and Mermaid measures every label before it places a node. Each one gets a fixed size.
  Object.defineProperty(SVGElement.prototype, "getBBox", { configurable: true, value: () => ({ x: 0, y: 0, width: 120, height: 40 }) });
  // Mermaid's theme is built from the theme's colours and refuses an empty one. Vitest loads no stylesheet, so the
  // colours are read from the theme file. They sit in Tailwind's @theme block, which jsdom does not know: each
  // "--color-name: #hex;" line is lifted out and set on the root.
  const theme = readFileSync(join(import.meta.dirname, "../../styles/app.css"), "utf8");
  const colours = theme.match(/--color-[\w-]+:\s*#[0-9a-fA-F]{3,8};/g) ?? [];
  if (colours.length === 0) throw new Error("No colours were found in src/styles/app.css.");
  tokens.textContent = `:root { ${colours.join(" ")} }`;
  document.head.append(tokens);
});
afterAll(() => {
  Reflect.deleteProperty(SVGElement.prototype, "getBBox");
  tokens.remove();
});

/* ---- Helpers ---- */

let container: HTMLElement;
let root: Root;

const text = (node: Element | null | undefined) => (node?.textContent ?? "").replace(/\s+/g, " ").trim();
const all = (selector: string) => Array.from(container.querySelectorAll<HTMLElement>(selector));
const one = (selector: string) => container.querySelector<HTMLElement>(selector);
const click = (name: string) => act(async () => all("button").find((candidate) => text(candidate) === name)!.click());

/** Mounts the walkthrough and waits until Mermaid has drawn the diagram. Mermaid loads on first use, which takes a second or two. */
async function open(diagram: DiagramWithSource) {
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  await act(async () => root.render(<DiagramWalkthrough diagram={diagram} />));

  const deadline = Date.now() + 20_000;
  while (!one('[role="img"]')) {
    const failure = one('[role="alert"]');
    if (failure) throw new Error(text(failure));
    if (Date.now() > deadline) throw new Error("Mermaid did not draw the diagram in 20 seconds.");
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 10));
    });
  }
}

const drawing = () => one('[role="img"]')!;
/** The walkthrough marks on every node of the drawing, by the node's label. The styles dim a node that has neither mark while the drawing is in walk mode. */
const marks = () =>
  Object.fromEntries(
    all("g.node").map((node) => [text(node), ["is-active", "is-visited"].filter((mark) => node.classList.contains(mark)).join(" ")]),
  );
const inWalkMode = () => drawing().classList.contains("diagram--walk");

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
});

/* ---- The tests ---- */

describe("the walkthrough on the real drawing", { timeout: 30_000 }, () => {
  it("draws every node, and marks or dims none while the whole diagram is shown", async () => {
    await open(release);
    expect(inWalkMode()).toBe(false);
    expect(marks()).toEqual({
      "New version": "",
      "Passes the eval gate?": "",
      "Shadow traffic": "",
      Canary: "",
      "Pin the version": "",
    });
  });

  it("lights the node of the current step and leaves the others to be dimmed", async () => {
    await open(release);
    await click("Start walkthrough");
    expect(inWalkMode()).toBe(true);
    expect(marks()).toEqual({
      "New version": "is-active is-visited",
      "Passes the eval gate?": "",
      "Shadow traffic": "",
      Canary: "",
      "Pin the version": "",
    });
  });

  it("moves the light with the step and keeps what is behind it at full strength", async () => {
    await open(release);
    await click("Start walkthrough");
    await click("Next step");
    expect(marks()).toEqual({
      "New version": "is-visited",
      "Passes the eval gate?": "is-active is-visited",
      "Shadow traffic": "",
      Canary: "",
      "Pin the version": "",
    });

    // "Shadow traffic" has no step of its own. It comes in once the gate that leads to it is behind you.
    await click("Next step");
    expect(marks()).toEqual({
      "New version": "is-visited",
      "Passes the eval gate?": "is-visited",
      "Shadow traffic": "is-visited",
      Canary: "is-active is-visited",
      "Pin the version": "",
    });

    await click("Previous step");
    expect(marks()).toEqual({
      "New version": "is-visited",
      "Passes the eval gate?": "is-active is-visited",
      "Shadow traffic": "",
      Canary: "",
      "Pin the version": "",
    });
  });

  it("clears every mark when the whole diagram is shown again", async () => {
    await open(release);
    await click("3Canary");
    expect(inWalkMode()).toBe(true);
    expect(marks()["Canary"]).toBe("is-active is-visited");

    await click("Show whole diagram");
    expect(inWalkMode()).toBe(false);
    expect(Object.values(marks())).toEqual(["", "", "", "", ""]);
  });
});
