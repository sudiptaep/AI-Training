import { useEffect, useRef, useState } from "react";

const secondsLeft = (startedAt: number, limit: number) => Math.max(0, Math.ceil((startedAt + limit * 1000 - Date.now()) / 1000));

/**
 * Whole seconds left of a time limit that began at `startedAt` (a Date.now() value), or null when there is no limit.
 * It reads the wall clock on every tick, so a throttled background tab cannot stretch the time.
 * `onExpire` runs once, from the timer, when the time is used up.
 */
export function useCountdown(startedAt: number, limit: number | null, onExpire: () => void): number | null {
  const [remaining, setRemaining] = useState(() => (limit === null ? 0 : secondsLeft(startedAt, limit)));

  // Always call the newest handler, which sees the answers given so far.
  const expire = useRef(onExpire);
  useEffect(() => {
    expire.current = onExpire;
  });

  useEffect(() => {
    if (limit === null) return;
    let expired = false;
    const tick = () => {
      const next = secondsLeft(startedAt, limit);
      setRemaining(next);
      if (next === 0 && !expired) {
        expired = true;
        window.clearInterval(timer);
        expire.current();
      }
    };
    const timer = window.setInterval(tick, 250);
    return () => window.clearInterval(timer);
  }, [startedAt, limit]);

  return limit === null ? null : remaining;
}
