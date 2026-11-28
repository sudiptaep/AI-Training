/**
 * Test helper for the page tests in this folder: mounts a page in jsdom inside a router, in StrictMode as the
 * app runs it, and gives the few queries and gestures the tests share. Not imported by the app.
 */
import { StrictMode, act, type ReactElement } from "react";
import { createRoot } from "react-dom/client";
import { MemoryRouter } from "react-router-dom";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

export type Mounted = Awaited<ReturnType<typeof mount>>;

export async function mount(page: ReactElement, at = "/") {
  const container = document.createElement("div");
  document.body.append(container);
  const root = createRoot(container);
  await act(async () => {
    root.render(
      <StrictMode>
        <MemoryRouter initialEntries={[at]}>{page}</MemoryRouter>
      </StrictMode>,
    );
  });

  const all = <T extends HTMLElement = HTMLElement>(selector: string) => Array.from(container.querySelectorAll<T>(selector));
  const button = (name: string) => all<HTMLButtonElement>("button").find((candidate) => text(candidate) === name);
  return {
    container,
    all,
    button,
    /** The first button whose name starts with these words. */
    buttonStarting: (name: string) => all<HTMLButtonElement>("button").find((candidate) => text(candidate).startsWith(name)),
    link: (name: string) => all<HTMLAnchorElement>("a").find((candidate) => text(candidate) === name),
    heading: (level: 1 | 2 | 3) => text(container.querySelector(`h${level}`)),
    async unmount() {
      await act(async () => root.unmount());
      container.remove();
    },
  };
}

export const text = (node: Element | null | undefined) => (node?.textContent ?? "").replace(/\s+/g, " ").trim();

export async function click(element: Element | null | undefined) {
  if (!element) throw new Error("Nothing to click");
  await act(async () => (element as HTMLElement).click());
}

/** Presses a key on whatever has focus, as the browser would. */
export async function press(key: string, target: EventTarget = document.activeElement ?? document.body) {
  await act(async () => {
    target.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));
  });
}

/** Types into a text field the way React hears it. */
export async function type(input: HTMLInputElement | undefined, value: string) {
  if (!input) throw new Error("Nothing to type into");
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

/** Answers the question on screen through the buttons: show the pointer, tick every point or none, save. */
export async function answer(page: Mounted, passed: boolean) {
  await click(page.buttonStarting("Show the "));
  if (passed) {
    const tickAll = page.button("Tick every point");
    if (tickAll) await click(tickAll);
    else await click(page.container.querySelector("fieldset input[type='checkbox']"));
  }
  await click(page.buttonStarting("Save and "));
}
