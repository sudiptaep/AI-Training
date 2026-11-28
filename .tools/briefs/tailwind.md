# Converting a folder of the Architect Prep app to Tailwind, in the light theme

Lead your final report with whether it works.

## The job
The owner asked for the interface to be built with Tailwind, in a light theme, with a good font. The foundation is done: Tailwind 4 is installed, the theme is in `src/styles/app.css`, and the shared layer (`src/ui/primitives.tsx`, `src/ui/kit.tsx`, `src/ui/cx.ts`, `src/app/Shell.tsx`) is already written in Tailwind classes. Read those five files first: they are the reference for how classes are written here.

Your job is one folder: move every style in its stylesheets into Tailwind utility classes on the elements, delete the stylesheets and their imports, and make every surface light.

## Project
`C:\Users\sudipta01\Training\architect-prep` — Vite 8, React 19, strict TypeScript (local imports carry `.ts`/`.tsx`; `import type` for types), vitest with jsdom, Radix (`radix-ui`), Motion (`motion/react`), Recharts, lucide-react. A study app one learner uses to prepare for AI Architect interviews.

## Rules
- Edit only the files named as yours. Other agents are converting other folders at the same moment: a type error or failing test outside your files is theirs. Do not touch `src/styles/`, `src/ui/` (except where your brief says so), `src/app/`, `src/lib/`.
- Change how things look, not what they do. Keep the markup's meaning, every ARIA attribute, id, role, keyboard handler, text and data attribute. Do not rewrite logic.
- Do not start or stop a dev server, and do not open `architect-prep/.env`. Add no dependencies.
- Tests must still pass. Where a test finds an element by a CSS-module class (for example `[class*="_page_"]` or `styles.something`), change the test to find it by role, label or text if that is simple; otherwise keep a plain marker class on the element (a bare word such as `page`, with no styles) and query that.
- Before finishing run `npx vitest run <your folders>` and `npx tsc --noEmit`, and make sure no `.css` file is left in your folders (unless the exception below applies) and no `styles.` reference is left in your components.

## The theme (all of it is in `src/styles/app.css`)
- **Colours** (these are the only ones; there is no default Tailwind palette): `canvas` (page ground), `paper` (cards, sheets, controls), `mist` (quiet inset), `ink` (headings and text), `ink-2` (secondary text), `ink-3` (captions and placeholders only), `line` (borders), `line-2` (soft dividers, meter tracks), `brand` cobalt with `brand-ink`, `brand-tint`, `brand-line`, and four signal colours each with `-tint` and `-line`: `redline` (wrong, missed, a gap, over a cap), `stamp` (right, passed, done), `ochre` (caution), `sky` (plain information, a second chart series). Plus `white` and `black`.
- **Fonts**: `font-sans` (Plus Jakarta Sans) is the default and is used for everything the app says. `font-serif` (Literata) is only for the handbook's own words read at length. `font-mono` (JetBrains Mono) is for clocks, code and figures that must line up. The old `font-stretch` declarations have no meaning now: drop them.
- **Custom utilities**: `bg-grid` and `bg-grid-brand` (the drafting grid), `bg-hatch` (a hatched cover), `no-scrollbar`. Shadows: `shadow-card`, `shadow-lift`, `shadow-overlay`. One animation: `animate-march`.
- **Recipes** in `src/ui/cx.ts`: `cx(...)` to join classes, `ui.card`, `ui.band`, `ui.well`, `ui.field`, `ui.label`, `ui.chip`, `ui.row`, `ui.list`, `ui.figure`, and `TONE[tone]` (`text`, `bg`, `tint`, `line`, `stroke`, `border` classes per tone). All are exported from `src/ui/index.ts`.
- **Components** (already converted; use them instead of rebuilding their look): `Sheet`, `TitleBlock`, `Button`, `ButtonLink`, `buttonLook`, `Tag`, `Meter`, `EmptyState`, `Tabs`, `TabPanel`, `Ring`, `TimeDial`, `Stat`, `Panel`, `Bars`, `Reveal`. `Ring`, `TimeDial` and `Meter` still accept `onDark` / `onPrussian` but ignore them: remove those props where you pass them.

## What "light" means here
- No dark surface anywhere. Every block that was dark Prussian blue with pale text (the hero "bands", run screens, strips, dark icon circles) becomes light: the lead block of a page is `ui.band` (pale cobalt with a grid) with `text-ink`; other blocks are `ui.card`. Text that was white-on-dark becomes `text-ink` or `text-ink-2`.
- Cobalt is spent sparingly: `bg-brand text-white` for the one main action of a block and for small marks (the current step, a filled meter). Selected or current things are `bg-brand-tint border-brand-line text-brand-ink`.
- Shape: cards are `rounded-xl border border-line bg-paper`; controls `rounded-lg`; chips `rounded-full`. Hairline borders separate things; no drop shadow on ordinary cards. Do not nest a card in a card in a card: use `ui.well`, a divider or spacing.
- Type: Tailwind's scale. Headings arrive styled (h1 2.25rem extra-bold, h2 1.5rem, h3 1.2rem, h4 1rem): override size with a class where the design needs it. Big figures use `ui.figure` with a size. No upper-case tracked labels.
- Body text must be `text-ink` or `text-ink-2`; `text-ink-3` is for captions only.
- It must still work at 375px wide with no sideways page scroll, by keyboard, and with reduced motion.

## How to write the classes
- Whole class names only, never built from pieces (`text-${tone}` will not be found): use a lookup such as `TONE` or your own `const LOOK = { a: "…", b: "…" }`.
- State with variants, not extra CSS: `hover:`, `focus-visible:`, `disabled:`, `aria-[current=true]:`, `aria-disabled:`, `data-[state=open]:`, `data-[mood=problem]:`, `group` / `group-hover:` / `group-data-[x=y]:`, `peer-checked:`, `first:`, `last:`, `odd:`.
- Width of the page's own box, not the window: `Sheet` is a container named `sheet` (`@max-[46rem]/sheet:grid-cols-1`); make your own with `@container` or `@container/name`.
- Pseudo-elements with `before:` and `after:` (`before:content-['']`). Arbitrary values where the scale has none (`grid-cols-[auto_minmax(0,1fr)]`, `min-h-[2.6em]`), not as a habit.
- Tailwind's reset is on: margins, paddings, list bullets and borders are gone unless you ask (`list-disc pl-5`, `border`). A `<button>` has no look of its own.
- Long class lists repeated on several elements go in a `const` at the top of the file with a one-line comment.
- Colours handed to Recharts or written into SVG attributes come from `CHART` in `src/ui/chartTheme.ts` (already light; use its new names `ink`, `ink2`, `line`, `brand`, `sky`, `stamp`, `redline`, `ochre`, `paper`, `font`).
- The one exception to "no stylesheet": a rule that must reach inside markup a library writes (Recharts internals, React Flow) or that needs its own keyframes may stay in one small `.css` file in your folder, written with the theme's variables (`var(--color-brand)`), each rule with a comment saying why it cannot be a class. Say so in your report.

## Looking at your pages
A dev server is already running at `http://localhost:5181` and picks up your edits. To see a page, take a screenshot with headless Edge into the temp folder and Read the picture (do this at 1280 and at 390 wide):

    "/c/Program Files (x86)/Microsoft/Edge/Application/msedge.exe" --headless --disable-gpu --hide-scrollbars --window-size=1280,2200 --virtual-time-budget=8000 --screenshot="C:\Users\sudipta01\AppData\Local\Temp\ap-NAME.png" "http://localhost:5181/ROUTE"

Headless Edge starts with an empty record, so you will see each page's empty state; that is enough to judge layout, spacing and colour. Do not use any other browser tool, and delete your screenshots when done.

## Report
What you converted (files removed, files changed), what you ran and what it showed, what you looked at, anything left as a stylesheet and why, anything you could not make look right, and anything you need from files you do not own.
