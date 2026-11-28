/**
 * A stopwatch that counts up, for timing the narrative said aloud. Time is measured against the clock
 * (`startedAt`), not by counting ticks, so a throttled background tab cannot make it run slow.
 */
import { useEffect, useReducer } from "react";

/** Three times the 30-second mark. A stopwatch left running stops itself here, and that time is not kept. */
export const STOPWATCH_LIMIT_MS = 90_000;

export type Stopwatch = {
  status: "idle" | "running" | "stopped";
  startedAt: number | null;
  elapsedMs: number;
  /** True when it stopped itself at the limit, which means nobody was timing anything. */
  ranOut: boolean;
};

export type StopwatchAction = { type: "start"; now: number } | { type: "tick"; now: number } | { type: "stop"; now: number } | { type: "reset" };

export const IDLE: Stopwatch = { status: "idle", startedAt: null, elapsedMs: 0, ranOut: false };

const tenths = (ms: number) => Math.floor(ms / 100);

export function stepStopwatch(state: Stopwatch, action: StopwatchAction): Stopwatch {
  switch (action.type) {
    case "start":
      return state.status === "running" ? state : { status: "running", startedAt: action.now, elapsedMs: 0, ranOut: false };
    case "tick": {
      if (state.status !== "running" || state.startedAt === null) return state;
      const elapsedMs = Math.max(0, action.now - state.startedAt);
      if (elapsedMs >= STOPWATCH_LIMIT_MS) return { status: "stopped", startedAt: null, elapsedMs: STOPWATCH_LIMIT_MS, ranOut: true };
      // Same tenth of a second on the face: keep the old object so nothing re-renders.
      return tenths(elapsedMs) === tenths(state.elapsedMs) ? state : { ...state, elapsedMs };
    }
    case "stop": {
      if (state.status !== "running" || state.startedAt === null) return state;
      const elapsedMs = Math.max(0, action.now - state.startedAt);
      return elapsedMs >= STOPWATCH_LIMIT_MS
        ? { status: "stopped", startedAt: null, elapsedMs: STOPWATCH_LIMIT_MS, ranOut: true }
        : { status: "stopped", startedAt: null, elapsedMs, ranOut: false };
    }
    case "reset":
      return IDLE;
  }
}

/** Elapsed time to a tenth of a second: 28,449 ms is 28.4. */
export const elapsedSeconds = (ms: number) => tenths(ms) / 10;

export type StopwatchControls = {
  status: Stopwatch["status"];
  /** Seconds on the face, to a tenth. */
  seconds: number;
  ranOut: boolean;
  start: () => void;
  /** Stops the watch and returns the time to keep, or null when there is none (not running, or it had run out). */
  stop: () => number | null;
  reset: () => void;
};

export function useStopwatch(): StopwatchControls {
  const [state, dispatch] = useReducer(stepStopwatch, IDLE);
  const running = state.status === "running";

  useEffect(() => {
    if (!running) return;
    const tick = () => dispatch({ type: "tick", now: Date.now() });
    const interval = window.setInterval(tick, 100);
    document.addEventListener("visibilitychange", tick);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [running]);

  return {
    status: state.status,
    seconds: elapsedSeconds(state.elapsedMs),
    ranOut: state.ranOut,
    start: () => dispatch({ type: "start", now: Date.now() }),
    stop: () => {
      const now = Date.now();
      const next = stepStopwatch(state, { type: "stop", now });
      dispatch({ type: "stop", now });
      return next !== state && next.status === "stopped" && !next.ranOut ? elapsedSeconds(next.elapsedMs) : null;
    },
    reset: () => dispatch({ type: "reset" }),
  };
}
