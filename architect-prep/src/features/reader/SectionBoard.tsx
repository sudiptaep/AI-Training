import { ArrowRight, Layers, LayoutGrid, MessageCircleQuestion, Minus, Plus, Target, X } from "lucide-react";
import { useId, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import type { Section } from "../../lib/content.ts";
import { InlineText, Reveal, Stat, Tag, cx, plainText, ui } from "../../ui/index.ts";
import { BlockView } from "./Blocks.tsx";
import { TOP_LEVEL, type Category, type StoryRow, type Zone } from "./boards.ts";
import { Flap, TurnBar, TurnCard, TurnLine } from "./Turn.tsx";
import { capitalise } from "./text.ts";
import { useTurned } from "./useTurned.ts";

type ZoneOf<K extends Zone["kind"]> = Extract<Zone, { kind: K }>;

/** Where the behavioral section's stories are written and rehearsed. */
const STORIES_TOOL = "/practice/stories";

/** A figure longer than this ("0.95^10 ≈ 0.60") is a sum, not a number, and is set a size smaller. */
const LONG_FIGURE = 7;

const two = (number: number) => String(number).padStart(2, "0");

/*
 * The look of a board: zones one under another, each a drawing of one handbook block. Numbers sit in balloons, the
 * way parts are numbered on an assembly drawing; what is wrong is in redline; rails and gauges are cobalt. Text that
 * is read at length stays in the serif.
 */

// One zone: its heading, then its drawing.
const ZONE = "grid min-w-0 gap-4";
// A number in a balloon.
const BALLOON = "grid size-7 flex-none place-items-center rounded-full border border-brand-line bg-brand-tint text-sm leading-none font-bold tabular-nums text-brand-ink";
// A grid of cards. How narrow a column may get is said where the grid is used.
const GRID = "grid gap-3";
// A list item as tall as its row, so that the card inside it can fill the item.
const CELL = "grid min-w-0";
// A card that stands on the sheet and fills its list item.
const CARD = cx(ui.card, "flex h-full min-w-0 flex-col gap-3 p-4");
// The handbook's own words set apart by a guide line.
const GUIDE = "border-l-[3px] border-brand-line pl-3";
// The pattern names on a plot, and what a story answers.
const CHIPS = "flex flex-wrap gap-1.5";
const CHIP = "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs leading-normal font-semibold wrap-anywhere";
// A chip the handbook says more about can be opened: it is drawn as a control, with a plus, and is tinted while open.
const CHIP_OPENS =
  "border-brand-line bg-paper text-brand transition-colors hover:bg-brand-tint hover:text-brand-ink aria-expanded:border-brand aria-expanded:bg-brand-tint aria-expanded:text-brand-ink";
// The link to the practice tool, at the foot of a card.
const GO = "mt-auto inline-flex items-center gap-1 self-start text-sm font-semibold";
// One arrow of the answer strip: a pale cobalt band with a point on its right and, after the first, a notch on its left.
// Each arrow tucks into the notch of the one before it, leaving a slanted line of paper between them.
const ARROW = cx(
  "-mr-2.5 grid content-center gap-1 bg-brand-tint py-3 pr-7 pl-8",
  "[clip-path:polygon(0_0,calc(100%-0.9rem)_0,100%_50%,calc(100%-0.9rem)_100%,0_100%,0.9rem_50%)]",
  "first:pl-4 first:[clip-path:polygon(0_0,calc(100%-0.9rem)_0,100%_50%,calc(100%-0.9rem)_100%,0_100%)]",
);
// The figure of a rule of thumb, large. A sum is longer than a number, so it is set smaller and may run to two lines.
const FIGURE = cx(ui.figure, "text-4xl");
const FIGURE_SUM = "text-2xl leading-tight font-extrabold tracking-tight tabular-nums text-ink";
// The three ways a list is drawn as cards: numbered sentences, a shelf of references, and what is wrong, in redline.
const LIST_CARD = {
  numbered: "grid-cols-[auto_minmax(0,1fr)] border-line bg-paper",
  shelf: "grid-cols-[minmax(0,1fr)] border-line bg-paper",
  redline: "grid-cols-[auto_minmax(0,1fr)] border-redline-line bg-redline-tint",
} as const;
const LIST_TEXT = {
  numbered: "pt-0.5 font-serif text-base leading-normal",
  shelf: "text-sm leading-snug",
  redline: "text-base leading-snug",
} as const;
// A stop on the rail of a sequence: a balloon that sits across the line.
const STOP = "absolute -top-px left-0 grid size-7 -translate-y-1/2 place-items-center rounded-full border-2 border-brand bg-paper text-sm leading-none font-bold tabular-nums text-brand-ink";

/**
 * A section drawn as a board: its tables, lists and lead-ins as tiles, cards, maps and strips. Everything on it is
 * read from the section's blocks by boards.ts; the Handbook text tab beside it has the same section in the
 * handbook's own layout. `section.kind` decides one thing only: the behavioral section links to its practice tool.
 */
export function SectionBoard({ section, zones }: { section: Section; zones: Zone[] }) {
  const practice = section.kind === "behavioral";
  return (
    // The board measures itself, so its rows restack in a narrow column: a phone, or a laptop with the Ask panel open.
    <Reveal className="@container/board grid min-w-0 gap-8 *:min-w-0">
      {zones.map((zone, index) => (
        <ZoneView key={index} zone={zone} practice={practice} />
      ))}
    </Reveal>
  );
}

function ZoneView({ zone, practice }: { zone: Zone; practice: boolean }) {
  switch (zone.kind) {
    case "structure":
      return <StructureStrip zone={zone} />;
    case "tiles":
      return <NumberTiles zone={zone} />;
    case "cards":
      return <ListCards zone={zone} />;
    case "sequence":
      return <Route zone={zone} />;
    case "map":
      return <CategoryMap zone={zone} />;
    case "stories":
      return <StoryCards zone={zone} practice={practice} />;
    case "criteria":
      return <Criteria zone={zone} />;
    case "questions":
      return <QuestionCards zone={zone} practice={practice} />;
    case "note":
      return <Note zone={zone} />;
    case "blocks":
      return (
        <Frame title={zone.title}>
          <div>
            {zone.blocks.map((block, index) => (
              <BlockView key={index} block={block} />
            ))}
          </div>
        </Frame>
      );
  }
}

/** One zone of the board: the handbook's heading for it, the lead-in beside the heading, then the drawing. */
function Frame({ title, note, aside, children }: { title: string; note?: string; aside?: ReactNode; children: ReactNode }) {
  const id = useId();
  return (
    <section className={ZONE} aria-labelledby={title ? id : undefined}>
      {title ? (
        <header className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-line pb-2">
          <h2 id={id}>
            <InlineText text={title} />
          </h2>
          {aside}
          {note ? (
            // On a line of its own under the heading.
            <p className="basis-full text-sm leading-snug text-ink-2">
              <InlineText text={note} />
            </p>
          ) : null}
        </header>
      ) : null}
      {children}
    </section>
  );
}

/* ---------------- The parts of an answer ---------------- */

function StructureStrip({ zone }: { zone: ZoneOf<"structure"> }) {
  return (
    <Frame title="Answer structure" aside={<Tag tone="guide">{zone.acronym}</Tag>}>
      {/* The padding on the right is room for the point of the last arrow in a row, which reaches past its column. */}
      <ol className="grid grid-cols-[repeat(auto-fit,minmax(8.5rem,1fr))] gap-y-2 pr-2.5" aria-label={`${zone.acronym}: the parts of an answer, in order`}>
        {zone.parts.map((part, index) => (
          <li key={index} className={ARROW}>
            <span className="text-3xl leading-none font-extrabold text-brand" aria-hidden="true">
              {part[0]}
            </span>
            <span className="text-sm font-semibold text-ink wrap-anywhere">{part}</span>
          </li>
        ))}
      </ol>
    </Frame>
  );
}

/* ---------------- Numbers and rules of thumb ---------------- */

function NumberTiles({ zone }: { zone: ZoneOf<"tiles"> }) {
  const deck = useTurned(zone.tiles.length);
  return (
    <Frame title={zone.title || "Rules of thumb"} note={zone.note}>
      <TurnBar deck={deck} noun="tiles" hint="Say the rule of thumb first. Then turn the tile to check it." />
      <ul className={cx(GRID, "grid-cols-[repeat(auto-fill,minmax(min(100%,14.5rem),1fr))]")}>
        {zone.tiles.map((tile, index) => (
          <li key={index} className={CELL}>
            <TurnCard name={<InlineText text={tile.prompt} />} turned={deck.isTurned(index)} onTurn={() => deck.toggle(index)}>
              {tile.figure ? (
                // Three lines to the eye, one sentence to a screen reader: the words before the figure, the figure, the rest.
                <p className="grid gap-1">
                  {tile.figure.before ? (
                    <span className="text-sm leading-snug text-ink">
                      <InlineText text={tile.figure.before} />{" "}
                    </span>
                  ) : null}
                  <span className={tile.figure.figure.length > LONG_FIGURE ? FIGURE_SUM : FIGURE} data-long={tile.figure.figure.length > LONG_FIGURE ? "" : undefined}>
                    {tile.figure.figure}
                  </span>
                  {tile.figure.after ? (
                    <span className="text-sm leading-snug text-ink">
                      {" "}
                      <InlineText text={tile.figure.after} />
                    </span>
                  ) : null}
                </p>
              ) : (
                <p className="text-base leading-snug font-semibold text-ink">
                  <InlineText text={tile.answer} />
                </p>
              )}
            </TurnCard>
          </li>
        ))}
      </ul>
    </Frame>
  );
}

/* ---------------- Lists: numbered sentences, references, anti-patterns ---------------- */

function ListCards({ zone }: { zone: ZoneOf<"cards"> }) {
  const List = zone.style === "numbered" ? "ol" : "ul";
  return (
    <Frame title={zone.title} note={zone.note}>
      <List className={cx(GRID, "grid-cols-[repeat(auto-fill,minmax(min(100%,19rem),1fr))]")} data-style={zone.style}>
        {zone.items.map((item, index) => (
          <li key={index} className={cx("grid items-start gap-3 rounded-xl border px-4 py-3", LIST_CARD[zone.style])}>
            {zone.style === "numbered" ? (
              <span className={BALLOON} aria-hidden="true">
                {index + 1}
              </span>
            ) : zone.style === "redline" ? (
              <X size={18} strokeWidth={2.6} aria-hidden="true" className="mt-0.5 text-redline" />
            ) : null}
            <p className={cx("grid gap-0.5 text-ink wrap-anywhere", LIST_TEXT[zone.style])}>
              {item.lead ? (
                <>
                  <strong className="font-sans text-base leading-snug font-bold">
                    <InlineText text={item.lead} />
                  </strong>
                  <span className="visually-hidden">: </span>
                </>
              ) : null}
              <span>
                <InlineText text={item.rest} />
              </span>
            </p>
          </li>
        ))}
      </List>
    </Frame>
  );
}

/* ---------------- Steps in order ---------------- */

function Route({ zone }: { zone: ZoneOf<"sequence"> }) {
  return (
    <Frame title={zone.title} note={zone.note}>
      {/* Stops along a rail. The padding on top is room for the first row of stops, which sit across the rail. */}
      <ol className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,12.5rem),1fr))] gap-y-8 pt-4">
        {zone.steps.map((step, index) => (
          <li key={index} className="relative grid content-start gap-1 border-t-2 border-brand-line pt-6 pr-4">
            <span className={STOP} aria-hidden="true">
              {index + 1}
            </span>
            {step.lead ? (
              <h3 className="text-base leading-snug">
                <InlineText text={step.lead} />
              </h3>
            ) : null}
            <p className={step.lead ? "text-sm leading-snug text-ink-2" : "text-base leading-snug font-semibold text-ink"}>
              <InlineText text={capitalise(step.rest)} />
            </p>
          </li>
        ))}
      </ol>
      {zone.after ? (
        // What the handbook says once the steps are listed.
        <p className={cx(GUIDE, "max-w-[68ch] text-sm leading-normal text-ink-2")}>
          <InlineText text={zone.after} />
        </p>
      ) : null}
    </Frame>
  );
}

/* ---------------- The map of categories ---------------- */

function CategoryMap({ zone }: { zone: ZoneOf<"map"> }) {
  const most = Math.max(...zone.categories.map((category) => category.chips.length));
  return (
    <Frame title={zone.title || "Pattern map"}>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,12rem),17rem))] gap-3">
        <Stat label={plainText(zone.labels.category)} value={zone.categories.length} icon={LayoutGrid} />
        <Stat label={plainText(zone.labels.names)} value={zone.total} icon={Layers} />
      </div>
      <ol className={cx(GRID, "grid-cols-[repeat(auto-fill,minmax(min(100%,19rem),1fr))]")}>
        {zone.categories.map((category, index) => (
          <li key={index} className={CELL}>
            <Plot category={category} number={index + 1} most={most} labels={zone.labels} />
          </li>
        ))}
      </ol>
    </Frame>
  );
}

function Plot({ category, number, most, labels }: { category: Category; number: number; most: number; labels: ZoneOf<"map">["labels"] }) {
  /** The chip whose note is open. One at a time, so the plot keeps its shape. */
  const [open, setOpen] = useState<number | null>(null);
  const title = useId();
  const detail = useId();
  const count = category.chips.length;
  const chip = open === null ? undefined : category.chips[open];

  return (
    <article className={CARD} aria-labelledby={title}>
      <header className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-baseline gap-2">
        <span className="font-mono text-xs font-semibold tabular-nums text-ink-3" aria-hidden="true">
          {two(number)}
        </span>
        <h3 id={title} className="text-base leading-snug">
          <InlineText text={category.name} />
        </h3>
        <span className={cx(ui.figure, "text-xl")}>
          <span className="visually-hidden">{plainText(labels.names)}: </span>
          {count}
        </span>
      </header>
      {/* The count again, as a length: how this category compares with the largest one. */}
      <span className="block h-1.5 overflow-hidden rounded-full bg-line-2" aria-hidden="true">
        <span className="block h-full rounded-full bg-brand" style={{ width: `${most > 0 ? (count / most) * 100 : 0}%` }} />
      </span>

      <ul className={CHIPS} aria-labelledby={title}>
        {category.chips.map((item, index) => (
          <li key={index}>
            {item.gloss ? (
              <button type="button" className={cx(CHIP, CHIP_OPENS)} aria-expanded={open === index} aria-controls={open === index ? detail : undefined} onClick={() => setOpen(open === index ? null : index)}>
                <InlineText text={item.name} />
                {open === index ? <Minus size={13} aria-hidden="true" /> : <Plus size={13} aria-hidden="true" />}
              </button>
            ) : (
              <span className={cx(CHIP, "border-line bg-mist text-ink-2")}>
                <InlineText text={item.name} />
              </span>
            )}
          </li>
        ))}
      </ul>
      {chip ? (
        <Flap id={detail} className={cx(ui.well, "px-3 py-2 text-sm leading-snug text-ink")}>
          <p className="grid gap-0.5">
            <span className="label">The handbook adds</span>
            <InlineText text={capitalise(chip.gloss)} />
          </p>
        </Flap>
      ) : null}

      {category.rule ? (
        // The one line to remember for the category, at the foot of every plot.
        <p className="mt-auto grid gap-0.5 border-t border-dashed border-line pt-3 font-serif text-base leading-snug text-ink">
          <span className="label font-sans">
            <InlineText text={labels.rule} />
          </span>
          <InlineText text={category.rule} />
        </p>
      ) : null}
    </article>
  );
}

/* ---------------- Stories ---------------- */

function StoryCards({ zone, practice }: { zone: ZoneOf<"stories">; practice: boolean }) {
  return (
    <Frame title={zone.title || "Stories to prepare"}>
      <ol className={cx(GRID, "grid-cols-[repeat(auto-fill,minmax(min(100%,18rem),1fr))]")}>
        {zone.stories.map((story, index) => (
          <li key={index} className={CELL}>
            <StoryCard story={story} number={index + 1} labels={zone.labels} practice={practice} />
          </li>
        ))}
      </ol>
    </Frame>
  );
}

function StoryCard({ story, number, labels, practice }: { story: StoryRow; number: number; labels: ZoneOf<"stories">["labels"]; practice: boolean }) {
  const title = useId();
  const answers = useId();
  return (
    <article className={CARD} aria-labelledby={title}>
      <h3 id={title} className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-3 text-base leading-snug">
        <span className={BALLOON} aria-hidden="true">
          {number}
        </span>
        <span className="pt-1">
          <InlineText text={story.title} />
        </span>
      </h3>
      <div className="grid gap-1">
        <p id={answers} className="label">
          <InlineText text={labels.answers} />
        </p>
        <ul className={CHIPS} aria-labelledby={answers}>
          {story.answers.map((answer, index) => (
            <li key={index}>
              <Tag tone="guide">
                <InlineText text={capitalise(answer)} />
              </Tag>
            </li>
          ))}
        </ul>
      </div>
      {/* The handbook's note on where the story comes from is personal advice: shown only when asked for, as a quotation. */}
      {story.source ? (
        <TurnLine label={<InlineText text={labels.source} />} describedBy={title}>
          <Quotation text={story.source} />
        </TurnLine>
      ) : null}
      {practice ? (
        <Link to={STORIES_TOOL} className={GO} aria-describedby={title}>
          Write this story
          <ArrowRight size={15} aria-hidden="true" />
        </Link>
      ) : null}
    </article>
  );
}

/** The handbook's own words, set as a quotation. */
function Quotation({ text }: { text: string }) {
  return (
    <figure className={cx(GUIDE, "grid gap-1 py-2")}>
      <blockquote className="max-w-[68ch] font-serif text-base leading-relaxed text-ink wrap-anywhere">
        <InlineText text={text} />
      </blockquote>
      <figcaption className="label">The handbook's words</figcaption>
    </figure>
  );
}

/* ---------------- What a strong answer shows, by weight ---------------- */

function Criteria({ zone }: { zone: ZoneOf<"criteria"> }) {
  return (
    <Frame title={zone.title || plainText(zone.labels.name)}>
      <ul className={cx(ui.card, "grid divide-y divide-line-2")}>
        {zone.rows.map((row, index) => (
          // Three columns on a wide board; on a narrow one the name, the weight and what it shows are stacked.
          <li key={index} className="grid grid-cols-[minmax(9rem,1fr)_minmax(8rem,11rem)_minmax(0,2.4fr)] items-start gap-x-6 gap-y-2 px-4 py-3 @max-[44rem]/board:grid-cols-[minmax(0,1fr)]">
            <h3 className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-2 text-base leading-snug">
              <Target size={16} aria-hidden="true" className="text-brand" />
              <InlineText text={row.name} />
            </h3>
            <p className="grid gap-1 @max-[44rem]/board:max-w-56">
              <span className="label">
                <InlineText text={zone.labels.weight} />
              </span>
              {/* One cell for each step of the scale; a weight between two steps half-fills the upper one. */}
              <span className="grid h-2 auto-cols-fr grid-flow-col gap-1" aria-hidden="true">
                {Array.from({ length: TOP_LEVEL }, (_, cell) => (
                  <span key={cell} className="overflow-hidden rounded-full bg-line-2">
                    <span className="block h-full bg-brand" style={{ width: `${Math.min(1, Math.max(0, row.level - cell)) * 100}%` }} />
                  </span>
                ))}
              </span>
              <span className="text-sm font-bold text-ink">
                <InlineText text={row.weight} />
              </span>
            </p>
            <p className="grid gap-0.5 text-sm leading-snug text-ink">
              <span className="label">
                <InlineText text={zone.labels.shows} />
              </span>
              <InlineText text={row.shows} />
            </p>
          </li>
        ))}
      </ul>
    </Frame>
  );
}

/* ---------------- Questions ---------------- */

function QuestionCards({ zone, practice }: { zone: ZoneOf<"questions">; practice: boolean }) {
  return (
    <Frame title={zone.title || "Questions"}>
      <ol className={cx(GRID, "grid-cols-[repeat(auto-fill,minmax(min(100%,20rem),1fr))]")}>
        {zone.items.map((item, index) => (
          <li key={item.id} className={cx(ui.card, "grid grid-cols-[auto_minmax(0,1fr)] items-start gap-3 p-4")}>
            <span className={BALLOON} aria-hidden="true">
              {index + 1}
            </span>
            {/* As tall as the card, so the link to the practice tool sits at the foot of every card in a row. */}
            <div className="flex min-w-0 flex-col gap-2 self-stretch">
              <p id={`board-${item.id}`} className="pt-0.5 font-serif text-base leading-snug text-ink">
                <InlineText text={item.question} />
              </p>
              {item.pointer ? (
                <TurnLine label="Answer pointer" icon={MessageCircleQuestion} describedBy={`board-${item.id}`}>
                  {/* The answer pointer is the approved answer, so its guide line is stamp green. */}
                  <p className="border-l-[3px] border-stamp py-1 pl-3 text-sm leading-normal text-ink">
                    <InlineText text={item.pointer} />
                  </p>
                </TurnLine>
              ) : null}
              {practice ? (
                <Link to={STORIES_TOOL} className={GO} aria-describedby={`board-${item.id}`}>
                  Answer it with a story
                  <ArrowRight size={15} aria-hidden="true" />
                </Link>
              ) : null}
            </div>
          </li>
        ))}
      </ol>
    </Frame>
  );
}

/* ---------------- A lead-in paragraph on its own ---------------- */

/** Covered until asked for, and then a quotation: the handbook's advice in these paragraphs is personal. */
function Note({ zone }: { zone: ZoneOf<"note"> }) {
  const [turned, setTurned] = useState(false);
  return (
    <section className={ZONE}>
      <TurnCard headingLevel={2} name={<InlineText text={zone.label} />} turned={turned} onTurn={() => setTurned(!turned)}>
        <Quotation text={zone.text} />
      </TurnCard>
    </section>
  );
}
