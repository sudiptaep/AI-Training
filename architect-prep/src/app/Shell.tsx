import { Component, useEffect, useRef, useState, type ErrorInfo, type ReactNode, type Ref } from "react";
import { CircleHelp, DraftingCompass, LayoutGrid, PanelLeft, PanelLeftClose, Pin } from "lucide-react";
import { NavLink, Outlet, useLocation, useNavigationType } from "react-router-dom";
import { ChatPanel } from "../features/chat/ChatPanel.tsx";
import { answersFromHandbook, checkHealth, toggleChat, useChat } from "../lib/chat.ts";
import { critique, diagrams, factCheck, getDiagram, getSection, moduleExample, needsCare, questions, sectionLabel, sections, sheetNumber } from "../lib/content.ts";
import { TOOLS } from "../lib/practice.ts";
import { overallMastery, sectionMastery, useProgress } from "../lib/progress.ts";
import { setRailPinned, useRailPinned } from "../lib/uiPrefs.ts";
import { Button, EmptyState, Meter, buttonLook, cx } from "../ui/index.ts";

/** Keeps the rail, the top bar and Ask Claude usable when a page fails to render. */
class PageBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("A page failed to render.", error, info.componentStack);
  }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <EmptyState
        level={1}
        title="This page could not be shown"
        action={
          <Button variant="primary" onClick={() => window.location.reload()}>
            Reload the page
          </Button>
        }
      >
        Something went wrong while drawing it. Your progress is safe. Reload the page, or pick another one from the contents.
      </EmptyState>
    );
  }
}

/** Where the learner is, for the top bar and the document title. */
function useCrumb(): string {
  const { pathname } = useLocation();
  if (pathname === "/") return "My plan";
  if (pathname.startsWith("/critique")) return "Plan critique";
  if (pathname.startsWith("/quiz")) return "Practice quiz";
  if (pathname.startsWith("/fact-check")) return "Handbook fact check";
  if (pathname.startsWith("/practice")) return TOOLS.find((tool) => pathname.startsWith(tool.path))?.title ?? "Practice";
  if (pathname.startsWith("/diagrams/")) {
    const diagram = getDiagram(pathname.split("/")[2]);
    if (diagram) return `Diagram: ${diagram.title}`;
  }
  if (pathname.startsWith("/diagrams")) return "Diagrams";
  if (pathname.startsWith("/module-example")) return "Complete module example";
  if (pathname.startsWith("/handbook/")) {
    const section = getSection(pathname.split("/")[2]);
    if (section) return `Handbook, sheet ${sheetNumber(section.id)}: ${sectionLabel(section)}`;
  }
  return "Architect Prep";
}

/*
 * The app frame, in Tailwind classes. The names "shell", "rail", "topbar" and their parts carry no styles: they are
 * plain names that tests and the Ask panel look for.
 *
 * The contents panel (the rail) is one of two things:
 * - a column beside the page, when the learner has pinned it and the window has room;
 * - a drawer that slides over the page from the "Contents" button, in every other case: while it is collapsed
 *   (which is how the app starts), below 60rem, and below 82rem while the Ask panel is open, because three columns
 *   need 82rem and the text being asked about should stay in view.
 * A drawer rule is therefore written once for each of those three cases.
 */
// The frame's columns. Collapsed is the plain case; a pinned rail adds its column where the window has room.
const FRAME = cx(
  "grid-cols-[minmax(0,1fr)] data-[chat=open]:grid-cols-[minmax(0,1fr)_26rem]",
  "data-[rail=pinned]:grid-cols-[17rem_minmax(0,1fr)] data-[rail=pinned]:data-[chat=open]:grid-cols-[17rem_minmax(0,1fr)_26rem]",
  "max-[82rem]:data-[rail=pinned]:data-[chat=open]:grid-cols-[minmax(0,1fr)_26rem]",
  "max-[60rem]:data-[chat=open]:grid-cols-[minmax(0,1fr)] max-[60rem]:data-[rail=pinned]:grid-cols-[minmax(0,1fr)] max-[60rem]:data-[rail=pinned]:data-[chat=open]:grid-cols-[minmax(0,1fr)]",
);
// The rail as a drawer: taken out of the page and fixed to its left edge. Written out whole for each case, so that
// Tailwind finds every class.
const RAIL_AS_DRAWER = cx(
  "group-data-[rail=collapsed]/shell:fixed group-data-[rail=collapsed]/shell:inset-y-0 group-data-[rail=collapsed]/shell:left-0 group-data-[rail=collapsed]/shell:z-40 group-data-[rail=collapsed]/shell:w-[min(20rem,86vw)] group-data-[rail=collapsed]/shell:transition-transform group-data-[rail=collapsed]/shell:duration-200",
  "max-[60rem]:fixed max-[60rem]:inset-y-0 max-[60rem]:left-0 max-[60rem]:z-40 max-[60rem]:w-[min(20rem,86vw)] max-[60rem]:transition-transform max-[60rem]:duration-200",
  "max-[82rem]:group-data-[chat=open]/shell:fixed max-[82rem]:group-data-[chat=open]/shell:inset-y-0 max-[82rem]:group-data-[chat=open]/shell:left-0 max-[82rem]:group-data-[chat=open]/shell:z-40 max-[82rem]:group-data-[chat=open]/shell:w-[min(20rem,86vw)] max-[82rem]:group-data-[chat=open]/shell:transition-transform max-[82rem]:group-data-[chat=open]/shell:duration-200",
  // A drawer that is not open is slid away and out of reach. Only then: an open one has neither class.
  "group-data-[rail=collapsed]/shell:group-data-[nav=closed]/shell:-translate-x-full group-data-[rail=collapsed]/shell:group-data-[nav=closed]/shell:invisible",
  "max-[60rem]:group-data-[nav=closed]/shell:-translate-x-full max-[60rem]:group-data-[nav=closed]/shell:invisible",
  "max-[82rem]:group-data-[chat=open]/shell:group-data-[nav=closed]/shell:-translate-x-full max-[82rem]:group-data-[chat=open]/shell:group-data-[nav=closed]/shell:invisible",
  // Open: over the scrim.
  "group-data-[nav=open]/shell:shadow-overlay",
);
// What shows only while the rail is a drawer (the Contents button, the brand in the top bar).
const WHILE_DRAWER = "hidden group-data-[rail=collapsed]/shell:inline-flex max-[60rem]:inline-flex max-[82rem]:group-data-[chat=open]/shell:inline-flex";
// What shows only where pinning changes something: not where the window is too narrow for a rail column.
const WHERE_PINNABLE = "inline-flex max-[60rem]:hidden max-[82rem]:group-data-[chat=open]/shell:hidden";
const ICON_BUTTON = "size-8 flex-none items-center justify-center rounded-lg text-ink-2 transition-colors hover:bg-brand-tint hover:text-brand-ink";

const LINK =
  "rail__link grid gap-2 rounded-lg px-2 py-1.5 text-sm leading-snug text-ink-2 no-underline transition-colors hover:bg-mist hover:text-ink aria-[current=page]:bg-brand-tint aria-[current=page]:font-semibold aria-[current=page]:text-brand-ink";
const LINK_PLAIN = cx(LINK, "rail__link--plain grid-cols-[minmax(0,1fr)]");
const LINK_ICON = cx(LINK, "rail__link--icon grid-cols-[1.1rem_minmax(0,1fr)] items-center [&_svg]:text-ink-3 aria-[current=page]:[&_svg]:text-brand");
const LINK_NUMBERED = cx(LINK, "grid-cols-[1.5rem_minmax(0,1fr)_auto] items-baseline");

function RailGroup({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="rail__group grid gap-1">
      <h2 className="rail__group-title px-2 text-xs font-bold tracking-normal text-ink-3">{title}</h2>
      <ul className="rail__list grid gap-px">{children}</ul>
    </div>
  );
}

function Rail({ onNavigate, pinned, onPin, pinButton, ref }: { onNavigate: () => void; pinned: boolean; onPin: (pinned: boolean) => void; pinButton?: Ref<HTMLButtonElement>; ref?: Ref<HTMLElement> }) {
  const progress = useProgress();
  const overall = overallMastery(progress);
  return (
    <nav className={cx("rail sticky top-0 flex h-screen flex-col gap-5 overflow-y-auto border-r border-line bg-paper px-3 py-5 print:hidden", RAIL_AS_DRAWER)} aria-label="Contents" ref={ref}>
      <div className="flex items-start justify-between gap-2">
        <NavLink to="/" className="rail__brand flex min-w-0 items-center gap-2.5 px-2 text-ink no-underline hover:text-ink" onClick={onNavigate}>
          <span className="grid size-9 flex-none place-items-center rounded-xl bg-brand text-white" aria-hidden="true">
            <DraftingCompass size={20} />
          </span>
          <span className="grid min-w-0">
            <span className="rail__name text-lg font-extrabold leading-tight tracking-tight">Architect Prep</span>
            <span className="rail__sub text-xs text-ink-3">AI Architect Interview Handbook</span>
          </span>
        </NavLink>
        {/* Pin: keep the panel open as a column. Collapse: back to a drawer behind the Contents button. */}
        <button
          type="button"
          ref={pinButton}
          className={cx("rail__pin", ICON_BUTTON, WHERE_PINNABLE)}
          aria-pressed={pinned}
          aria-label={pinned ? "Collapse the contents panel" : "Keep the contents panel open"}
          title={pinned ? "Collapse the contents panel" : "Keep the contents panel open"}
          onClick={() => onPin(!pinned)}
        >
          {pinned ? <PanelLeftClose size={18} aria-hidden="true" /> : <Pin size={17} aria-hidden="true" />}
        </button>
      </div>

      {questions.length > 0 ? (
        <div className="rail__progress grid gap-2 rounded-xl border border-line bg-mist p-3">
          <div className="rail__progress-line flex justify-between gap-3 text-xs text-ink-2">
            <span>Quiz questions right</span>
            <strong className="font-bold tabular-nums text-ink">
              {overall.correct} of {overall.total}
            </strong>
          </div>
          <Meter value={overall.correct} max={overall.total} label={`${overall.correct} of ${overall.total} quiz questions right`} />
        </div>
      ) : null}

      <RailGroup title="Study plan">
        <li>
          <NavLink to="/" end className={LINK_PLAIN} onClick={onNavigate}>
            My plan
          </NavLink>
        </li>
        {critique ? (
          <li>
            <NavLink to="/critique" className={LINK_PLAIN} onClick={onNavigate}>
              Plan critique
            </NavLink>
          </li>
        ) : null}
      </RailGroup>

      <RailGroup title="Practice">
        <li>
          <NavLink to="/practice" end className={LINK_ICON} onClick={onNavigate}>
            <LayoutGrid size={15} aria-hidden="true" />
            All practice tools
          </NavLink>
        </li>
        {TOOLS.map(({ id, path, title, icon: Icon }) => (
          <li key={id}>
            <NavLink to={path} className={LINK_ICON} onClick={onNavigate}>
              <Icon size={15} aria-hidden="true" />
              {title}
            </NavLink>
          </li>
        ))}
        <li>
          <NavLink to="/quiz" className={LINK_ICON} onClick={onNavigate}>
            <CircleHelp size={15} aria-hidden="true" />
            Practice quiz
          </NavLink>
        </li>
      </RailGroup>

      <RailGroup title="Handbook">
        {sections.map((section) => {
          const mastery = sectionMastery(progress, section.id);
          return (
            <li key={section.id}>
              <NavLink to={`/handbook/${section.id}`} className={LINK_NUMBERED} onClick={onNavigate}>
                <span className="rail__num font-mono text-xs tabular-nums text-ink-3" aria-hidden="true">
                  {sheetNumber(section.id)}
                </span>
                <span>{section.title}</span>
                {mastery.answered > 0 ? (
                  <span className="rail__score text-xs font-semibold tabular-nums text-brand" title={`${mastery.correct} of ${mastery.total} quiz questions right`}>
                    {mastery.correct}/{mastery.total}
                  </span>
                ) : null}
              </NavLink>
            </li>
          );
        })}
      </RailGroup>

      <RailGroup title="More">
        {factCheck ? (
          <li>
            <NavLink to="/fact-check" className={cx(LINK, "grid-cols-[minmax(0,1fr)_auto] items-center")} onClick={onNavigate}>
              Handbook fact check
              {/* How many flagged statements still wait for a correction. Nothing is shown once there are none. */}
              {factCheck.items.some(needsCare) ? (
                <span className="rounded-full bg-ochre-tint px-1.5 text-xs font-bold tabular-nums text-ochre" title="Statements still to correct">
                  {factCheck.items.filter(needsCare).length}
                </span>
              ) : null}
            </NavLink>
          </li>
        ) : null}
        {diagrams.length > 0 ? (
          <li>
            <NavLink to="/diagrams" className={LINK_PLAIN} onClick={onNavigate}>
              Diagrams
            </NavLink>
          </li>
        ) : null}
        {moduleExample ? (
          <li>
            <NavLink to="/module-example" className={LINK_PLAIN} onClick={onNavigate}>
              Complete module example
            </NavLink>
          </li>
        ) : null}
      </RailGroup>

      <p className="rail__foot mt-auto px-2 text-xs text-ink-3">Your progress is saved in this browser only.</p>
    </nav>
  );
}

export function Shell() {
  const chat = useChat();
  const crumb = useCrumb();
  const { pathname, hash, key } = useLocation();
  const navigationType = useNavigationType();
  const [navOpen, setNavOpen] = useState(false);
  // Whether the contents panel is kept open as a column. It starts collapsed, and the choice is remembered.
  const railPinned = useRailPinned();
  const main = useRef<HTMLElement>(null);
  const rail = useRef<HTMLElement>(null);
  const menuButton = useRef<HTMLButtonElement>(null);
  const pinButton = useRef<HTMLButtonElement>(null);
  // Where focus goes once the drawer has closed because the panel was pinned: it stays on the button that did it.
  const pinning = useRef(false);
  // Set when the learner collapses the panel: its button leaves the screen with it, so focus must move.
  const collapsing = useRef(false);
  // How the contents drawer was last closed. Escape and the scrim hand focus back to the Contents button.
  const dismissed = useRef(false);
  const wasNavOpen = useRef(false);
  const dismissNav = () => {
    dismissed.current = true;
    setNavOpen(false);
  };

  // Find out at the start whether Claude can be asked, so every button names who will answer.
  useEffect(() => {
    void checkHealth();
  }, []);

  // A new page moves keyboard and screen-reader users to its content.
  useEffect(() => {
    setNavOpen(false);
    document.title = `${crumb} | Architect Prep`;
    main.current?.focus({ preventScroll: true });
  }, [pathname, crumb]);

  // Following a link to a page without a #fragment starts at the top; pages handle their own fragments.
  // Only a link does: a page that rewrites its own address (the open topic, the open tab) stays where it is,
  // and Back and Forward are left to the browser, which puts the page where it was.
  useEffect(() => {
    if (!hash && navigationType === "PUSH") window.scrollTo(0, 0);
  }, [pathname, hash, key, navigationType]);

  // The contents drawer (the rail on a narrow screen) takes focus when it opens and gives it back when it closes.
  useEffect(() => {
    if (navOpen) {
      const links = rail.current;
      const current = links?.querySelector<HTMLElement>('.rail__link[aria-current="page"]') ?? links?.querySelector<HTMLElement>("a");
      current?.focus();
    } else if (wasNavOpen.current) {
      // Pinning keeps the panel on screen, so focus stays on its button. Escape and the scrim hand focus back to the
      // Contents button. Following a link in the drawer lands on the page's content.
      if (pinning.current) pinButton.current?.focus();
      else if (dismissed.current) menuButton.current?.focus();
      else main.current?.focus({ preventScroll: true });
    }
    wasNavOpen.current = navOpen;
    dismissed.current = false;
    pinning.current = false;
  }, [navOpen]);

  const pinRail = (pinned: boolean) => {
    setRailPinned(pinned);
    if (pinned) {
      // The drawer becomes the column: nothing covers the page any more.
      pinning.current = navOpen;
      setNavOpen(false);
    } else {
      collapsing.current = true;
    }
  };

  // Once the panel has collapsed, focus goes to the button that brings it back. Done after the frame is redrawn,
  // because only then is that button on screen.
  useEffect(() => {
    if (!collapsing.current) return;
    collapsing.current = false;
    if (!railPinned) menuButton.current?.focus();
  }, [railPinned]);

  useEffect(() => {
    if (!navOpen) return;
    // In the capture phase, so Escape closes the drawer and leaves Ask Claude, which is underneath it, open.
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      dismissNav();
    };
    // The drawer exists only while the Contents button shows. If the window grows past that, or the panel is
    // pinned from another tab, close it: the page behind an open drawer is inert, and it must not stay that way
    // with no drawer to close.
    const closeWithoutButton = () => {
      const button = menuButton.current;
      if (button && getComputedStyle(button).display === "none") setNavOpen(false);
    };
    closeWithoutButton();
    window.addEventListener("keydown", onKey, true);
    window.addEventListener("resize", closeWithoutButton);
    return () => {
      window.removeEventListener("keydown", onKey, true);
      window.removeEventListener("resize", closeWithoutButton);
    };
  }, [navOpen, railPinned, chat.open]);

  return (
    <div
      className={cx("shell group/shell grid min-h-screen print:block", FRAME)}
      data-chat={chat.open ? "open" : "closed"}
      data-nav={navOpen ? "open" : "closed"}
      data-rail={railPinned ? "pinned" : "collapsed"}
    >
      <a className="skip absolute -top-16 left-3 z-50 rounded-lg border-2 border-brand bg-paper px-4 py-2 font-semibold focus:top-3" href="#main" onClick={() => setNavOpen(false)}>
        Skip to content
      </a>
      <Rail ref={rail} onNavigate={() => setNavOpen(false)} pinned={railPinned} onPin={pinRail} pinButton={pinButton} />
      {/* The scrim sits over the page and the Ask panel, under the open drawer. Its focus ring is drawn inside the edge. */}
      <button
        type="button"
        className="shell__scrim fixed inset-0 z-[38] hidden cursor-default bg-ink/45 focus-visible:-outline-offset-4 group-data-[nav=open]/shell:block"
        aria-label="Close contents"
        onClick={dismissNav}
      />

      {/* Behind the open drawer the page cannot be reached, by pointer (the scrim) or by keyboard (inert). */}
      <div className="shell__main flex min-w-0 flex-col bg-canvas bg-grid" inert={navOpen}>
        <header className="topbar sticky top-0 z-20 flex h-13 items-center gap-3 border-b border-line bg-canvas/85 px-[clamp(1rem,3vw,2.5rem)] backdrop-blur print:hidden">
          {/* Shown only while the rail is a drawer. Its own display says so: the shell reads it to close the drawer when the rail becomes a column. */}
          <button
            type="button"
            ref={menuButton}
            className={cx("topbar__menu", WHILE_DRAWER, buttonLook("secondary", "sm"))}
            onClick={() => setNavOpen(true)}
            aria-expanded={navOpen}
          >
            <PanelLeft size={15} aria-hidden="true" />
            Contents
          </button>
          <span className="topbar__crumb min-w-0 flex-1 truncate text-sm font-medium text-ink-2">{crumb}</span>
          <Button variant={chat.open ? "secondary" : "primary"} size="sm" onClick={toggleChat} aria-expanded={chat.open} aria-controls="ask-claude">
            {answersFromHandbook(chat) ? (chat.open ? "Hide the handbook" : "Ask the handbook") : chat.open ? "Hide Claude" : "Ask Claude"}
          </Button>
        </header>
        <main id="main" className="shell__content mx-auto grid w-full max-w-[80rem] flex-1 grid-cols-[minmax(0,1fr)] content-start gap-6 p-[clamp(1rem,3vw,2.5rem)] pb-18 outline-none" tabIndex={-1} ref={main}>
          {/* Keyed by path, so moving to another page clears a failure. */}
          <PageBoundary key={pathname}>
            <Outlet />
          </PageBoundary>
        </main>
      </div>

      <ChatPanel inert={navOpen} />
    </div>
  );
}
