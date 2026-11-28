// @vitest-environment jsdom
/** The quiz page when content/quiz has no questions: it must explain, not crash. */
import { StrictMode, act } from "react";
import { createRoot } from "react-dom/client";
import { MemoryRouter } from "react-router-dom";
import { expect, it, vi } from "vitest";

vi.mock("../../lib/chat.ts", () => ({ useTutorName: () => "Claude",
  askClaude: vi.fn(),
  clearPinned: vi.fn(),
  useChat: () => ({ pinned: null }),
  useScreenContext: vi.fn(),
}));
vi.mock("../../lib/content.ts", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../lib/content.ts")>()),
  questions: [],
  getQuestion: () => undefined,
  questionsFor: () => [],
}));

import { QuizPage } from "./QuizPage.tsx";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

it.each(["/quiz", "/quiz?sections=module-04", "/quiz?mode=missed"])("says the bank is empty and what to do at %s", async (at) => {
  const container = document.createElement("div");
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

  const text = (container.textContent ?? "").replace(/\s+/g, " ");
  expect(container.querySelector("h1")?.textContent).toBe("Practice quiz");
  expect(text).toContain("The question bank is empty");
  expect(text).toContain("content/quiz");
  expect(container.querySelector("form")).toBeNull();
  expect(container.querySelector("a[href='/']")?.textContent).toBe("Go to the 12-week plan");

  await act(async () => root.unmount());
  container.remove();
});
