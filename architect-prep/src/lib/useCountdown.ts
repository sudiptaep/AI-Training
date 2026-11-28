import { useEffect, useReducer } from "react";
import { idleCountdown, secondsLeft, stepCountdown, type CountdownStatus } from "./timer.ts";

export type CountdownControls = {
  status: CountdownStatus;
  /** Whole seconds left, as shown on the clock. */
  seconds: number;
  start: () => void;
  pause: () => void;
  reset: () => void;
};

/** A countdown the learner can start, pause and reset. It stops by itself at zero with status "done". */
export function useCountdown(totalSeconds: number): CountdownControls {
  const [state, dispatch] = useReducer(stepCountdown, totalSeconds * 1000, idleCountdown);
  const running = state.status === "running";

  useEffect(() => {
    if (!running) return;
    const tick = () => dispatch({ type: "tick", now: Date.now() });
    const interval = window.setInterval(tick, 200);
    // Browsers slow timers down in background tabs: catch up the moment the tab is looked at again.
    document.addEventListener("visibilitychange", tick);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [running]);

  return {
    status: state.status,
    seconds: secondsLeft(state),
    start: () => dispatch({ type: "start", now: Date.now() }),
    pause: () => dispatch({ type: "pause", now: Date.now() }),
    reset: () => dispatch({ type: "reset" }),
  };
}
