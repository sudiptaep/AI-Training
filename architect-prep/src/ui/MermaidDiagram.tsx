import { useEffect, useId, useRef, useState } from "react";

type Mermaid = (typeof import("mermaid"))["default"];
let mermaidPromise: Promise<Mermaid> | null = null;

/** Mermaid is large, so it loads on first use. It is themed once from the theme's colours (src/styles/app.css). */

// The sheet a diagram is drawn on: white, with the drafting grid. "diagram" and its variants are plain names that
// the stylesheet uses to reach into Mermaid's own SVG.
const SHEET = "overflow-x-auto rounded-xl border border-line bg-paper bg-grid p-4";
function loadMermaid(): Promise<Mermaid> {
  mermaidPromise ??= import("mermaid").then(({ default: mermaid }) => {
    const css = getComputedStyle(document.documentElement);
    const token = (name: string) => css.getPropertyValue(name).trim();
    mermaid.initialize({
      startOnLoad: false,
      securityLevel: "strict",
      theme: "base",
      fontFamily: '"Plus Jakarta Sans Variable", system-ui, sans-serif',
      themeVariables: {
        fontSize: "14px",
        background: token("--color-paper"),
        primaryColor: token("--color-paper"),
        primaryBorderColor: token("--color-ink"),
        primaryTextColor: token("--color-ink"),
        secondaryColor: token("--color-brand-tint"),
        tertiaryColor: token("--color-canvas"),
        lineColor: token("--color-brand"),
        textColor: token("--color-ink"),
        clusterBkg: token("--color-brand-tint"),
        clusterBorder: token("--color-line"),
        edgeLabelBackground: token("--color-paper"),
        titleColor: token("--color-ink"),
      },
      flowchart: { htmlLabels: true, useMaxWidth: true, curve: "basis", padding: 14 },
    });
    return mermaid;
  });
  return mermaidPromise;
}

/** The id a learner sees in the .mmd source for a rendered node group. */
function nodeIdOf(node: Element): string {
  const data = node.getAttribute("data-id");
  if (data) return data;
  const match = /flowchart-(.+)-\d+$/.exec(node.id);
  return match?.[1] ?? node.id;
}

type State = { status: "pending" } | { status: "ready"; svg: string } | { status: "error"; message: string };

/**
 * Renders Mermaid source as an SVG.
 *
 * For a step-by-step walkthrough pass `activeNode` (highlighted) and `visitedNodes` (shown at full strength);
 * every other node is dimmed. `activeNode` alone highlights one node and dims nothing. Leave both undefined
 * to show the plain diagram.
 */
export function MermaidDiagram({
  source,
  title,
  activeNode,
  visitedNodes,
  onRendered,
  onError,
}: {
  source: string;
  /** Read by screen readers in place of the picture. */
  title: string;
  activeNode?: string;
  visitedNodes?: string[];
  /** Called with the SVG markup once the diagram has rendered, e.g. to offer a download. */
  onRendered?: (svg: string) => void;
  /** Called when the source could not be drawn, so the page can explain a disabled download. */
  onError?: (message: string) => void;
}) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, "");
  const ref = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<State>({ status: "pending" });
  const rendered = useRef(onRendered);
  rendered.current = onRendered;
  const failed = useRef(onError);
  failed.current = onError;

  useEffect(() => {
    let cancelled = false;
    setState({ status: "pending" });
    loadMermaid()
      .then((mermaid) => mermaid.render(`mmd${id}`, source.trim()))
      .then(({ svg }) => {
        if (cancelled) return;
        setState({ status: "ready", svg });
        rendered.current?.(svg);
      })
      .catch((error: unknown) => {
        // Mermaid leaves its scratch element behind when a render fails.
        document.getElementById(`dmmd${id}`)?.remove();
        if (cancelled) return;
        const message = error instanceof Error ? (error.message.split("\n")[0] ?? "Unknown error") : "Unknown error";
        setState({ status: "error", message });
        failed.current?.(message);
      });
    return () => {
      cancelled = true;
    };
  }, [source, id]);

  // Mermaid records the drawing's natural width as an inline max-width. Exposing it lets a narrow container
  // (the chat dock) scroll a wide diagram instead of shrinking its labels past reading.
  useEffect(() => {
    const box = ref.current;
    const natural = parseFloat(box?.querySelector("svg")?.style.maxWidth ?? "");
    if (box && Number.isFinite(natural)) box.style.setProperty("--diagram-natural", `${natural}px`);
  }, [state]);

  const walking = visitedNodes !== undefined;
  const visitedKey = (visitedNodes ?? []).join("|");

  useEffect(() => {
    const svg = ref.current?.querySelector("svg");
    if (!svg) return;
    const visited = new Set(visitedKey ? visitedKey.split("|") : []);
    let active: Element | undefined;
    svg.querySelectorAll("g.node").forEach((node) => {
      const nodeId = nodeIdOf(node);
      node.classList.toggle("is-active", nodeId === activeNode);
      node.classList.toggle("is-visited", visited.has(nodeId));
      if (nodeId === activeNode) active = node;
    });
    // Bring the active node into view inside the diagram's own scroll box. The page itself must not move:
    // a learner reading the step text further down would be pulled back up on every step.
    const box = ref.current;
    if (active && box) {
      const node = active.getBoundingClientRect();
      const frame = box.getBoundingClientRect();
      const margin = 16;
      let left = box.scrollLeft;
      let top = box.scrollTop;
      if (node.left < frame.left + margin || node.right > frame.right - margin) left += node.left - frame.left - (frame.width - node.width) / 2;
      if (node.top < frame.top + margin || node.bottom > frame.bottom - margin) top += node.top - frame.top - (frame.height - node.height) / 2;
      if (left !== box.scrollLeft || top !== box.scrollTop) {
        const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        box.scrollTo({ left, top, behavior: calm ? "auto" : "smooth" });
      }
    }
  }, [state, activeNode, visitedKey]);

  if (state.status === "error") {
    return (
      <div className={`diagram ${SHEET}`}>
        <div className="diagram__error grid gap-2 text-sm text-redline" role="alert">
          <span>This diagram could not be drawn ({state.message}). Its source is shown instead.</span>
          <pre className="overflow-x-auto rounded-lg border border-line bg-paper p-3 text-xs text-ink">{source.trim()}</pre>
        </div>
      </div>
    );
  }
  if (state.status === "pending") {
    return (
      <div className={`diagram diagram--pending grid min-h-32 place-items-center text-sm text-ink-2 ${SHEET}`} aria-busy="true">
        Drawing the diagram
      </div>
    );
  }
  return (
    <div
      ref={ref}
      className={`diagram ${SHEET}${walking ? " diagram--walk" : ""}`}
      role="img"
      aria-label={title}
      // Mermaid sanitises its output under securityLevel "strict".
      dangerouslySetInnerHTML={{ __html: state.svg }}
    />
  );
}
