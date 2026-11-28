import { describe, expect, it } from "vitest";
import type { Topic } from "../../lib/content.ts";
import { START, scenarioReducer, stepView, type ScenarioState } from "./scenario.ts";

const scenario: Topic["scenario"] = {
  title: "A test",
  setting: "Three steps.",
  steps: [
    { nodes: ["a"], text: "one" },
    { nodes: ["b", "c"], text: "two", mood: "problem" },
    { nodes: ["d"], text: "three", mood: "fix" },
  ],
  outcome: "Done.",
};
const step = scenarioReducer(scenario.steps.length);
const run = (state: ScenarioState, ...types: Parameters<typeof step>[1]["type"][]) => types.reduce((s, type) => step(s, type === "jump" ? { type, step: 0 } : ({ type } as Parameters<typeof step>[1])), state);

describe("scenario", () => {
  it("starts on the plain design and plays from the first step", () => {
    expect(START).toEqual({ step: -1, playing: false });
    expect(step(START, { type: "play" })).toEqual({ step: 0, playing: true });
  });

  it("advances on each tick and stops playing on the last step", () => {
    expect(run(START, "play", "tick")).toEqual({ step: 1, playing: true });
    expect(run(START, "play", "tick", "tick")).toEqual({ step: 2, playing: false });
    expect(run(START, "play", "tick", "tick", "tick")).toEqual({ step: 2, playing: false });
  });

  it("ignores a tick while paused", () => {
    expect(run(START, "play", "pause", "tick")).toEqual({ step: 0, playing: false });
  });

  it("moves by hand without running past either end, and pauses", () => {
    expect(run(START, "next")).toEqual({ step: 0, playing: false });
    expect(run(START, "play", "next")).toEqual({ step: 1, playing: false });
    expect(run(START, "next", "next", "next", "next")).toEqual({ step: 2, playing: false });
    expect(run(START, "next", "previous", "previous")).toEqual({ step: -1, playing: false });
  });

  it("plays again from the start once it has finished", () => {
    expect(run(START, "next", "next", "next", "play")).toEqual({ step: 0, playing: true });
  });

  it("jumps to a step and clamps a step that does not exist", () => {
    expect(step(START, { type: "jump", step: 1 })).toEqual({ step: 1, playing: false });
    expect(step(START, { type: "jump", step: 99 })).toEqual({ step: 2, playing: false });
  });

  it("goes back to the plain design on reset", () => {
    expect(run(START, "play", "tick", "reset")).toEqual(START);
  });
});

describe("stepView", () => {
  it("lights nothing before the scenario starts", () => {
    expect(stepView(scenario, -1)).toEqual({ activeNodes: undefined, previousNodes: undefined, visitedNodes: undefined, mood: "normal" });
  });

  it("lights the step's boxes, remembers the ones before, and carries the step's mood", () => {
    expect(stepView(scenario, 0)).toEqual({ activeNodes: ["a"], previousNodes: [], visitedNodes: ["a"], mood: "normal" });
    expect(stepView(scenario, 1)).toEqual({ activeNodes: ["b", "c"], previousNodes: ["a"], visitedNodes: ["a", "b", "c"], mood: "problem" });
    expect(stepView(scenario, 2).mood).toBe("fix");
  });
});
