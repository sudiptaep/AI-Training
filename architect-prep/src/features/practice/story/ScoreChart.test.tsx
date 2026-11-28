// @vitest-environment jsdom
/**
 * The design-score chart. jsdom has no ResizeObserver and no layout, so the page tests see only the list that
 * says the scores in words. Here the chart is given a size, to check that the picture itself is drawn.
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { MockLoop } from "../../../lib/study.ts";
import { scoreRows, scoreTrend } from "./loopModel.ts";
import { ScoreChart } from "./ScoreChart.tsx";
import { all, mount, text } from "./testing.tsx";

const loop = (id: MockLoop["id"], designScore: number | null): MockLoop => ({ id, date: "", interviewer: "", done: designScore !== null, designScore, weakest: ["", ""], notes: "" });
const chart = (mocks: MockLoop[]) => <ScoreChart rows={scoreRows(mocks)} trend={scoreTrend(mocks)} />;

type Sized = { contentRect: { width: number; height: number } };
const scope = globalThis as { ResizeObserver?: unknown };
let page: Awaited<ReturnType<typeof mount>> | undefined;

beforeEach(() => {
  // An observer that reports a size at once, as a browser does after the first layout.
  scope.ResizeObserver = class {
    constructor(private report: (entries: Sized[]) => void) {}
    observe() {
      this.report([{ contentRect: { width: 520, height: 210 } }]);
    }
    unobserve() {}
    disconnect() {}
  };
});

afterEach(async () => {
  await page?.unmount();
  page = undefined;
  delete scope.ResizeObserver;
});

describe("the design-score chart", () => {
  it("draws a bar for each scored loop, names every loop with its week and labels the pass line", async () => {
    page = await mount(chart([loop("loop-1", 10), loop("loop-2", 13), loop("loop-3", null)]));
    const plot = page.container.querySelector<HTMLElement>("figure > div")!;
    expect(plot.getAttribute("aria-hidden")).toBe("true");
    expect(all(plot, ".recharts-bar-rectangle")).toHaveLength(2);
    const words = all(plot, "text").map(text);
    expect(words).toEqual(expect.arrayContaining(["Loop 1", "week 5", "Loop 2", "week 9", "Loop 3", "week 12", "Pass 12"]));
    // The chart is a picture for the eye: nothing in it takes keyboard focus.
    expect(plot.querySelector("[tabindex='0']")).toBeNull();
  });

  it("says the same in words under the picture", async () => {
    page = await mount(chart([loop("loop-1", 10), loop("loop-2", 13), loop("loop-3", null)]));
    expect(all(page.container, "figcaption li").map(text)).toEqual(["Loop 1, week 510 of 16, 2 under the pass line", "Loop 2, week 913 of 16, 1 over the pass line", "Loop 3, week 12Not scored yet"]);
    expect(text(page.container.querySelector("figcaption p"))).toBe("Loop 2 is 3 higher than loop 1.");
  });

  it("draws the frame and the pass line before any loop is scored", async () => {
    page = await mount(chart([loop("loop-1", null), loop("loop-2", null), loop("loop-3", null)]));
    const plot = page.container.querySelector<HTMLElement>("figure > div")!;
    expect(all(plot, ".recharts-bar-rectangle")).toHaveLength(0);
    expect(all(plot, "text").map(text)).toContain("Pass 12");
    expect(page.container.querySelector("figcaption p")).toBeNull();
  });

  it("leaves the picture out where the browser cannot size it, and keeps the words", async () => {
    delete scope.ResizeObserver;
    page = await mount(chart([loop("loop-1", 12), loop("loop-2", null), loop("loop-3", null)]));
    expect(page.container.querySelector("figure > div")).toBeNull();
    expect(all(page.container, "figcaption li").map(text)[0]).toBe("Loop 1, week 512 of 16, at the pass line");
  });
});
