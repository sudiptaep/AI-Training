import { useEffect, useId, useMemo, useReducer, useRef, useState, type CSSProperties, type KeyboardEvent, type MouseEvent } from "react";
import type { DiagramWithSource } from "../../lib/content.ts";
import { Button, InlineText, MermaidDiagram, cx, plainText, ui } from "../../ui/index.ts";
import { parseFlow } from "./flow.ts";
import { svgNaturalSize } from "./svg.ts";
import { STEP_INTERVAL_MS, atFirstStep, atLastStep, initialWalkthrough, isWalking, visitedNodes, walkthroughReducer } from "./walkthrough.ts";

/*
 * The drawing and the step panel sit side by side when there is room and stack (drawing first) when there is not.
 * They are sized by the walkthrough's own width (the container named "walk"), not the window's, because the main
 * column narrows when the Ask panel is open.
 */

// Mermaid writes the drawing, so it is reached from its wrapper. Stacked, the drawing gets a share of the screen and
// scrolls inside it, so the step controls stay in reach; side by side, and in print, the page scrolls it. A wide drawing
// scrolls sideways before its labels shrink past reading: its width at scale 1 comes in as --natural-width.
const FIGURE = cx(
  "min-w-0 [&_.diagram]:max-h-[58svh] [&_.diagram]:overflow-auto [&_.diagram_svg]:min-w-[calc(var(--natural-width,0px)*0.72)]",
  "@min-[44rem]/walk:[&_.diagram]:max-h-none print:[&_.diagram]:max-h-none print:[&_.diagram]:overflow-visible",
);
// Two equal columns: the buttons hold their places whatever their labels say, and a long label wraps inside its button.
const CONTROLS =
  "grid max-w-96 grid-cols-2 gap-2 print:hidden [&_button]:px-2 [&_button]:py-1.5 [&_button]:text-center [&_button]:leading-tight [&_button]:whitespace-normal";
// One step in the list of all steps. Steps the walkthrough has not reached read quieter, the way their nodes are dimmed in the drawing.
const STEP =
  "group/step grid w-full grid-cols-[1.5rem_minmax(0,1fr)] items-center gap-2.5 rounded-lg px-2 py-1.5 text-left text-sm leading-snug text-ink transition-colors hover:bg-brand-tint focus-visible:relative data-later:text-ink-2 aria-[current=step]:bg-brand-tint aria-[current=step]:font-semibold aria-[current=step]:text-brand-ink";
const STEP_NUMBER =
  "grid size-6 place-items-center rounded-full bg-line-2 text-xs font-semibold text-ink-2 tabular-nums group-aria-[current=step]/step:bg-brand group-aria-[current=step]/step:text-white";

/**
 * The diagram with its step-by-step walkthrough: the drawing, the panel that steps through it, and the
 * list of all steps. It opens on the whole diagram; starting the walkthrough dims what has not been
 * reached yet and highlights the current node.
 */
export function DiagramWalkthrough({ diagram, onRendered }: { diagram: DiagramWithSource; onRendered?: (svg: string) => void }) {
  const { steps, source } = diagram;
  const heading = useId();
  const listHeading = useId();
  const [state, dispatch] = useReducer(walkthroughReducer, steps.length, initialWalkthrough);
  /** Width of the drawing at scale 1, so the styles can stop it shrinking until its labels are unreadable. */
  const [naturalWidth, setNaturalWidth] = useState<number | null>(null);
  const figure = useRef<HTMLDivElement>(null);
  const flow = useMemo(() => parseFlow(source), [source]);

  const walking = isWalking(state);
  const step = walking ? steps[state.step] : undefined;
  const visited = useMemo(() => (walking ? visitedNodes(steps, state.step, flow) : undefined), [walking, steps, state.step, flow]);

  // While playing, each step stays up for the interval. Stepping by hand restarts the wait.
  useEffect(() => {
    if (!state.playing) return;
    const timer = window.setTimeout(() => dispatch({ type: "tick" }), STEP_INTERVAL_MS);
    return () => window.clearTimeout(timer);
  }, [state.playing, state.step]);

  // Do not run through the steps while nobody is looking at the tab.
  useEffect(() => {
    if (!state.playing) return;
    const onVisibility = () => {
      if (document.hidden) dispatch({ type: "pause" });
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, [state.playing]);

  // Arrow keys step through the walkthrough, but only from inside this region and only while it is running.
  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (!walking || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
    // With focus on a drawing that is wider than its box, these keys scroll it sideways. Nothing else does that from the keyboard.
    const target = event.target;
    if (target instanceof HTMLElement && figure.current?.contains(target) && target.scrollWidth > target.clientWidth) return;
    event.preventDefault();
    dispatch({ type: event.key === "ArrowRight" ? "next" : "previous" });
  };

  // Safari, and Firefox on a Mac, leave focus where it was when a button is clicked. The arrow keys need focus
  // in here, so the button you pressed takes it, as it does in other browsers.
  const onClick = (event: MouseEvent<HTMLElement>) => {
    const pressed = event.target instanceof Element ? event.target.closest("button") : null;
    if (pressed && document.activeElement !== pressed) pressed.focus({ preventScroll: true });
  };

  const figureStyle = naturalWidth ? ({ "--natural-width": `${naturalWidth}px` } as CSSProperties) : undefined;

  return (
    <section className="@container/walk grid min-w-0 grid-cols-[minmax(0,1fr)] gap-4" aria-labelledby={heading} onKeyDown={onKeyDown} onClick={onClick}>
      <h2 id={heading}>Walkthrough</h2>

      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-4 @min-[44rem]/walk:grid-cols-[minmax(0,1fr)_minmax(16rem,20rem)] @min-[44rem]/walk:gap-5">
        <div ref={figure} className={FIGURE} style={figureStyle}>
          <MermaidDiagram
            source={source}
            title={`Flowchart: ${plainText(diagram.title)}. The walkthrough steps describe it.`}
            activeNode={step?.node}
            visitedNodes={visited}
            onRendered={(svg) => {
              setNaturalWidth(svgNaturalSize(svg)?.width ?? null);
              onRendered?.(svg);
            }}
          />
        </div>

        {/* Side by side, the page scrolls the drawing and the panel follows it down, clear of the top bar. */}
        <div className={cx(ui.card, "grid min-w-0 grid-cols-[minmax(0,1fr)] gap-3 p-4 @min-[44rem]/walk:sticky @min-[44rem]/walk:top-17")}>
          {/*
            The controls sit above the text in a fixed grid, so neither a longer step nor a changed label moves them.
            The first two stay mounted in both modes: the one you pressed keeps focus, and the arrow keys work at once.
          */}
          {state.stepCount > 0 ? (
            <div className={CONTROLS}>
              <Button variant={walking ? "secondary" : "primary"} onClick={() => dispatch({ type: walking ? "showWhole" : "start" })}>
                {walking ? "Show whole diagram" : "Start walkthrough"}
              </Button>
              <Button disabled={state.stepCount < 2} onClick={() => dispatch({ type: state.playing ? "pause" : "play" })}>
                {state.playing ? "Pause" : "Play walkthrough"}
              </Button>
              {walking ? (
                <>
                  {/* aria-disabled, not disabled: the button keeps focus at either end, so the arrow keys keep working. It takes no clicks there. */}
                  <Button className="aria-disabled:pointer-events-none" aria-disabled={atFirstStep(state)} onClick={() => dispatch({ type: "previous" })}>
                    Previous step
                  </Button>
                  <Button variant="primary" className="aria-disabled:pointer-events-none" aria-disabled={atLastStep(state)} onClick={() => dispatch({ type: "next" })}>
                    Next step
                  </Button>
                </>
              ) : null}
            </div>
          ) : null}
          {/* Said only where there is likely to be a keyboard. */}
          {walking ? <p className={cx(ui.label, "hidden pointer-fine:block")}>Left and right arrow keys also move between steps.</p> : null}

          {/*
            The rule between the controls and the text fills up while a step is playing. Each step mounts a new fill,
            which starts empty and grows to full over the time the step stays up.
          */}
          <div className="relative mt-1 h-0.5 overflow-hidden rounded-full bg-line-2 print:hidden" aria-hidden="true">
            {state.playing ? (
              <span
                key={state.step}
                className="absolute inset-0 origin-left scale-x-100 bg-brand transition-[scale] ease-linear starting:scale-x-0"
                style={{ transitionDuration: `${STEP_INTERVAL_MS}ms` }}
              />
            ) : null}
          </div>

          <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-2" aria-live="polite" aria-atomic="true">
            {step ? (
              <>
                <p className="text-xs font-semibold text-brand-ink tabular-nums">
                  Step {state.step + 1} of {state.stepCount}
                </p>
                <h3 className="text-lg leading-tight">
                  <InlineText text={step.title} />
                </h3>
                <p className="leading-relaxed text-ink">
                  <InlineText text={step.detail} />
                </p>
              </>
            ) : (
              <>
                <h3 className="text-lg leading-tight">Whole diagram</h3>
                <p className="leading-relaxed text-ink-2">
                  {state.stepCount > 0
                    ? `Start the walkthrough to go through this diagram in ${state.stepCount} steps. Each step lights up one part and tells you what to say about it.`
                    : "This diagram has no walkthrough yet. Its steps are missing from content/diagrams/index.json."}
                </p>
              </>
            )}
          </div>
        </div>
      </div>

      {steps.length > 0 ? (
        <div className="mt-4 grid min-w-0 grid-cols-[minmax(0,1fr)] gap-3">
          <h3 id={listHeading} className="text-base">
            All steps
          </h3>
          {/* role="list" keeps the list semantics that removing the markers would otherwise cost in Safari. */}
          {/* Two columns once each can be 19rem wide; the sequence runs down the first, then the second. */}
          <ol className="columns-[2_19rem] gap-x-6" role="list" aria-labelledby={listHeading}>
            {steps.map((item, index) => {
              const current = walking && index === state.step;
              return (
                <li key={`${index}-${item.node}`} className="break-inside-avoid">
                  <button
                    type="button"
                    className={STEP}
                    aria-current={current ? "step" : undefined}
                    data-later={walking && index > state.step ? "" : undefined}
                    onClick={() => dispatch({ type: "jump", step: index })}
                  >
                    <span className={STEP_NUMBER} aria-hidden="true">
                      {index + 1}
                    </span>
                    <span>
                      <InlineText text={item.title} />
                    </span>
                  </button>
                </li>
              );
            })}
          </ol>
        </div>
      ) : null}
    </section>
  );
}
