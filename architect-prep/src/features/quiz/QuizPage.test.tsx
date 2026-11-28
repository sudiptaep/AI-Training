// @vitest-environment jsdom
/**
 * The quiz page end to end in jsdom, inside StrictMode as the app runs it: setup, a practice run,
 * a timed exam, ending early, and what gets written to progress along the way.
 * The question bank is a fixture, so these tests do not depend on what content/quiz holds today.
 * Section names come from the real handbook files.
 */
import { StrictMode, act } from "react";
import { createRoot } from "react-dom/client";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Question } from "../../../shared/schema.ts";
import type { SectionId } from "../../../shared/sections.ts";

/** 2 + 12 + 3 questions over three sections. The keyed option always reads "Right answer ...". */
const bank = vi.hoisted(() => {
  const make = (sectionId: SectionId, n: number): Question => {
    const id = `${sectionId}-q${String(n).padStart(2, "0")}`;
    const options = [`Wrong answer one for ${id}`, `Wrong answer two for ${id}`, `Wrong answer three for ${id}`];
    options.splice(n % 4, 0, `Right answer for ${id}`);
    return {
      id,
      sectionId,
      topic: `Topic ${n} of ${sectionId}`,
      type: "recall",
      difficulty: ((n % 3) + 1) as Question["difficulty"],
      stem: `What does **${id}** ask?`,
      options,
      answerIndex: n % 4,
      explanation: `Because ${id} says so.`,
      source: { page: 9 + (n % 4), quote: `The passage behind ${id}.` },
    };
  };
  const many = (sectionId: SectionId, count: number) => Array.from({ length: count }, (_, i) => make(sectionId, i + 1));
  return [...many("intro", 2), ...many("module-04", 12), ...many("module-05", 3)];
});

vi.mock("../../lib/chat.ts", () => ({ useTutorName: () => "Claude",
  askClaude: vi.fn(),
  clearPinned: vi.fn(),
  useChat: () => ({ pinned: null }),
  useScreenContext: vi.fn(),
}));
vi.mock("../../lib/content.ts", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../lib/content.ts")>()),
  questions: bank,
  getQuestion: (id: string) => bank.find((q) => q.id === id),
  questionsFor: (id: SectionId) => bank.filter((q) => q.sectionId === id),
}));

import { askClaude, clearPinned, useScreenContext } from "../../lib/chat.ts";
import { getProgress, recordAnswer, resetProgress, setPractised } from "../../lib/progress.ts";
import { QuizPage } from "./QuizPage.tsx";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const module04 = bank.filter((q) => q.sectionId === "module-04");

let container: HTMLDivElement;
let unmount: (() => Promise<void>) | undefined;

async function mount(at: string) {
  container = document.createElement("div");
  document.body.append(container);
  const root = createRoot(container);
  await act(async () => {
    root.render(
      <StrictMode>
        <MemoryRouter initialEntries={[at]}>
          <QuizPage />
        </MemoryRouter>
      </StrictMode>,
    );
  });
  unmount = async () => {
    await act(async () => root.unmount());
    container.remove();
  };
}

const text = (node: Element | null | undefined) => (node?.textContent ?? "").replace(/\s+/g, " ").trim();
const all = <T extends HTMLElement = HTMLElement>(selector: string) => Array.from(container.querySelectorAll<T>(selector));
const button = (name: string) => all<HTMLButtonElement>("button").find((b) => text(b) === name);
const radio = (label: string) => all("label").find((l) => text(l).startsWith(label))?.querySelector<HTMLInputElement>("input");
const sectionBoxes = () => all<HTMLInputElement>("input[type='checkbox']");
const sectionBox = (name: string) => sectionBoxes().find((box) => text(box.closest("label")).startsWith(name));
const tickedSections = () =>
  sectionBoxes()
    .filter((box) => box.checked)
    .map((box) => text(box.closest("label")));
const heading = (level: 1 | 2 | 3) => text(container.querySelector(`h${level}`));
const live = () => text(container.querySelector("p.visually-hidden[role='status']"));
const lastAsk = () => vi.mocked(askClaude).mock.calls.at(-1)![0];
const lastScreen = () => vi.mocked(useScreenContext).mock.calls.at(-1)!;

async function click(element: HTMLElement | null | undefined) {
  if (!element) throw new Error("Nothing to click");
  await act(async () => element.click());
}
async function press(key: string, target: EventTarget = document.activeElement ?? document.body) {
  await act(async () => {
    target.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));
  });
}
async function wait(ms: number) {
  await act(async () => {
    vi.advanceTimersByTime(ms);
  });
}

/** The position of the keyed option (or of the first other option) of the question on screen. */
function optionIndex(correct: boolean): number {
  const index = all("[data-option]").findIndex((option) => text(option).includes("Right answer for") === correct);
  if (index === -1) throw new Error("Could not find the option on screen");
  return index;
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-11-27T10:00:00Z"));
  window.scrollTo = () => {};
  resetProgress();
  vi.mocked(askClaude).mockClear();
  vi.mocked(clearPinned).mockClear();
  vi.mocked(useScreenContext).mockClear();
});

afterEach(async () => {
  await unmount?.();
  unmount = undefined;
  vi.useRealTimers();
});

describe("setup", () => {
  it("shows the bank, the form and a quiz that can start", async () => {
    await mount("/quiz");
    expect(heading(1)).toBe("Practice quiz");
    expect(text(container.querySelector(".title-block"))).toContain(`Questions in the bank${bank.length}`);
    expect(all("legend").map(text)).toEqual(["What to practise", "How many", "Difficulty", "Mode"]);
    expect(radio("Everything")?.checked).toBe(true);
    expect(button("Start quiz")?.disabled).toBe(false);
    expect(text(container)).toContain("10 questions, with the answer after each one.");
    expect(text(container)).toContain("No sessions yet");
    expect(text(container)).toContain("Nothing is saved yet");
  });

  it("disables scopes with no questions and says why", async () => {
    await mount("/quiz");
    const missed = radio("Questions I got wrong");
    expect(missed?.disabled).toBe(true);
    expect(text(missed?.closest("label"))).toContain("None yet: you have not answered a question");
    expect(radio("Questions I have not seen")?.disabled).toBe(false);
  });

  it("preselects chosen sections from the address, listing only sections that have questions", async () => {
    await mount("/quiz?sections=module-04,module-05,module-09");
    expect(radio("Chosen sections")?.checked).toBe(true);
    const boxes = all<HTMLInputElement>("input[type='checkbox']");
    expect(boxes).toHaveLength(3);
    expect(boxes.filter((box) => box.checked).map((box) => text(box.closest("label")))).toEqual([
      expect.stringContaining("Module 4 — RAG architecture12 questions, none tried yet"),
      expect.stringContaining("Module 5"),
    ]);
    expect(text(container)).toContain("Not listed because it has no questions yet: Module 9");
    expect(text(container)).toContain("10 questions, with the answer after each one.");
  });

  it("preselects missed questions from the address and explains an empty selection", async () => {
    await mount("/quiz?mode=missed");
    expect(radio("Questions I got wrong")?.checked).toBe(true);
    expect(button("Start quiz")?.disabled).toBe(true);
    expect(text(container)).toContain("You have no wrong answers on record. Choose something else to practise.");
  });

  it("preselects unseen questions from the address", async () => {
    await mount("/quiz?mode=unseen");
    expect(radio("Questions I have not seen")?.checked).toBe(true);
    expect(button("Start quiz")?.disabled).toBe(false);
  });

  it("caps the number of questions to what is available and says the real number", async () => {
    await mount("/quiz?sections=module-04");
    await click(radio("40 questions"));
    expect(text(radio("40 questions")?.closest("label"))).toContain(`Only ${module04.length} match, so you get ${module04.length}`);
    expect(text(container)).toContain(`${module04.length} questions, with the answer after each one.`);
    expect(radio(`All ${module04.length} questions`)).toBeDefined();
    await click(radio("Timed exam"));
    expect(text(container)).toContain(`${module04.length} questions with ${module04.length} minutes on the clock.`);
  });

  it("filters by difficulty, and disables a difficulty the selection does not have", async () => {
    await mount("/quiz?sections=intro");
    // intro has q01 (solid) and q02 (hard): no basic questions.
    expect(radio("Basic (1)")?.disabled).toBe(true);
    expect(text(radio("Basic (1)")?.closest("label"))).toContain("None in this selection");
    await click(radio("Hard (3)"));
    expect(text(container)).toContain("1 question, with the answer after each one.");
    await click(button("Start quiz"));
    expect(text(container.querySelector("h2"))).toBe("Question 1 of 1");
    expect(text(container.querySelector("ul[aria-label='About this question']"))).toContain("Difficulty: Hard");
  });

  it("needs a section ticked before a chosen-sections quiz can start", async () => {
    await mount("/quiz");
    await click(radio("Chosen sections"));
    expect(button("Start quiz")?.disabled).toBe(true);
    expect(text(container)).toContain("Tick at least one section to start.");
    await click(button("Tick all"));
    expect(button("Start quiz")?.disabled).toBe(false);
  });

  it("asks before resetting progress, in place", async () => {
    recordAnswer(bank[0]!.id, false);
    await mount("/quiz");
    expect(radio("Questions I got wrong")?.disabled).toBe(false);
    await click(button("Reset quiz progress"));
    expect(text(container)).toContain("Reset quiz progress?");
    expect(text(document.activeElement)).toBe("Keep my progress");
    expect(Object.keys(getProgress().quiz)).toHaveLength(1);

    await click(button("Keep my progress"));
    expect(Object.keys(getProgress().quiz)).toHaveLength(1);
    expect(text(document.activeElement)).toBe("Reset quiz progress");

    await click(button("Reset quiz progress"));
    await click(button("Reset quiz progress"));
    expect(Object.keys(getProgress().quiz)).toHaveLength(0);
    expect(text(document.activeElement)).toContain("Progress cleared");
  });

  it("says the reset worked and withdraws the button when practised interview questions are kept", async () => {
    setPractised("module-04-iq01", true);
    recordAnswer(bank[0]!.id, false);
    await mount("/quiz");
    await click(button("Reset quiz progress"));
    await click(button("Reset quiz progress"));

    expect(Object.keys(getProgress().quiz)).toHaveLength(0);
    expect(Object.keys(getProgress().practised)).toEqual(["module-04-iq01"]);
    const note = all("p[role='status']").find((p) => text(p).startsWith("Progress cleared"));
    expect(note).toBeDefined();
    expect(document.activeElement).toBe(note);
    expect(button("Reset quiz progress")).toBeUndefined();
  });

  it("offers no reset when the only thing saved is practised interview questions", async () => {
    setPractised("module-04-iq01", true);
    await mount("/quiz");
    expect(button("Reset quiz progress")).toBeUndefined();
    expect(text(container)).toContain("Nothing is saved yet, so there is nothing to reset.");
  });
});

describe("a practice run", () => {
  it("checks, explains, saves each answer once and ends with results", async () => {
    await mount("/quiz?sections=module-04");
    await click(button("Start quiz"));

    expect(text(container.querySelector("h2"))).toBe("Question 1 of 10");
    expect(document.activeElement).toBe(container.querySelector("h2"));
    expect(text(container.querySelector("legend"))).toMatch(/^What does module-04-q\d\d ask\?$/);
    expect(all("[data-option]")).toHaveLength(4);
    expect(button("Check answer")?.disabled).toBe(true);

    // The tutor is told which question is on screen and that the answer is still hidden.
    expect(lastScreen()[0]).toMatchObject({ kind: "quiz-question", questionId: expect.stringMatching(/^module-04-q\d\d$/), revealed: false });
    expect(lastScreen()[1]).toBe("Quiz question on RAG architecture");

    await click(button("Ask Claude for a hint"));
    expect(lastAsk()).toMatchObject({
      context: { kind: "quiz-question", revealed: false },
      label: "Quiz question on RAG architecture",
      draft: "Give me a hint without telling me the answer.",
    });

    // Question 1: right, by keyboard.
    const right = optionIndex(true);
    await press(String(right + 1), document.body);
    expect(all<HTMLInputElement>("[data-option] input")[right]!.checked).toBe(true);
    expect(Object.keys(getProgress().quiz)).toHaveLength(0);
    await press("Enter");
    expect(live()).toBe("Correct");
    expect(text(container.querySelector("h3"))).toBe("Correct");
    expect(document.activeElement).toBe(container.querySelector("h3"));
    expect(text(all("[data-option]")[right])).toContain("Your answer");
    expect(text(all("[data-option]")[right])).toContain("Correct answer");
    expect(all<HTMLInputElement>("[data-option] input").every((input) => input.disabled)).toBe(true);
    expect(text(container)).toMatch(/Because module-04-q\d\d says so\./);
    expect(text(container)).toMatch(/The passage behind module-04-q\d\d\./);
    expect(text(container)).toMatch(/Handbook, page \d+\./);
    const source = all<HTMLAnchorElement>("a").find((a) => text(a) === "Open Module 4 — RAG architecture");
    expect(source?.getAttribute("href")).toBe("/handbook/module-04");
    expect(Object.values(getProgress().quiz)).toEqual([expect.objectContaining({ attempts: 1, correct: 1, lastCorrect: true })]);
    expect(lastScreen()[0]).toMatchObject({ revealed: true });

    // Number keys do nothing once the answer is shown, and a double press does not skip the explanation.
    await press("2", document.body);
    await press("Enter");
    expect(text(container.querySelector("h2"))).toBe("Question 1 of 10");
    expect(Object.values(getProgress().quiz)).toEqual([expect.objectContaining({ attempts: 1 })]);

    await click(button("Ask Claude about this question"));
    expect(lastAsk()).toMatchObject({ context: { kind: "quiz-question", revealed: true } });
    expect(lastAsk().draft).toContain("was right");

    await wait(500);
    await press("Enter");
    expect(text(container.querySelector("h2"))).toBe("Question 2 of 10");
    expect(document.activeElement).toBe(container.querySelector("h2"));
    expect(live()).toBe("");

    // Question 2: wrong, by mouse.
    const wrong = optionIndex(false);
    await click(all<HTMLInputElement>("[data-option] input")[wrong]);
    await click(button("Check answer"));
    expect(live()).toBe("Not quite");
    expect(text(container.querySelector("h3"))).toBe("Not quite");
    expect(text(all("[data-option]")[wrong])).toContain("Your answer");
    expect(text(all("[data-option]")[wrong])).not.toContain("Correct answer");
    expect(all("[data-option]").filter((option) => text(option).includes("Correct answer"))).toHaveLength(1);
    await click(button("Ask Claude about this question"));
    expect(lastAsk().draft).toMatch(/^Why is "Right answer for .+" the correct answer, and why is my answer, "Wrong answer .+", not right\?$/);

    // The rest: all right.
    for (let n = 3; n <= 10; n++) {
      await wait(500);
      await click(button("Next question"));
      expect(text(container.querySelector("h2"))).toBe(`Question ${n} of 10`);
      await press(String(optionIndex(true) + 1), document.body);
      await press("Enter");
    }
    expect(button("Next question")).toBeUndefined();
    await wait(500);
    await click(button("See results"));

    expect(heading(1)).toBe("Quiz results");
    expect(document.activeElement).toBe(container.querySelector("h1 span"));
    expect(text(container)).toContain("9 of 10");
    expect(text(container)).toContain("A strong result");
    expect(live()).toBe("Results: 9 of 10 right.");
    expect(Object.keys(getProgress().quiz)).toHaveLength(10);
    expect(Object.values(getProgress().quiz).every((record) => record.attempts === 1)).toBe(true);
    expect(getProgress().sessions).toEqual([expect.objectContaining({ scope: "Module 4 — RAG architecture", total: 10, correct: 9 })]);
    expect(getProgress().sessions[0]).not.toHaveProperty("seconds");

    // Missed ones open, right ones closed.
    const reviews = all<HTMLDetailsElement>("details");
    expect(reviews).toHaveLength(10);
    expect(reviews.filter((details) => details.open)).toHaveLength(1);
    expect(reviews[1]!.open).toBe(true);
    expect(text(reviews[1]!.querySelector("summary"))).toContain("Missed");
    expect(text(reviews[1])).toContain("Your answer");
    expect(text(reviews[1])).toContain("Correct answer");
    expect(text(reviews[1])).toContain("Because module-04");
    expect(all("tbody tr")).toHaveLength(1);
    expect(text(container.querySelector("tbody tr"))).toBe("Module 4 — RAG architecture91090%");

    // The misses go on their own: no question pinned by an earlier button travels with them.
    vi.mocked(clearPinned).mockClear();
    await click(button("Ask Claude about my misses"));
    expect(lastAsk().draft).toMatch(/^I missed a quiz question on this topic:\n- Topic \d+ of module-04 \(Module 4 — RAG architecture\)\n/);
    expect(lastAsk().context).toBeUndefined();
    expect(clearPinned).toHaveBeenCalledTimes(1);

    // Retry just the miss, then go back to setup.
    await click(button("Retry the questions you missed"));
    expect(text(container.querySelector("h2"))).toBe("Question 1 of 1");
    await press(String(optionIndex(true) + 1), document.body);
    await press("Enter");
    await wait(500);
    await click(button("See results"));
    expect(text(container)).toContain("1 of 1");
    expect(button("Retry the questions you missed")).toBeUndefined();
    expect(button("Ask Claude about my misses")).toBeUndefined();
    expect(getProgress().sessions).toHaveLength(2);
    expect(getProgress().sessions[0]).toMatchObject({ scope: "Questions missed in the last quiz", total: 1, correct: 1 });

    await click(button("Start a new quiz"));
    expect(heading(1)).toBe("Practice quiz");
    expect(document.activeElement).toBe(container.querySelector("h1 span"));
    expect(all("tbody tr")).toHaveLength(2);
    expect(text(container.querySelector(".title-block"))).toContain("Sessions taken2");
    expect(radio("Questions I got wrong")?.disabled).toBe(true);
  });

  it("leaves typing alone: keys pressed in a text field or the Ask Claude panel do not answer", async () => {
    await mount("/quiz?sections=module-04");
    await click(button("Start quiz"));

    const panel = document.createElement("aside");
    panel.id = "ask-claude";
    const field = document.createElement("textarea");
    panel.append(field);
    document.body.append(panel);
    const inQuiz = document.createElement("input");
    container.querySelector("form")!.append(inQuiz);
    try {
      for (const target of [field, panel, inQuiz]) {
        await press("1", target);
        await press("Enter", target);
      }
      expect(all<HTMLInputElement>("[data-option] input").some((input) => input.checked)).toBe(false);
      expect(container.querySelector("h3")).toBeNull();

      // Enter on a button is that button's business.
      await press("1", document.body);
      await press("Enter", button("End quiz")!);
      expect(all<HTMLInputElement>("[data-option] input")[0]!.checked).toBe(true);
      expect(container.querySelector("h3")).toBeNull();

      // Enter on the chosen option checks the answer.
      await press("Enter", all<HTMLInputElement>("[data-option] input")[0]!);
      expect(container.querySelector("h3")).not.toBeNull();
    } finally {
      panel.remove();
      inQuiz.remove();
    }
  });

  it("ends early on request, after asking, with only what was checked", async () => {
    await mount("/quiz?sections=module-04");
    await click(button("Start quiz"));
    await press(String(optionIndex(true) + 1), document.body);
    await press("Enter");
    await wait(500);
    await press("Enter");
    // An option picked but not checked does not count.
    await press("1", document.body);

    await click(button("End quiz"));
    expect(text(container)).toContain("End the quiz now?");
    expect(text(container)).toContain("You will see results for the 1 question you have checked.");
    expect(text(document.activeElement)).toBe("Keep going");
    await press("Escape");
    expect(text(container)).not.toContain("End the quiz now?");
    expect(text(document.activeElement)).toBe("End quiz");

    await click(button("End quiz"));
    await click(button("End quiz"));
    expect(heading(1)).toBe("Quiz results");
    expect(text(container)).toContain("1 of 1");
    expect(text(container)).toContain("You ended the quiz early. The 9 questions you had not answered are left out of this score.");
    expect(getProgress().sessions).toEqual([expect.objectContaining({ total: 1, correct: 1 })]);
    expect(Object.keys(getProgress().quiz)).toHaveLength(1);
  });

  it("saves nothing when the quiz is ended before any answer", async () => {
    await mount("/quiz");
    await click(button("Start quiz"));
    await click(button("End quiz"));
    expect(text(container)).toContain("You have not answered a question yet");
    await click(button("End quiz"));
    expect(text(container)).toContain("Nothing to score");
    expect(getProgress().sessions).toHaveLength(0);
    await click(button("Start a new quiz"));
    expect(heading(1)).toBe("Practice quiz");
  });

  it("brings the setup form back as it was left when a new quiz is started", async () => {
    await mount("/quiz");
    await click(radio("Chosen sections"));
    await click(sectionBox("Module 4"));
    await click(sectionBox("Module 5"));
    await click(radio("20 questions"));
    await click(radio("Hard (3)"));
    await click(radio("Timed exam"));
    // module-04 has four hard questions and module-05 one.
    expect(text(container)).toContain("5 questions with 5 minutes on the clock.");
    const asLeft = () => {
      expect(heading(1)).toBe("Practice quiz");
      expect(radio("Chosen sections")?.checked).toBe(true);
      expect(tickedSections()).toEqual([expect.stringContaining("Module 4"), expect.stringContaining("Module 5")]);
      expect(radio("20 questions")?.checked).toBe(true);
      expect(radio("Hard (3)")?.checked).toBe(true);
      expect(radio("Timed exam")?.checked).toBe(true);
      expect(text(container)).toContain("5 questions with 5 minutes on the clock.");
    };

    await click(button("Start quiz"));
    expect(text(container.querySelector("h2"))).toBe("Question 1 of 5");
    await press(String(optionIndex(false) + 1), document.body);
    await click(button("End quiz"));
    await click(button("End quiz"));
    expect(text(container)).toContain("0 of 1");
    await click(button("Start a new quiz"));
    asLeft();

    // A retry of the missed question runs with its own settings and does not replace the form's.
    await click(button("Start quiz"));
    await press(String(optionIndex(false) + 1), document.body);
    await click(button("End quiz"));
    await click(button("End quiz"));
    await click(button("Retry the questions you missed"));
    expect(text(container.querySelector("h2"))).toBe("Question 1 of 1");
    await click(button("End quiz"));
    await click(button("End quiz"));
    expect(text(container)).toContain("Nothing to score");
    await click(button("Start a new quiz"));
    asLeft();
  });

  it("spreads an everything quiz across sections", async () => {
    await mount("/quiz");
    await click(button("Start quiz"));
    const seen = new Map<string, number>();
    for (let n = 1; n <= 10; n++) {
      const section = text(container.querySelector("ul[aria-label='About this question'] li"));
      seen.set(section, (seen.get(section) ?? 0) + 1);
      await press("1", document.body);
      await press("Enter");
      await wait(500);
      await press("Enter");
    }
    expect(heading(1)).toBe("Quiz results");
    // intro has 2, module-05 has 3, so module-04 fills the other 5.
    expect([...seen.values()].sort()).toEqual([2, 3, 5]);
    expect(all("tbody tr")).toHaveLength(3);
  });
});

describe("a timed exam", () => {
  async function startExam() {
    await mount("/quiz?sections=module-04");
    await click(radio("Timed exam"));
    await click(button("Start quiz"));
  }

  it("shows a countdown and no answers, offers a hint only, and saves nothing until the end", async () => {
    await startExam();
    expect(text(container.querySelector("[role='timer']"))).toContain("Time left 10:00");
    expect(button("Next question")?.disabled).toBe(true);

    // Ask Claude is beside the question in an exam too, and the tutor is told the answer is still hidden.
    await click(button("Ask Claude for a hint"));
    expect(lastAsk()).toMatchObject({
      context: { kind: "quiz-question", questionId: expect.stringMatching(/^module-04-q\d\d$/), revealed: false },
      draft: "Give me a hint without telling me the answer.",
    });

    await press(String(optionIndex(true) + 1), document.body);
    await press("Enter");
    expect(text(container.querySelector("h2"))).toBe("Question 2 of 10");
    expect(container.querySelector("h3")).toBeNull();
    expect(Object.keys(getProgress().quiz)).toHaveLength(0);
    expect(lastScreen()[0]).toMatchObject({ revealed: false });
    // An exam never shows an answer between questions, so the button never offers to discuss one.
    expect(button("Ask Claude for a hint")).toBeDefined();
    expect(button("Ask Claude about this question")).toBeUndefined();

    await wait(30_000);
    expect(text(container.querySelector("[role='timer']"))).toContain("Time left 9:30");
  });

  it("announces the last minute, then ends when time is up and counts unanswered questions as missed", async () => {
    await startExam();
    await press(String(optionIndex(true) + 1), document.body);
    await press("Enter");
    await press(String(optionIndex(false) + 1), document.body);
    await press("Enter");
    // Question 3: an option picked when the time runs out still counts.
    await press(String(optionIndex(true) + 1), document.body);

    await wait(9 * 60_000 - 1000);
    expect(live()).toBe("");
    await wait(1000);
    expect(live()).toBe("One minute left");
    expect(text(container.querySelector("[role='timer']"))).toContain("Last minute 1:00");

    await wait(60_000);
    expect(heading(1)).toBe("Quiz results");
    expect(live()).toBe("Time is up. Results: 2 of 10 right.");
    expect(text(container)).toContain("2 of 10");
    expect(text(container)).toContain("Time ran out with 7 questions unanswered. They count as missed.");
    expect(all("details").filter((details) => text(details.querySelector("summary")).includes("Not answered"))).toHaveLength(7);

    // Only the three answered questions are saved, once each; the session is saved once, with its time.
    expect(Object.values(getProgress().quiz).map((record) => record.attempts)).toEqual([1, 1, 1]);
    expect(Object.values(getProgress().quiz).filter((record) => record.lastCorrect)).toHaveLength(2);
    expect(getProgress().sessions).toEqual([expect.objectContaining({ total: 10, correct: 2, seconds: 600 })]);

    await wait(5000);
    expect(getProgress().sessions).toHaveLength(1);

    // Retrying after a timeout brings back the wrong one and the seven never answered, still as an exam.
    await click(button("Retry the questions you missed"));
    expect(text(container.querySelector("h2"))).toBe("Question 1 of 8");
    expect(text(container.querySelector("[role='timer']"))).toContain("Time left 8:00");
  });

  it("finishes when the last question is answered and saves every answer then", async () => {
    await startExam();
    for (let n = 1; n <= 10; n++) {
      await press(String(optionIndex(true) + 1), document.body);
      await wait(2000);
      await click(button(n === 10 ? "See results" : "Next question"));
    }
    expect(heading(1)).toBe("Quiz results");
    expect(text(container)).toContain("10 of 10");
    expect(text(container)).toContain("You got every question right.");
    expect(Object.keys(getProgress().quiz)).toHaveLength(10);
    expect(getProgress().sessions).toEqual([expect.objectContaining({ total: 10, correct: 10, seconds: 20 })]);
    expect(all<HTMLDetailsElement>("details").some((details) => details.open)).toBe(false);
  });

  it("ends early on request with what was answered, counting the option picked on screen", async () => {
    await startExam();
    await press(String(optionIndex(true) + 1), document.body);
    await press("Enter");
    await press(String(optionIndex(false) + 1), document.body);
    await click(button("End quiz"));
    expect(text(container)).toContain("End the exam now?");
    expect(text(container)).toContain("You will see results for the 2 questions you have answered.");
    await click(button("End quiz"));
    expect(text(container)).toContain("1 of 2");
    expect(Object.keys(getProgress().quiz)).toHaveLength(2);
    expect(getProgress().sessions).toEqual([expect.objectContaining({ total: 2, correct: 1 })]);
  });
});
