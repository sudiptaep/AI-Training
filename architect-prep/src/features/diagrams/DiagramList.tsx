import { Link } from "react-router-dom";
import { diagrams, getSection, sectionLabel, type DiagramWithSource } from "../../lib/content.ts";
import { ButtonLink, EmptyState, InlineText, Sheet, cx, ui } from "../../ui/index.ts";

function DiagramRow({ diagram }: { diagram: DiagramWithSource }) {
  // A section whose file is missing is left out instead of linking nowhere.
  const sections = diagram.sectionIds.flatMap((id) => {
    const section = getSection(id);
    return section ? [section] : [];
  });
  const count = diagram.steps.length;
  return (
    // A card: what the diagram is on the left, its number of steps in the corner.
    <li className={cx(ui.card, "grid grid-cols-[minmax(0,1fr)_auto] items-start gap-4 p-5 transition-colors hover:border-brand-line")}>
      <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-2.5">
        <h2 className="text-lg leading-tight">
          <Link to={`/diagrams/${diagram.id}`} className="text-ink no-underline hover:text-brand hover:underline">
            <InlineText text={diagram.title} />
          </Link>
        </h2>
        <p className="max-w-[68ch] leading-relaxed text-ink-2">
          <InlineText text={diagram.description} />
        </p>
        {sections.length > 0 ? (
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 text-sm">
            <span className="label">Illustrates</span>
            <ul className="flex flex-wrap gap-x-4 gap-y-1" role="list">
              {sections.map((section) => (
                <li key={section.id}>
                  <Link to={`/handbook/${section.id}`}>{sectionLabel(section)}</Link>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>
      <p className={cx(ui.chip, "whitespace-nowrap")}>
        <span className="font-bold text-ink tabular-nums">{count}</span> <span>{count === 1 ? "step" : "steps"}</span>
      </p>
    </li>
  );
}

/** Every diagram as a card in a list. No thumbnails. */
export function DiagramList() {
  const totalSteps = diagrams.reduce((sum, diagram) => sum + diagram.steps.length, 0);
  return (
    <Sheet
      title="Diagrams"
      lede="The handbook's processes as flowcharts. Each one has a walkthrough you can step through the way you would explain it at a whiteboard."
      titleBlock={
        diagrams.length > 0
          ? [
              { label: "Diagrams", value: diagrams.length },
              { label: "Total steps", value: totalSteps },
              { label: "Format", value: "Mermaid flowchart", wide: true },
            ]
          : undefined
      }
    >
      {diagrams.length === 0 ? (
        <EmptyState title="There are no diagrams yet" action={<ButtonLink to="/">Go to the 12-week plan</ButtonLink>}>
          The app found no diagram files. They belong in <code>content/diagrams</code>: an <code>index.json</code> that lists the diagrams, and one{" "}
          <code>.mmd</code> file for each. Once they are there, this page lists them. The rest of the handbook works without them.
        </EmptyState>
      ) : (
        // role="list" keeps the list semantics that removing the markers would otherwise cost in Safari.
        // Two columns once the sheet is wide enough for two cards.
        <ul className="grid grid-cols-[minmax(0,1fr)] gap-3 @min-[60rem]/sheet:grid-cols-2" role="list">
          {diagrams.map((diagram) => (
            <DiagramRow key={diagram.id} diagram={diagram} />
          ))}
        </ul>
      )}
    </Sheet>
  );
}
