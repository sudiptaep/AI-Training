// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter, Route, Routes, useLocation, useNavigate } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useChat, type ChatState } from "../../lib/chat.ts";
import { interviewQuestions, moduleExample, sectionLabel, sections, topicsFor } from "../../lib/content.ts";
import { getProgress, resetProgress } from "../../lib/progress.ts";
import { getStudy, resetStudy, setCustomPointer } from "../../lib/study.ts";
import { downloadText, plainText } from "../../ui/index.ts";
import { ModuleExamplePage } from "./ModuleExamplePage.tsx";
import { SectionPage } from "./SectionPage.tsx";
import { boardFor } from "./boards.ts";

// Mermaid needs a real layout engine; the pages only need it to hand back a picture.
vi.mock("mermaid", () => ({ default: { initialize: () => {}, render: async () => ({ svg: "<svg></svg>" }) } }));
// jsdom cannot save a file; the page only has to ask for the right one.
vi.mock("../../ui/primitives.tsx", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../ui/primitives.tsx")>()),
  downloadText: vi.fn(),
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLDivElement;
let root: Root;
let chat: ChatState;
let navigate: (to: string) => void;
let address: string;

function Probe() {
  chat = useChat();
  navigate = useNavigate();
  const location = useLocation();
  address = `${location.pathname}${location.search}`;
  return null;
}

async function open(path: string) {
  await act(async () => {
    root.render(
      <MemoryRouter key={path} initialEntries={[path]}>
        <Probe />
        <Routes>
          <Route path="/handbook/:sectionId" element={<SectionPage />} />
          <Route path="/module-example" element={<ModuleExamplePage />} />
          <Route path="*" element={<p>Another page</p>} />
        </Routes>
      </MemoryRouter>,
    );
  });
}

const all = <T extends Element>(selector: string) => Array.from(host.querySelectorAll<T>(selector));
const buttonNamed = (name: string) => all<HTMLButtonElement>("button").find((button) => button.textContent?.trim() === name);
const click = (element: Element | undefined) =>
  act(async () => {
    if (!element) throw new Error("Nothing to click");
    (element as HTMLElement).click();
  });
/** The section in the handbook's own layout. A board or a deck of pattern cards, when one is open, comes before it. */
const handbookText = () => all<HTMLDivElement>("div[data-reader-ask]").at(-1)!;
const tabs = () => all<HTMLButtonElement>("[role='tab']");
const tabNames = () => tabs().map((tab) => tab.querySelector("span")?.textContent);
const openTab = () => tabs().find((tab) => tab.getAttribute("aria-selected") === "true")?.querySelector("span")?.textContent;
/** Radix tabs change on the press, not on the click that follows it. */
const choose = (name: string) =>
  act(async () => {
    const tab = tabs().find((candidate) => candidate.querySelector("span")?.textContent === name);
    if (!tab) throw new Error(`No tab named ${name}`);
    tab.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true, button: 0 }));
  });

beforeEach(() => {
  // A server with a key, so the buttons name Claude. Without one they would say "the handbook".
  vi.stubGlobal(
    "fetch",
    vi.fn(
      async () =>
        new Response(JSON.stringify({ ok: true, claude: { configured: true, model: "claude-opus-5-5", effort: "medium" }, content: { sections: 16, questions: 0, diagrams: 0 } }), {
          headers: { "content-type": "application/json" },
        }),
    ),
  );
  resetProgress();
  resetStudy();
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});

afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  document.getSelection()?.removeAllRanges();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("SectionPage", () => {
  it("renders every handbook section with all of its blocks", async () => {
    expect(sections.length).toBeGreaterThan(0);
    for (const section of sections) {
      await open(`/handbook/${section.id}`);
      expect(host.querySelector("h1")?.textContent).toBe(plainText(section.title));

      const count = (type: string) => section.blocks.filter((block) => block.type === type).length;
      const body = handbookText();
      // Beside the blueprints the questions have a tab of their own, so the heading that stands over them is left out of the text.
      const overQuestions = topicsFor(section.id).length > 0 ? section.blocks.filter((block, i) => block.type === "heading" && section.blocks[i + 1]?.type === "questions").length : 0;
      expect(body.querySelectorAll(":scope > h2").length).toBe(count("heading") - overQuestions);
      expect(body.querySelectorAll(":scope > figure").length).toBe(count("figure"));
      expect(body.querySelectorAll("table").length).toBe(count("table") + count("patterns"));
      // A section with visual topics keeps its interview questions on a tab of their own, outside the text.
      expect(host.querySelectorAll("section[aria-label='Interview practice'] > ol > li").length).toBe(interviewQuestions(section).length);
      expect(body.querySelectorAll("th:not([scope])").length).toBe(0);

      // The title block always states the sheet, and the last links always name real neighbours.
      expect(host.querySelector(".title-block")?.textContent).toMatch(/Sheet\d\d of \d\d/);
      expect(host.querySelector("nav[aria-label='Previous and next sheet']")).not.toBeNull();
    }
  });

  it("says so when the section does not exist", async () => {
    await open("/handbook/module-99");
    expect(host.querySelector("h1")?.textContent).toBe("This handbook section does not exist");
    expect(host.textContent).toContain("This handbook section does not exist");
    expect(host.querySelector("a[href='/']")?.textContent).toBe("Go to the 12-week plan");
  });

  describe("ways to study a section", () => {
    const withTopics = sections.filter((section) => topicsFor(section.id).length > 0);
    const boardOnly = sections.filter((section) => boardFor(section) && topicsFor(section.id).length === 0);

    it("opens a section that has no blueprints on its board, with the handbook text one tab away", async () => {
      expect(boardOnly.map((section) => section.kind).sort()).toEqual(["behavioral", "catalog", "cheatsheet", "intro"]);
      for (const section of boardOnly) {
        await open(`/handbook/${section.id}`);
        expect(tabNames(), section.id).toEqual(["Board", "Handbook text"]);
        expect(openTab()).toBe("Board");
        expect(address).toBe(`/handbook/${section.id}`);
        // What the Ask panel is told is on screen is the section, as it was before the board.
        expect(chat.screen).toEqual({ context: { kind: "section", sectionId: section.id }, label: sectionLabel(section) });

        await choose("Handbook text");
        expect(openTab()).toBe("Handbook text");
        expect(address).toBe(`/handbook/${section.id}?view=text`);
        expect(handbookText().closest("[role='tabpanel']")?.getAttribute("data-state")).toBe("active");
        expect(chat.screen?.context).toEqual({ kind: "section", sectionId: section.id });

        await choose("Board");
        expect(address).toBe(`/handbook/${section.id}`);
        // The text stays in the page behind the board, so a timer or an open pointer in it survives the switch.
        expect(handbookText().closest("[role='tabpanel']")?.getAttribute("data-state")).toBe("inactive");
      }
    });

    it("opens on the tab the address names, and on the first tab when it names none that exists", async () => {
      const section = boardOnly[0]!;
      await open(`/handbook/${section.id}?view=text`);
      expect(openTab()).toBe("Handbook text");
      await open(`/handbook/${section.id}?view=patterns`);
      expect(openTab()).toBe("Board");
    });

    it("lands a link to a section's interview questions where the questions are", async () => {
      // The scoreboard links to every section's questions with ?view=questions.
      const inText = boardOnly.find((section) => interviewQuestions(section).length > 0);
      if (!inText) throw new Error("The handbook needs a board section with interview questions for this test");
      await open(`/handbook/${inText.id}?view=questions`);
      expect(openTab()).toBe("Handbook text");
      expect(handbookText().querySelectorAll("section[aria-label='Interview practice'] > ol > li").length).toBe(interviewQuestions(inText).length);

      const onOwnTab = withTopics.find((section) => interviewQuestions(section).length > 0)!;
      await open(`/handbook/${onOwnTab.id}?view=questions`);
      expect(openTab()).toBe("Interview questions");
    });

    it("keeps the blueprints first on every section that has them, the reference architecture included", async () => {
      expect(withTopics.length).toBeGreaterThan(0);
      for (const section of withTopics) {
        await open(`/handbook/${section.id}`);
        expect(tabNames()[0], section.id).toBe("Blueprints");
        expect(tabNames().at(-1), section.id).toBe("Handbook text");
        expect(openTab(), section.id).toBe("Blueprints");
        // A module keeps its patterns and its interview questions on tabs of their own.
        expect(tabNames().includes("Patterns"), section.id).toBe(section.blocks.some((block) => block.type === "patterns"));
        expect(tabNames().includes("Interview questions"), section.id).toBe(interviewQuestions(section).length > 0);
      }
      const reference = withTopics.find((section) => section.kind === "reference");
      if (reference) {
        await open(`/handbook/${reference.id}`);
        expect(tabNames()).toEqual(["Blueprints", "Handbook text"]);
      }
    });

    it("turns the pattern cards of a module on its Patterns tab", async () => {
      const section = withTopics.find((candidate) => candidate.blocks.some((block) => block.type === "patterns"))!;
      const rows = section.blocks.flatMap((block) => (block.type === "patterns" ? block.rows : []));
      await open(`/handbook/${section.id}`);
      await choose("Patterns");
      expect(address).toBe(`/handbook/${section.id}?view=patterns`);
      const panel = host.querySelector("[role='tabpanel'][data-state='active']")!;
      const cards = () => Array.from(panel.querySelectorAll<HTMLButtonElement>("h3 > button[aria-expanded]"));
      expect(cards().length).toBe(rows.length);
      expect(panel.querySelector("[role='status']")?.textContent).toBe(`0 of ${rows.length} cards turned`);
      await click(cards()[0]);
      expect(panel.querySelector("[role='status']")?.textContent).toBe(`1 of ${rows.length} cards turned`);
      expect(panel.textContent).toContain(plainText(rows[0]!.tradeOff));

      // A turned card is still turned after a look at another tab.
      await choose("Handbook text");
      await choose("Patterns");
      expect(cards().map((card) => card.getAttribute("aria-expanded"))).toEqual(rows.map((_, i) => String(i === 0)));
      expect(panel.querySelector("[role='status']")?.textContent).toBe(`1 of ${rows.length} cards turned`);
    });
  });

  it("keeps answer pointers hidden until asked, and resets them on another section", async () => {
    const [first, second] = sections.filter((section) => interviewQuestions(section).some((question) => question.pointer));
    if (!first || !second) throw new Error("The handbook needs two sections with answer pointers for this test");

    await open(`/handbook/${first.id}`);
    const toggle = buttonNamed("Show answer pointer")!;
    const pointer = document.getElementById(toggle.getAttribute("aria-controls")!)!;
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    expect(pointer.hidden).toBe(true);

    await click(toggle);
    expect(toggle.textContent).toBe("Hide answer pointer");
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    expect(pointer.hidden).toBe(false);

    await act(async () => navigate(`/handbook/${second.id}`));
    expect(host.querySelector("h1")?.textContent).toBe(plainText(second.title));
    expect(all("button[aria-expanded='true']").length).toBe(0);
    await act(async () => navigate(`/handbook/${first.id}`));
    expect(all("button[aria-expanded='true']").length).toBe(0);
  });

  it("omits the pointer toggle for a question without a pointer, and lets it be marked straight away", async () => {
    const section = sections.find((candidate) => interviewQuestions(candidate).some((question) => !question.pointer));
    if (!section) return;
    await open(`/handbook/${section.id}`);
    const questions = interviewQuestions(section);
    const without = questions.filter((question) => !question.pointer);
    // Counted inside the practice list: the tabs and the cards of a board have controls of their own.
    const toggles = () => host.querySelectorAll("section[aria-label='Interview practice'] button[aria-controls]").length;
    expect(toggles()).toBe(questions.length - without.length);
    // A question with a pointer is marked only once the pointer is open; one without is marked on the STAR standard.
    expect(all("button").filter((button) => button.textContent === "I hit every point").length).toBe(without.length);
    expect(all("a[href='/practice/scoreboard']").length).toBe(without.length);
    expect(all("input[type='checkbox']").length).toBe(0);

    // Once the learner has written a pointer of their own, it sits behind a toggle like the handbook's.
    await act(async () => setCustomPointer(without[0]!.id, "The system\nMy decision\nThe number"));
    const own = buttonNamed("Show your pointer")!;
    expect(toggles()).toBe(questions.length - without.length + 1);
    await click(own);
    expect(document.getElementById(own.getAttribute("aria-controls")!)?.textContent).toContain("My decision");
  });

  it("marks an answer against its pointer, stores the attempt and counts it", async () => {
    const section = sections.find((candidate) => interviewQuestions(candidate).filter((question) => question.pointer).length > 1)!;
    const questions = interviewQuestions(section);
    await open(`/handbook/${section.id}`);
    const practice = host.querySelector("section[aria-label='Interview practice']")!;
    const status = practice.querySelector("p[role='status']")!;
    const row = practice.querySelectorAll(":scope > ol > li")[1]!;
    const inRow = (name: string) => Array.from(row.querySelectorAll("button")).find((button) => button.textContent?.trim() === name);
    const dots = () => Array.from(row.querySelectorAll("ol[aria-label$='oldest first'] > li")).map((dot) => dot.getAttribute("data-passed"));

    expect(status.textContent).toBe(`0 of ${questions.length} passed`);
    expect(practice.textContent).toContain(`Pass mark ${Math.ceil(questions.length * 0.8)} of ${questions.length}`);
    expect(row.getAttribute("data-status")).toBe("untried");
    expect(row.textContent).toContain("Not tried");
    // The marking buttons wait for the pointer.
    expect(inRow("I hit every point")).toBeUndefined();

    await click(inRow("Show answer pointer"));
    await click(inRow("I hit every point"));
    expect(status.textContent).toBe(`1 of ${questions.length} passed`);
    expect(row.getAttribute("data-status")).toBe("passed");
    expect(row.textContent).toContain("Passed");
    expect(row.textContent).toContain("Saved as passed");
    expect(dots()).toEqual(["true"]);
    expect(getStudy().attempts[questions[1]!.id]).toEqual([{ at: expect.any(Number), passed: true }]);
    expect(Object.keys(getStudy().attempts)).toEqual([questions[1]!.id]);
    // The older "practised" record is kept in step.
    expect(Object.keys(getProgress().practised)).toEqual([questions[1]!.id]);
    expect(getProgress().lastSection).toBe(section.id);
    // One answer is saved once: the buttons are gone until another answer is marked.
    expect(inRow("I hit every point")).toBeUndefined();

    await click(inRow("Mark another answer"));
    await click(inRow("I missed something"));
    expect(status.textContent).toBe(`0 of ${questions.length} passed`);
    expect(row.getAttribute("data-status")).toBe("missed");
    expect(row.textContent).toContain("Missed");
    expect(dots()).toEqual(["true", "false"]);
    expect(getStudy().attempts[questions[1]!.id]!.map((attempt) => attempt.passed)).toEqual([true, false]);

    // Hiding and showing the pointer starts a fresh answer.
    await click(inRow("Hide answer pointer"));
    await click(inRow("Show answer pointer"));
    expect(inRow("I hit every point")).toBeDefined();
  });

  it("hands an interview question to Claude with its context", async () => {
    const section = sections.find((candidate) => interviewQuestions(candidate).length > 0)!;
    await open(`/handbook/${section.id}`);
    await click(buttonNamed("Practise with Claude"));
    expect(chat.open).toBe(true);
    expect(chat.draft).toBe("Ask me this question, wait for my answer, then grade it against the answer pointer.");
    expect(chat.pinned?.context).toEqual({ kind: "interview-question", sectionId: section.id, questionId: interviewQuestions(section)[0]!.id });
    expect(chat.pinned!.label.length).toBeLessThanOrEqual(64);
  });

  it("runs the two-minute timer: start, pause, time up, reset", async () => {
    vi.useFakeTimers();
    const section = sections.find((candidate) => interviewQuestions(candidate).length > 0)!;
    await open(`/handbook/${section.id}`);
    const clock = host.querySelector("[role='timer']")!;
    expect(clock.textContent).toBe("2:00");

    await click(buttonNamed("Start timer"));
    await act(async () => vi.advanceTimersByTime(30_000));
    expect(clock.textContent).toBe("1:30");

    await click(buttonNamed("Pause timer"));
    await act(async () => vi.advanceTimersByTime(60_000));
    expect(clock.textContent).toBe("1:30");

    await click(buttonNamed("Resume timer"));
    await act(async () => vi.advanceTimersByTime(60_000));
    expect(clock.textContent).toBe("0:30");
    // The timer's own notice: the pattern cards on the tab beside it have a count that is a status too.
    expect(clock.closest("[role='group']")?.querySelector("[role='status']")?.textContent).toBe("30 seconds left");
    expect(host.querySelector("[role='alert']")).toBeNull();

    await act(async () => vi.advanceTimersByTime(31_000));
    expect(clock.textContent).toBe("0:00");
    expect(host.querySelector("[role='alert']")?.textContent).toBe("Time is up");

    await click(buttonNamed("Reset timer"));
    expect(clock.textContent).toBe("2:00");
    expect(host.querySelector("[role='alert']")).toBeNull();
    expect(buttonNamed("Reset timer")?.getAttribute("aria-disabled")).toBe("true");
  });

  describe("asking about selected text", () => {
    const select = async (node: Node, start: number, end: number) => {
      const range = document.createRange();
      range.setStart(node, start);
      range.setEnd(node, end);
      const selection = document.getSelection()!;
      selection.removeAllRanges();
      selection.addRange(range);
      await act(async () => {
        document.dispatchEvent(new Event("selectionchange"));
        vi.advanceTimersByTime(300);
      });
    };
    const firstText = (root: Element): Text => {
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        if ((node.textContent ?? "").trim().length >= 20) return node as Text;
      }
      throw new Error("No text to select");
    };

    beforeEach(() => {
      vi.useFakeTimers();
      // jsdom does no layout, so a selection has no rectangles of its own.
      const rect = { top: 100, left: 40, right: 200, bottom: 120, width: 160, height: 20, x: 40, y: 100, toJSON: () => ({}) };
      Range.prototype.getClientRects = () => [rect] as unknown as DOMRectList;
      Range.prototype.getBoundingClientRect = () => rect as DOMRect;
    });

    it("offers the button for a passage, and drafts a quoted question", async () => {
      const section = sections[0]!;
      await open(`/handbook/${section.id}`);
      const text = firstText(handbookText());
      expect(buttonNamed("Ask Claude about this")).toBeUndefined();

      await select(text, 0, 2);
      expect(buttonNamed("Ask Claude about this")).toBeUndefined();

      await select(text, 0, 12);
      const ask = buttonNamed("Ask Claude about this")!;
      expect(ask).toBeDefined();
      expect(ask.style.top).not.toBe("");

      await click(ask);
      expect(chat.draft).toBe(`> ${text.data.slice(0, 12).trim()}\n\nExplain this.`);
      expect(chat.pinned?.context).toEqual({ kind: "section", sectionId: section.id });
      expect(buttonNamed("Ask Claude about this")).toBeUndefined();
    });

    it("takes the button away on scroll, on Escape and when the selection clears, and moves Tab to it", async () => {
      await open(`/handbook/${sections[0]!.id}`);
      const text = firstText(handbookText());

      await select(text, 0, 12);
      await act(async () => {
        document.dispatchEvent(new Event("scroll"));
      });
      expect(buttonNamed("Ask Claude about this")).toBeUndefined();

      await select(text, 2, 16);
      // From a control, Tab keeps its usual order.
      const control = host.querySelector<HTMLElement>("a[href]")!;
      control.focus();
      const tabFromControl = new KeyboardEvent("keydown", { key: "Tab", bubbles: true, cancelable: true });
      await act(async () => {
        control.dispatchEvent(tabFromControl);
      });
      expect(tabFromControl.defaultPrevented).toBe(false);
      control.blur();

      // From the page itself, where focus is after selecting with the keyboard, Tab goes to the button.
      const tab = new KeyboardEvent("keydown", { key: "Tab", bubbles: true, cancelable: true });
      await act(async () => {
        document.body.dispatchEvent(tab);
      });
      expect(tab.defaultPrevented).toBe(true);
      expect(document.activeElement).toBe(buttonNamed("Ask Claude about this"));
      await act(async () => {
        (document.activeElement as HTMLElement).blur();
        vi.advanceTimersByTime(50);
      });

      const escape = new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true });
      await act(async () => {
        document.body.dispatchEvent(escape);
      });
      expect(escape.defaultPrevented).toBe(true);
      expect(buttonNamed("Ask Claude about this")).toBeUndefined();

      await select(text, 4, 18);
      expect(buttonNamed("Ask Claude about this")).toBeDefined();
      await act(async () => {
        document.getSelection()!.removeAllRanges();
        document.dispatchEvent(new Event("selectionchange"));
        vi.advanceTimersByTime(300);
      });
      expect(buttonNamed("Ask Claude about this")).toBeUndefined();
    });

    it("hands keyboard focus back to the page when Escape takes the focused button away", async () => {
      // Stands in for the app shell's <main tabindex="-1"> around the page.
      host.tabIndex = -1;
      await open(`/handbook/${sections[0]!.id}`);
      await select(firstText(handbookText()), 0, 12);
      const ask = buttonNamed("Ask Claude about this")!;
      ask.focus();
      expect(document.activeElement).toBe(ask);

      await act(async () => {
        ask.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
        vi.advanceTimersByTime(50);
      });
      expect(buttonNamed("Ask Claude about this")).toBeUndefined();
      expect(document.activeElement).toBe(host);
    });

    it("places the button from wherever fixed positions start, which is the sheet when the sheet is a container", async () => {
      await open(`/handbook/${sections[0]!.id}`);
      const text = firstText(handbookText());
      await select(text, 0, 12);
      const fromViewport = buttonNamed("Ask Claude about this")!;
      const top = Number.parseFloat(fromViewport.style.top);
      const left = Number.parseFloat(fromViewport.style.left);

      // The same place on screen again, with fixed positions now counting from a point 40px down and 16px in.
      const origin = { top: 40, left: 16, right: 16, bottom: 40, width: 0, height: 0, x: 16, y: 40, toJSON: () => ({}) };
      const spy = vi.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue(origin as DOMRect);
      try {
        await select(text, 0, 14);
        const fromSheet = buttonNamed("Ask Claude about this")!;
        expect(Number.parseFloat(fromSheet.style.top)).toBe(top - 40);
        expect(Number.parseFloat(fromSheet.style.left)).toBe(left - 16);
      } finally {
        spy.mockRestore();
      }
    });

    it("asks about words selected in the summary under the title, whichever tab is open", async () => {
      const section = sections.find((candidate) => topicsFor(candidate.id).length > 0)!;
      await open(`/handbook/${section.id}`);
      expect(openTab()).toBe("Blueprints");
      await select(firstText(host.querySelector(".sheet__lede [data-reader-ask]")!), 0, 12);
      const ask = buttonNamed("Ask Claude about this")!;
      expect(ask).toBeDefined();
      // Outside every tab panel: inside the text panel the button was hidden with it while another tab was open,
      // and the Tab key went to a button that could not be seen.
      expect(ask.closest("[role='tabpanel']")).toBeNull();
      // After the tabs in the page order, so Tab moves on from it to what follows the section.
      const follows = (before: Element, after: Element) => Boolean(before.compareDocumentPosition(after) & Node.DOCUMENT_POSITION_FOLLOWING);
      expect(follows(handbookText(), ask)).toBe(true);
      expect(follows(ask, host.querySelector("nav[aria-label='Previous and next sheet']")!)).toBe(true);

      const tab = new KeyboardEvent("keydown", { key: "Tab", bubbles: true, cancelable: true });
      await act(async () => {
        document.body.dispatchEvent(tab);
      });
      expect(document.activeElement).toBe(ask);
      await click(ask);
      expect(chat.pinned?.context).toEqual({ kind: "section", sectionId: section.id });
    });

    it("asks about words selected on a board", async () => {
      const section = sections.find((candidate) => boardFor(candidate) && topicsFor(candidate.id).length === 0)!;
      await open(`/handbook/${section.id}`);
      const board = host.querySelector("[role='tabpanel'][data-state='active'] [data-reader-ask]")!;
      const text = firstText(board);
      await select(text, 0, 12);
      await click(buttonNamed("Ask Claude about this"));
      expect(chat.draft).toBe(`> ${text.data.slice(0, 12).trim()}\n\nExplain this.`);
      expect(chat.pinned?.context).toEqual({ kind: "section", sectionId: section.id });
    });

    it("ignores text selected outside the section", async () => {
      await open(`/handbook/${sections[0]!.id}`);
      await select(firstText(host.querySelector("nav[aria-label='Previous and next sheet']")!), 0, 12);
      expect(buttonNamed("Ask Claude about this")).toBeUndefined();
    });
  });
});

describe("ModuleExamplePage", () => {
  it("shows the document once, under its own title, with a contents list", async () => {
    if (!moduleExample) return;
    await open("/module-example");
    const titles = all("h1");
    expect(titles.length).toBe(1);
    expect(moduleExample).toContain(`# ${titles[0]!.textContent}`);
    expect(host.querySelector(".title-block")?.textContent).toMatch(/Length[\d,]+ words/);
    expect(host.querySelector(".title-block")?.textContent).toMatch(/Reading timeAbout \d+ minutes?/);

    // Every contents link points at a heading that is on the page.
    const links = all<HTMLAnchorElement>("nav[aria-labelledby] a");
    expect(links.length).toBeGreaterThan(0);
    for (const link of links) {
      expect(document.getElementById(link.getAttribute("href")!.slice(1)), link.textContent ?? "").not.toBeNull();
    }
    expect(all("details nav a").length).toBe(links.length);
    for (const name of ["Copy as Markdown", "Download Markdown", "Ask Claude"]) expect(buttonNamed(name)).toBeDefined();

    await click(buttonNamed("Ask Claude"));
    expect(chat.pinned?.context).toEqual({ kind: "module-example" });
  });

  it("downloads the document under the file name that `npm run export` gives it", async () => {
    if (!moduleExample) return;
    await open("/module-example");
    await click(buttonNamed("Download Markdown"));
    // The same name as in scripts/export-deliverables.ts and the README, so the two copies are recognisably one file.
    expect(downloadText).toHaveBeenCalledWith("module-4-rag-architecture-complete.md", moduleExample, "text/markdown;charset=utf-8");
  });
});
