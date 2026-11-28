import { describe, expect, it } from "vitest";
import { parseFlow } from "./flow.ts";
import {
  atFirstStep,
  atLastStep,
  initialWalkthrough,
  isWalking,
  visitedNodes,
  walkthroughReducer,
  type WalkthroughAction,
  type WalkthroughState,
} from "./walkthrough.ts";

/** Runs actions in order from the state a five-step diagram opens in. */
const run = (actions: WalkthroughAction[], from: WalkthroughState = initialWalkthrough(5)) => actions.reduce(walkthroughReducer, from);

const whole = { stepCount: 5, mode: "whole", step: 0, playing: false };
const at = (step: number, playing = false) => ({ stepCount: 5, mode: "walk", step, playing });

describe("walkthroughReducer", () => {
  it("opens on the whole diagram, not playing", () => {
    expect(initialWalkthrough(5)).toEqual(whole);
    expect(isWalking(initialWalkthrough(5))).toBe(false);
  });

  it("starts at the first step", () => {
    const state = run([{ type: "start" }]);
    expect(state).toEqual(at(0));
    expect(isWalking(state)).toBe(true);
    expect(atFirstStep(state)).toBe(true);
    expect(atLastStep(state)).toBe(false);
  });

  it("moves forward and back one step at a time", () => {
    expect(run([{ type: "start" }, { type: "next" }, { type: "next" }])).toEqual(at(2));
    expect(run([{ type: "start" }, { type: "next" }, { type: "next" }, { type: "previous" }])).toEqual(at(1));
  });

  it("stays put at either end", () => {
    const first = run([{ type: "start" }]);
    expect(walkthroughReducer(first, { type: "previous" })).toBe(first);

    const last = run([{ type: "jump", step: 4 }]);
    expect(atLastStep(last)).toBe(true);
    expect(walkthroughReducer(last, { type: "next" })).toBe(last);
  });

  it("ignores next and previous while the whole diagram is showing", () => {
    const state = initialWalkthrough(5);
    expect(walkthroughReducer(state, { type: "next" })).toBe(state);
    expect(walkthroughReducer(state, { type: "previous" })).toBe(state);
  });

  it("jumps to a step from either mode", () => {
    expect(run([{ type: "jump", step: 3 }])).toEqual(at(3));
    expect(run([{ type: "start" }, { type: "jump", step: 2 }])).toEqual(at(2));
  });

  it("keeps a jump inside the steps the diagram has", () => {
    expect(run([{ type: "jump", step: 99 }])).toEqual(at(4));
    expect(run([{ type: "jump", step: -3 }])).toEqual(at(0));
    expect(run([{ type: "jump", step: 2.9 }])).toEqual(at(2));
    const state = run([{ type: "start" }]);
    expect(walkthroughReducer(state, { type: "jump", step: Number.NaN })).toBe(state);
  });

  it("goes back to the whole diagram and forgets the step", () => {
    expect(run([{ type: "jump", step: 3 }, { type: "showWhole" }])).toEqual(whole);
    expect(run([{ type: "jump", step: 3 }, { type: "showWhole" }, { type: "start" }])).toEqual(at(0));
  });

  it("plays from the first step when the whole diagram is showing", () => {
    expect(run([{ type: "play" }])).toEqual(at(0, true));
  });

  it("plays from the current step, and pauses", () => {
    expect(run([{ type: "jump", step: 2 }, { type: "play" }])).toEqual(at(2, true));
    expect(run([{ type: "jump", step: 2 }, { type: "play" }, { type: "pause" }])).toEqual(at(2));
  });

  it("moves on one step with each tick while playing", () => {
    expect(run([{ type: "play" }, { type: "tick" }, { type: "tick" }])).toEqual(at(2, true));
  });

  it("stops playing when a tick reaches the last step", () => {
    const state = run([{ type: "jump", step: 3 }, { type: "play" }, { type: "tick" }]);
    expect(state).toEqual(at(4));
    expect(walkthroughReducer(state, { type: "tick" })).toBe(state);
  });

  it("plays through every step and stops on the last", () => {
    const ticks: WalkthroughAction[] = Array.from({ length: 10 }, () => ({ type: "tick" }));
    expect(run([{ type: "play" }, ...ticks])).toEqual(at(4));
  });

  it("ignores a tick that arrives after pausing or leaving the walkthrough", () => {
    const paused = run([{ type: "play" }, { type: "pause" }]);
    expect(walkthroughReducer(paused, { type: "tick" })).toBe(paused);
    const left = run([{ type: "play" }, { type: "showWhole" }]);
    expect(left).toEqual(whole);
    expect(walkthroughReducer(left, { type: "tick" })).toBe(left);
  });

  it("keeps playing when you step by hand, until the last step", () => {
    expect(run([{ type: "play" }, { type: "next" }])).toEqual(at(1, true));
    expect(run([{ type: "play" }, { type: "next" }, { type: "previous" }])).toEqual(at(0, true));
    expect(run([{ type: "play" }, { type: "jump", step: 3 }])).toEqual(at(3, true));
    expect(run([{ type: "play" }, { type: "jump", step: 4 }])).toEqual(at(4));
    expect(run([{ type: "jump", step: 3 }, { type: "play" }, { type: "next" }])).toEqual(at(4));
  });

  it("plays again from the first step once the walkthrough has finished", () => {
    expect(run([{ type: "jump", step: 4 }, { type: "play" }])).toEqual(at(0, true));
  });

  it("returns the same state when an action changes nothing", () => {
    const playing = run([{ type: "play" }]);
    expect(walkthroughReducer(playing, { type: "play" })).toBe(playing);
    const paused = run([{ type: "start" }]);
    expect(walkthroughReducer(paused, { type: "pause" })).toBe(paused);
    expect(walkthroughReducer(paused, { type: "start" })).toBe(paused);
    const state = initialWalkthrough(5);
    expect(walkthroughReducer(state, { type: "showWhole" })).toBe(state);
  });

  it("never plays a diagram with a single step", () => {
    expect(run([{ type: "play" }], initialWalkthrough(1))).toEqual({ stepCount: 1, mode: "walk", step: 0, playing: false });
  });

  it("does nothing for a diagram without steps", () => {
    const state = initialWalkthrough(0);
    const actions: WalkthroughAction[] = [{ type: "start" }, { type: "play" }, { type: "next" }, { type: "jump", step: 2 }, { type: "tick" }];
    for (const action of actions) expect(walkthroughReducer(state, action)).toBe(state);
    expect(initialWalkthrough(-2).stepCount).toBe(0);
    expect(initialWalkthrough(Number.NaN).stepCount).toBe(0);
  });
});

describe("visitedNodes", () => {
  const steps = [{ node: "load" }, { node: "parse" }, { node: "chunk" }, { node: "embed" }];

  it("lists the nodes of the steps so far, the current one included", () => {
    expect(visitedNodes(steps, 0)).toEqual(["load"]);
    expect(visitedNodes(steps, 2)).toEqual(["load", "parse", "chunk"]);
    expect(visitedNodes(steps, 3)).toEqual(["load", "parse", "chunk", "embed"]);
  });

  it("keeps the step inside the range", () => {
    expect(visitedNodes(steps, -1)).toEqual(["load"]);
    expect(visitedNodes(steps, 40)).toEqual(["load", "parse", "chunk", "embed"]);
    expect(visitedNodes([], 0)).toEqual([]);
  });

  it("lists a node once when two steps point at it", () => {
    const loop = [{ node: "plan" }, { node: "act" }, { node: "plan" }];
    expect(visitedNodes(loop, 2)).toEqual(["plan", "act"]);
  });

  describe("with nodes that no step names", () => {
    // "clean" sits between two named nodes, "index" ends the chain, "orphan" is linked to nothing.
    const flow = parseFlow(`flowchart TD
      load["Load"] --> parse["Parse"]
      parse --> clean["Clean"]
      clean --> chunk["Chunk"]
      chunk --> embed["Embed"]
      embed --> index["Index"]
      orphan["Legend"]`);

    it("leaves them out until a step that leads to them is behind you", () => {
      expect(visitedNodes(steps, 0, flow)).toEqual(["load"]);
      // On "parse" the walkthrough has not moved past it yet, so "clean" is still ahead.
      expect(visitedNodes(steps, 1, flow)).toEqual(["load", "parse"]);
      expect(visitedNodes(steps, 2, flow)).toEqual(["load", "parse", "chunk", "clean"]);
    });

    it("has every node in by the last step", () => {
      expect(visitedNodes(steps, 3, flow).sort()).toEqual(["chunk", "clean", "embed", "index", "load", "orphan", "parse"]);
    });

    it("follows a run of unnamed nodes back to the named one before it", () => {
      const chain = parseFlow("flowchart LR\n  a --> b --> c --> d\n  d --> e");
      const named = [{ node: "a" }, { node: "d" }, { node: "e" }];
      expect(visitedNodes(named, 0, chain)).toEqual(["a"]);
      expect(visitedNodes(named, 1, chain)).toEqual(["a", "d", "b", "c"]);
    });
  });
});
