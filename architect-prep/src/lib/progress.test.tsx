// @vitest-environment jsdom
/**
 * Progress is the learner's only record, and it lives in localStorage. These tests check what is written there,
 * what a fresh page load reads back, and that a second tab is kept in step.
 */
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Progress } from "./progress.ts";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const KEY = "architect-prep:progress:v1";
const EMPTY: Progress = { version: 1, quiz: {}, practised: {}, sessions: [] };

/** The module as a page load would get it: it reads localStorage once, when it is first imported. */
async function load() {
  vi.resetModules();
  return import("./progress.ts");
}
const stored = () => JSON.parse(localStorage.getItem(KEY) ?? "null") as Progress | null;

beforeEach(() => {
  localStorage.clear();
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-03-01T09:00:00Z"));
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("what is saved", () => {
  it("writes each quiz answer under the progress key and counts attempts", async () => {
    const progress = await load();
    progress.recordAnswer("module-04-q01", false);
    vi.setSystemTime(new Date("2026-03-01T09:05:00Z"));
    progress.recordAnswer("module-04-q01", true);

    expect(stored()).toEqual({
      ...EMPTY,
      quiz: { "module-04-q01": { attempts: 2, correct: 1, lastCorrect: true, lastAt: Date.parse("2026-03-01T09:05:00Z") } },
    });
  });

  it("reads the same progress back on a fresh load", async () => {
    const first = await load();
    first.recordAnswer("module-04-q01", true);
    first.recordSession({ scope: "Module 4 — RAG architecture", total: 10, correct: 7, seconds: 540 });
    first.setPractised("module-04-iq-3", true);
    first.setLastSection("module-04");
    const saved = first.getProgress();

    const second = await load();
    expect(second.getProgress()).toEqual(saved);
    expect(second.getProgress()).toEqual({
      version: 1,
      quiz: { "module-04-q01": { attempts: 1, correct: 1, lastCorrect: true, lastAt: Date.now() } },
      practised: { "module-04-iq-3": Date.now() },
      sessions: [{ scope: "Module 4 — RAG architecture", total: 10, correct: 7, seconds: 540, at: Date.now() }],
      lastSection: "module-04",
    });
  });

  it("removes an interview question that is unmarked", async () => {
    const progress = await load();
    progress.setPractised("module-04-iq-3", true);
    progress.setPractised("module-04-iq-4", true);
    progress.setPractised("module-04-iq-3", false);
    expect(Object.keys(stored()!.practised)).toEqual(["module-04-iq-4"]);
  });

  it("keeps the 30 most recent sessions, newest first", async () => {
    const progress = await load();
    for (let i = 1; i <= 33; i++) progress.recordSession({ scope: `Session ${i}`, total: 10, correct: i % 10 });

    const sessions = stored()!.sessions;
    expect(sessions).toHaveLength(30);
    expect(sessions[0]!.scope).toBe("Session 33");
    expect(sessions[29]!.scope).toBe("Session 4");
  });

  it("clears quiz answers and sessions but keeps the rest when the quiz is reset", async () => {
    const progress = await load();
    progress.recordAnswer("module-04-q01", true);
    progress.recordSession({ scope: "All sections", total: 5, correct: 5 });
    progress.setPractised("module-04-iq-3", true);
    progress.setLastSection("module-05");
    progress.resetQuizProgress();

    expect(stored()).toEqual({ ...EMPTY, practised: { "module-04-iq-3": Date.now() }, lastSection: "module-05" });
  });
});

describe("what a fresh load accepts", () => {
  it("starts empty when nothing is stored", async () => {
    expect((await load()).getProgress()).toEqual(EMPTY);
  });

  it("starts empty when the stored text is not JSON", async () => {
    localStorage.setItem(KEY, "{not json");
    expect((await load()).getProgress()).toEqual(EMPTY);
  });

  it.each(["null", "[]", '"text"', JSON.stringify({ version: 2, quiz: { "module-04-q01": {} } }), JSON.stringify({ quiz: {} })])(
    "starts empty when the stored value is %s, which is not version 1",
    async (value) => {
      localStorage.setItem(KEY, value);
      expect((await load()).getProgress()).toEqual(EMPTY);
    },
  );

  it("fills in the parts an older save does not have", async () => {
    localStorage.setItem(KEY, JSON.stringify({ version: 1, quiz: { "module-04-q01": { attempts: 1, correct: 0, lastCorrect: false, lastAt: 5 } } }));
    expect((await load()).getProgress()).toEqual({ ...EMPTY, quiz: { "module-04-q01": { attempts: 1, correct: 0, lastCorrect: false, lastAt: 5 } } });
  });
});

describe("when storage fails", () => {
  it("keeps progress in memory when writing throws, and does not throw itself", async () => {
    const progress = await load();
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("The quota has been exceeded.", "QuotaExceededError");
    });

    expect(() => progress.recordAnswer("module-04-q01", true)).not.toThrow();
    expect(progress.getProgress().quiz["module-04-q01"]?.attempts).toBe(1);
    expect(stored()).toBeNull();
  });

  it("starts empty when reading throws", async () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new DOMException("Storage is disabled.", "SecurityError");
    });
    expect((await load()).getProgress()).toEqual(EMPTY);
  });
});

describe("a second tab", () => {
  let host: HTMLDivElement;
  let unmount: () => Promise<void>;
  let seen: Progress[];

  /** Mounts a component that reads progress the way every page does. */
  async function watch(progress: typeof import("./progress.ts")) {
    seen = [];
    function Probe() {
      seen.push(progress.useProgress());
      return null;
    }
    host = document.createElement("div");
    document.body.append(host);
    const root = createRoot(host);
    await act(async () => root.render(<Probe />));
    unmount = async () => {
      unmount = async () => {};
      await act(async () => root.unmount());
      host.remove();
    };
  }

  /** What the browser does in this tab when another tab writes `value` under `key`. */
  async function otherTabWrites(key: string, value: Progress) {
    localStorage.setItem(key, JSON.stringify(value));
    await act(async () => {
      window.dispatchEvent(new StorageEvent("storage", { key, newValue: JSON.stringify(value) }));
    });
  }

  afterEach(() => unmount?.());

  it("shows progress recorded in another tab", async () => {
    const progress = await load();
    await watch(progress);
    expect(seen.at(-1)).toEqual(EMPTY);

    const fromOtherTab: Progress = { ...EMPTY, quiz: { "module-05-q02": { attempts: 3, correct: 2, lastCorrect: true, lastAt: 99 } } };
    await otherTabWrites(KEY, fromOtherTab);

    expect(seen.at(-1)).toEqual(fromOtherTab);
    expect(progress.getProgress()).toEqual(fromOtherTab);
  });

  it("builds on the other tab's progress, not on its own older copy", async () => {
    const progress = await load();
    await watch(progress);
    await otherTabWrites(KEY, { ...EMPTY, quiz: { "module-05-q02": { attempts: 1, correct: 1, lastCorrect: true, lastAt: 99 } } });

    await act(async () => progress.recordAnswer("module-04-q01", false));

    expect(Object.keys(stored()!.quiz).sort()).toEqual(["module-04-q01", "module-05-q02"]);
    expect(seen.at(-1)).toEqual(stored());
  });

  it("ignores a change to any other key", async () => {
    const progress = await load();
    await watch(progress);
    const renders = seen.length;
    await otherTabWrites("architect-prep:chat:v1", { ...EMPTY, lastSection: "module-09" });

    expect(seen).toHaveLength(renders);
    expect(progress.getProgress()).toEqual(EMPTY);
  });

  it("stops listening once the page is gone", async () => {
    const progress = await load();
    await watch(progress);
    await unmount();
    const renders = seen.length;
    await otherTabWrites(KEY, { ...EMPTY, lastSection: "module-09" });

    expect(seen).toHaveLength(renders);
  });
});
