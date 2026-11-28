// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { askClaude, useScreenContext } from "../../lib/chat.ts";
import type { DiagramWithSource } from "../../lib/content.ts";
import { downloadText } from "../../ui/index.ts";
import { DiagramsPage } from "./DiagramsPage.tsx";
import { STEP_INTERVAL_MS } from "./walkthrough.ts";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

/* ---- Fixtures: two diagrams, so the page is tested the same way whatever content exists ---- */

const fixtures = vi.hoisted(() => {
  const release = {
    id: "safe-release",
    title: "Releasing a new version safely",
    description: "How a new prompt or model version reaches users. Draw it when you are asked about roll-out.",
    sectionIds: ["module-07", "module-08"],
    steps: [
      { node: "new_version", title: "Start from a new version", detail: "A version is the prompt, the model and the retrieval config together." },
      { node: "eval_gate", title: "Offline eval gate", detail: "It has to pass the **golden set** before any traffic sees it." },
      { node: "canary", title: "Canary", detail: "Send 1-5% of traffic and watch the online metrics." },
      { node: "pin_version", title: "Pin the version", detail: "Pin it so that nothing changes underneath you." },
    ],
    // "shadow" is a node that no step names.
    source: [
      "flowchart TD",
      '  new_version["New version"]',
      '  eval_gate{"Passes the eval gate?"}',
      '  shadow["Shadow traffic"]',
      '  canary["Canary"]',
      '  pin_version["Pin the version"]',
      "  new_version --> eval_gate",
      '  eval_gate -- "yes" --> shadow',
      "  shadow --> canary",
      "  canary --> pin_version",
      "",
    ].join("\n"),
  };
  const loop = {
    id: "agent-loop",
    title: "Agent loop",
    description: "Observe, plan, act, repeat.",
    sectionIds: ["module-05"],
    steps: [
      { node: "observe", title: "Observe", detail: "Read the task and the state." },
      { node: "plan", title: "Plan", detail: "Choose the next action." },
      { node: "act", title: "Act", detail: "Call the tool." },
    ],
    source: "flowchart TD\n  observe --> plan\n  plan --> act\n  act --> observe\n",
  };
  return { release, loop, bank: [] as unknown[], rendered: { fire: (_svg: string) => {} } };
});

vi.mock("../../lib/content.ts", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../lib/content.ts")>();
  const bank = fixtures.bank as DiagramWithSource[];
  return { ...actual, diagrams: bank, getDiagram: (id: string | undefined) => bank.find((diagram) => diagram.id === id) };
});
vi.mock("../../lib/chat.ts", () => ({ useTutorName: () => "Claude", askClaude: vi.fn(), useScreenContext: vi.fn() }));
vi.mock("../../ui/primitives.tsx", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../ui/primitives.tsx")>()),
  downloadText: vi.fn(),
}));
// The stand-in shows what the page asked the drawing to do. DiagramWalkthrough.test.tsx checks the marks on the real drawing.
vi.mock("../../ui/MermaidDiagram.tsx", () => ({
  MermaidDiagram(props: { source: string; title: string; activeNode?: string; visitedNodes?: string[]; onRendered?: (svg: string) => void }) {
    fixtures.rendered.fire = (svg) => props.onRendered?.(svg);
    return (
      <div
        data-testid="diagram"
        aria-label={props.title}
        data-source={props.source}
        data-active={props.activeNode ?? "none"}
        data-visited={props.visitedNodes ? props.visitedNodes.join(" ") : "none"}
      />
    );
  },
}));

/* ---- Helpers ---- */

let container: HTMLElement;
let unmount: () => Promise<void>;

async function open(path: string, diagrams: unknown[] = [fixtures.release, fixtures.loop]) {
  fixtures.bank.splice(0, fixtures.bank.length, ...diagrams);
  container = document.createElement("div");
  document.body.append(container);
  const root = createRoot(container);
  await act(async () => {
    root.render(
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="diagrams" element={<DiagramsPage />} />
          <Route path="diagrams/:diagramId" element={<DiagramsPage />} />
          <Route path="*" element={<p>Somewhere else</p>} />
        </Routes>
      </MemoryRouter>,
    );
  });
  unmount = async () => {
    await act(async () => root.unmount());
    container.remove();
  };
}

const text = (node: Element | null | undefined) => (node?.textContent ?? "").replace(/\s+/g, " ").trim();
const all = (selector: string, root: ParentNode = container) => Array.from(root.querySelectorAll<HTMLElement>(selector));
const one = (selector: string) => container.querySelector<HTMLElement>(selector);
const button = (name: string) => all("button").find((candidate) => text(candidate) === name);
const link = (name: string) => all("a").find((candidate) => text(candidate) === name);
const click = (element: HTMLElement | undefined) => act(async () => element!.click());
const press = (key: string, on: Element, init: KeyboardEventInit = {}) =>
  act(async () => void on.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true, ...init })));

const diagram = () => one('[data-testid="diagram"]')!;
/** What the step panel announces: its lines, joined. */
const stepText = () => all('[aria-live="polite"][aria-atomic="true"] > *').map(text).join(" | ");
const currentStep = () => all('[aria-current="step"]').map(text);

beforeEach(() => {
  vi.mocked(askClaude).mockClear();
  vi.mocked(useScreenContext).mockClear();
  vi.mocked(downloadText).mockClear();
});
afterEach(async () => {
  vi.useRealTimers();
  await unmount?.();
});

/* ---- The list ---- */

describe("the list of diagrams", () => {
  it("heads the sheet with the counts in the title block", async () => {
    await open("/diagrams");
    expect(text(one("h1"))).toBe("Diagrams");
    expect(text(one(".sheet__lede"))).toContain("the way you would explain it at a whiteboard");
    expect(all(".title-block__cell").map(text)).toEqual(["Diagrams2", "Total steps7", "FormatMermaid flowchart"]);
  });

  it("gives each diagram a row with its title, description, sections and number of steps", async () => {
    await open("/diagrams");
    const rows = all("article > ul > li");
    expect(rows).toHaveLength(2);
    expect(text(rows[0]!.querySelector("h2"))).toBe("Releasing a new version safely");
    expect(rows[0]!.querySelector("h2 a")!.getAttribute("href")).toBe("/diagrams/safe-release");
    expect(text(rows[0])).toContain("How a new prompt or model version reaches users.");
    expect(all(":scope ul a", rows[0]).map((a) => [a.getAttribute("href"), text(a)])).toEqual([
      ["/handbook/module-07", "Module 7 — LLMOps, serving, cost and latency"],
      ["/handbook/module-08", "Module 8 — Evaluation and observability"],
    ]);
    expect(text(rows[0])).toContain("4 steps");
    expect(text(rows[1])).toContain("3 steps");
    expect(all("img, svg")).toHaveLength(0);
    // The markers are removed in the styles, so each list says what it is.
    expect(all("article ul").map((list) => list.getAttribute("role"))).toEqual(["list", "list", "list"]);
  });

  it("says what is missing when there are no diagrams", async () => {
    await open("/diagrams", []);
    expect(text(one("h1"))).toBe("Diagrams");
    expect(text(one(".empty h2"))).toBe("There are no diagrams yet");
    expect(text(one(".empty"))).toContain("content/diagrams");
    expect(all(".empty a").map((a) => a.getAttribute("href"))).toEqual(["/"]);
    expect(all("article > ul")).toHaveLength(0);
    expect(all(".title-block")).toHaveLength(0);
  });
});

/* ---- One diagram ---- */

describe("a diagram that does not exist", () => {
  it("says so and links back to the list", async () => {
    await open("/diagrams/no-such-thing");
    expect(text(one(".empty h1"))).toBe("This diagram does not exist");
    expect(text(one(".empty"))).toContain("No diagram is called “no-such-thing”.");
    expect(all(".empty a").map((a) => a.getAttribute("href"))).toEqual(["/diagrams"]);
    expect(useScreenContext).not.toHaveBeenCalled();
  });
});

describe("the diagram viewer", () => {
  it("heads the sheet with the diagram's title, description and facts", async () => {
    await open("/diagrams/safe-release");
    expect(text(one(".sheet__kicker"))).toBe("Diagram");
    expect(text(one("h1"))).toBe("Releasing a new version safely");
    expect(text(one(".sheet__lede"))).toContain("How a new prompt or model version reaches users.");
    expect(all(".title-block__cell").map(text)).toEqual([
      "Steps4",
      "FormatMermaid flowchart, .mmd",
      "IllustratesLLMOps, serving, cost and latencyEvaluation and observability",
    ]);
    expect(all(".title-block a").map((a) => a.getAttribute("href"))).toEqual(["/handbook/module-07", "/handbook/module-08"]);
  });

  it("tells the tutor which diagram is on screen", async () => {
    await open("/diagrams/safe-release");
    expect(useScreenContext).toHaveBeenCalledWith({ kind: "diagram", diagramId: "safe-release" }, "Releasing a new version safely");
  });

  it("opens the tutor on this diagram with a first question drafted", async () => {
    await open("/diagrams/safe-release");
    await click(button("Ask Claude about this diagram"));
    expect(askClaude).toHaveBeenCalledWith({
      context: { kind: "diagram", diagramId: "safe-release" },
      label: "Releasing a new version safely",
      draft: "Walk me through this diagram the way I should explain it at a whiteboard.",
    });
  });

  it("downloads the Mermaid source as <id>.mmd", async () => {
    await open("/diagrams/safe-release");
    await click(button("Download .mmd"));
    expect(downloadText).toHaveBeenCalledWith("safe-release.mmd", fixtures.release.source);
  });

  it("offers the SVG only once the diagram has been drawn", async () => {
    await open("/diagrams/safe-release");
    const download = button("Download SVG") as HTMLButtonElement;
    expect(download.disabled).toBe(true);

    await act(async () => fixtures.rendered.fire('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 900"><g/></svg>'));
    expect(download.disabled).toBe(false);
    await click(download);
    expect(downloadText).toHaveBeenCalledWith(
      "safe-release.svg",
      '<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 900"><g/></svg>\n',
      "image/svg+xml;charset=utf-8",
    );
  });

  it("keeps a wide drawing from shrinking past reading, using its width at scale 1", async () => {
    await open("/diagrams/safe-release");
    await act(async () => fixtures.rendered.fire('<svg viewBox="0 0 640 900"></svg>'));
    expect(diagram().parentElement!.style.getPropertyValue("--natural-width")).toBe("640px");
  });

  it("shows the source collapsed, in a block that can be read and copied by hand", async () => {
    await open("/diagrams/safe-release");
    expect(all("h2").map(text)).toEqual(["Walkthrough", "Mermaid source"]);
    const details = one("details") as HTMLDetailsElement;
    expect(details.open).toBe(false);
    expect(text(details.querySelector("summary"))).toBe("safe-release.mmd, 10 lines");
    expect(details.querySelector("pre")!.textContent).toBe(fixtures.release.source.trim());
    expect(button("Copy Mermaid source")).toBeDefined();
  });

  it("names the previous and the next diagram", async () => {
    await open("/diagrams/safe-release");
    const pager = () => all('nav[aria-label="Other diagrams"] a').map((a) => [a.getAttribute("href"), text(a)]);
    expect(pager()).toEqual([
      ["/diagrams/agent-loop", "Next diagram Agent loop"],
      ["/diagrams", "All diagrams"],
    ]);
    await unmount();
    await open("/diagrams/agent-loop");
    expect(pager()).toEqual([
      ["/diagrams/safe-release", "Previous diagram Releasing a new version safely"],
      ["/diagrams", "All diagrams"],
    ]);
  });
});

/* ---- The walkthrough ---- */

describe("the walkthrough", () => {
  it("opens on the whole diagram with Start walkthrough as the primary button", async () => {
    await open("/diagrams/safe-release");
    expect(diagram().dataset.source).toBe(fixtures.release.source);
    expect(diagram().dataset.active).toBe("none");
    expect(diagram().dataset.visited).toBe("none");
    expect(stepText()).toContain("Whole diagram");
    expect(stepText()).toContain("in 4 steps");
    expect(button("Start walkthrough")!.className).toContain("btn--primary");
    expect(button("Play walkthrough")).toBeDefined();
    expect(button("Next step")).toBeUndefined();
    expect(currentStep()).toEqual([]);
  });

  it("lists every step in order", async () => {
    await open("/diagrams/safe-release");
    expect(all("ol > li").map(text)).toEqual(["1Start from a new version", "2Offline eval gate", "3Canary", "4Pin the version"]);
    expect(one("ol")!.getAttribute("role")).toBe("list");
  });

  it("starts at step 1 and asks the drawing to highlight its node", async () => {
    await open("/diagrams/safe-release");
    await click(button("Start walkthrough"));
    expect(stepText()).toBe("Step 1 of 4 | Start from a new version | A version is the prompt, the model and the retrieval config together.");
    expect(diagram().dataset.active).toBe("new_version");
    expect(diagram().dataset.visited).toBe("new_version");
    expect(currentStep()).toEqual(["1Start from a new version"]);
    expect(button("Show whole diagram")).toBeDefined();
    expect(button("Start walkthrough")).toBeUndefined();
    expect(button("Next step")!.className).toContain("btn--primary");
  });

  it("keeps focus on the button that started it, so the arrow keys work straight away", async () => {
    await open("/diagrams/safe-release");
    const start = button("Start walkthrough")!;
    start.focus();
    await click(start);
    expect(document.activeElement).toBe(button("Show whole diagram"));
    await press("ArrowRight", document.activeElement!);
    expect(stepText()).toContain("Step 2 of 4");
  });

  it("moves with Next step and Previous step, and stops at the ends", async () => {
    await open("/diagrams/safe-release");
    await click(button("Start walkthrough"));
    expect(button("Previous step")!.getAttribute("aria-disabled")).toBe("true");
    expect(button("Next step")!.getAttribute("aria-disabled")).toBe("false");

    await click(button("Next step"));
    expect(stepText()).toContain("Step 2 of 4 | Offline eval gate | It has to pass the golden set");
    expect(one('[aria-live="polite"] strong')!.textContent).toBe("golden set");
    expect(diagram().dataset.active).toBe("eval_gate");
    expect(diagram().dataset.visited).toBe("new_version eval_gate");
    expect(button("Previous step")!.getAttribute("aria-disabled")).toBe("false");

    await click(button("Next step"));
    await click(button("Next step"));
    expect(stepText()).toContain("Step 4 of 4 | Pin the version");
    expect(button("Next step")!.getAttribute("aria-disabled")).toBe("true");
    await click(button("Next step"));
    expect(stepText()).toContain("Step 4 of 4");

    await click(button("Previous step"));
    expect(stepText()).toContain("Step 3 of 4 | Canary");
  });

  it("brings in a node that no step names once the step before it is behind you", async () => {
    await open("/diagrams/safe-release");
    await click(button("Start walkthrough"));
    await click(button("Next step"));
    expect(diagram().dataset.visited).not.toContain("shadow");
    await click(button("Next step"));
    expect(diagram().dataset.active).toBe("canary");
    expect(diagram().dataset.visited!.split(" ").sort()).toEqual(["canary", "eval_gate", "new_version", "shadow"]);
  });

  it("jumps to the step you choose from the list, from either mode", async () => {
    await open("/diagrams/safe-release");
    await click(button("3Canary"));
    expect(stepText()).toContain("Step 3 of 4 | Canary");
    expect(currentStep()).toEqual(["3Canary"]);
    expect(all("ol button[data-later]").map(text)).toEqual(["4Pin the version"]);

    await click(button("1Start from a new version"));
    expect(stepText()).toContain("Step 1 of 4");
    expect(currentStep()).toEqual(["1Start from a new version"]);
  });

  it("goes back to the whole diagram", async () => {
    await open("/diagrams/safe-release");
    await click(button("3Canary"));
    await click(button("Show whole diagram"));
    expect(diagram().dataset.active).toBe("none");
    expect(diagram().dataset.visited).toBe("none");
    expect(stepText()).toContain("Whole diagram");
    expect(currentStep()).toEqual([]);
    expect(all("ol button[data-later]")).toHaveLength(0);
  });

  it("moves with the left and right arrow keys from inside the walkthrough only", async () => {
    await open("/diagrams/safe-release");
    const region = one("section[aria-labelledby]")!;
    expect(text(region.querySelector("h2"))).toBe("Walkthrough");

    // Whole diagram: the keys are left alone.
    await press("ArrowRight", button("Start walkthrough")!);
    expect(stepText()).toContain("Whole diagram");

    await click(button("Start walkthrough"));
    await press("ArrowRight", button("Next step")!);
    expect(stepText()).toContain("Step 2 of 4");
    await press("ArrowRight", button("3Canary")!);
    expect(stepText()).toContain("Step 3 of 4");
    await press("ArrowLeft", button("Previous step")!);
    expect(stepText()).toContain("Step 2 of 4");

    // Outside the region, with a modifier, or another key: nothing moves.
    await press("ArrowRight", document.body);
    await press("ArrowRight", one("summary")!);
    await press("ArrowLeft", button("Next step")!, { altKey: true });
    await press("ArrowDown", button("Next step")!);
    expect(stepText()).toContain("Step 2 of 4");
  });

  it("leaves the arrow keys to a drawing that is wider than its box, so it can be scrolled sideways", async () => {
    await open("/diagrams/safe-release");
    await click(button("Start walkthrough"));

    // A drawing that fits has nowhere to scroll: the keys step, as they do everywhere else in the region.
    await press("ArrowRight", diagram());
    expect(stepText()).toContain("Step 2 of 4");

    Object.defineProperty(diagram(), "scrollWidth", { configurable: true, value: 900 });
    Object.defineProperty(diagram(), "clientWidth", { configurable: true, value: 320 });
    const key = new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true, cancelable: true });
    await act(async () => void diagram().dispatchEvent(key));
    expect(stepText()).toContain("Step 2 of 4");
    expect(key.defaultPrevented).toBe(false);

    // The buttons still step while the drawing overflows.
    await press("ArrowRight", button("Next step")!);
    expect(stepText()).toContain("Step 3 of 4");
  });

  it("gives focus to the button you click, for browsers that do not, so the arrow keys work after a click", async () => {
    await open("/diagrams/safe-release");
    expect(document.activeElement).toBe(document.body);
    await click(button("Start walkthrough"));
    expect(document.activeElement).toBe(button("Show whole diagram"));
    await click(button("3Canary"));
    expect(document.activeElement).toBe(button("3Canary"));
    await press("ArrowLeft", document.activeElement!);
    expect(stepText()).toContain("Step 2 of 4");
  });

  it("plays a step every five seconds and stops on the last one", async () => {
    expect(STEP_INTERVAL_MS).toBe(5000);
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    await open("/diagrams/safe-release");
    await click(button("Play walkthrough"));
    expect(stepText()).toContain("Step 1 of 4");
    expect(button("Pause")).toBeDefined();
    expect(button("Play walkthrough")).toBeUndefined();

    await act(async () => void vi.advanceTimersByTime(4999));
    expect(stepText()).toContain("Step 1 of 4");
    await act(async () => void vi.advanceTimersByTime(1));
    expect(stepText()).toContain("Step 2 of 4");

    await act(async () => void vi.advanceTimersByTime(5000));
    await act(async () => void vi.advanceTimersByTime(5000));
    expect(stepText()).toContain("Step 4 of 4");
    expect(button("Play walkthrough")).toBeDefined();
    expect(button("Pause")).toBeUndefined();

    await act(async () => void vi.advanceTimersByTime(20000));
    expect(stepText()).toContain("Step 4 of 4");
  });

  it("pauses, and gives a step its full five seconds after you move by hand", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    await open("/diagrams/safe-release");
    await click(button("Play walkthrough"));
    await act(async () => void vi.advanceTimersByTime(3000));
    await click(button("Next step"));
    expect(stepText()).toContain("Step 2 of 4");
    await act(async () => void vi.advanceTimersByTime(3000));
    expect(stepText()).toContain("Step 2 of 4");
    await act(async () => void vi.advanceTimersByTime(2000));
    expect(stepText()).toContain("Step 3 of 4");

    await click(button("Pause"));
    await act(async () => void vi.advanceTimersByTime(20000));
    expect(stepText()).toContain("Step 3 of 4");
    expect(button("Play walkthrough")).toBeDefined();
  });

  it("pauses when the tab is hidden, so the steps do not run past while nobody is looking", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    await open("/diagrams/safe-release");
    await click(button("Play walkthrough"));

    const hidden = vi.spyOn(document, "hidden", "get").mockReturnValue(true);
    await act(async () => void document.dispatchEvent(new Event("visibilitychange")));
    hidden.mockRestore();

    expect(button("Play walkthrough")).toBeDefined();
    await act(async () => void vi.advanceTimersByTime(20000));
    expect(stepText()).toContain("Step 1 of 4");
  });

  it("keeps the controls in place: the mode and play buttons stay mounted in both modes", async () => {
    await open("/diagrams/safe-release");
    const mode = button("Start walkthrough")!;
    const play = button("Play walkthrough")!;
    await click(play);
    expect(button("Show whole diagram")).toBe(mode);
    expect(button("Pause")).toBe(play);
    await click(mode);
    expect(button("Start walkthrough")).toBe(mode);
    expect(button("Play walkthrough")).toBe(play);
  });

  it("says so when a diagram has no steps, and offers nothing to start", async () => {
    await open("/diagrams/bare", [{ ...fixtures.loop, id: "bare", steps: [] }]);
    expect(stepText()).toContain("This diagram has no walkthrough yet");
    expect(button("Start walkthrough")).toBeUndefined();
    expect(button("Play walkthrough")).toBeUndefined();
    expect(all("ol")).toHaveLength(0);
    expect(diagram().dataset.active).toBe("none");
  });

  it("starts again from the whole diagram when you move to another diagram", async () => {
    await open("/diagrams/safe-release");
    await click(button("3Canary"));
    await act(async () => fixtures.rendered.fire('<svg viewBox="0 0 640 900"></svg>'));
    expect((button("Download SVG") as HTMLButtonElement).disabled).toBe(false);

    await click(link("Next diagram Agent loop"));
    expect(text(one("h1"))).toBe("Agent loop");
    expect(diagram().dataset.source).toBe(fixtures.loop.source);
    expect(diagram().dataset.active).toBe("none");
    expect(stepText()).toContain("Whole diagram");
    expect(stepText()).toContain("in 3 steps");
    expect((button("Download SVG") as HTMLButtonElement).disabled).toBe(true);
    expect(useScreenContext).toHaveBeenLastCalledWith({ kind: "diagram", diagramId: "agent-loop" }, "Agent loop");
  });
});
