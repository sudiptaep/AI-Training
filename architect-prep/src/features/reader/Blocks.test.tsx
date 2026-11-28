// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { diagrams } from "../../lib/content.ts";
import { BlockView, type ContentBlock } from "./Blocks.tsx";

// The real component needs a browser to lay the drawing out. The stand-in shows what it was asked to draw.
vi.mock("../../ui/MermaidDiagram.tsx", () => ({
  MermaidDiagram(props: { source: string; title: string; activeNode?: string; visitedNodes?: string[] }) {
    return <div data-testid="diagram" aria-label={props.title} data-active={props.activeNode} data-visited={props.visitedNodes?.join(" ")} />;
  },
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLDivElement;
let root: Root;

async function show(block: ContentBlock) {
  await act(async () => {
    root.render(
      <MemoryRouter>
        <BlockView block={block} />
      </MemoryRouter>,
    );
  });
}

beforeEach(() => {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});

afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
});

describe("a handbook figure", () => {
  const diagram = diagrams[0];
  if (!diagram) throw new Error("These tests need one diagram in content/diagrams");
  const figure = {
    type: "figure" as const,
    title: "Every request passes the **gateway**",
    caption: "5 layers",
    description: "Five boxes, stacked. The second is the only highlighted box.",
    diagramId: diagram.id,
  };
  const drawing = () => host.querySelector<HTMLElement>("[data-testid='diagram']");

  it("marks the node its block says the handbook's figure highlights, and asks for nothing to be dimmed", async () => {
    const node = diagram.steps[0]!.node;
    const highlighted = { ...figure, highlightNode: node };
    await show(highlighted);
    expect(drawing()?.dataset.active).toBe(node);
    // A list of visited nodes would turn the figure into a walkthrough, with every other node dimmed.
    expect(drawing()?.dataset.visited).toBeUndefined();
  });

  it("marks no node when its block names none", async () => {
    await show(figure);
    expect(drawing()?.getAttribute("aria-label")).toBe("Every request passes the gateway");
    expect(drawing()?.dataset.active).toBeUndefined();
    expect(drawing()?.dataset.visited).toBeUndefined();
  });
});
