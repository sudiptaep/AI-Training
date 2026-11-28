import { useState } from "react";

/** Which cards of a set are turned over. It lives as long as the component that holds it, and is not saved anywhere. */
export type Deck = {
  total: number;
  count: number;
  isTurned: (index: number) => boolean;
  toggle: (index: number) => void;
  showAll: () => void;
  coverAll: () => void;
};

export function useTurned(total: number): Deck {
  const [turned, setTurned] = useState<ReadonlySet<number>>(() => new Set());
  return {
    total,
    count: turned.size,
    isTurned: (index) => turned.has(index),
    toggle: (index) =>
      setTurned((before) => {
        const after = new Set(before);
        if (!after.delete(index)) after.add(index);
        return after;
      }),
    showAll: () => setTurned(new Set(Array.from({ length: total }, (_, index) => index))),
    coverAll: () => setTurned(new Set()),
  };
}
