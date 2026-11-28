import {
  Background,
  BackgroundVariant,
  BaseEdge,
  EdgeLabelRenderer,
  Handle,
  MarkerType,
  Position,
  ReactFlow,
  ReactFlowProvider,
  getSmoothStepPath,
  useNodesState,
  useReactFlow,
  useViewport,
  type Edge,
  type EdgeProps,
  type Node,
  type NodeProps,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import {
  BrainCircuit,
  Cloud,
  Cog,
  Database,
  Gauge,
  Maximize,
  MonitorSmartphone,
  ShieldCheck,
  Split,
  User,
  UserCheck,
  Waypoints,
  Wrench,
  ZoomIn,
  ZoomOut,
  type LucideIcon,
} from "lucide-react";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { NodeKind, Topic } from "../../lib/content.ts";
import { CHART } from "../chartTheme.ts";
import { cx } from "../cx.ts";
import { LINE_OFFSET, drawingBounds, layoutDiagram, liveEdges, routeEdges, type Direction, type Side } from "./layout.ts";
// Only what must reach into the markup React Flow writes itself (its lines, handles and pane). The rest is classes here.
import "./blueprint.css";

/*
 * The tile behind a box's icon is tinted by the family the box belongs to, so that the families can be told apart
 * on a white sheet: who asks, what computes, what stores, what connects, what checks and what measures. A fork in the
 * path and a system outside the design are the quiet ones, and their boxes are outlined differently instead.
 */
const TILE = {
  asks: "border-line bg-mist text-ink",
  computes: "border-brand-line bg-brand-tint text-brand",
  stores: "border-sky-line bg-sky-tint text-sky",
  connects: "border-ochre-line bg-ochre-tint text-ochre",
  checks: "border-stamp-line bg-stamp-tint text-stamp",
  measures: "border-redline-line bg-redline-tint text-redline",
  quiet: "border-line bg-mist text-ink-2",
};

/** What each kind of box looks like, and how it is named to someone who cannot see the icon. */
export const KINDS: Record<NodeKind, { icon: LucideIcon; name: string; tile: string }> = {
  user: { icon: User, name: "Person", tile: TILE.asks },
  client: { icon: MonitorSmartphone, name: "App", tile: TILE.asks },
  gateway: { icon: Waypoints, name: "Gateway", tile: TILE.connects },
  service: { icon: Cog, name: "Service", tile: TILE.computes },
  model: { icon: BrainCircuit, name: "Model", tile: TILE.computes },
  data: { icon: Database, name: "Data store", tile: TILE.stores },
  tool: { icon: Wrench, name: "Tool", tile: TILE.connects },
  guard: { icon: ShieldCheck, name: "Guard", tile: TILE.checks },
  human: { icon: UserCheck, name: "Human review", tile: TILE.checks },
  decision: { icon: Split, name: "Decision", tile: TILE.quiet },
  external: { icon: Cloud, name: "External system", tile: TILE.quiet },
  metric: { icon: Gauge, name: "Measurement", tile: TILE.measures },
};

export type Mood = "normal" | "problem" | "fix";
type Lit = "plain" | "active" | "visited" | "waiting";

/*
 * One box of a design: a paper card. Its width and its two heights are the ones layout.ts routes the lines for
 * (196px wide, 56px tall, 72px with a note), so they are written as exact values and the padding must not outgrow them.
 * A decision is drawn dashed and an external system dotted, as on the first design. The label and the note are set
 * between two steps of the type scale (13px and 11px), so that a label of about nineteen letters still fits on one line.
 */
const BOX =
  "bp-node group/box grid min-h-[56px] w-[196px] grid-cols-[2rem_minmax(0,1fr)] items-center gap-2 rounded-lg border px-2.5 py-1.5 text-ink transition duration-300 data-[kind=decision]:border-dashed data-[kind=external]:border-dotted data-[note=yes]:min-h-[72px]";
/**
 * A box the scenario is not on: plain before it starts and once visited, dimmed while still to come.
 * The dashed and the dotted outline are drawn darker than the hairline, or the pattern would not show on white.
 */
const CARD = "border-line bg-paper data-[kind=decision]:border-ink-3 data-[kind=external]:border-ink-3";
const REST: Record<Exclude<Lit, "active">, string> = {
  plain: cx(CARD, "shadow-card"),
  visited: cx(CARD, "shadow-card"),
  waiting: cx(CARD, "opacity-60"),
};
/** The box the step is on: lit in cobalt, in redline when the step is what goes wrong, in stamp when it is the fix. */
const ON: Record<Mood, string> = {
  normal: "scale-105 border-brand bg-brand-tint shadow-lift ring-4 ring-brand/20 motion-reduce:scale-100",
  problem: "scale-105 border-redline bg-redline-tint shadow-lift ring-4 ring-redline/20 motion-reduce:scale-100",
  fix: "scale-105 border-stamp bg-stamp-tint shadow-lift ring-4 ring-stamp/20 motion-reduce:scale-100",
};

/*
 * The words on a line: a small paper chip. layout.ts keeps room for it as 10.5px type on 12px lines, at most 92px
 * wide with 6px each side of the words (here 5px of padding and the border), so those are exact values too.
 */
const CHIP = "bp-edge-label pointer-events-none absolute max-w-[92px] rounded-lg border px-[5px] text-center text-[10.5px] leading-[1.15] font-semibold";
const CHIP_LOOK: Record<LineData["look"], string> = {
  flow: "border-line bg-paper text-ink-2",
  control: "border-line bg-paper text-ink-2",
  blocked: "border-redline-line bg-redline-tint text-redline",
};

type BoxData = { label: string; note?: string; kind: NodeKind; lit: Lit; mood: Mood };
type BoxNode = Node<BoxData, "box">;
type LineData = { label?: string; look: "flow" | "control" | "blocked"; live: boolean; mood: Mood; offset: number; step: number };
type LineEdge = Edge<LineData, "line">;

const SIDES: Record<Side, Position> = { left: Position.Left, right: Position.Right, top: Position.Top, bottom: Position.Bottom };
const ALL_SIDES = Object.keys(SIDES) as Side[];

function Box({ data }: NodeProps<BoxNode>) {
  const { icon: Icon, name, tile } = KINDS[data.kind];
  return (
    <div className={cx(BOX, data.lit === "active" ? ON[data.mood] : REST[data.lit])} data-kind={data.kind} data-lit={data.lit} data-mood={data.mood} data-note={data.note ? "yes" : "no"}>
      {/* A line may leave or arrive on any side, so that none has to run behind a box. */}
      {ALL_SIDES.map((side) => (
        <Handle key={`in-${side}`} id={`in-${side}`} type="target" position={SIDES[side]} isConnectable={false} />
      ))}
      {/* On a lit box the tile turns to paper, so that its tint does not sink into the box's own. */}
      <span className={cx("bp-node__icon grid size-8 place-items-center rounded-lg border transition-colors duration-300 group-data-[lit=active]/box:bg-paper", tile)} title={name} aria-hidden="true">
        <Icon size={18} strokeWidth={1.9} />
      </span>
      <span className="bp-node__text grid min-w-0 gap-px">
        {/* Set tight: a two-line label over a two-line note must still fit the 72px the layout plans for (layout.ts). */}
        <span className="bp-node__label text-[13px] leading-[1.15] font-semibold wrap-anywhere">{data.label}</span>
        {data.note ? <span className="bp-node__note text-[11px] leading-[1.15] wrap-anywhere text-ink-2">{data.note}</span> : null}
      </span>
      {ALL_SIDES.map((side) => (
        <Handle key={`out-${side}`} id={`out-${side}`} type="source" position={SIDES[side]} isConnectable={false} />
      ))}
    </div>
  );
}

function Line({ id, sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition, markerEnd, data }: EdgeProps<LineEdge>) {
  // How far the line stands off its boxes and where it turns are the router's choice (layout.ts): it checked this
  // very path for boxes in the way and for other lines along it.
  const [path, labelX, labelY] = getSmoothStepPath({
    sourceX,
    sourceY,
    targetX,
    targetY,
    sourcePosition,
    targetPosition,
    borderRadius: 10,
    offset: data?.offset ?? LINE_OFFSET,
    stepPosition: data?.step ?? 0.5,
  });
  const look = data?.look ?? "flow";
  const live = data?.live ?? false;
  return (
    <>
      {/* The path is React Flow's own element, so the look of a line is in blueprint.css under these names. */}
      <BaseEdge id={id} path={path} markerEnd={markerEnd} className={`bp-edge bp-edge--${look}${live ? " bp-edge--live" : ""}`} data-mood={data?.mood} />
      {live && look !== "blocked" ? (
        // The pulse: something is travelling along this line in the current step of the scenario.
        <circle className="bp-pulse fill-brand stroke-paper stroke-2 data-[mood=fix]:fill-stamp data-[mood=problem]:fill-redline motion-reduce:hidden" r="4.5" data-mood={data?.mood}>
          <animateMotion dur="1.4s" repeatCount="indefinite" path={path} />
        </circle>
      ) : null}
      {data?.label || look === "blocked" ? (
        <EdgeLabelRenderer>
          <span className={cx(CHIP, CHIP_LOOK[look])} style={{ transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY}px)` }}>
            {look === "blocked" ? "✕ " : ""}
            {data?.label ?? "blocked"}
          </span>
        </EdgeLabelRenderer>
      ) : null}
    </>
  );
}

const nodeTypes = { box: Box };
const edgeTypes = { line: Line };

// The arrowheads. Their colour is an SVG attribute, where a CSS variable does not resolve, so it comes from CHART.
// Keep in step with the strokes in blueprint.css: an arrowhead is the colour of its line.
const MARK = { flow: CHART.ink, control: CHART.ink3, blocked: CHART.redline };
const MARK_LIVE: Record<Mood, string> = { normal: CHART.brand, problem: CHART.redline, fix: CHART.stamp };

function litOf(id: string, active: Set<string> | null, visited: Set<string>): Lit {
  if (!active) return "plain";
  if (active.has(id)) return "active";
  return visited.has(id) ? "visited" : "waiting";
}

type Props = {
  diagram: Topic["diagram"];
  /** Read in place of the picture by a screen reader. */
  label: string;
  /** The boxes the current scenario step lights. Leave undefined to show the plain design. */
  activeNodes?: string[];
  /** The boxes the step before lit: the story came from there. */
  previousNodes?: string[];
  /** Every box lit so far. */
  visitedNodes?: string[];
  mood?: Mood;
};

/** How far the drawing can be zoomed: out to a third of its size, in to two and a half times. */
const MIN_ZOOM = 0.35;
const MAX_ZOOM = 2.5;
/** The smallest size a drawing is first shown at when only the window's height is short: below this its labels are hard to read. */
const READABLE = 0.7;
/** A sheet is never taller than this, however tall the drawing. */
const TALLEST_SHEET = 900;
/** A zoom step eases over this long, unless the reader has asked for less motion. */
const zoomTime = () => (typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 180);

const ZOOM_BUTTON =
  "grid size-8 place-items-center rounded-md text-ink-2 transition-colors hover:bg-brand-tint hover:text-brand-ink aria-disabled:cursor-not-allowed aria-disabled:opacity-40 aria-disabled:hover:bg-transparent aria-disabled:hover:text-ink-2";

/**
 * Zoom out, the size the drawing is at, zoom in, and back to the whole design. It sits on the corner of the sheet,
 * outside the picture itself, so that a screen reader finds the buttons.
 */
function ZoomBar({ onFit }: { onFit: () => void }) {
  const flow = useReactFlow();
  const { zoom } = useViewport();
  // A hair of tolerance: the zoom reached by steps is not exactly the limit.
  const atMin = zoom <= MIN_ZOOM + 0.001;
  const atMax = zoom >= MAX_ZOOM - 0.001;
  return (
    <div className="bp-zoom absolute top-2 right-2 z-10 flex items-center gap-0.5 rounded-lg border border-line bg-paper/95 p-0.5 shadow-card print:hidden" role="group" aria-label="Zoom the drawing">
      <button type="button" className={ZOOM_BUTTON} aria-label="Zoom out" title="Zoom out" aria-disabled={atMin} onClick={() => (atMin ? undefined : void flow.zoomOut({ duration: zoomTime() }))}>
        <ZoomOut size={16} aria-hidden="true" />
      </button>
      {/* Read out, not announced: it changes on every step of a pinch. */}
      <span className="min-w-11 text-center font-mono text-xs font-semibold tabular-nums text-ink-2" aria-label={`Drawn at ${Math.round(zoom * 100)} percent`} title="Ctrl + scroll, or a pinch, also zooms">
        {Math.round(zoom * 100)}%
      </span>
      <button type="button" className={ZOOM_BUTTON} aria-label="Zoom in" title="Zoom in" aria-disabled={atMax} onClick={() => (atMax ? undefined : void flow.zoomIn({ duration: zoomTime() }))}>
        <ZoomIn size={16} aria-hidden="true" />
      </button>
      <span className="mx-0.5 h-5 w-px bg-line" aria-hidden="true" />
      <button type="button" className={ZOOM_BUTTON} aria-label="Fit the whole design" title="Fit the whole design" onClick={onFit}>
        <Maximize size={16} aria-hidden="true" />
      </button>
    </div>
  );
}

/** True on a phone or tablet, where a finger is the pointer. */
const fingerPointer = () => typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia("(pointer: coarse)").matches;

function Canvas({ diagram, label, activeNodes, previousNodes, visitedNodes, mood = "normal", direction }: Props & { direction: Direction }) {
  const flow = useReactFlow();
  // With a finger, one-finger drags must scroll the page past the sheet, so the boxes and the sheet stay put;
  // two fingers still pinch. With a mouse the boxes can be dragged and the sheet panned.
  const [finger] = useState(fingerPointer);
  const frame = useRef<HTMLDivElement>(null);
  const placed = useMemo(() => layoutDiagram(diagram, direction), [diagram, direction]);
  const routes = useMemo(() => routeEdges(diagram, placed, direction), [diagram, placed, direction]);
  const bounds = useMemo(() => drawingBounds(diagram, placed, routes), [diagram, placed, routes]);

  const activeKey = activeNodes ? activeNodes.join("|") : null;
  const visitedKey = (visitedNodes ?? []).join("|");
  const previousKey = previousNodes ? previousNodes.join("|") : null;

  const [nodes, setNodes, onNodesChange] = useNodesState<BoxNode>(
    diagram.nodes.map((node) => ({
      id: node.id,
      type: "box",
      position: placed.positions[node.id] ?? { x: 0, y: 0 },
      data: { label: node.label, ...(node.note ? { note: node.note } : {}), kind: node.kind, lit: "plain", mood: "normal" },
      selectable: false,
    })),
  );

  // The scenario moves: boxes are relit in place, so a box the learner dragged stays where they put it.
  useEffect(() => {
    const active = activeKey === null ? null : new Set(activeKey ? activeKey.split("|") : []);
    const visited = new Set(visitedKey ? visitedKey.split("|") : []);
    setNodes((current) => current.map((node) => ({ ...node, data: { ...node.data, lit: litOf(node.id, active, visited), mood } })));
  }, [activeKey, visitedKey, mood, setNodes]);

  const edges = useMemo<LineEdge[]>(() => {
    const live = activeKey === null ? new Set<string>() : liveEdges(
            diagram,
            activeKey ? activeKey.split("|") : [],
            visitedKey ? visitedKey.split("|") : [],
            previousKey === null ? undefined : previousKey ? previousKey.split("|") : [],
            mood !== "normal",
          );
    return diagram.edges.map((edge) => {
      const look = edge.style ?? "flow";
      const isLive = live.has(`${edge.from}>${edge.to}`);
      const route = routes.get(`${edge.from}>${edge.to}`);
      return {
        id: `${edge.from}>${edge.to}`,
        source: edge.from,
        target: edge.to,
        sourceHandle: `out-${route?.from ?? (direction === "LR" ? "right" : "bottom")}`,
        targetHandle: `in-${route?.to ?? (direction === "LR" ? "left" : "top")}`,
        type: "line",
        data: { ...(edge.label ? { label: edge.label } : {}), look, live: isLive, mood, offset: route?.offset ?? LINE_OFFSET, step: route?.step ?? 0.5 },
        markerEnd: { type: MarkerType.ArrowClosed, width: 16, height: 16, color: look === "blocked" ? MARK.blocked : isLive ? MARK_LIVE[mood] : MARK[look] },
        selectable: false,
        focusable: false,
      };
    });
  }, [diagram, routes, direction, activeKey, visitedKey, previousKey, mood]);

  // The whole design in view, lines included: an arc that goes round the outside stands beyond the boxes,
  // so the view is fitted to the drawing's own bounds and not to the boxes alone.
  const fit = useCallback(
    (duration = 0) => {
      const el = frame.current;
      if (!el || el.clientWidth === 0 || el.clientHeight === 0) return;
      const edge = 14;
      const zoom = Math.min(1.15, (el.clientWidth - edge * 2) / bounds.width, (el.clientHeight - edge * 2) / bounds.height);
      void flow.setViewport(
        {
          x: (el.clientWidth - bounds.width * zoom) / 2 - bounds.x * zoom,
          y: (el.clientHeight - bounds.height * zoom) / 2 - bounds.y * zoom,
          zoom,
        },
        { duration },
      );
    },
    [flow, bounds],
  );

  // Kept in view when the frame changes size (the Ask dock opening, a phone turning).
  useEffect(() => {
    const el = frame.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    let raf = 0;
    const observer = new ResizeObserver(() => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => fit());
    });
    observer.observe(el);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(raf);
    };
  }, [fit]);

  return (
    <div className="bp-frame relative size-full" ref={frame} data-pointer={finger ? "finger" : "mouse"}>
      {/* The drawing is one picture to a screen reader; the zoom buttons beside it are not part of that picture. */}
      <div role="img" aria-label={label} className="size-full">
        <ReactFlow
          nodes={nodes}
          edges={edges}
          onNodesChange={onNodesChange}
          nodeTypes={nodeTypes}
          edgeTypes={edgeTypes}
          onInit={() => fit()}
          minZoom={MIN_ZOOM}
          maxZoom={MAX_ZOOM}
          nodesConnectable={false}
          elementsSelectable={false}
          nodesFocusable={false}
          edgesFocusable={false}
          zoomOnScroll={false}
          zoomOnDoubleClick={false}
          preventScrolling={false}
          panOnDrag={!finger}
          nodesDraggable={!finger}
          // The sheet is light whatever the system says: left alone, React Flow takes its defaults from the system's light or dark setting.
          forceColorMode="light"
        >
          <Background variant={BackgroundVariant.Lines} gap={28} lineWidth={1} color={CHART.line2} />
        </ReactFlow>
      </div>
      <ZoomBar onFit={() => fit(zoomTime())} />
    </div>
  );
}

/**
 * A topic's design diagram, drawn as a blueprint. The boxes can be dragged and the sheet panned and pinched, and the
 * bar on its corner zooms in, zooms out and brings the whole design back into view.
 * Pass the scenario's current step (`activeNodes`, `previousNodes`, `visitedNodes`, `mood`) to light the path;
 * leave them out for the plain design.
 */
export function Blueprint(props: Props) {
  const { diagram, label } = props;
  const host = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [windowHeight, setWindowHeight] = useState(900);
  useLayoutEffect(() => {
    const el = host.current;
    if (!el) return;
    // Rounded to steps of 40px, so dragging a window edge does not lay the design out on every pixel.
    const measure = () => {
      setWidth(Math.round(el.clientWidth / 40) * 40);
      setWindowHeight(Math.round(window.innerHeight / 40) * 40);
    };
    measure();
    window.addEventListener("resize", measure);
    if (typeof ResizeObserver === "undefined") return () => window.removeEventListener("resize", measure);
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, []);

  // The sheet is cut to fit the design: whichever way round the boxes come out larger in the width there is,
  // and as tall as that layout needs. A wide flow on a narrow column is drawn top to bottom, not shrunk.
  const { direction, height } = useMemo(() => {
    if (!width) return { direction: diagram.direction, height: 360 };
    const margin = 40;
    // The sheet may be as tall as the window allows with the scenario's controls and caption still in view under it.
    const tallest = Math.max(320, Math.min(760, windowHeight - 240));
    const fit = (way: Direction) => {
      const placed = layoutDiagram(diagram, way);
      const drawing = drawingBounds(diagram, placed, routeEdges(diagram, placed, way));
      // The size the boxes come out at: held back by the width there is, and by the tallest sheet the window allows.
      // The window's height may shrink a drawing only down to a size at which its labels can still be read; past
      // that the sheet is taller than the window and the page scrolls.
      const byWidth = Math.min(1.1, (width - margin) / Math.max(1, drawing.width));
      const byHeight = (tallest - margin) / Math.max(1, drawing.height);
      const scale = Math.min(byWidth, Math.max(byHeight, Math.min(byWidth, READABLE)));
      return { way, scale, height: drawing.height * scale + margin };
    };
    const authored = fit(diagram.direction);
    const turned = fit(diagram.direction === "LR" ? "TB" : "LR");
    const best = turned.scale > authored.scale * 1.12 ? turned : authored;
    return { direction: best.way, height: Math.round(Math.min(TALLEST_SHEET, Math.max(240, best.height))) };
  }, [diagram, width, windowHeight]);

  // The same design in words, for anyone who cannot see the drawing.
  const names = new Map(diagram.nodes.map((node) => [node.id, node.label]));
  // The canvas measures its boxes with ResizeObserver. Where there is none, the design is given in words only.
  const canDraw = typeof ResizeObserver !== "undefined";
  return (
    <div className="bp relative min-w-0" ref={host} data-direction={direction}>
      {canDraw ? (
        // The sheet the design is drawn on. Its height is set here to fit the design.
        <div className="bp__picture overflow-hidden rounded-xl border border-line bg-paper transition-[height] duration-200" style={{ height }}>
          <ReactFlowProvider key={direction}>
            <Canvas {...props} direction={direction} />
          </ReactFlowProvider>
        </div>
      ) : null}
      <ul className={canDraw ? "visually-hidden" : "bp__words list-disc rounded-xl border border-line py-3 pr-3 pl-8 text-sm leading-normal text-ink"} aria-label={canDraw ? undefined : label}>
        {diagram.edges.map((edge) => (
          <li key={`${edge.from}>${edge.to}`}>
            {names.get(edge.from)} {edge.style === "blocked" ? "is blocked from" : "goes to"} {names.get(edge.to)}
            {edge.label ? ` (${edge.label})` : ""}
          </li>
        ))}
      </ul>
    </div>
  );
}
