/**
 * Test helper for the page tests in this folder: mounts a page in jsdom inside a router and StrictMode, as the
 * app runs it, and gives the few gestures the tests need. Not imported by the app.
 */
import { StrictMode, act, type ReactElement } from "react";
import { createRoot } from "react-dom/client";
import { MemoryRouter } from "react-router-dom";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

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
  return {
    container,
    async unmount() {
      await act(async () => root.unmount());
      container.remove();
    },
  };
}

export const text = (node: Element | null | undefined) => (node?.textContent ?? "").replace(/\s+/g, " ").trim();
export const all = <T extends HTMLElement = HTMLElement>(root: ParentNode, selector: string) => Array.from(root.querySelectorAll<T>(selector));

/** The button whose words start with `name`. */
export const button = (root: ParentNode, name: string) => all<HTMLButtonElement>(root, "button").find((candidate) => text(candidate).startsWith(name));

/** The form field whose label reads `label`. A label may open with a letter badge (S, T, A, R, #), so the end is what is matched. */
export function field<T extends HTMLElement = HTMLInputElement>(root: ParentNode, label: string): T {
  const found = all<HTMLLabelElement>(root, "label").find((candidate) => text(candidate).endsWith(label));
  const control = found?.htmlFor ? document.getElementById(found.htmlFor) : found?.querySelector("input, textarea");
  if (!control) throw new Error(`No field labelled "${label}"`);
  return control as T;
}

export async function click(element: HTMLElement | null | undefined) {
  if (!element) throw new Error("Nothing to click");
  await act(async () => element.click());
}

/** Types into a controlled field the way React hears it: the native value, then an input event. */
export async function type(element: HTMLInputElement | HTMLTextAreaElement, value: string) {
  const prototype = element instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  const setValue = Object.getOwnPropertyDescriptor(prototype, "value")!.set!;
  await act(async () => {
    setValue.call(element, value);
    element.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

/** What the page last announced to a screen reader. */
export const announced = (root: ParentNode) => text(root.querySelector("p.visually-hidden[role='status']"));
