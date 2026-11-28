/**
 * The walkthrough of one diagram, as a small state machine.
 *
 * Two modes. "whole" shows the diagram undimmed and has no current step. "walk" has a current step and
 * can play: it then moves on by itself every STEP_INTERVAL_MS (the component owns the timer and sends
 * "tick") until it reaches the last step, where it stops.
 */
import { leadIns, type Flow } from "./flow.ts";

/** How long a step stays up while the walkthrough plays. */
export const STEP_INTERVAL_MS = 5000;

export type WalkthroughState = {
  /** How many steps the diagram has. */
  stepCount: number;
  mode: "whole" | "walk";
  /** Zero-based index of the current step. Always 0 in whole-diagram mode. */
  step: number;
  /** True while the walkthrough moves on by itself. Only ever true in walk mode, before the last step. */
  playing: boolean;
};

export type WalkthroughAction =
  /** Enter walk mode at the first step. */
  | { type: "start" }
  /** Leave walk mode and show the diagram undimmed. */
  | { type: "showWhole" }
  | { type: "next" }
  | { type: "previous" }
  /** Go straight to a step (zero-based), from either mode. */
  | { type: "jump"; step: number }
  /** Move on by itself from the current step; from the whole diagram or the last step, from the first step. */
  | { type: "play" }
  | { type: "pause" }
  /** The timer fired while playing. */
  | { type: "tick" };

export function initialWalkthrough(stepCount: number): WalkthroughState {
  return { stepCount: Number.isFinite(stepCount) ? Math.max(0, Math.floor(stepCount)) : 0, mode: "whole", step: 0, playing: false };
}

/** The same object when nothing changes, so a no-op never re-renders or restarts the timer. */
function settle(state: WalkthroughState, next: Omit<WalkthroughState, "stepCount">): WalkthroughState {
  return next.mode === state.mode && next.step === state.step && next.playing === state.playing ? state : { ...next, stepCount: state.stepCount };
}

export function walkthroughReducer(state: WalkthroughState, action: WalkthroughAction): WalkthroughState {
  if (state.stepCount === 0) return state;
  const last = state.stepCount - 1;
  const walking = state.mode === "walk";
  // Playing cannot outlive the last step: there is nothing left to move on to.
  const walk = (step: number, playing: boolean) => settle(state, { mode: "walk", step, playing: playing && step < last });

  switch (action.type) {
    case "start":
      return walk(0, false);
    case "showWhole":
      return settle(state, { mode: "whole", step: 0, playing: false });
    case "next":
      return walking ? walk(Math.min(state.step + 1, last), state.playing) : state;
    case "previous":
      return walking ? walk(Math.max(state.step - 1, 0), state.playing) : state;
    case "jump":
      return Number.isFinite(action.step) ? walk(Math.min(Math.max(Math.trunc(action.step), 0), last), state.playing) : state;
    case "play":
      return walk(walking && state.step < last ? state.step : 0, true);
    case "pause":
      return settle(state, { mode: state.mode, step: state.step, playing: false });
    case "tick":
      return walking && state.playing ? walk(Math.min(state.step + 1, last), true) : state;
  }
}

export const isWalking = (state: WalkthroughState) => state.mode === "walk";
export const atFirstStep = (state: WalkthroughState) => state.mode === "walk" && state.step === 0;
export const atLastStep = (state: WalkthroughState) => state.mode === "walk" && state.step === state.stepCount - 1;

/**
 * The nodes to draw at full strength when the walkthrough is on `step` (zero-based): the nodes of the
 * steps so far, the current one included.
 *
 * A diagram may have nodes that no step names (one step can cover "parse" and the "clean" box after it).
 * Pass the diagram's `flow` and those nodes join in once a step that leads to them is behind you, and all
 * of them are in by the last step, so the path behind the current node never has a dimmed gap in it.
 */
export function visitedNodes(steps: readonly { node: string }[], step: number, flow?: Flow): string[] {
  if (steps.length === 0) return [];
  const last = steps.length - 1;
  const current = Number.isFinite(step) ? Math.min(Math.max(Math.trunc(step), 0), last) : 0;
  const visited = new Set(steps.slice(0, current + 1).map((s) => s.node));

  if (flow) {
    const passed = new Set(steps.slice(0, current).map((s) => s.node));
    for (const [node, leads] of leadIns(flow, new Set(steps.map((s) => s.node)))) {
      if (current === last || leads.some((lead) => passed.has(lead))) visited.add(node);
    }
  }
  return [...visited];
}
