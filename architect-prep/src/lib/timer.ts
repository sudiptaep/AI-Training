/**
 * The answer timer's state machine. The handbook's method is to answer each interview question
 * out loud in under two minutes, so the countdown starts at ANSWER_SECONDS.
 *
 * Time is measured against the clock (`endsAt`) instead of counting ticks, so a throttled
 * background tab cannot make the countdown run slow.
 */

export const ANSWER_SECONDS = 120;

export type CountdownStatus = "idle" | "running" | "paused" | "done";

export type Countdown = {
  status: CountdownStatus;
  totalMs: number;
  /** Milliseconds left as of the last start, pause or tick. */
  remainingMs: number;
  /** Clock time at which a running countdown reaches zero. */
  endsAt: number | null;
};

export type CountdownAction = { type: "start"; now: number } | { type: "pause"; now: number } | { type: "tick"; now: number } | { type: "reset" };

export function idleCountdown(totalMs: number): Countdown {
  return { status: "idle", totalMs, remainingMs: totalMs, endsAt: null };
}

/** Whole seconds to show: 119,001 ms still reads as 2:00, and 0:00 appears only when time is up. */
export function secondsLeft(countdown: Countdown): number {
  return Math.max(0, Math.ceil(countdown.remainingMs / 1000));
}

export function stepCountdown(state: Countdown, action: CountdownAction): Countdown {
  switch (action.type) {
    case "start": {
      if (state.status === "running") return state;
      // Starting again after time ran out begins a fresh two minutes.
      const from = state.status === "done" || state.remainingMs <= 0 ? state.totalMs : state.remainingMs;
      return { ...state, status: "running", remainingMs: from, endsAt: action.now + from };
    }
    case "pause": {
      if (state.status !== "running" || state.endsAt === null) return state;
      const remainingMs = Math.max(0, state.endsAt - action.now);
      return remainingMs === 0
        ? { ...state, status: "done", remainingMs: 0, endsAt: null }
        : { ...state, status: "paused", remainingMs, endsAt: null };
    }
    case "tick": {
      if (state.status !== "running" || state.endsAt === null) return state;
      const remainingMs = Math.max(0, state.endsAt - action.now);
      if (remainingMs === 0) return { ...state, status: "done", remainingMs: 0, endsAt: null };
      const next = { ...state, remainingMs };
      // Same second on the clock: keep the old object so nothing re-renders.
      return secondsLeft(next) === secondsLeft(state) ? state : next;
    }
    case "reset":
      return idleCountdown(state.totalMs);
  }
}

/** 95 -> "1:35" */
export function formatClock(seconds: number): string {
  const whole = Math.max(0, Math.floor(seconds));
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
}

/** 95 -> "1 minute 35 seconds", for screen readers. */
export function spokenTime(seconds: number): string {
  const whole = Math.max(0, Math.floor(seconds));
  const minutes = Math.floor(whole / 60);
  const rest = whole % 60;
  const parts: string[] = [];
  if (minutes > 0) parts.push(`${minutes} ${minutes === 1 ? "minute" : "minutes"}`);
  if (rest > 0 || minutes === 0) parts.push(`${rest} ${rest === 1 ? "second" : "seconds"}`);
  return parts.join(" ");
}
