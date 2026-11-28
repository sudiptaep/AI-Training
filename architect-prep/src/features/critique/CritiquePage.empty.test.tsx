// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { useScreenContext } from "../../lib/chat.ts";
import { CritiquePage } from "./CritiquePage.tsx";
import { all, mount, text } from "./testing.tsx";

// The page before content/plan-critique.json exists.
vi.mock("../../lib/content.ts", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../lib/content.ts")>();
  return { ...actual, critique: null };
});
vi.mock("../../lib/chat.ts", () => ({ useTutorName: () => "Claude", askClaude: vi.fn(), useScreenContext: vi.fn() }));

let page: Awaited<ReturnType<typeof mount>>;
afterEach(() => page?.unmount());

describe("CritiquePage without a critique", () => {
  it("says the critique has not been generated and offers the plan instead", async () => {
    page = await mount(<CritiquePage />, "/critique");
    expect(text(page.container.querySelector("h1"))).toBe("Plan critique");
    expect(text(page.container.querySelector(".empty h2"))).toBe("The plan critique has not been generated yet");
    expect(text(page.container.querySelector(".empty"))).toContain("content/plan-critique.json");
    expect(all(page.container, ".empty a").map((link) => link.getAttribute("href"))).toEqual(["/"]);
    expect(all(page.container, "table")).toHaveLength(0);
  });

  it("does not tell the tutor a critique is on screen", async () => {
    page = await mount(<CritiquePage />, "/critique");
    expect(useScreenContext).toHaveBeenCalledWith(null, "Plan critique");
  });
});
