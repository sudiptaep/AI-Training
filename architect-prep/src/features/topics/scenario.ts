/**
 * The state of a scenario being played on a blueprint. Pure, so it can be tested without a browser.
 * `step` is -1 before the scenario starts (the plain design is shown) and then the index of the step on screen.
 */
import type { Topic } from "../../lib/content.ts";

export type ScenarioState = { step: number; playing: boolean };
export type ScenarioAction = { type: "play" } | { type: "pause" } | { type: "next" } | { type: "previous" } | { type: "jump"; step: number } | { type: "reset" } | { type: "tick" };

export const START: ScenarioState = { step: -1, playing: false };

/** How long a step stays on screen while the scenario plays by itself. */
export const STEP_MS = 4200;

export function scenarioReducer(count: number) {
  const last = count - 1;
  return (state: ScenarioState, action: ScenarioAction): ScenarioState => {
    switch (action.type) {
      case "play":
        // Playing from the end, or before the start, begins again at the first step.
        return { step: state.step < 0 || state.step >= last ? 0 : state.step, playing: count > 1 };
      case "pause":
        return { ...state, playing: false };
      case "tick":
        if (!state.playing) return state;
        return state.step >= last ? { step: last, playing: false } : { step: state.step + 1, playing: state.step + 1 < last };
      case "next":
        return { step: Math.min(last, state.step + 1), playing: false };
      case "previous":
        return { step: Math.max(-1, state.step - 1), playing: false };
      case "jump":
        return { step: Math.max(-1, Math.min(last, action.step)), playing: false };
      case "reset":
        return START;
    }
  };
}

/** What the blueprint needs for the step on screen. */
export function stepView(scenario: Topic["scenario"], step: number) {
  if (step < 0) return { activeNodes: undefined, previousNodes: undefined, visitedNodes: undefined, mood: "normal" as const };
  const current = scenario.steps[step];
  const visited = new Set<string>();
  for (const s of scenario.steps.slice(0, step + 1)) for (const id of s.nodes) visited.add(id);
  return {
    activeNodes: current?.nodes ?? [],
    previousNodes: step > 0 ? (scenario.steps[step - 1]?.nodes ?? []) : [],
    visitedNodes: [...visited],
    mood: current?.mood ?? ("normal" as const),
  };
}
