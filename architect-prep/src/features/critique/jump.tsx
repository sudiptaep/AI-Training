import { useEffect, type AnchorHTMLAttributes } from "react";
import { useLocation } from "react-router-dom";

/**
 * Scrolls to the element with this id and moves focus to it, so keyboard and screen-reader users
 * land in the same place a sighted user sees. The target needs tabIndex={-1}.
 */
export function focusTarget(id: string): boolean {
  const target = document.getElementById(id);
  if (!target) return false;
  target.scrollIntoView({ block: "start" });
  target.focus({ preventScroll: true });
  return true;
}

function fragmentId(hash: string): string {
  if (hash.length < 2) return "";
  try {
    return decodeURIComponent(hash.slice(1));
  } catch {
    return hash.slice(1);
  }
}

/**
 * Follows the #fragment of the address: on arrival (for example from a phase on the 12-week plan)
 * and whenever it changes afterwards, including with the browser's back button.
 */
export function useHashTarget() {
  const { hash, key } = useLocation();
  useEffect(() => {
    const id = fragmentId(hash);
    if (!id) return;
    // One frame later, so this runs after the app shell has reset scroll and focus for the new page.
    const frame = requestAnimationFrame(() => focusTarget(id));
    return () => cancelAnimationFrame(frame);
  }, [hash, key]);
}

/** A link to something on this page that also moves focus there. */
export function JumpLink({ to, children, ...rest }: { to: string } & Omit<AnchorHTMLAttributes<HTMLAnchorElement>, "href" | "onClick">) {
  return (
    <a
      href={`#${to}`}
      onClick={(event) => {
        // A click with a modifier key opens the link in another tab or window: this page stays where it is.
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        focusTarget(to);
      }}
      {...rest}
    >
      {children}
    </a>
  );
}
