/**
 * How the learner has arranged the app's frame, kept in this browser.
 *
 *   const pinned = useRailPinned();   // re-renders when it changes, in this tab or another
 *   setRailPinned(true);
 *
 * The contents panel starts collapsed: the page gets the whole width, and the panel opens over it from the
 * "Contents" button. Pinning keeps it open as a column beside the page.
 */
import { useSyncExternalStore } from "react";

const KEY = "architect-prep:ui:v1";

type Prefs = { railPinned: boolean };
const DEFAULTS: Prefs = { railPinned: false };

function read(): Prefs {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? "null") as Partial<Prefs> | null;
    return { railPinned: saved?.railPinned === true };
  } catch {
    return DEFAULTS;
  }
}

let state: Prefs = read();
const listeners = new Set<() => void>();

function commit(next: Prefs) {
  state = next;
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    /* storage unavailable: the choice lasts for this visit */
  }
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

// Another tab changed the arrangement: follow it.
if (typeof window !== "undefined") {
  window.addEventListener("storage", (event) => {
    if (event.key !== KEY && event.key !== null) return;
    state = read();
    listeners.forEach((listener) => listener());
  });
}

/** Whether the contents panel is kept open as a column beside the page. */
export function useRailPinned(): boolean {
  return useSyncExternalStore(subscribe, () => state.railPinned);
}

export function setRailPinned(pinned: boolean) {
  if (pinned !== state.railPinned) commit({ ...state, railPinned: pinned });
}

/** For tests: back to the arrangement a first visit gets. */
export function resetUiPrefs() {
  commit(DEFAULTS);
}
