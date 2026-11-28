// @vitest-environment jsdom
/**
 * The mock loops page in jsdom, inside StrictMode as the app runs it: the strip of twelve weeks, booking a
 * loop, ticking its rounds, recording what came back, and the round with the tutor when nobody is free.
 */
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../../lib/chat.ts", () => ({ useTutorName: () => "Claude", askClaude: vi.fn(), useScreenContext: vi.fn() }));

import { askClaude } from "../../../lib/chat.ts";
import { getStudy, recordDesignRound, resetStudy, setMock, setStartDate } from "../../../lib/study.ts";
import { dateLabel, tutorRoundDraft } from "./loopModel.ts";
import { MockLoopsPage } from "./MockLoopsPage.tsx";
import { all, announced, button, click, field, mount, text, type } from "./testing.tsx";

let page: Awaited<ReturnType<typeof mount>>;
const container = () => page.container;
const cards = () => all(container(), "ul > li > section.kit-panel");
const chip = (card: HTMLElement) => text(card.querySelector(".kit-panel__action"));
const titleBlock = () => all(container(), ".title-block__cell").map(text);
const ruler = () => container().querySelector("[role='img'][aria-label^='Twelve weeks']")?.getAttribute("aria-label");
const readings = () => all(container(), "figcaption li").map(text);
/** The ticks of a loop's four rounds. The loop of week 12 has two more ticks below them, for its re-runs. */
const rounds = (card: HTMLElement) => all<HTMLInputElement>(card, "[role='group'][aria-labelledby$='-rounds'] input[type='checkbox']");
const reruns = (card: HTMLElement) => all<HTMLInputElement>(card, "[role='group'][aria-labelledby$='-reruns'] input[type='checkbox']");
const loop = (id: "loop-1" | "loop-2" | "loop-3") => getStudy().mocks.find((mock) => mock.id === id)!;
const strip = () => container().querySelector<HTMLElement>("section[aria-label='The three loops in the twelve weeks']")!;
/** The two ticks for a timed design run by someone else, weeks 10 and 11. */
const outside = () => all<HTMLInputElement>(strip(), "fieldset input[type='checkbox']");
/** How the ruler draws those two weeks: "to-do" or "done". */
const marks = () => all(strip(), "[role='img'] > span[data-outside]").map((cell) => cell.getAttribute("data-outside"));

beforeEach(async () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-11-27T10:00:00Z"));
  resetStudy();
  vi.mocked(askClaude).mockClear();
  page = await mount(<MockLoopsPage />);
});

afterEach(async () => {
  await page.unmount();
  await act(async () => resetStudy());
  vi.useRealTimers();
});

describe("the state the page opens on", () => {
  it("shows three loops in weeks 5, 9 and 12, none booked", () => {
    expect(text(container().querySelector("h1"))).toBe("Mock loops");
    expect(titleBlock()).toEqual(["Booked0 of 3", "Done0 of 3", "Latest design scoreNone yet", "WeekNo start date"]);
    expect(ruler()).toBe(
      "Twelve weeks. Loop 1 in week 5: not booked. Loop 2 in week 9: not booked. Loop 3 in week 12: not booked. A design run by someone else in week 10: not yet. A design run by someone else in week 11: not yet.",
    );
    expect(cards().map((card) => text(card.querySelector("h2")))).toEqual(["Loop 1End of week 5", "Loop 2Week 9", "Loop 3First half of week 12"]);
    expect(cards().map(chip)).toEqual(["Not booked", "Not booked", "Not booked"]);
    expect(all(container(), "section[aria-label='The three loops in the twelve weeks'] li").map(text)).toEqual(["Loop 1week 5Not booked", "Loop 2week 9Not booked", "Loop 3week 12Not booked"]);
  });

  it("gives every loop its four rounds and the four things to ask the interviewer for", () => {
    for (const card of cards()) {
      expect(rounds(card).map((box) => text(box.closest("label")))).toEqual(["Screen and story45 min", "Rapid-fire fundamentals45 min", "System design45 min", "Behavioral45 min"]);
      expect(all(card, "ul[aria-labelledby$='-asks'] li").map(text)).toEqual(["Set their own design prompt", "Interrupt with follow-ups", "Mark the design against the 8 steps", "Name your two weakest answers"]);
      expect(text(card)).toContain("0 of 4, 0 min of 3 h");
    }
  });

  it("points to the plan for the dates of each loop's week while there is no start date", () => {
    expect(text(cards()[1])).toContain("Week 9. Set your start date on the plan to see its dates.");
    expect(cards()[1]!.querySelector("p a")?.getAttribute("href")).toBe("/");
  });

  it("says in words that no loop is scored yet", () => {
    expect(readings()).toEqual(["Loop 1, week 5Not scored yet", "Loop 2, week 9Not scored yet", "Loop 3, week 12Not scored yet"]);
    expect(text(container())).toContain("Pass line: 12 of 16");
  });

  it("keeps the five questions to ask the interviewer in a closed list", () => {
    const details = container().querySelector("details")!;
    expect(details.open).toBe(false);
    expect(text(details.querySelector("summary"))).toBe("5 questions to ask the interviewer at the end of a round");
    expect(all(details, "li")).toHaveLength(5);
  });
});

describe("booking a loop", () => {
  it("saves the date and the interviewer and shows the loop as booked", async () => {
    await type(field(cards()[0]!, "Date"), "2026-12-30");
    await type(field(cards()[0]!, "Interviewer"), "A former colleague");
    expect(loop("loop-1")).toMatchObject({ date: "2026-12-30", interviewer: "A former colleague", done: false });
    expect(chip(cards()[0]!)).toBe(`Booked for ${dateLabel("2026-12-30")}`);
    expect(titleBlock()[0]).toBe("Booked1 of 3");
    expect(ruler()).toContain(`Loop 1 in week 5: booked for ${dateLabel("2026-12-30").toLowerCase()}.`);
  });

  it("shows when each loop's week falls once the plan has a start date, and the week the learner is in", async () => {
    await act(async () => setStartDate("2026-11-02"));
    expect(titleBlock()[3]).toBe("Week4 of 12");
    expect(ruler()).toContain("You are in week 4.");
    expect(text(cards()[0])).toContain(`Week 5 runs ${dateLabel("2026-11-30")} to ${dateLabel("2026-12-06")}.`);

    await type(field(cards()[0]!, "Date"), "2026-12-09");
    expect(text(cards()[0])).toContain("This date is in week 6 of your plan. The loop belongs in week 5.");
    await type(field(cards()[0]!, "Date"), "2026-12-05");
    expect(text(cards()[0])).not.toContain("The loop belongs in week 5.");
  });
});

describe("running a loop", () => {
  it("ticks the four rounds and opens the result when the last one ends", async () => {
    const card = () => cards()[1]!;
    expect(button(card(), "After the loop: record the result")?.getAttribute("aria-expanded")).toBe("false");
    await click(rounds(card())[0]);
    expect(loop("loop-2").rounds).toEqual([true, false, false, false]);
    expect(text(card())).toContain("1 of 4, 45 min of 3 h");
    expect(announced(container())).toBe("Loop 2: Screen and story finished. 1 of 4 rounds.");

    for (const index of [1, 2, 3]) await click(rounds(card())[index]);
    expect(loop("loop-2").rounds).toEqual([true, true, true, true]);
    expect(text(card())).toContain("4 of 4, 3 h of 3 h");
    expect(announced(container())).toBe("Loop 2: Behavioral finished. 4 of 4 rounds. Record the result.");
    expect(button(card(), "After the loop: record the result")?.getAttribute("aria-expanded")).toBe("true");
    expect(field(card(), "Design score, out of 16")).toBeDefined();

    await click(rounds(card())[3]);
    expect(loop("loop-2").rounds).toEqual([true, true, true, false]);
  });

  it("records the score, the two weakest answers and notes, and marks the loop done", async () => {
    const card = () => cards()[0]!;
    await click(button(card(), "After the loop: record the result"));
    await type(field(card(), "Design score, out of 16"), "13");
    await type(field(card(), "Weakest answer 1"), "GPU memory arithmetic");
    await type(field(card(), "Weakest answer 2"), "Why this role");
    await type(field<HTMLTextAreaElement>(card(), "Notes"), "Clarify ran to minute 11.");
    expect(text(card())).toContain("13 of 16, 1 over the pass line");
    expect(text(card())).toContain("Next week's out-loud time goes on these two.");

    const markDone = button(card(), "Mark this loop done");
    await click(markDone);
    expect(loop("loop-1")).toMatchObject({ done: true, designScore: 13, weakest: ["GPU memory arithmetic", "Why this role"], notes: "Clarify ran to minute 11." });
    expect(chip(card())).toBe("Done, 13 of 16");
    expect(announced(container())).toBe("Loop 1 marked done.");
    expect(titleBlock().slice(0, 3)).toEqual(["Booked1 of 3", "Done1 of 3", "Latest design score13 of 16"]);
    expect(readings()[0]).toBe("Loop 1, week 513 of 16, 1 over the pass line");
    expect(ruler()).toContain("Loop 1 in week 5: done, 13 of 16.");

    // The button that marked it done is the one that reopens it, so keyboard focus stays where it was.
    expect(text(markDone)).toBe("Reopen this loop");
    await click(markDone);
    expect(loop("loop-1").done).toBe(false);
    expect(chip(card())).toBe("Not booked");
  });

  it("keeps a score between 0 and 16 and clears it with the box", async () => {
    const card = () => cards()[2]!;
    await click(button(card(), "After the loop: record the result"));
    await type(field(card(), "Design score, out of 16"), "40");
    expect(loop("loop-3").designScore).toBe(16);
    await type(field(card(), "Design score, out of 16"), "");
    expect(loop("loop-3").designScore).toBeNull();
    expect(text(card())).toContain("A few days later, re-run your two weakest rounds.");
  });

  it("compares the scores of the loops in words", async () => {
    await act(async () => {
      setMock("loop-1", { designScore: 10, done: true });
      setMock("loop-2", { designScore: 13, done: true });
    });
    expect(readings()).toEqual(["Loop 1, week 510 of 16, 2 under the pass line", "Loop 2, week 913 of 16, 1 over the pass line", "Loop 3, week 12Not scored yet"]);
    expect(text(container().querySelector("figcaption"))).toContain("Loop 2 is 3 higher than loop 1.");
  });

  it("shows a result that is already on record without being asked", async () => {
    await page.unmount();
    await act(async () => setMock("loop-2", { designScore: 11 }));
    page = await mount(<MockLoopsPage />);
    const open = cards().map((card) => button(card, "After the loop: record the result")?.getAttribute("aria-expanded"));
    expect(open).toEqual(["false", "true", "false"]);
    expect(field<HTMLInputElement>(cards()[1]!, "Design score, out of 16").value).toBe("11");
  });
});

describe("after the loops", () => {
  it("gives the loop of week 12, and only that loop, two re-runs to tick", () => {
    expect(cards().map((card) => reruns(card).length)).toEqual([0, 0, 2]);
    const card = cards()[2]!;
    expect(text(card)).toContain("Two re-runs: tick each when it is run again0 of 2");
    // Until the loop has named its two weakest answers, the ticks say what they are waiting for.
    expect(reruns(card).map((box) => text(box.closest("label")))).toEqual(["Weakest answer 1Not named yet", "Weakest answer 2Not named yet"]);
    expect(rounds(card)).toHaveLength(4);
  });

  it("names the two re-runs after the weakest answers of that loop, and ticks each when it is run again", async () => {
    const card = () => cards()[2]!;
    await click(button(card(), "After the loop: record the result"));
    await type(field(card(), "Weakest answer 1"), "GPU memory arithmetic");
    await type(field(card(), "Weakest answer 2"), " Why this role ");
    expect(reruns(card()).map((box) => text(box.closest("label")))).toEqual(["GPU memory arithmeticRe-run", "Why this roleRe-run"]);

    await click(reruns(card())[1]);
    expect(getStudy().mockExtras.rerun).toEqual([false, true]);
    expect(text(card())).toContain("1 of 2");
    expect(announced(container())).toBe("Loop 3: re-run of Why this role done. 1 of 2 re-runs.");

    await click(reruns(card())[0]);
    expect(getStudy().mockExtras.rerun).toEqual([true, true]);
    expect(announced(container())).toBe("Loop 3: re-run of GPU memory arithmetic done. 2 of 2 re-runs.");
    expect(reruns(card()).map((box) => box.checked)).toEqual([true, true]);

    await click(reruns(card())[1]);
    expect(getStudy().mockExtras.rerun).toEqual([true, false]);
    expect(announced(container())).toBe("Loop 3: re-run of Why this role not done. 1 of 2 re-runs.");
    // The rounds of the loop itself are a separate count.
    expect(loop("loop-3").rounds).toEqual([false, false, false, false]);
  });

  it("marks weeks 10 and 11 on the ruler for a timed design run by someone else, ticked by hand", async () => {
    expect(text(strip().querySelector("fieldset legend"))).toBe("A timed design run by someone else");
    expect(outside().map((box) => text(box.closest("label")))).toEqual(["Week 10", "Week 11"]);
    expect(outside().map((box) => box.checked)).toEqual([false, false]);
    expect(marks()).toEqual(["to-do", "to-do"]);

    await click(outside()[0]);
    expect(getStudy().mockExtras.outsideDesign).toEqual({ week10: true, week11: false });
    expect(marks()).toEqual(["done", "to-do"]);
    expect(announced(container())).toBe("Week 10: a design run by someone else, done.");
    expect(ruler()).toContain("A design run by someone else in week 10: done. A design run by someone else in week 11: not yet.");

    await click(outside()[1]);
    await click(outside()[0]);
    expect(getStudy().mockExtras.outsideDesign).toEqual({ week10: false, week11: true });
    expect(marks()).toEqual(["to-do", "done"]);
    expect(announced(container())).toBe("Week 10: a design run by someone else, not done.");
  });

  it("shows a week as done when a design round run by another person was saved in it", async () => {
    // A start on 21 September 2026 puts 27 November in week 10. A round saved then, run by another person, answers for the week.
    await act(async () => {
      setStartDate("2026-09-21");
      recordDesignRound({ prompt: "AI code reviewer for a 500-engineer org", plannedMinutes: 45, usedMinutes: 44, scores: [1, 1, 1, 1, 1, 1, 1, 1], notes: "", ranBy: "other" });
    });
    expect(marks()).toEqual(["done", "to-do"]);
    expect(outside().map((box) => [box.checked, box.disabled])).toEqual([
      [true, true],
      [false, false],
    ]);
    expect(text(outside()[0]!.closest("label"))).toBe("Week 10from a saved round");
    expect(getStudy().mockExtras.outsideDesign).toEqual({ week10: false, week11: false });
    expect(ruler()).toContain("A design run by someone else in week 10: done.");
    expect(ruler()).toContain("You are in week 10.");
  });

  it("does not count a round the learner ran alone, or one from another week", async () => {
    await act(async () => {
      setStartDate("2026-09-21");
      recordDesignRound({ prompt: "Case 1: Enterprise knowledge assistant", plannedMinutes: 45, usedMinutes: 44, scores: [1, 1, 1, 1, 1, 1, 1, 1], notes: "", ranBy: "self" });
      // Week 9 of this plan: run by another person, but not in week 10 or 11.
      recordDesignRound({ prompt: "Case 2: Customer support agent with actions", plannedMinutes: 45, usedMinutes: 44, scores: [1, 1, 1, 1, 1, 1, 1, 1], notes: "", ranBy: "other" }, Date.parse("2026-11-18T12:00:00Z"));
    });
    expect(marks()).toEqual(["to-do", "to-do"]);
    expect(outside().map((box) => box.disabled)).toEqual([false, false]);
  });
});

describe("when nobody is free", () => {
  it("opens the Ask panel with one round drafted, with interruptions and marking against the answer pointers", async () => {
    const band = container().querySelector<HTMLElement>("section[aria-label='Run a round without an interviewer']")!;
    expect(text(band.querySelector("h2"))).toBe("Nobody free?");
    await click(button(band, "Run a round with Claude"));
    expect(vi.mocked(askClaude).mock.calls.at(-1)).toEqual([{ draft: tutorRoundDraft("design") }]);

    const behavioral = all<HTMLInputElement>(band, "input[type='radio']").find((radio) => text(radio.closest("label")) === "Behavioral");
    await click(behavioral);
    await click(button(band, "Run a round with Claude"));
    const draft = vi.mocked(askClaude).mock.calls.at(-1)![0].draft!;
    expect(draft).toBe(tutorRoundDraft("behavioral"));
    expect(draft).toContain("Interrupt me with follow-up questions");
    expect(draft).toContain("answer pointer");
  });
});
