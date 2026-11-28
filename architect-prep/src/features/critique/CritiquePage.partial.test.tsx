// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { CritiquePage } from "./CritiquePage.tsx";
import { all, mount, text } from "./testing.tsx";

// The page while content/plan-critique.json is half-written: a list missing, entries missing their fields,
// and things in the lists that are not entries at all.
vi.mock("../../lib/content.ts", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../lib/content.ts")>();
  const halfWritten = {
    verdict: "Started.",
    scorecard: [{ dimension: "Coverage" }, { dimension: "Practice", score: 2 }],
    strengths: [{ id: "S1" }, null, "S2"],
    gaps: [{ title: "A gap with no id" }, { id: "G1", title: "No spaced review", phase: "one" }],
    improvements: [{ id: "A1", addresses: "G1" }],
    revisedPlan: [{ weeks: "Weeks 1-2" }],
  };
  return { ...actual, critique: halfWritten };
});
vi.mock("../../lib/chat.ts", () => ({ useTutorName: () => "Claude", askClaude: vi.fn(), useScreenContext: vi.fn() }));

let page: Awaited<ReturnType<typeof mount>>;
afterEach(() => page?.unmount());

const section = (id: string) => page.container.querySelector<HTMLElement>(`section[aria-labelledby='${id}']`)!;

describe("CritiquePage with a half-written critique", () => {
  it("shows what exists and leaves out what cannot be shown", async () => {
    page = await mount(<CritiquePage />, "/critique");
    expect(text(page.container.querySelector("h1"))).toBe("Plan critique");
    expect(text(page.container.querySelector("header"))).toContain("Started.");
    expect(all(page.container, "h2")).toHaveLength(7);

    // Counts are of the entries that can be shown.
    expect(all(page.container, "ul[aria-label='What the review found'] a").map(text)).toEqual(["1 strength", "1 gap", "1 improvement"]);
    // One score is too few to enclose a shape, so there is the list and no radar.
    expect(all(section("scorecard"), "li")).toHaveLength(1);
    expect(section("scorecard").querySelector("[role='img']")).toBeNull();

    // A finding with only an id is still a card, with nothing to open; with no usable phase it sits on the whole plan.
    expect(text(page.container.querySelector("#S1 h3"))).toBe("S1");
    expect(page.container.querySelector("#S1 button")).toBeNull();
    expect(all(page.container, "#whole-plan a").map((link) => link.getAttribute("href"))).toEqual(["#S1", "#G1", "#A1"]);

    // An improvement with nothing but an id still shows where it lives in the app; it closes no gap, and none claims it.
    expect(page.container.querySelector("#A1 a")?.getAttribute("href")).toBe("/practice/design-round");
    expect(text(page.container.querySelector("#A1"))).not.toContain("Closes");
    expect(text(page.container.querySelector("#G1"))).not.toContain("Closed by");

    // The one revised row is on the calendar and in the list, whatever else it lacks.
    expect(all(section("plan"), "ol[aria-label='Revised plan, week by week'] > li").map((block) => block.style.gridColumn)).toEqual(["1 / span 2"]);
    expect(all(section("revised-plan"), "ol > li").map(text)).toEqual(["Weeks 1-2"]);
    expect(all(page.container, "table")).toHaveLength(1);
  });

  it("says so in place of a part that is missing, and nowhere else", async () => {
    page = await mount(<CritiquePage />, "/critique");
    const missing = all(page.container, "section").filter((part) => text(part).includes("has not been written yet"));
    expect(missing.map((part) => part.getAttribute("aria-labelledby"))).toEqual(["compressed-plans"]);
    expect(text(missing[0])).toContain("content/plan-critique.json");
  });
});
