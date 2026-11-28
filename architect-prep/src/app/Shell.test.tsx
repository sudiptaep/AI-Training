// @vitest-environment jsdom
/**
 * The app frame: the contents drawer of narrow screens (where focus goes when it opens and closes, and what is
 * out of reach behind it) and the headings of pages that have no sheet.
 * jsdom applies no stylesheet, so the Contents button is always "visible" here, as it is on a narrow screen.
 */
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "../App.tsx";
import { closeChat, openChat } from "../lib/chat.ts";
import { resetUiPrefs } from "../lib/uiPrefs.ts";
import { Shell } from "./Shell.tsx";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLDivElement;
let root: Root;

function Broken(): never {
  throw new Error("This page fails to render");
}

async function open(path: string) {
  await act(async () => {
    root.render(
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route element={<Shell />}>
            <Route path="broken" element={<Broken />} />
            <Route path="*" element={<p>A page</p>} />
          </Route>
        </Routes>
      </MemoryRouter>,
    );
  });
}

const shell = () => host.querySelector<HTMLElement>(".shell")!;
const main = () => host.querySelector<HTMLElement>("#main")!;
const contents = () => host.querySelector<HTMLButtonElement>(".topbar__menu")!;
const scrim = () => host.querySelector<HTMLButtonElement>(".shell__scrim")!;
const railLink = (name: string) => Array.from(host.querySelectorAll<HTMLAnchorElement>(".rail a")).find((a) => a.textContent?.trim() === name)!;
const drawerOpen = () => shell().dataset.nav === "open";
const pin = () => host.querySelector<HTMLButtonElement>(".rail__pin")!;
const click = (element: HTMLElement) => act(async () => element.click());
const press = (key: string) =>
  act(async () => {
    (document.activeElement ?? document.body).dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));
  });

/** Opens the drawer the way a keyboard user does, with focus on the Contents button. */
async function openDrawer() {
  contents().focus();
  await click(contents());
}

beforeEach(() => {
  vi.stubGlobal(
    "fetch",
    vi.fn(() => Promise.reject(new Error("No server in this test"))),
  );
  window.scrollTo = vi.fn();
  localStorage.clear();
  resetUiPrefs();
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});

afterEach(async () => {
  await act(async () => closeChat());
  await act(async () => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("the contents drawer", () => {
  it("moves focus to the link for the current page when it opens", async () => {
    await open("/quiz");
    await openDrawer();

    expect(drawerOpen()).toBe(true);
    expect(contents().getAttribute("aria-expanded")).toBe("true");
    expect(document.activeElement).toBe(railLink("Practice quiz"));
  });

  it("picks the plan's own link on the home page, not the brand link above it", async () => {
    await open("/");
    await openDrawer();
    expect(document.activeElement).toBe(railLink("My plan"));
  });

  it("starts at the first link when no link is for the current page", async () => {
    await open("/no-such-page");
    await openDrawer();
    expect(document.activeElement).toBe(host.querySelector(".rail a"));
  });

  it("puts the page and Ask Claude out of reach while it is open", async () => {
    await open("/quiz");
    await act(async () => openChat());
    expect(host.querySelector(".shell__main")!.hasAttribute("inert")).toBe(false);

    await openDrawer();
    expect(host.querySelector(".shell__main")!.hasAttribute("inert")).toBe(true);
    expect(host.querySelector("#ask-claude")!.hasAttribute("inert")).toBe(true);

    await press("Escape");
    expect(host.querySelector(".shell__main")!.hasAttribute("inert")).toBe(false);
    expect(host.querySelector("#ask-claude")!.hasAttribute("inert")).toBe(false);
  });

  it("returns focus to the Contents button when Escape closes it", async () => {
    await open("/quiz");
    await openDrawer();
    await press("Escape");

    expect(drawerOpen()).toBe(false);
    expect(document.activeElement).toBe(contents());
  });

  it("returns focus to the Contents button when the scrim closes it", async () => {
    await open("/quiz");
    await openDrawer();
    await click(scrim());

    expect(drawerOpen()).toBe(false);
    expect(document.activeElement).toBe(contents());
  });

  it("moves focus to the page when a link in it is followed", async () => {
    await open("/quiz");
    await openDrawer();
    await click(railLink("My plan"));

    expect(drawerOpen()).toBe(false);
    expect(document.title).toBe("My plan | Architect Prep");
    expect(document.activeElement).toBe(main());
  });

  it("moves focus to the page when the link for the current page is followed", async () => {
    await open("/quiz");
    await openDrawer();
    await click(railLink("Practice quiz"));

    expect(drawerOpen()).toBe(false);
    expect(document.activeElement).toBe(main());
  });

  it("closes on Escape without closing Ask Claude underneath; a second Escape closes that", async () => {
    await open("/quiz");
    await act(async () => openChat());
    await openDrawer();

    await press("Escape");
    expect(drawerOpen()).toBe(false);
    expect(host.querySelector("#ask-claude")).not.toBeNull();

    await press("Escape");
    expect(host.querySelector("#ask-claude")).toBeNull();
  });

  it("closes when the window grows wide enough to show the rail beside the page", async () => {
    await open("/quiz");
    await openDrawer();
    // What the stylesheet does to the Contents button once the rail has its own column.
    contents().style.display = "none";
    await act(async () => {
      window.dispatchEvent(new Event("resize"));
    });

    expect(drawerOpen()).toBe(false);
    expect(host.querySelector(".shell__main")!.hasAttribute("inert")).toBe(false);
  });
});

describe("the contents panel", () => {
  it("starts collapsed, behind the Contents button", async () => {
    await open("/quiz");
    expect(shell().dataset.rail).toBe("collapsed");
    expect(pin().getAttribute("aria-pressed")).toBe("false");
    expect(pin().getAttribute("aria-label")).toBe("Keep the contents panel open");
  });

  it("stays open as a column once pinned, and the page behind it can be used again", async () => {
    await open("/quiz");
    await openDrawer();
    pin().focus();
    await click(pin());

    expect(shell().dataset.rail).toBe("pinned");
    expect(drawerOpen()).toBe(false);
    expect(host.querySelector(".shell__main")!.hasAttribute("inert")).toBe(false);
    // Focus stays on the button that pinned it: the panel is still on screen.
    expect(document.activeElement).toBe(pin());
    expect(pin().getAttribute("aria-label")).toBe("Collapse the contents panel");
    expect(JSON.parse(localStorage.getItem("architect-prep:ui:v1")!)).toEqual({ railPinned: true });
  });

  it("collapses again, and hands focus to the Contents button", async () => {
    await open("/quiz");
    await click(pin());
    expect(shell().dataset.rail).toBe("pinned");

    pin().focus();
    await click(pin());
    expect(shell().dataset.rail).toBe("collapsed");
    expect(document.activeElement).toBe(contents());
    expect(JSON.parse(localStorage.getItem("architect-prep:ui:v1")!)).toEqual({ railPinned: false });
  });

  it("remembers the choice on the next visit", async () => {
    await open("/quiz");
    await click(pin());
    await act(async () => root.unmount());
    root = createRoot(host);
    await open("/quiz");
    expect(shell().dataset.rail).toBe("pinned");
  });
});

describe("a page with no sheet", () => {
  const headings = (level: string) => Array.from(main().querySelectorAll(level)).map((heading) => heading.textContent);

  it("has an h1 when the address does not exist", async () => {
    await act(async () => {
      root.render(
        <MemoryRouter initialEntries={["/no-such-page"]}>
          <App />
        </MemoryRouter>,
      );
    });
    expect(headings("h1")).toEqual(["This page does not exist"]);
  });

  it("has an h1 when the page fails to render", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    await open("/broken");
    expect(headings("h1")).toEqual(["This page could not be shown"]);
  });
});
