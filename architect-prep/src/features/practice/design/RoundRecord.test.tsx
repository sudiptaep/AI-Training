// @vitest-environment jsdom
/**
 * The chart of round totals, drawn. jsdom lays nothing out, so the chart's container is given a size by hand;
 * everything else is Recharts doing what it does in a browser.
 */
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { DesignRound } from "../../../lib/study.ts";
import { ScoreStrip, TotalsChart } from "./RoundRecord.tsx";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const round = (n: number, scores: number[]): DesignRound => ({
  id: `round-${n}`,
  at: Date.parse("2026-11-01T10:00:00Z") + n * 86_400_000,
  prompt: `Prompt ${n}`,
  plannedMinutes: 45,
  usedMinutes: 44,
  scores,
  notes: "",
  ranBy: "self",
});

let container: HTMLDivElement;
let unmount: (() => Promise<void>) | undefined;

async function mount(ui: React.ReactNode) {
  container = document.createElement("div");
  document.body.append(container);
  const root = createRoot(container);
  await act(async () => root.render(ui));
  unmount = async () => {
    await act(async () => root.unmount());
    container.remove();
  };
}

beforeEach(() => {
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  const sized = (element: Element) => element.classList.contains("recharts-responsive-container");
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
    const [width, height] = sized(this) ? [520, 208] : [0, 0];
    return { x: 0, y: 0, top: 0, left: 0, right: width, bottom: height, width, height, toJSON: () => ({}) };
  });
});

afterEach(async () => {
  await unmount?.();
  unmount = undefined;
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("the chart of totals", () => {
  it("draws one dot per round against the pass line, solid at 12 or more and hollow below", async () => {
    await mount(<TotalsChart rounds={[round(1, [1, 1, 1, 1, 1, 1, 1, 1]), round(2, [2, 2, 2, 1, 1, 1, 2, 1]), round(3, [2, 2, 2, 2, 2, 2, 1, 1])]} />);

    expect(container.querySelector("[role='img']")?.getAttribute("aria-label")).toBe("Totals out of 16, round by round: 8, 12, 14. The pass mark is 12.");
    expect(container.querySelector("svg.recharts-surface")).not.toBeNull();
    expect(container.querySelector(".recharts-reference-line line")).not.toBeNull();

    const dots = Array.from(container.querySelectorAll(".recharts-line-dots circle"));
    expect(dots).toHaveLength(3);
    const fills = dots.map((dot) => dot.getAttribute("fill"));
    // Below the pass mark the dot is paper-coloured with a redline ring; at or above it, solid green.
    expect(fills[0]).not.toBe(fills[1]);
    expect(fills[1]).toBe(fills[2]);
    expect(dots[0]!.getAttribute("stroke")).not.toBe(dots[1]!.getAttribute("stroke"));
    // Higher totals sit higher on the page.
    expect(Number(dots[2]!.getAttribute("cy"))).toBeLessThan(Number(dots[0]!.getAttribute("cy")));

    // The bottom axis runs to the 13 rounds the critique asks for, however few are done.
    const ticks = Array.from(container.querySelectorAll(".recharts-xAxis-tick-labels .recharts-cartesian-axis-tick-value")).map((tick) => tick.textContent);
    expect(ticks[0]).toBe("1");
    expect(ticks.at(-1)).toBe("13");
    expect(container.textContent).not.toContain("Your first round lands here.");
  });

  it("shows the pass line and an invitation when there are no rounds", async () => {
    await mount(<TotalsChart rounds={[]} />);
    expect(container.querySelector("[role='img']")?.getAttribute("aria-label")).toBe("No rounds yet. The pass mark is 12 of 16.");
    expect(container.querySelector(".recharts-reference-line line")).not.toBeNull();
    expect(container.querySelectorAll(".recharts-xAxis-tick-labels .recharts-cartesian-axis-tick-value")).toHaveLength(13);
    expect(container.querySelectorAll(".recharts-line-dots circle")).toHaveLength(0);
    expect(container.textContent).toContain("Your first round lands here.");
  });

  it("stretches the bottom axis when more than 13 rounds are done", async () => {
    await mount(<TotalsChart rounds={Array.from({ length: 15 }, (_, i) => round(i + 1, [1, 1, 1, 1, 1, 1, 1, 1]))} />);
    expect(container.querySelectorAll(".recharts-line-dots circle")).toHaveLength(15);
    const ticks = Array.from(container.querySelectorAll(".recharts-xAxis-tick-labels .recharts-cartesian-axis-tick-value")).map((tick) => tick.textContent);
    expect(ticks.at(-1)).toBe("15");
  });
});

describe("the strip of step scores", () => {
  it("shows each digit and names every step for a screen reader", async () => {
    await mount(<ScoreStrip scores={[2, 1, 0, 2, 2, 1, 2, 0]} />);
    const strip = container.querySelector("[role='img']")!;
    expect(strip.getAttribute("aria-label")).toBe(
      "Scores by step: Clarify 2, Is AI needed, and which kind 1, High-level architecture 0, Deep-dive 2, Evaluation plan 2, Security and governance 1, Scale, cost and latency 2, Roll-out and evolution 0",
    );
    expect(Array.from(strip.children).map((cell) => cell.textContent)).toEqual(["2", "1", "0", "2", "2", "1", "2", "0"]);
  });
});
