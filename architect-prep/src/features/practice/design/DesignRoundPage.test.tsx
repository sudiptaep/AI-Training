// @vitest-environment jsdom
/**
 * The timed design round end to end in jsdom, inside StrictMode as the app runs it: set up, run against the
 * clock with the step tracker and its two time targets, score out of 16, save, and remove; and the round in
 * hand kept through a reload, which here is the page unmounted and mounted again.
 * The cases and prompts are the handbook's own.
 */
import { StrictMode, act } from "react";
import { createRoot } from "react-dom/client";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../../lib/chat.ts", () => ({ useTutorName: () => "Claude", askClaude: vi.fn(), useScreenContext: vi.fn() }));

import { askClaude } from "../../../lib/chat.ts";
import { getStudy, recordDesignRound, resetStudy, setStartDate } from "../../../lib/study.ts";
import { DesignRoundPage } from "./DesignRoundPage.tsx";
import { ROUND_KEY, loadRound } from "./roundStore.ts";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let unmount: (() => Promise<void>) | undefined;

async function mount() {
  container = document.createElement("div");
  document.body.append(container);
  const root = createRoot(container);
  await act(async () => {
    root.render(
      <StrictMode>
        <MemoryRouter initialEntries={["/practice/design-round"]}>
          <DesignRoundPage />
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
const all = <T extends HTMLElement = HTMLElement>(selector: string, within: ParentNode = container) => Array.from(within.querySelectorAll<T>(selector));
const button = (name: string, within: ParentNode = container) => all<HTMLButtonElement>("button", within).find((b) => text(b) === name);
const labelled = (label: string, within: ParentNode = container) => all<HTMLButtonElement>("button, [role='radiogroup']", within).find((b) => b.getAttribute("aria-label") === label);
const tab = (name: string) => all<HTMLButtonElement>("[role='tab']").find((t) => text(t).startsWith(name));
const dialog = () => document.body.querySelector<HTMLElement>("[role='alertdialog']");
const live = () => text(container.querySelector("p.visually-hidden[role='status']"));
const timer = () => container.querySelector("[role='timer']")?.getAttribute("aria-label");
const step = () => text(container.querySelector("h3"));
const trackerLine = (n: number) => text(all("ol[aria-label='The eight steps of the answer framework'] li")[n - 1]);
/** The radio for one score of one step, e.g. score(3, 2). */
const score = (stepNumber: number, value: 0 | 1 | 2) => {
  const group = all("[role='radiogroup']").find((g) => g.getAttribute("aria-label")?.startsWith(`Score for step ${stepNumber}:`));
  return all<HTMLButtonElement>("[role='radio']", group).find((radio) => radio.getAttribute("aria-label")?.startsWith(`${value},`));
};
const checked = (element: Element | undefined) => element?.getAttribute("aria-checked") === "true";

async function click(element: HTMLElement | null | undefined) {
  if (!element) throw new Error("Nothing to click");
  await act(async () => element.click());
}
/** Radix tabs open on mouse down, not on click. */
async function openTab(name: string) {
  const target = tab(name);
  if (!target) throw new Error(`No tab called ${name}`);
  await act(async () => {
    target.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true, button: 0 }));
  });
}
async function press(key: string, target: EventTarget = document.body) {
  await act(async () => {
    target.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));
  });
}
async function type(element: HTMLInputElement | HTMLTextAreaElement | null | undefined, value: string) {
  if (!element) throw new Error("Nothing to type in");
  const proto = element instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  await act(async () => {
    Object.getOwnPropertyDescriptor(proto, "value")!.set!.call(element, value);
    element.dispatchEvent(new Event("input", { bubbles: true }));
  });
}
async function wait(ms: number) {
  await act(async () => {
    vi.advanceTimersByTime(ms);
  });
}
const minutes = (n: number) => n * 60_000;

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-11-27T10:00:00Z"));
  window.scrollTo = () => {};
  resetStudy();
  localStorage.removeItem(ROUND_KEY);
  vi.mocked(askClaude).mockClear();
});

/** Leaves the page and opens it again, as a reload or a followed link and the way back would. */
async function reload() {
  await unmount?.();
  await mount();
}
/** Whether the browser would ask before the tab is closed or reloaded. */
function asksBeforeLeaving() {
  const event = new Event("beforeunload", { cancelable: true });
  window.dispatchEvent(event);
  return event.defaultPrevented;
}
const kicker = () => container.querySelector(".sheet__kicker");

afterEach(async () => {
  await unmount?.();
  unmount = undefined;
  vi.useRealTimers();
});

describe("set up", () => {
  it("shows an empty record and suggests Case 1 for a first round", async () => {
    await mount();
    expect(text(container.querySelector("h1"))).toBe("Timed design round");
    expect(text(container.querySelector(".title-block"))).toContain("Rounds done0 of 13");
    expect(container.querySelector("[role='img'][aria-label='Rounds done before week 12: 0 of 13']")).not.toBeNull();
    expect(container.querySelector("[role='img'][aria-label='No rounds yet. The pass mark is 12 of 16.']")).not.toBeNull();
    expect(text(container)).toContain("No rounds yet");

    const cases = all("[role='radiogroup'][aria-label='Case to design'] [role='radio']");
    expect(cases).toHaveLength(5);
    expect(checked(cases[0])).toBe(true);
    expect(cases[0]!.getAttribute("aria-label")).toBe("Case 1: Enterprise knowledge assistant");
    expect(text(cases[0])).toContain("Requirements: 20K employees");
    expect(text(cases[0])).toContain("Suggested: start here, cold");
    expect(button("Start the 45-minute round")?.disabled).toBe(false);
  });

  it("offers the six practice prompts and a prompt of your own, at 45 or 60 minutes", async () => {
    await mount();
    await openTab("Practice prompts");
    expect(all("[role='radiogroup'][aria-label='Practice prompt to design'] [role='radio']")).toHaveLength(6);

    await openTab("Your own");
    expect(button("Start the 45-minute round")?.disabled).toBe(true);
    expect(text(container)).toContain("Type a prompt to start.");
    await type(container.querySelector("textarea"), "  Design a  feature store ");
    await click(all("[role='radio']").find((radio) => text(radio) === "60 minutes"));
    await click(all("[role='radio']").find((radio) => text(radio) === "Another person"));
    await click(button("Start the 60-minute round"));

    expect(timer()).toBe("Time left in the round: 60:00 left");
    expect(text(container.querySelector("h2"))).toBe("Design a feature store");
    expect(text(container)).toContain("60-minute round, run by another person");
  });

  it("follows the calendar once a start date is set", async () => {
    // Today is 27 November 2026: a start on 15 September puts it in the middle of week 11, whatever the time zone.
    setStartDate("2026-09-15");
    await mount();
    expect(text(container)).toContain("Week 11: three rounds on the prompts, one at 60 minutes and one run by another person.");
    const chosen = all("[role='radiogroup'][aria-label='Practice prompt to design'] [role='radio']").find((radio) => checked(radio));
    expect(text(chosen)).toContain("AI code reviewer for a 500-engineer org");
    expect(text(chosen)).toContain("Suggested: week 11, a prompt you have not seen");
    await click(button("Start the 45-minute round"));
    expect(text(container.querySelector("h2"))).toBe("AI code reviewer for a 500-engineer org");
  });

  it("plots past rounds and lists them newest first", async () => {
    recordDesignRound({ prompt: "Case 1: Enterprise knowledge assistant", plannedMinutes: 45, usedMinutes: 44, scores: [1, 1, 1, 1, 1, 1, 1, 1], notes: "", ranBy: "self" }, Date.parse("2026-11-20T10:00:00Z"));
    recordDesignRound({ prompt: "Case 4: Multi-tenant AI SaaS", plannedMinutes: 60, usedMinutes: 58, scores: [2, 2, 2, 2, 2, 1, 2, 0], notes: "Slow start", ranBy: "other" }, Date.parse("2026-11-26T10:00:00Z"));
    await mount();

    expect(text(container.querySelector(".title-block"))).toContain("Rounds done2 of 13");
    expect(text(container.querySelector(".title-block"))).toContain("At 12 or more1");
    expect(text(container.querySelector(".title-block"))).toContain("Best total13 of 16");
    expect(container.querySelector("[role='img'][aria-label='Totals out of 16, round by round: 8, 13. The pass mark is 12.']")).not.toBeNull();

    const rows = all("ol[aria-label='Past rounds, newest first'] > li");
    expect(rows).toHaveLength(2);
    expect(text(rows[0])).toContain("Round 2");
    expect(text(rows[0])).toContain("Case 4: Multi-tenant AI SaaS");
    expect(text(rows[0])).toContain("58 of 60 min");
    expect(text(rows[0])).toContain("Run by another person");
    expect(text(rows[0])).toContain("13/16");
    expect(text(rows[0])).toContain("Pass");
    expect(text(rows[0])).toContain("Slow start");
    expect(text(rows[1])).toContain("Below 12");
    expect(rows[1]!.querySelector("[role='img']")?.getAttribute("aria-label")).toContain("Scores by step: Clarify 1,");

    // Two rounds done: the critique's order puts Case 1 again third.
    const first = all("[role='radiogroup'][aria-label='Case to design'] [role='radio']")[0];
    expect(checked(first)).toBe(true);
    expect(text(first)).toContain("Suggested: round 3 in the plan's order");
    expect(text(first)).toContain("Best 8 of 16");
  });
});

describe("a round", () => {
  it("runs through the steps against the clock, scores out of 16, saves and can be removed", async () => {
    await mount();
    await click(button("Start the 45-minute round"));

    // The run: the clock is already going, on step 1, with focus on the prompt.
    expect(timer()).toBe("Time left in the round: 45:00 left");
    expect(text(container.querySelector("h2"))).toBe("Case 1: Enterprise knowledge assistant");
    expect(document.activeElement).toBe(container.querySelector("h2"));
    expect(container.querySelector(".title-block")).toBeNull();
    expect(step()).toBe("Clarify");
    expect(text(container.querySelector("ul[aria-label='What to cover in this step']"))).toContain("success metric");
    expect(trackerLine(1)).toBe("Now: step 1ClarifyTarget 5-8 min");
    expect(trackerLine(3)).toBe("Step 3High-level architectureDraw by 10:00");
    expect(all("[aria-current='step']")).toHaveLength(1);

    // Six minutes in, inside the requirements window: the right arrow moves on and records the time.
    await wait(minutes(6));
    expect(timer()).toBe("Time left in the round: 39:00 left");
    expect(trackerLine(1)).toBe("Now: step 1ClarifyWrap up: 5-8 min");
    await press("ArrowRight");
    expect(step()).toBe("Is AI needed, and which kind");
    expect(live()).toBe("Step 2 of 8: Is AI needed, and which kind.");
    expect(trackerLine(1)).toBe("Done: step 1ClarifyEnded 6:00, on time");

    // Typing in the Ask panel is not a step change.
    const panel = document.createElement("aside");
    panel.id = "ask-claude";
    const field = document.createElement("textarea");
    panel.append(field);
    document.body.append(panel);
    await press("ArrowRight", field);
    panel.remove();
    expect(step()).toBe("Is AI needed, and which kind");

    // Past 10:00 with the layers not drawn: a redline nudge, said once.
    await wait(minutes(4));
    expect(text(container)).not.toContain("the layers are not drawn");
    await wait(30_000);
    expect(text(container)).toContain("10:00 gone and the layers are not drawn. Draw them now.");
    expect(live()).toBe("10:00 gone and the layers are not drawn. Draw them now.");
    expect(trackerLine(3)).toBe("Step 3High-level architecturePast 10:00");

    // On through steps 2 and 3; the nudge goes once the layers step is closed, and the miss stays on the tracker.
    await click(button("Next step"));
    expect(step()).toBe("High-level architecture");
    await click(button("Next step"));
    expect(step()).toBe("Deep-dive");
    expect(text(container)).not.toContain("the layers are not drawn");
    expect(trackerLine(3)).toBe("Done: step 3High-level architectureEnded 10:30, late");

    // Back shows the step before again; the time it was first closed at stands.
    await press("ArrowLeft");
    expect(step()).toBe("High-level architecture");
    expect(trackerLine(3)).toBe("Now: step 3High-level architectureEnded 10:30, late");
    expect(text(container)).not.toContain("the layers are not drawn");
    await click(labelled("Back to the step before"));
    expect(step()).toBe("Is AI needed, and which kind");
    await press("ArrowRight");
    await press("ArrowRight");
    expect(step()).toBe("Deep-dive");
    expect(trackerLine(2)).toBe("Done: step 2Is AI needed, and which kindEnded 10:30");
    expect(trackerLine(3)).toBe("Done: step 3High-level architectureEnded 10:30, late");

    // Pause holds the clock.
    await click(button("Pause"));
    expect(live()).toBe("Clock paused with 34 minutes 30 seconds left.");
    await wait(minutes(2));
    expect(timer()).toBe("Time left in the round: 34:30 left");
    expect(text(container)).toContain("Paused");
    await click(button("Resume"));
    await wait(30_000);
    expect(timer()).toBe("Time left in the round: 34:00 left");

    // Ending early asks first.
    await click(button("End the round"));
    expect(text(dialog())).toContain("End the round now?");
    expect(text(dialog())).toContain("34:00 is left on the clock.");
    await click(button("Keep going", document.body));
    expect(dialog()).toBeNull();
    expect(step()).toBe("Deep-dive");
    await click(button("End the round"));
    await click(button("End the round", dialog()!));

    // Scoring: step 1 is suggested from its time, the steps never reached get 0, the rest wait for a mark.
    expect(text(container.querySelector("h2"))).toBe("Score the round");
    expect(document.activeElement).toBe(container.querySelector("h2 span[tabindex='-1']"));
    expect(live()).toBe("Round ended. Score the round.");
    expect(text(container)).toContain("11 of 45 min used");
    expect(text(container)).toContain("Requirements took 6:00, inside 5-8 minutes: 2 suggested.");
    expect(checked(score(1, 2))).toBe(true);
    for (const reached of [2, 3, 4]) expect([0, 1, 2].some((value) => checked(score(reached, value as 0 | 1 | 2)))).toBe(false);
    for (const missed of [5, 6, 7, 8]) expect(checked(score(missed, 0))).toBe(true);
    expect(text(container)).toContain("3 steps left to score");
    expect(button("Save the round")?.disabled).toBe(true);
    expect(container.querySelector("[role='img'][aria-label='Pass mark 12 of 16: 2 of 16']")).not.toBeNull();

    await click(score(2, 2));
    await click(score(3, 1));
    expect(live()).toBe("Total 5 of 16, 1 step left to score.");
    await click(score(4, 2));
    expect(text(container)).toContain("5 short of the pass mark");
    expect(live()).toBe("All eight steps scored: 7 of 16. 5 short of the pass mark.");

    // "Did you give a number?" decides whether step 7 can score 2.
    await click(all("[role='radiogroup'][aria-label='Did you give a number?'] [role='radio']").find((radio) => text(radio) === "No"));
    expect(checked(score(7, 0))).toBe(true);
    await click(all("[role='radiogroup'][aria-label='Did you give a number?'] [role='radio']").find((radio) => text(radio) === "Yes"));
    expect(checked(score(7, 2))).toBe(true);

    // Every score is the learner's to change.
    await click(score(5, 1));
    await click(score(6, 1));
    await click(score(8, 1));
    expect(text(container)).toContain("Passed: 12 of 16");
    expect(live()).toBe("All eight steps scored: 12 of 16. That is a pass.");
    expect(button("Save the round")?.disabled).toBe(false);

    // The handbook's own lines for this case, to mark against.
    expect(text(container)).not.toContain("stale ACLs");
    const compare = all<HTMLButtonElement>("button").find((b) => text(b) === "Compare with the handbook's design")!;
    expect(compare.getAttribute("aria-expanded")).toBe("false");
    await click(compare);
    expect(compare.getAttribute("aria-expanded")).toBe("true");
    expect(all("ol[aria-label=\"The handbook's design, stage by stage\"] li").length).toBeGreaterThan(5);
    expect(all("ul[aria-label='Key trade-offs'] li").map(text)).toContain("freshness (CDC) vs cost");
    expect(all("ul[aria-label='Watch-outs'] li").map(text)).toEqual(["stale ACLs", "duplicate documents", "tables in PDFs", '"I don\'t know" behaviour']);

    await click(button("Ask Claude about this round"));
    expect(vi.mocked(askClaude).mock.calls.at(-1)![0]).toMatchObject({ context: { kind: "section", sectionId: "case-studies" } });
    expect(vi.mocked(askClaude).mock.calls.at(-1)![0].draft).toContain("scored 12 of 16. My weakest steps were: High-level architecture; Evaluation plan; Security and governance; Roll-out and evolution.");

    await type(container.querySelector("textarea"), " Draw the layers sooner. ");
    await click(button("Save the round"));

    // Saved with its step times, and back at set up with the round in the record. Nothing is left waiting.
    expect(getStudy().designRounds).toEqual([
      expect.objectContaining({
        prompt: "Case 1: Enterprise knowledge assistant",
        plannedMinutes: 45,
        usedMinutes: 11,
        scores: [2, 2, 1, 2, 1, 1, 2, 1],
        notes: "Draw the layers sooner.",
        ranBy: "self",
        stepSeconds: [360, 630, 630, 660, null, null, null, null],
      }),
    ]);
    expect(localStorage.getItem(ROUND_KEY)).toBeNull();
    expect(live()).toBe("Round saved: 12 of 16.");
    expect(document.activeElement).toBe(container.querySelector("h1 span"));
    expect(text(container.querySelector(".title-block"))).toContain("Rounds done1 of 13");
    expect(text(container.querySelector(".title-block"))).toContain("Latest total12 of 16");
    const rows = all("ol[aria-label='Past rounds, newest first'] > li");
    expect(rows).toHaveLength(1);
    expect(text(rows[0])).toContain("12/16");
    expect(text(rows[0])).toContain("Run by you");
    // The step times are drawn again where the round is listed.
    expect(rows[0]!.querySelector("[role='img'][aria-label^='Timeline of the 45-minute round.']")?.getAttribute("aria-label")).toContain("Ended: step 1 at 6:00, step 2 at 10:30, step 3 at 10:30, step 4 at 11:00.");
    // One round done: the critique's order puts Case 4 next.
    expect(text(all("[role='radio']").find((radio) => checked(radio)))).toContain("Case 4");

    // Removing asks first, then takes the round out of the record.
    await click(labelled("Remove round 1: Case 1: Enterprise knowledge assistant"));
    expect(text(dialog())).toContain("Remove this round?");
    await click(button("Keep it", document.body));
    expect(getStudy().designRounds).toHaveLength(1);
    await click(labelled("Remove round 1: Case 1: Enterprise knowledge assistant"));
    await click(button("Remove the round", document.body));
    expect(getStudy().designRounds).toHaveLength(0);
    expect(live()).toBe("Round removed: Case 1: Enterprise knowledge assistant.");
    expect(text(container)).toContain("No rounds yet");
  });

  it("nudges when requirements run past 8 minutes, and asks Claude for a follow-up on request", async () => {
    await mount();
    await click(button("Start the 45-minute round"));
    await wait(minutes(8));
    expect(text(container)).not.toContain("Requirements have passed");
    await wait(1000);
    expect(text(container)).toContain("Requirements have passed 8:00. Move on.");
    expect(live()).toBe("Requirements have passed 8:00. Move on.");
    expect(trackerLine(1)).toBe("Now: step 1ClarifyPast 8:00");

    await click(button("Next step"));
    expect(text(container)).not.toContain("Requirements have passed");
    expect(trackerLine(1)).toBe("Done: step 1ClarifyEnded 8:01, late");

    await click(button("Ask Claude for a follow-up question"));
    expect(vi.mocked(askClaude).mock.calls.at(-1)![0]).toMatchObject({ send: true, context: { kind: "section", sectionId: "case-studies" } });
    expect(vi.mocked(askClaude).mock.calls.at(-1)![0].draft).toContain('I am on step 2 of 8, "Is AI needed, and which kind".');
  });

  it("ends by itself at zero, and suggests no scores when the tracker was not used", async () => {
    await mount();
    await click(button("Start the 45-minute round"));
    await wait(minutes(44));
    expect(timer()).toBe("Time left in the round: 1:00 left");
    await wait(minutes(1));

    expect(text(container.querySelector("h2"))).toBe("Score the round");
    expect(live()).toBe("Time is up. Score the round.");
    expect(text(container)).toContain("Time ran out");
    expect(text(container)).toContain("45 of 45 min used");
    expect(text(container)).toContain("8 steps left to score");
    expect(text(container)).toContain("No step times were recorded");
    expect(all("[role='radio'][aria-checked='true']")).toHaveLength(0);

    // Discarding saves nothing.
    await click(button("Discard this round"));
    await click(button("Discard the round", document.body));
    expect(text(container.querySelector("h1"))).toBe("Timed design round");
    expect(getStudy().designRounds).toHaveLength(0);
    expect(live()).toBe("Round discarded.");
  });

  it("scores a round that was run away from the screen, with no times to suggest from", async () => {
    await mount();
    await click(button("Score a round you already ran"));
    expect(text(container.querySelector("h2"))).toBe("Score the round");
    expect(document.activeElement).toBe(container.querySelector("h2 span[tabindex='-1']"));
    expect(text(container)).toContain("Case 1: Enterprise knowledge assistant");
    expect(text(container)).toContain("45 of 45 min used");
    expect(text(container)).toContain("No step times were recorded");
    expect(all("[role='radio'][aria-checked='true']")).toHaveLength(0);

    for (let n = 1; n <= 8; n++) await click(score(n, 2));
    expect(text(container)).toContain("Passed: 16 of 16");
    await click(button("Save the round"));
    expect(getStudy().designRounds).toEqual([expect.objectContaining({ prompt: "Case 1: Enterprise knowledge assistant", plannedMinutes: 45, usedMinutes: 45, scores: [2, 2, 2, 2, 2, 2, 2, 2] })]);
  });

  it("makes ending the round the way forward on the last step, and still asks before it ends", async () => {
    await mount();
    await click(button("Start the 45-minute round"));
    for (let n = 1; n <= 6; n++) {
      await wait(minutes(5));
      await press("ArrowRight");
    }
    // The last move forward is made with focus on the button, which then goes away: focus moves to its replacement.
    await wait(minutes(5));
    const next = button("Next step")!;
    next.focus();
    await click(next);
    expect(step()).toBe("Roll-out and evolution");
    expect(button("Next step")).toBeUndefined();
    expect(text(document.activeElement)).toBe("End the round");
    // The right arrow does not end the round by accident.
    await press("ArrowRight");
    expect(step()).toBe("Roll-out and evolution");

    // Nor does a second press of Enter, which now lands on "End the round": it asks, with focus on the way back.
    await wait(minutes(3));
    await click(document.activeElement as HTMLElement);
    expect(text(dialog())).toContain("End the round now?");
    expect(text(dialog())).toContain("7:00 is left on the clock.");
    expect(text(document.activeElement)).toBe("Keep going");
    expect(text(container.querySelector("h2"))).toBe("Case 1: Enterprise knowledge assistant");
    await click(document.activeElement as HTMLElement);
    await wait(10);
    expect(dialog()).toBeNull();
    expect(step()).toBe("Roll-out and evolution");
    expect(text(document.activeElement)).toBe("End the round");

    await click(button("End the round"));
    await click(button("End the round", dialog()!));
    expect(text(container.querySelector("h2"))).toBe("Score the round");
    expect(text(container)).toContain("38 of 45 min used");
    // Every step was reached, so only step 1 has a suggestion: 5:00 is inside the window.
    expect(all("[role='radio'][aria-checked='true']").map((radio) => radio.getAttribute("aria-label"))).toEqual(["2, To the standard"]);
  });
});

describe("a round that is left", () => {
  it("comes back paused at the second it had reached, and asks before the tab is closed while the clock runs", async () => {
    await mount();
    expect(kicker()?.querySelector("a")?.getAttribute("href")).toBe("/critique#A1");
    expect(asksBeforeLeaving()).toBe(false);

    await click(button("Start the 45-minute round"));
    // On the clock the line above the title is only words: a link there is a way out of the round.
    expect(text(kicker())).toBe("Carries out improvement A1 of the plan critique");
    expect(kicker()?.querySelector("a")).toBeNull();
    expect(asksBeforeLeaving()).toBe(true);

    await wait(minutes(6));
    await press("ArrowRight");
    await wait(minutes(6) + 30_000);
    expect(timer()).toBe("Time left in the round: 32:30 left");

    await reload();
    expect(text(container.querySelector("h2"))).toBe("Case 1: Enterprise knowledge assistant");
    expect(timer()).toBe("Time left in the round: 32:30 left");
    expect(text(container)).toContain("You left this round at 12:30. The clock is paused.");
    expect(text(container)).toContain("Paused");
    expect(live()).toBe("This round was left at 12 minutes 30 seconds. The clock is paused. Resume when you are ready.");
    expect(step()).toBe("Is AI needed, and which kind");
    expect(trackerLine(1)).toBe("Done: step 1ClarifyEnded 6:00, on time");
    expect(container.querySelector(".title-block")).toBeNull();

    // It waits: nothing runs, and nothing is asked on leaving, until the learner resumes.
    await wait(minutes(2));
    expect(timer()).toBe("Time left in the round: 32:30 left");
    expect(asksBeforeLeaving()).toBe(false);
    expect(button("Pause")).toBeUndefined();

    await click(button("Resume"));
    expect(live()).toBe("Clock running.");
    expect(text(container)).not.toContain("You left this round");
    expect(asksBeforeLeaving()).toBe(true);
    await wait(30_000);
    expect(timer()).toBe("Time left in the round: 32:00 left");

    // Paused by hand, leaving asks nothing either: the round is kept to the second.
    await click(button("Pause"));
    expect(asksBeforeLeaving()).toBe(false);
    await click(button("Resume"));

    await click(button("End the round"));
    await click(button("End the round", dialog()!));
    expect(text(container)).toContain("13 of 45 min used");
    expect(text(container)).toContain("Requirements took 6:00, inside 5-8 minutes: 2 suggested.");
    expect(asksBeforeLeaving()).toBe(false);
  });

  it("keeps a finished round waiting to be scored, with the marks made so far, and saves it under the day it was run", async () => {
    await mount();
    await click(button("Start the 45-minute round"));
    await wait(minutes(6));
    await press("ArrowRight");
    await wait(minutes(2));
    await press("ArrowRight");
    await wait(minutes(1) + 30_000);
    await press("ArrowRight");
    await wait(minutes(26) + 30_000);
    await click(button("End the round"));
    await click(button("End the round", dialog()!));
    const ended = Date.now();

    // The score sheet, part-way: one step marked and a note typed.
    expect(text(container.querySelector("h2"))).toBe("Score the round");
    expect(kicker()?.querySelector("a")).toBeNull();
    await click(score(2, 2));
    await type(container.querySelector("textarea"), "Slow to name the pattern.");

    // The next day.
    await unmount?.();
    await wait(24 * 60 * minutes(1));
    await mount();
    expect(text(container.querySelector("h1"))).toBe("Timed design round");
    const waiting = all("section.kit-panel").find((panel) => text(panel.querySelector("h2")) === "A round is waiting to be scored")!;
    expect(text(waiting)).toContain("Case 1: Enterprise knowledge assistant");
    expect(text(waiting)).toContain("36 of 45 min used");
    // The day is written the way the reader's locale writes it.
    expect(all(".tag", waiting).map(text)[0]).toMatch(/^Ended [^0-9]*27(?![0-9])/);
    expect(text(waiting)).toContain("Run by you");
    expect(text(waiting)).toContain("6 of 8 steps marked");
    expect(waiting.querySelector("[role='img'][aria-label^='Timeline of the 45-minute round.']")?.getAttribute("aria-label")).toContain("Ended: step 1 at 6:00, step 2 at 8:00, step 3 at 9:30, step 4 at 36:00.");
    expect(all<HTMLButtonElement>("button", waiting).map(text)).toEqual(["Score it", "Discard"]);

    // One round is kept at a time: another cannot be started over it.
    expect(button("Start the 45-minute round")?.disabled).toBe(true);
    expect(button("Score a round you already ran")?.disabled).toBe(true);
    expect(text(container)).toContain("Score or discard the waiting round before you start another.");
    expect(kicker()?.querySelector("a")).not.toBeNull();

    await click(button("Score it"));
    expect(text(container.querySelector("h2"))).toBe("Score the round");
    expect(checked(score(1, 2))).toBe(true);
    expect(checked(score(2, 2))).toBe(true);
    expect(checked(score(5, 0))).toBe(true);
    expect(container.querySelector("textarea")?.value).toBe("Slow to name the pattern.");
    expect(text(container)).toContain("2 steps left to score");

    // It can be put down again as often as needed.
    await click(score(3, 1));
    await click(button("Score it later"));
    expect(live()).toBe("The round is kept. It waits here until you score it.");
    expect(text(container)).toContain("A round is waiting to be scored");
    expect(text(container)).toContain("7 of 8 steps marked");
    expect(document.activeElement).toBe(container.querySelector("h1 span"));
    expect(getStudy().designRounds).toHaveLength(0);

    await click(button("Score it"));
    await click(score(4, 1));
    await click(button("Save the round"));
    expect(getStudy().designRounds).toEqual([
      expect.objectContaining({ at: ended, usedMinutes: 36, scores: [2, 2, 1, 1, 0, 0, 0, 0], notes: "Slow to name the pattern.", stepSeconds: [360, 480, 570, 2160, null, null, null, null] }),
    ]);
    expect(localStorage.getItem(ROUND_KEY)).toBeNull();
    expect(text(container)).not.toContain("A round is waiting to be scored");
    expect(button("Start the 45-minute round")?.disabled).toBe(false);

    await reload();
    expect(text(container)).not.toContain("A round is waiting to be scored");
  });

  it("discards a waiting round only after asking, and puts focus back where it can be used", async () => {
    await mount();
    await click(button("Start the 45-minute round"));
    await wait(minutes(45));
    expect(live()).toBe("Time is up. Score the round.");
    await reload();

    const waiting = () => all("section.kit-panel").find((panel) => text(panel.querySelector("h2")) === "A round is waiting to be scored");
    expect(text(waiting())).toContain("45 of 45 min used");
    expect(text(waiting())).toContain("Time ran out");
    // The steps were never moved through, so there is no timeline to draw.
    expect(waiting()!.querySelector("[role='img']")).toBeNull();

    const discard = button("Discard", waiting()!)!;
    discard.focus();
    await click(discard);
    expect(text(dialog())).toContain("Discard this round?");
    await click(button("Keep it", document.body));
    await wait(10);
    expect(waiting()).toBeDefined();
    expect(document.activeElement).toBe(discard);
    expect(loadRound()).not.toBeNull();

    await click(discard);
    await click(button("Discard the round", document.body));
    await wait(10);
    expect(waiting()).toBeUndefined();
    expect(live()).toBe("Round discarded.");
    expect(localStorage.getItem(ROUND_KEY)).toBeNull();
    expect(getStudy().designRounds).toHaveLength(0);
    // The button that discarded it has gone with the panel: focus goes to the top of the page.
    expect(document.activeElement).toBe(container.querySelector("h1 span"));
    expect(button("Start the 45-minute round")?.disabled).toBe(false);
  });

  it("keeps a round that is being scored without the clock, too", async () => {
    await mount();
    await click(button("Score a round you already ran"));
    await click(score(1, 1));
    await reload();
    expect(text(container)).toContain("A round is waiting to be scored");
    expect(text(container)).toContain("1 of 8 steps marked");
    // It has no day of its own, so it is saved under the day it is scored.
    await click(button("Score it"));
    for (let n = 2; n <= 8; n++) await click(score(n, 1));
    await click(button("Save the round"));
    expect(getStudy().designRounds).toEqual([expect.objectContaining({ at: Date.now(), scores: [1, 1, 1, 1, 1, 1, 1, 1] })]);
    expect(getStudy().designRounds[0]).not.toHaveProperty("stepSeconds");
  });

  it("opens on set-up when what was kept cannot be read", async () => {
    localStorage.setItem(ROUND_KEY, "{ not a round");
    await mount();
    expect(text(container.querySelector("h1"))).toBe("Timed design round");
    expect(text(container)).not.toContain("A round is waiting to be scored");
    expect(button("Start the 45-minute round")?.disabled).toBe(false);
  });

  it("does not write over a round that another tab left since the page opened", async () => {
    await mount();
    localStorage.setItem(
      ROUND_KEY,
      JSON.stringify({ version: 1, stage: "score", plan: { label: "Design a feature store", caseId: null, minutes: 60, ranBy: "other" }, run: { step: 0, ends: [3600, null, null, null, null, null, null, null], finishedAt: 3600 }, timeUp: true, endedAt: Date.now(), draft: null }),
    );
    await click(button("Start the 45-minute round"));
    expect(text(container.querySelector("h1"))).toBe("Timed design round");
    expect(container.querySelector("[role='timer']")).toBeNull();
    expect(text(container)).toContain("A round is waiting to be scored");
    expect(text(container)).toContain("Design a feature store");
    expect(text(container)).toContain("Run by another person");
    expect(live()).toBe("A round is waiting to be scored. Score or discard it before you start another.");
    expect(loadRound()?.plan.label).toBe("Design a feature store");
  });
});

describe("slips of the hand", () => {
  it("moves one step for one press of an arrow key, however long the key is held", async () => {
    await mount();
    await click(button("Start the 45-minute round"));
    await press("ArrowRight");
    expect(step()).toBe("Is AI needed, and which kind");
    for (let i = 0; i < 5; i++) {
      await act(async () => {
        document.body.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", repeat: true, bubbles: true, cancelable: true }));
      });
    }
    expect(step()).toBe("Is AI needed, and which kind");

    // Enter held down on "Next step" is one press as well.
    const held = new KeyboardEvent("keydown", { key: "Enter", repeat: true, bubbles: true, cancelable: true });
    await act(async () => {
      button("Next step")!.dispatchEvent(held);
    });
    expect(held.defaultPrevented).toBe(true);
    const first = new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true });
    await act(async () => {
      button("Next step")!.dispatchEvent(first);
    });
    expect(first.defaultPrevented).toBe(false);
  });

  it("keeps a time that was met when the learner steps back to it and forward again", async () => {
    await mount();
    await click(button("Start the 45-minute round"));
    await wait(minutes(6));
    await press("ArrowRight");
    await wait(minutes(3));
    await press("ArrowRight");
    await press("ArrowRight");
    expect(trackerLine(3)).toBe("Done: step 3High-level architectureEnded 9:00, on time");

    // At 20:00, back to step 1 and forward again.
    await wait(minutes(11));
    for (let i = 0; i < 3; i++) await press("ArrowLeft");
    expect(step()).toBe("Clarify");
    expect(trackerLine(1)).toBe("Now: step 1ClarifyEnded 6:00, on time");
    expect(text(container)).not.toContain("Requirements have passed");
    expect(text(container)).not.toContain("the layers are not drawn");
    for (let i = 0; i < 3; i++) await press("ArrowRight");
    expect(step()).toBe("Deep-dive");
    expect(trackerLine(1)).toBe("Done: step 1ClarifyEnded 6:00, on time");
    expect(trackerLine(3)).toBe("Done: step 3High-level architectureEnded 9:00, on time");

    await click(button("End the round"));
    await click(button("End the round", dialog()!));
    expect(text(container)).toContain("Requirements took 6:00, inside 5-8 minutes: 2 suggested.");
    expect(checked(score(1, 2))).toBe(true);
  });

  it("gives step 7 a 2 only with a number", async () => {
    await mount();
    await click(button("Score a round you already ran"));
    const answer = (name: string) => all("[role='radiogroup'][aria-label='Did you give a number?'] [role='radio']").find((radio) => text(radio) === name);

    // A 2 picked before the question is answered is the answer "yes".
    await click(score(7, 2));
    expect(checked(score(7, 2))).toBe(true);
    expect(checked(answer("Yes"))).toBe(true);

    // "No" takes the 2 away and puts it out of reach.
    await click(answer("No"));
    expect(checked(score(7, 1))).toBe(true);
    expect(score(7, 2)?.disabled).toBe(true);
    expect(text(container)).toContain("No number: 2 is out of reach.");
    await click(score(7, 2));
    expect(checked(score(7, 2))).toBe(false);
    expect(checked(score(7, 1))).toBe(true);
    await click(score(7, 0));
    expect(checked(score(7, 0))).toBe(true);
    // Every other step keeps all three scores.
    expect(score(6, 2)?.disabled).toBe(false);

    await click(answer("Yes"));
    expect(score(7, 2)?.disabled).toBe(false);
    expect(checked(score(7, 2))).toBe(true);
  });

  it("puts focus back on the button that asked when a question is answered with no", async () => {
    recordDesignRound({ prompt: "Case 2: Customer support agent with actions", plannedMinutes: 45, usedMinutes: 40, scores: [1, 1, 1, 1, 1, 1, 1, 1], notes: "", ranBy: "self" });
    await mount();
    const remove = labelled("Remove round 1: Case 2: Customer support agent with actions")!;
    remove.focus();
    await click(remove);
    expect(text(document.activeElement)).toBe("Keep it");
    await click(button("Keep it", document.body));
    await wait(10);
    expect(document.activeElement).toBe(remove);

    // Confirming removes the row and its button, so focus goes to the list instead.
    await click(remove);
    await click(button("Remove the round", document.body));
    await wait(10);
    expect(document.activeElement?.getAttribute("aria-label")).toBe("Past rounds");
  });
});

describe("past the target", () => {
  it("counts a fourteenth round as 14 with 13 planned, beside a full ring", async () => {
    for (let n = 1; n <= 14; n++) recordDesignRound({ prompt: `Round ${n}`, plannedMinutes: 45, usedMinutes: 45, scores: [1, 1, 1, 1, 1, 1, 1, 1], notes: "", ranBy: "self" });
    await mount();
    expect(text(container.querySelector(".title-block"))).toContain("Rounds done14 (13 planned)");
    expect(text(container.querySelector(".title-block"))).not.toContain("14 of 13");
    expect(container.querySelector("[role='img'][aria-label='Rounds done before week 12: 13 of 13']")).not.toBeNull();
  });
});
