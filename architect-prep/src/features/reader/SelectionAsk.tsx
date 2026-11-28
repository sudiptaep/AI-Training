import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useTutorName } from "../../lib/chat.ts";
import { buttonLook, cx } from "../../ui/index.ts";
import { isAskable, placeBeside, tidySelection, type Box } from "./selection.ts";

/** Put this attribute on an element to let the learner ask about text selected inside it. */
export const ASK_SCOPE = "data-reader-ask";
const SCOPE_SELECTOR = `[${ASK_SCOPE}]`;
const CONTROLS = "button, a, input, label, summary";

/** Keyboard selection grows a character at a time: wait for a pause before showing the button. */
const KEYBOARD_SETTLE_MS = 250;
const POINTER_SETTLE_MS = 20;

type Shown = { text: string; first: Box; last: Box };

const toBox = (rect: DOMRect): Box => ({ top: rect.top, left: rect.left, right: rect.right, bottom: rect.bottom });

/** The current selection, if it is one the learner can ask about: inside one scope and of a sensible length. */
function readSelection(): { text: string; range: Range } | null {
  const selection = document.getSelection();
  if (!selection || selection.isCollapsed || selection.rangeCount === 0) return null;
  const range = selection.getRangeAt(0);
  const node = range.commonAncestorContainer;
  const element = node instanceof Element ? node : node.parentElement;
  if (!element?.closest(SCOPE_SELECTOR)) return null;
  const text = tidySelection(selection.toString());
  return isAskable(text) ? { text, range } : null;
}

/**
 * How far down the window the app's top bar reaches. It is measured from the bar itself (the shell names it
 * "topbar"): the old --topbar-height token it used to be read from goes away with the old stylesheets.
 */
function topBarHeight(): number {
  const bar = document.querySelector(".topbar");
  return bar ? Math.max(0, bar.getBoundingClientRect().bottom) : 0;
}

/**
 * Shows a small "Ask Claude about this" button next to text selected inside an ASK_SCOPE element.
 *
 * It appears once the selection settles, and goes away when the selection clears, the page scrolls
 * or Escape is pressed. After selecting with the keyboard, Tab moves straight to the button; if the button
 * goes away while it has focus, focus returns to the page region around the content.
 * Render it right after the content it serves: that is where it sits in the Tab order, so Tab carries on
 * from the button to whatever follows the content. Its parent element is watched for changes of size,
 * so the button follows the selected text when the content reflows.
 */
export function SelectionAsk({ onAsk }: { onAsk: (text: string) => void }) {
  const [shown, setShown] = useState<Shown | null>(null);
  const tutor = useTutorName();
  const button = useRef<HTMLButtonElement>(null);
  const layer = useRef<HTMLDivElement>(null);
  /** What the effect's listeners see: the same value as `shown`, without re-subscribing on every change. */
  const current = useRef<Shown | null>(null);
  /** A selection the learner has already acted on or scrolled away from; it does not bring the button back. */
  const dismissed = useRef<string | null>(null);
  const settle = useRef(0);

  const show = (next: Shown | null) => {
    current.current = next;
    setShown(next);
  };
  const dismiss = () => {
    dismissed.current = current.current?.text ?? dismissed.current;
    // Removing the button while it has focus would drop keyboard focus to the top of the document.
    // It goes back to the page region around the content, which is where Tab took it from.
    const element = button.current;
    if (element && document.activeElement === element) element.closest<HTMLElement>("[tabindex]")?.focus({ preventScroll: true });
    show(null);
  };
  const evaluate = () => {
    // While the button itself has focus, leave it alone: it is checked again when focus leaves.
    if (button.current && document.activeElement === button.current) return;
    const found = readSelection();
    if (!found) {
      if (document.getSelection()?.isCollapsed ?? true) dismissed.current = null;
      show(null);
      return;
    }
    if (found.text === dismissed.current) {
      show(null);
      return;
    }
    dismissed.current = null;
    const rects = Array.from(found.range.getClientRects()).filter((rect) => rect.width > 0 && rect.height > 0);
    const first = rects[0] ?? found.range.getBoundingClientRect();
    const last = rects[rects.length - 1] ?? first;
    show({ text: found.text, first: toBox(first), last: toBox(last) });
  };
  const schedule = (delay: number) => {
    window.clearTimeout(settle.current);
    settle.current = window.setTimeout(evaluate, delay);
  };

  // The listeners below call the latest versions of these through a ref, so they subscribe once.
  const actions = useRef({ dismiss, schedule });
  actions.current = { dismiss, schedule };

  useEffect(() => {
    let pointerDown = false;

    const onSelectionChange = () => {
      // During a drag the selection changes constantly; it is read once, when the pointer lifts.
      if (!pointerDown) actions.current.schedule(KEYBOARD_SETTLE_MS);
    };
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target;
      if (target instanceof Node && button.current?.contains(target)) return;
      pointerDown = true;
      window.clearTimeout(settle.current);
      // A press on the text starts a new selection, so the old button goes at once.
      // A press on a control or outside the content is settled when the pointer lifts.
      if (target instanceof Element && target.closest(SCOPE_SELECTOR) && !target.closest(CONTROLS)) {
        // Whatever is selected next is a fresh selection, even if it is the same words somewhere else.
        dismissed.current = null;
        current.current = null;
        setShown(null);
      }
    };
    const onPointerUp = () => {
      if (!pointerDown) return;
      pointerDown = false;
      actions.current.schedule(POINTER_SETTLE_MS);
    };
    const onScroll = (event: Event) => {
      if (!current.current) return;
      // Only scrolling that moves the selected text counts: the page, or a scrolling box around or inside the content.
      const target = event.target;
      const movesText = !(target instanceof Element) || target.closest(SCOPE_SELECTOR) !== null || target.querySelector(SCOPE_SELECTOR) !== null;
      if (movesText) actions.current.dismiss();
    };
    const onResize = () => {
      if (current.current) actions.current.dismiss();
    };
    const onKeyDown = (event: KeyboardEvent) => {
      const element = button.current;
      if (!current.current || !element || event.defaultPrevented) return;
      const active = document.activeElement;
      const nowhere = !active || active === document.body;

      if (event.key === "Escape") {
        // Not while the learner is working somewhere else, such as the Ask Claude panel: Escape is theirs there.
        const page = element.closest("main") ?? document.body;
        if (!nowhere && !page.contains(active)) return;
        event.preventDefault();
        actions.current.dismiss();
        return;
      }

      // Tab goes straight to the button when focus rests on the page itself (the body, or a container around
      // the content), which is where it is after selecting text with the keyboard. From a control, Tab keeps
      // its usual order, and still reaches the button after the last control in the section.
      const plainTab = event.key === "Tab" && !event.shiftKey && !event.altKey && !event.ctrlKey && !event.metaKey;
      if (plainTab && active !== element && (nowhere || active.contains(element))) {
        event.preventDefault();
        element.focus();
      }
    };

    document.addEventListener("selectionchange", onSelectionChange);
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("pointerup", onPointerUp);
    document.addEventListener("pointercancel", onPointerUp);
    document.addEventListener("scroll", onScroll, { capture: true, passive: true });
    document.addEventListener("keydown", onKeyDown);
    window.addEventListener("resize", onResize);

    // The content can move under the button with no scroll and no new selection: an answer pointer opens above
    // the selected text, a diagram finishes drawing, the Ask Claude dock opens. Then the selection is read again.
    const content = layer.current?.parentElement;
    const reflow =
      content && typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(() => {
            if (current.current) actions.current.schedule(0);
          })
        : null;
    if (content) reflow?.observe(content);

    return () => {
      reflow?.disconnect();
      window.clearTimeout(settle.current);
      document.removeEventListener("selectionchange", onSelectionChange);
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("pointerup", onPointerUp);
      document.removeEventListener("pointercancel", onPointerUp);
      document.removeEventListener("scroll", onScroll, { capture: true });
      document.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("resize", onResize);
    };
  }, []);

  // Position the button before the browser paints it, now that its size is known.
  useLayoutEffect(() => {
    const element = button.current;
    if (!shown || !element) return;
    const { top, left } = placeBeside(
      shown.first,
      shown.last,
      { width: element.offsetWidth, height: element.offsetHeight },
      { width: document.documentElement.clientWidth, height: window.innerHeight },
      { minTop: topBarHeight() },
    );
    // Fixed positions count from the viewport, unless an ancestor is a container (the handbook sheet is one):
    // then they count from that ancestor. Park the button at 0,0 to see where that is, and place it from there.
    element.style.top = "0px";
    element.style.left = "0px";
    const origin = element.getBoundingClientRect();
    element.style.top = `${Math.round(top - origin.top)}px`;
    element.style.left = `${Math.round(left - origin.left)}px`;
  }, [shown]);

  return (
    // Holds the floating button and its spoken notice. Takes no room in the page.
    <div ref={layer} className="h-0">
      <span className="visually-hidden" role="status">
        {shown ? `Ask ${tutor} about this selection: press Tab to reach the button.` : ""}
      </span>
      {shown ? (
        <button
          ref={button}
          type="button"
          // Fixed at 0,0 until the effect above sets top and left. Above the top bar, below the contents drawer and
          // the Ask panel. The paper-coloured ring keeps it legible over the text it covers.
          className={cx("fixed top-0 left-0 z-25 inline-flex shadow-lift ring-2 ring-paper print:hidden", buttonLook("primary", "sm"))}
          // Pressing the button must not clear the selection it is about.
          onPointerDown={(event) => event.preventDefault()}
          onMouseDown={(event) => event.preventDefault()}
          onBlur={() => schedule(0)}
          onClick={() => {
            const text = shown.text;
            dismiss();
            onAsk(text);
          }}
        >
          Ask {tutor} about this
        </button>
      ) : null}
    </div>
  );
}
