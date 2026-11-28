import { describe, expect, it } from "vitest";
import { allTopics, type Topic } from "../../lib/content.ts";
import { ARC_OFFSETS, LINE_OFFSET, NODE_WIDTH, clutter, crossings, drawingBounds, edgeLabel, layoutDiagram, liveEdges, routeEdges } from "./layout.ts";

const diagram: Topic["diagram"] = {
  direction: "LR",
  nodes: [
    { id: "ask", label: "Question", kind: "user" },
    { id: "filter", label: "Filter", kind: "guard", note: "ACL" },
    { id: "index", label: "Index", kind: "data" },
    { id: "secret", label: "HR files", kind: "data" },
  ],
  edges: [
    { from: "ask", to: "filter" },
    { from: "filter", to: "index" },
    { from: "secret", to: "filter", style: "blocked", label: "denied" },
  ],
};

describe("layoutDiagram", () => {
  it("places every box without overlap, left to right or top to bottom", () => {
    for (const direction of ["LR", "TB"] as const) {
      const placed = layoutDiagram(diagram, direction);
      const boxes = diagram.nodes.map((node) => placed.positions[node.id]!);
      expect(boxes.every((box) => Number.isFinite(box.x) && Number.isFinite(box.y))).toBe(true);
      for (let i = 0; i < boxes.length; i++)
        for (let j = i + 1; j < boxes.length; j++) {
          const apart = Math.abs(boxes[i]!.x - boxes[j]!.x) >= NODE_WIDTH || Math.abs(boxes[i]!.y - boxes[j]!.y) >= 50;
          expect(apart).toBe(true);
        }
      expect(placed.width).toBeGreaterThan(0);
      expect(placed.height).toBeGreaterThan(0);
    }
    const across = layoutDiagram(diagram, "LR");
    expect(across.positions.index!.x).toBeGreaterThan(across.positions.ask!.x);
    const down = layoutDiagram(diagram, "TB");
    expect(down.positions.index!.y).toBeGreaterThan(down.positions.ask!.y);
  });

  it("keeps the main flow in order when a feedback line closes a loop", () => {
    const loop: Topic["diagram"] = {
      direction: "LR",
      nodes: [
        { id: "draft", label: "Draft", kind: "model" },
        { id: "check", label: "Validator", kind: "guard" },
        { id: "store", label: "Database", kind: "data" },
      ],
      edges: [
        { from: "check", to: "draft", label: "repair", style: "control" },
        { from: "draft", to: "check" },
        { from: "check", to: "store" },
      ],
    };
    const placed = layoutDiagram(loop);
    expect(placed.positions.draft!.x).toBeLessThan(placed.positions.check!.x);
    expect(placed.positions.check!.x).toBeLessThan(placed.positions.store!.x);
  });

  it("lays out every topic in the app", () => {
    for (const { topic } of allTopics) {
      const placed = layoutDiagram(topic.diagram);
      for (const node of topic.diagram.nodes) expect(placed.positions[node.id]).toBeDefined();
    }
  });
});

describe("liveEdges", () => {
  it("lights the lines that lead into the step's boxes from boxes already visited", () => {
    expect([...liveEdges(diagram, ["filter"], ["ask", "filter"])]).toEqual(["ask>filter"]);
    expect([...liveEdges(diagram, ["index"], ["ask", "filter", "index"])]).toEqual(["filter>index"]);
  });

  it("prefers the lines from the step before, and falls back to any visited box when there are none", () => {
    const fan: Topic["diagram"] = {
      direction: "LR",
      nodes: [
        { id: "a", label: "A", kind: "service" },
        { id: "b", label: "B", kind: "service" },
        { id: "out", label: "Out", kind: "data" },
      ],
      edges: [
        { from: "a", to: "out" },
        { from: "b", to: "out" },
      ],
    };
    // Both A and B have been visited, but the story came from B.
    expect([...liveEdges(fan, ["out"], ["a", "b", "out"], ["b"])]).toEqual(["b>out"]);
    // The step before was somewhere unconnected: any visited way in is shown.
    expect([...liveEdges(fan, ["out"], ["a", "out"], [])].sort()).toEqual(["a>out"]);
  });

  it("lights nothing into a box the scenario has not come from", () => {
    expect([...liveEdges(diagram, ["index"], ["index"])]).toEqual([]);
  });

  it("shows a blocked path being stopped when the step stands on its source", () => {
    expect([...liveEdges(diagram, ["secret"], ["secret"])]).toEqual(["secret>filter"]);
  });
});

describe("routeEdges", () => {
  const row: Topic["diagram"] = {
    direction: "LR",
    nodes: [
      { id: "a", label: "A", kind: "service" },
      { id: "b", label: "B", kind: "service" },
      { id: "c", label: "C", kind: "service" },
    ],
    edges: [
      { from: "a", to: "b" },
      { from: "b", to: "c" },
      { from: "a", to: "c", label: "skip" },
      { from: "c", to: "a", label: "retry", style: "control" },
    ],
  };

  it("sends a plain line out of the front of one box and into the back of the next", () => {
    const routes = routeEdges(row, layoutDiagram(row, "LR"), "LR");
    expect(routes.get("a>b")).toEqual({ from: "right", to: "left", offset: LINE_OFFSET, step: 0.5 });
    expect(routeEdges(row, layoutDiagram(row, "TB"), "TB").get("a>b")).toEqual({ from: "bottom", to: "top", offset: LINE_OFFSET, step: 0.5 });
  });

  it("takes a line round when a box lies between its two ends on the same row", () => {
    // Three boxes in a row by hand, so the middle one is certainly in the way.
    const placed = { positions: { a: { x: 0, y: 0 }, b: { x: 300, y: 0 }, c: { x: 600, y: 0 } }, width: 800, height: 60 };
    expect(routeEdges(row, placed, "LR").get("a>c")).toMatchObject({ from: "bottom", to: "bottom" });
    expect(routeEdges(row, placed, "LR").get("a>b")).toMatchObject({ from: "right", to: "left" });
  });

  it("takes a line that goes back against the flow round the other side", () => {
    const placed = { positions: { a: { x: 0, y: 0 }, b: { x: 300, y: 0 }, c: { x: 600, y: 0 } }, width: 800, height: 60 };
    expect(routeEdges(row, placed, "LR").get("c>a")).toEqual({ from: "top", to: "top", offset: ARC_OFFSETS[0], step: 0.5 });
    const down = { positions: { a: { x: 0, y: 0 }, b: { x: 0, y: 140 }, c: { x: 0, y: 280 } }, width: 200, height: 340 };
    expect(routeEdges(row, down, "TB").get("c>a")).toMatchObject({ from: "left", to: "left" });
    expect(routeEdges(row, down, "TB").get("a>c")).toMatchObject({ from: "right", to: "right" });
  });

  it("stands an arc further off when a box lies under the near one", () => {
    // "b" sits half a box above the row, straight in the path of the arc that takes "c" back to "a" over the top.
    const placed = { positions: { a: { x: 0, y: 0 }, b: { x: 300, y: -40 }, c: { x: 600, y: 0 } }, width: 800, height: 60 };
    const back: Topic["diagram"] = { ...row, edges: [{ from: "a", to: "b" }, { from: "b", to: "c" }, { from: "c", to: "a", style: "control" }] };
    const route = routeEdges(back, placed, "LR").get("c>a")!;
    // Either the arc goes over the top and clears the raised box, or it takes the free side underneath.
    if (route.from === "top") expect(route.offset).toBeGreaterThan(40 + 4);
    else expect(route).toMatchObject({ from: "bottom", to: "bottom" });
  });

  it("leaves room in the drawing for a line that goes round the outside", () => {
    const placed = { positions: { a: { x: 0, y: 0 }, b: { x: 300, y: 0 }, c: { x: 600, y: 0 } }, width: 796, height: 56 };
    const bounds = drawingBounds(row, placed, routeEdges(row, placed, "LR"));
    // The retry goes over the top and the skip underneath, so the drawing is taller than its row of boxes.
    expect(bounds.y).toBeLessThan(-ARC_OFFSETS[0]!);
    expect(bounds.y + bounds.height).toBeGreaterThan(56 + ARC_OFFSETS[0]!);
    expect(bounds.width).toBeGreaterThanOrEqual(796);
  });

  it("gives every line of every topic a route", () => {
    for (const { topic } of allTopics) {
      for (const direction of ["LR", "TB"] as const) {
        const routes = routeEdges(topic.diagram, layoutDiagram(topic.diagram, direction), direction);
        expect(routes.size).toBe(topic.diagram.edges.length);
      }
    }
  });

  it("draws no line of any topic behind a box, whichever way the design is turned", () => {
    for (const { topic } of allTopics) {
      for (const direction of ["LR", "TB"] as const) {
        expect(crossings(topic.diagram, direction), `${topic.id} drawn ${direction}`).toEqual([]);
      }
    }
  });

  it("moves a second arc further out so that two unrelated lines never lie along each other", () => {
    // Four boxes in a row. "c" feeds back to "a" and "d" feeds back to "b": at the same height the two arcs
    // would share the stretch above "b" and "c" and read as one line from "d" to "a".
    const loops: Topic["diagram"] = {
      direction: "LR",
      nodes: [...row.nodes, { id: "d", label: "D", kind: "service" }],
      edges: [
        { from: "a", to: "b" },
        { from: "b", to: "c" },
        { from: "c", to: "d" },
        { from: "c", to: "a", style: "control" },
        { from: "d", to: "b", style: "control" },
      ],
    };
    const placed = { positions: { a: { x: 0, y: 0 }, b: { x: 300, y: 0 }, c: { x: 600, y: 0 }, d: { x: 900, y: 0 } }, width: 1096, height: 56 };
    const routes = routeEdges(loops, placed, "LR");
    const first = routes.get("c>a")!;
    const second = routes.get("d>b")!;
    // Either they take different sides, or they stand at different distances.
    expect(first.from !== second.from || first.offset !== second.offset).toBe(true);
  });

  it("lets lines that fan into one box share their last stretch", () => {
    const fan: Topic["diagram"] = { direction: "LR", nodes: row.nodes, edges: [{ from: "a", to: "b" }, { from: "b", to: "c" }, { from: "c", to: "a", style: "control" }, { from: "b", to: "a", style: "control" }] };
    const placed = { positions: { a: { x: 0, y: 0 }, b: { x: 300, y: 0 }, c: { x: 600, y: 0 } }, width: 796, height: 56 };
    const routes = routeEdges(fan, placed, "LR");
    expect(routes.get("c>a")).toMatchObject({ from: "top", to: "top", offset: ARC_OFFSETS[0] });
    expect(routes.get("b>a")).toMatchObject({ from: "top", to: "top", offset: ARC_OFFSETS[0] });
  });

  it("writes a cross on a path the design stops, and nothing on a line with no label", () => {
    expect(edgeLabel({ style: "blocked" })).toBe("✕ blocked");
    expect(edgeLabel({ style: "blocked", label: "direct call" })).toBe("✕ direct call");
    expect(edgeLabel({ label: "top 5" })).toBe("top 5");
    expect(edgeLabel({})).toBeNull();
  });

  it("leaves room in the drawing for a label that is wider than its line", () => {
    const tall: Topic["diagram"] = { direction: "TB", nodes: row.nodes, edges: [{ from: "a", to: "b" }, { from: "b", to: "c" }, { from: "c", to: "a", label: "a rather long label", style: "control" }] };
    const placed = layoutDiagram(tall, "TB");
    const bounds = drawingBounds(tall, placed, routeEdges(tall, placed, "TB"));
    // The label sits on the arc that goes round the outside, so the drawing reaches past the boxes on that side.
    expect(bounds.x < 0 || bounds.x + bounds.width > placed.width).toBe(true);
  });

  it("draws no two lines of any topic along each other, whichever way the design is turned", () => {
    for (const { topic } of allTopics) {
      for (const direction of ["LR", "TB"] as const) {
        expect(clutter(topic.diagram, direction).shared, `${topic.id} drawn ${direction}`).toEqual([]);
      }
    }
  });
});
