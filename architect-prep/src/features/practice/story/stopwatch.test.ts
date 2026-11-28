import { describe, expect, it } from "vitest";
import { IDLE, STOPWATCH_LIMIT_MS, elapsedSeconds, stepStopwatch, type Stopwatch } from "./stopwatch.ts";

const T0 = 1_000_000;
const running = (): Stopwatch => stepStopwatch(IDLE, { type: "start", now: T0 });

describe("the stopwatch", () => {
  it("starts from zero and measures against the clock, not the ticks", () => {
    let watch = running();
    expect(watch).toEqual({ status: "running", startedAt: T0, elapsedMs: 0, ranOut: false });
    // One late tick after a throttled stretch still lands on the right time.
    watch = stepStopwatch(watch, { type: "tick", now: T0 + 12_340 });
    expect(elapsedSeconds(watch.elapsedMs)).toBe(12.3);
  });

  it("keeps the same state while the face would show the same tenth", () => {
    const first = stepStopwatch(running(), { type: "tick", now: T0 + 510 });
    expect(stepStopwatch(first, { type: "tick", now: T0 + 590 })).toBe(first);
    expect(stepStopwatch(first, { type: "tick", now: T0 + 600 })).not.toBe(first);
  });

  it("stops on the time of the press", () => {
    const stopped = stepStopwatch(running(), { type: "stop", now: T0 + 28_449 });
    expect(stopped).toEqual({ status: "stopped", startedAt: null, elapsedMs: 28_449, ranOut: false });
    expect(elapsedSeconds(stopped.elapsedMs)).toBe(28.4);
  });

  it("stops itself at the limit and says it ran out", () => {
    const ticked = stepStopwatch(running(), { type: "tick", now: T0 + STOPWATCH_LIMIT_MS + 5 });
    expect(ticked).toEqual({ status: "stopped", startedAt: null, elapsedMs: STOPWATCH_LIMIT_MS, ranOut: true });
    // A press that comes after the limit, before a tick has noticed, is the same thing.
    expect(stepStopwatch(running(), { type: "stop", now: T0 + STOPWATCH_LIMIT_MS + 5 }).ranOut).toBe(true);
  });

  it("ignores a second start, and ticks and stops while it is not running", () => {
    const watch = stepStopwatch(running(), { type: "tick", now: T0 + 5_000 });
    expect(stepStopwatch(watch, { type: "start", now: T0 + 6_000 })).toBe(watch);
    expect(stepStopwatch(IDLE, { type: "tick", now: T0 })).toBe(IDLE);
    expect(stepStopwatch(IDLE, { type: "stop", now: T0 })).toBe(IDLE);
    const stopped = stepStopwatch(watch, { type: "stop", now: T0 + 7_000 });
    expect(stepStopwatch(stopped, { type: "tick", now: T0 + 9_000 })).toBe(stopped);
  });

  it("starts afresh after a stop, and resets to idle", () => {
    const stopped = stepStopwatch(running(), { type: "stop", now: T0 + 7_000 });
    expect(stepStopwatch(stopped, { type: "start", now: T0 + 20_000 })).toEqual({ status: "running", startedAt: T0 + 20_000, elapsedMs: 0, ranOut: false });
    expect(stepStopwatch(stopped, { type: "reset" })).toBe(IDLE);
  });
});
