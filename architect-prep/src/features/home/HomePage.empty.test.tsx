// @vitest-environment jsdom
import { act } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { resetProgress } from "../../lib/progress.ts";
import { resetStudy, setStartDate } from "../../lib/study.ts";
import { all, mount, text } from "../critique/testing.tsx";
import { HomePage } from "./HomePage.tsx";
import { isoDay } from "./weekModel.ts";

// The plan page before content/plan-critique.json exists: there is no revised plan to run on, so the handbook's
// own plan is shown, and the rest of the page still works.
vi.mock("../../lib/content.ts", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../lib/content.ts")>();
  return { ...actual, critique: null };
});

let page: Awaited<ReturnType<typeof mount>>;
afterEach(async () => {
  await page?.unmount();
  await act(async () => {
    resetProgress();
    resetStudy();
  });
});

describe("HomePage without a critique", () => {
  it("shows the handbook's six phases in place of the week strip", async () => {
    page = await mount(<HomePage />);
    expect(text(page.container.querySelector("h1"))).toBe("12 weeks from the day you choose");
    expect(all(page.container, "[role='tab']")).toHaveLength(0);
    expect(all(page.container, "ol[role='list'] > li")).toHaveLength(6);
    expect(text(all(page.container, "h2").at(-1))).toBe("The handbook's 12-week plan");
  });

  it("offers no critique and no rules that come from it, and still counts the weeks", async () => {
    await act(async () => setStartDate(isoDay(Date.now() - 8 * 24 * 60 * 60 * 1000)));
    page = await mount(<HomePage />);
    expect(text(page.container.querySelector("h1"))).toBe("Week 2 of 12");
    expect(all(page.container.querySelector("header")!, "a").map((link) => link.getAttribute("href"))).toEqual(["/handbook/module-01", "/quiz"]);
    expect(page.container.querySelector("#lost-week")).toBeNull();
    // The practice tools of the week do not depend on the critique file.
    expect(all(page.container, "a[href^='/practice/']").length).toBeGreaterThan(3);
  });
});
