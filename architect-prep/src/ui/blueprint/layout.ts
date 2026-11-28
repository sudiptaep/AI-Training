/**
 * Places the boxes of a topic's design diagram. The content only says what connects to what;
 * dagre works out ranks and positions, so no diagram carries coordinates.
 */
import dagre from "@dagrejs/dagre";
import { getSmoothStepPath, type Position } from "@xyflow/system";
import type { Topic } from "../../lib/content.ts";

export const NODE_WIDTH = 196;
export const NODE_HEIGHT = 56;
export const NODE_HEIGHT_WITH_NOTE = 72;

export type Direction = "LR" | "TB";
export type Placed = { positions: Record<string, { x: number; y: number }>; width: number; height: number };

export function layoutDiagram(diagram: Topic["diagram"], direction: Direction = diagram.direction): Placed {
  const graph = new dagre.graphlib.Graph();
  // Room between ranks for the labels on the lines.
  graph.setGraph({ rankdir: direction, nodesep: direction === "LR" ? 34 : 44, ranksep: direction === "LR" ? 104 : 62, marginx: 16, marginy: 30 });
  graph.setDefaultEdgeLabel(() => ({}));
  for (const node of diagram.nodes) {
    graph.setNode(node.id, { width: NODE_WIDTH, height: node.note ? NODE_HEIGHT_WITH_NOTE : NODE_HEIGHT });
  }
  // The main flow decides the ranks. A line that would close a loop (a retry, a feedback line) is still drawn,
  // but it is kept out of the placing: otherwise dagre may turn the main flow round to break the cycle.
  const next = new Map<string, string[]>(diagram.nodes.map((node) => [node.id, []]));
  const reaches = (start: string, target: string): boolean => {
    const seen = new Set<string>();
    const stack = [start];
    while (stack.length > 0) {
      const id = stack.pop()!;
      if (id === target) return true;
      if (seen.has(id)) continue;
      seen.add(id);
      stack.push(...(next.get(id) ?? []));
    }
    return false;
  };
  const order = { flow: 0, blocked: 1, control: 2 } as const;
  const byImportance = [...diagram.edges].sort((a, b) => order[a.style ?? "flow"] - order[b.style ?? "flow"]);
  for (const edge of byImportance) {
    if (reaches(edge.to, edge.from)) continue;
    next.get(edge.from)?.push(edge.to);
    // A blocked or control line must not pull its source into the main flow's ranks, so it weighs less.
    graph.setEdge(edge.from, edge.to, { weight: edge.style && edge.style !== "flow" ? 1 : 3 });
  }
  dagre.layout(graph);

  const positions: Placed["positions"] = {};
  for (const node of diagram.nodes) {
    const placed = graph.node(node.id);
    // dagre gives centres; the canvas wants the top-left corner.
    positions[node.id] = { x: placed.x - placed.width / 2, y: placed.y - placed.height / 2 };
  }
  const size = graph.graph();
  return { positions, width: size.width ?? 0, height: size.height ?? 0 };
}

/**
 * The edges a scenario step sets in motion, as "from>to" keys: the lines that arrive at a box lit by this step.
 * Lines from the step just before (or between this step's own boxes) come first, because that is where the story
 * came from. Only when there are none do lines from any box visited earlier light, so a step that returns to an
 * old part of the design still shows a way in. `previous` defaults to everything visited; `trouble` says whether
 * the step is a problem or a fix, which is when a blocked path is shown being stopped.
 */
export function liveEdges(diagram: Topic["diagram"], current: string[], visited: string[], previous: string[] = visited, trouble = true): Set<string> {
  const now = new Set(current);
  const into = (from: Set<string>) => diagram.edges.filter((edge) => now.has(edge.to) && from.has(edge.from)).map((edge) => `${edge.from}>${edge.to}`);
  const near = into(new Set([...previous, ...current]));
  const live = new Set(near.length > 0 ? near : into(new Set([...visited, ...current])));
  for (const edge of diagram.edges) {
    // A blocked path is shown being stopped when the step stands on its source and the step is about trouble
    // (something going wrong, or the fix), or when the step lights both of its ends.
    if (edge.style === "blocked" && now.has(edge.from) && (trouble || now.has(edge.to))) live.add(`${edge.from}>${edge.to}`);
  }
  return live;
}

export type Side = "left" | "right" | "top" | "bottom";
/**
 * How one line is drawn: the side of each box it leaves and arrives at, how far it stands off them, and where
 * between the two a stepped line turns (0.5 is half-way).
 */
export type Route = { from: Side; to: Side; offset: number; step: number };
export type Bounds = { x: number; y: number; width: number; height: number };
type Box = { id: string; x: number; y: number; w: number; h: number };
type Point = { x: number; y: number };
type Rect = { x: number; y: number; w: number; h: number };
type DiagramEdge = Topic["diagram"]["edges"][number];
/** A line as drawn: its corners, and the room its label takes (none when it has no label). */
type Drawn = { from: string; to: string; points: Point[]; label: Rect | null };

/** How far a line stands off the box it leaves. */
export const LINE_OFFSET = 20;
/** A line that arcs round (out and in on the same side) stands further off: as far as it takes to clear what lies between. */
export const ARC_OFFSETS = [26, 44, 62, 80, 98, 116, 134, 152];
/** Where a stepped line may turn, tried in this order when the half-way turn would lie on another line. */
const STEP_POSITIONS = [0.5, 0.3, 0.7];

/** How close a line may pass to a box that is not one of its ends before it counts as running behind it. */
const CLEARANCE = 4;
/** Two lines that run along each other for at least this far read as one line. */
const SHARED_RUN = 24;

/** The room a line's label takes, estimated from its text: the stylesheet sets 10.5px condensed type and wraps at 92px. */
const LABEL = { perChar: 5.4, padding: 12, maxWidth: 92, lineHeight: 12, frame: 4 };

/** The words written on a line: its label, and a cross on a path the design stops. */
export function edgeLabel(edge: Pick<DiagramEdge, "label" | "style">): string | null {
  if (edge.style === "blocked") return `✕ ${edge.label ?? "blocked"}`;
  return edge.label ?? null;
}

function labelRect(words: string | null, at: Point): Rect | null {
  if (!words) return null;
  const wide = words.length * LABEL.perChar;
  const lines = Math.max(1, Math.ceil(wide / (LABEL.maxWidth - LABEL.padding)));
  const w = Math.min(LABEL.maxWidth, wide + LABEL.padding);
  const h = lines * LABEL.lineHeight + LABEL.frame;
  return { x: at.x - w / 2, y: at.y - h / 2, w, h };
}

const overlap = (a: Rect, b: Rect, grow = 0) => a.x < b.x + b.w + grow && a.x + a.w > b.x - grow && a.y < b.y + b.h + grow && a.y + a.h > b.y - grow;

function boxesOf(diagram: Topic["diagram"], placed: Placed): Box[] {
  return diagram.nodes.map((node) => {
    const at = placed.positions[node.id] ?? { x: 0, y: 0 };
    return { id: node.id, x: at.x, y: at.y, w: NODE_WIDTH, h: node.note ? NODE_HEIGHT_WITH_NOTE : NODE_HEIGHT };
  });
}

function anchor(box: Box, side: Side): Point {
  if (side === "left") return { x: box.x, y: box.y + box.h / 2 };
  if (side === "right") return { x: box.x + box.w, y: box.y + box.h / 2 };
  if (side === "top") return { x: box.x + box.w / 2, y: box.y };
  return { x: box.x + box.w / 2, y: box.y + box.h };
}

/** A line as the canvas draws it: the same stepped path with square corners, and where its label sits. */
function draw(edge: DiagramEdge, a: Box, b: Box, route: Route): Drawn {
  const from = anchor(a, route.from);
  const to = anchor(b, route.to);
  const [path, labelX, labelY] = getSmoothStepPath({
    sourceX: from.x,
    sourceY: from.y,
    sourcePosition: route.from as Position,
    targetX: to.x,
    targetY: to.y,
    targetPosition: route.to as Position,
    borderRadius: 0,
    offset: route.offset,
    stepPosition: route.step,
  });
  const points: Point[] = [];
  for (const match of path.matchAll(/(-?\d+(?:\.\d+)?)[ ,](-?\d+(?:\.\d+)?)/g)) points.push({ x: Number(match[1]), y: Number(match[2]) });
  return { from: edge.from, to: edge.to, points, label: labelRect(edgeLabel(edge), { x: labelX, y: labelY }) };
}

/** Does any stretch of the line pass through the box, grown (or, when negative, shrunk) by `grow`? */
function passes(points: Point[], box: Box, grow: number): boolean {
  const left = box.x - grow;
  const right = box.x + box.w + grow;
  const top = box.y - grow;
  const bottom = box.y + box.h + grow;
  for (let i = 1; i < points.length; i++) {
    const p = points[i - 1]!;
    const q = points[i]!;
    // Every stretch runs straight along one axis, so it meets the box exactly when their extents overlap.
    if (Math.max(p.x, q.x) > left && Math.min(p.x, q.x) < right && Math.max(p.y, q.y) > top && Math.min(p.y, q.y) < bottom) return true;
  }
  return false;
}

/** The boxes a line runs behind: any other box, or the inside of one of its own two. */
function behind(line: Drawn, boxes: Box[]): string[] {
  return boxes.filter((box) => passes(line.points, box, box.id === line.from || box.id === line.to ? -3 : CLEARANCE)).map((box) => box.id);
}

/** Do two lines run along each other far enough to read as one? Lines that fan out of one box, or into one, may share their first stretch. */
function sharesRun(a: Drawn, b: Drawn): boolean {
  if (a.from === b.from || a.to === b.to) return false;
  for (let i = 1; i < a.points.length; i++) {
    const p = a.points[i - 1]!;
    const q = a.points[i]!;
    for (let j = 1; j < b.points.length; j++) {
      const r = b.points[j - 1]!;
      const s = b.points[j]!;
      const level = p.y === q.y && r.y === s.y && Math.abs(p.y - r.y) <= 3;
      const upright = p.x === q.x && r.x === s.x && Math.abs(p.x - r.x) <= 3;
      if (level && Math.min(Math.max(p.x, q.x), Math.max(r.x, s.x)) - Math.max(Math.min(p.x, q.x), Math.min(r.x, s.x)) >= SHARED_RUN) return true;
      if (upright && Math.min(Math.max(p.y, q.y), Math.max(r.y, s.y)) - Math.max(Math.min(p.y, q.y), Math.min(r.y, s.y)) >= SHARED_RUN) return true;
    }
  }
  return false;
}

/** What is wrong with a line as drawn, given the lines already down. */
function faults(line: Drawn, boxes: Box[], drawn: Drawn[]): { behind: number; shared: number; label: number } {
  let label = 0;
  if (line.label) {
    // React Flow paints boxes above labels, so a label under a box loses its edge.
    label += boxes.filter((box) => overlap(line.label!, { x: box.x, y: box.y, w: box.w, h: box.h }, 2)).length;
    label += drawn.filter((other) => other.label && overlap(line.label!, other.label, 2)).length;
  }
  return { behind: behind(line, boxes).length, shared: drawn.filter((other) => sharesRun(line, other)).length, label };
}

const STYLE_ORDER = { flow: 0, blocked: 1, control: 2 } as const;

/**
 * How each line is drawn, and the lines themselves.
 *
 * The plain case is out of the front of one box and into the back of the next. When that would run behind a box,
 * lie along another line or put its label under a box, the line is drawn another way: the ways are tried in a fixed
 * order (a different turning point, round the outside, an arc standing further off) and the plainest one with
 * nothing wrong is taken; failing that, the one with the least wrong. The main flow is drawn first, so it keeps the
 * plain routes and the feedback lines go round it. A line that goes back against the flow always goes round the
 * outside, and a line between two boxes of the same rank joins their facing sides.
 */
function route(diagram: Topic["diagram"], placed: Placed, direction: Direction): { routes: Map<string, Route>; drawn: Map<string, Drawn>; boxes: Box[] } {
  const across = direction === "LR";
  const boxes = boxesOf(diagram, placed);
  const byId = new Map(boxes.map((box) => [box.id, box]));
  const routes = new Map<string, Route>();
  const drawn = new Map<string, Drawn>();
  const [front, back, low, high] = (across ? ["right", "left", "top", "bottom"] : ["bottom", "top", "left", "right"]) as [Side, Side, Side, Side];
  const inOrder = diagram.edges.map((edge, i) => ({ edge, i })).sort((x, y) => STYLE_ORDER[x.edge.style ?? "flow"] - STYLE_ORDER[y.edge.style ?? "flow"] || x.i - y.i);

  for (const { edge } of inOrder) {
    const a = byId.get(edge.from);
    const b = byId.get(edge.to);
    if (!a || !b) continue;
    // "main" is the axis the flow runs along; "cross" is the other one.
    const aMain = across ? a.x : a.y;
    const bMain = across ? b.x : b.y;
    const aCross = across ? a.y : a.x;
    const bCross = across ? b.y : b.x;
    const depth = across ? a.w : Math.min(a.h, b.h);
    // The side of each box that faces the other across the flow.
    const [near, far] = bCross >= aCross ? [high, low] : [low, high];
    let ways: [Side, Side][];

    if (bMain - aMain >= depth) {
      // Forward.
      ways = [
        [front, back],
        [high, high],
        [low, low],
        [front, far],
        [near, back],
        [front, near],
        [far, back],
      ];
    } else if (aMain - bMain >= depth) {
      // Back against the flow: round the outside.
      ways = [
        [low, low],
        [high, high],
        [back, far],
        [near, front],
      ];
    } else {
      // Same rank: straight between the facing sides, else round the front or the back.
      ways = [
        [near, far],
        [front, front],
        [back, back],
      ];
    }
    // Last resort: every other pair of sides, so that an awkward line is still preferred to one behind a box.
    for (const from of [front, high, low, back]) {
      for (const to of [back, high, low, front]) {
        if (!ways.some((way) => way[0] === from && way[1] === to)) ways.push([from, to]);
      }
    }

    const others = [...drawn.values()];
    let best: Route | null = null;
    let bestLine: Drawn | null = null;
    let bestCost = Infinity;
    search: for (const [i, [from, to]] of ways.entries()) {
      // An arc can stand further off; a stepped line can turn at another point. Each is one more thing to try.
      const variants: { offset: number; step: number }[] = from === to ? ARC_OFFSETS.map((offset) => ({ offset, step: 0.5 })) : STEP_POSITIONS.map((step) => ({ offset: LINE_OFFSET, step }));
      for (const [j, variant] of variants.entries()) {
        const candidate: Route = { from, to, ...variant };
        const line = draw(edge, a, b, candidate);
        const wrong = faults(line, boxes, others);
        // Behind a box outweighs everything, then lying along another line, then a label in the way; after that
        // the order of the ways above, and how far from plain the variant is.
        const cost = wrong.behind * 1000 + wrong.shared * 100 + wrong.label * 40 + i + j * 1.5;
        if (cost < bestCost) {
          best = candidate;
          bestLine = line;
          bestCost = cost;
        }
        // Nothing wrong and nothing plainer left to try.
        if (cost < 40 && j === 0) break search;
        if (cost < 40) break;
      }
    }
    if (best && bestLine) {
      const key = `${edge.from}>${edge.to}`;
      routes.set(key, best);
      drawn.set(key, bestLine);
    }
  }
  return { routes, drawn, boxes };
}

/** How each line of a diagram is drawn, as "from>to" keys. */
export function routeEdges(diagram: Topic["diagram"], placed: Placed, direction: Direction): Map<string, Route> {
  return route(diagram, placed, direction).routes;
}

/** The room the whole drawing takes, lines and their labels included: an arc may stand outside the boxes. */
export function drawingBounds(diagram: Topic["diagram"], placed: Placed, routes: Map<string, Route>): Bounds {
  const byId = new Map(boxesOf(diagram, placed).map((box) => [box.id, box]));
  let left = 0;
  let top = 0;
  let right = placed.width;
  let bottom = placed.height;
  // Room for the stroke and the arrowhead.
  const pad = 10;
  for (const edge of diagram.edges) {
    const a = byId.get(edge.from);
    const b = byId.get(edge.to);
    const chosen = routes.get(`${edge.from}>${edge.to}`);
    if (!a || !b || !chosen) continue;
    const line = draw(edge, a, b, chosen);
    for (const point of line.points) {
      left = Math.min(left, point.x - pad);
      top = Math.min(top, point.y - pad);
      right = Math.max(right, point.x + pad);
      bottom = Math.max(bottom, point.y + pad);
    }
    if (line.label) {
      left = Math.min(left, line.label.x - 4);
      top = Math.min(top, line.label.y - 4);
      right = Math.max(right, line.label.x + line.label.w + 4);
      bottom = Math.max(bottom, line.label.y + line.label.h + 4);
    }
  }
  return { x: left, y: top, width: right - left, height: bottom - top };
}

/** Every place where a line still runs behind a box, for the content check: "from>to" with the boxes it passes. */
export function crossings(diagram: Topic["diagram"], direction: Direction): { edge: string; boxes: string[] }[] {
  const { drawn, boxes } = route(diagram, layoutDiagram(diagram, direction), direction);
  const found: { edge: string; boxes: string[] }[] = [];
  for (const [key, line] of drawn) {
    const hit = behind(line, boxes);
    if (hit.length > 0) found.push({ edge: key, boxes: hit });
  }
  return found;
}

/** What else is still untidy in a drawing: pairs of lines that lie along each other, and labels under a box or on another label. */
export function clutter(diagram: Topic["diagram"], direction: Direction): { shared: [string, string][]; labels: string[] } {
  const { drawn, boxes } = route(diagram, layoutDiagram(diagram, direction), direction);
  const lines = [...drawn];
  const shared: [string, string][] = [];
  const labels: string[] = [];
  lines.forEach(([key, line], i) => {
    for (const [otherKey, other] of lines.slice(i + 1)) if (sharesRun(line, other)) shared.push([key, otherKey]);
    const before = lines.slice(0, i).map(([, other]) => other);
    if (faults(line, boxes, before).label > 0) labels.push(key);
  });
  return { shared, labels };
}
