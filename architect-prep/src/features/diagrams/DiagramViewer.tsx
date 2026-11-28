import { useId, useState } from "react";
import { Link } from "react-router-dom";
import { askClaude, useScreenContext } from "../../lib/chat.ts";
import { TutorName } from "../chat/TutorName.tsx";
import { diagrams, getSection, type DiagramWithSource } from "../../lib/content.ts";
import { Button, CopyButton, InlineText, Sheet, downloadText, plainText, type TitleBlockCell } from "../../ui/index.ts";
import { DiagramWalkthrough } from "./DiagramWalkthrough.tsx";
import { svgFileText } from "./svg.ts";

function PagerLink({ diagram, label }: { diagram: DiagramWithSource; label: string }) {
  return (
    <Link
      to={`/diagrams/${diagram.id}`}
      className="group/pager grid min-w-0 content-start justify-items-start gap-0.5 rounded-xl border border-line bg-paper p-4 no-underline transition-colors hover:border-brand-line hover:bg-brand-tint"
    >
      <span className="label">{label}</span>
      {/* The two parts sit on separate lines; the space keeps them apart when the link is read out as one name. */}{" "}
      <span className="leading-snug font-semibold text-ink group-hover/pager:text-brand-ink">
        <InlineText text={diagram.title} />
      </span>
    </Link>
  );
}

/** One diagram: its facts, the walkthrough, the Mermaid source, and the way to its neighbours. */
export function DiagramViewer({ diagram }: { diagram: DiagramWithSource }) {
  const title = plainText(diagram.title);
  const sourceHeading = useId();
  /** The rendered drawing, once there is one to download. */
  const [svg, setSvg] = useState<string | null>(null);

  useScreenContext({ kind: "diagram", diagramId: diagram.id }, title);

  const source = diagram.source.trim();
  const lineCount = source.split("\n").length;
  const index = diagrams.findIndex((other) => other.id === diagram.id);
  const previous = diagrams[index - 1];
  const next = diagrams[index + 1];
  const sections = diagram.sectionIds.flatMap((id) => {
    const section = getSection(id);
    return section ? [section] : [];
  });

  const titleBlock: TitleBlockCell[] = [
    { label: "Steps", value: diagram.steps.length },
    { label: "Format", value: "Mermaid flowchart, .mmd" },
  ];
  if (sections.length > 0) {
    titleBlock.push({
      label: "Illustrates",
      wide: true,
      value: (
        // Handbook sections, one to a line. The list takes the width the title block has and never widens it.
        <ul className="grid w-0 min-w-full grid-cols-[minmax(0,1fr)] gap-0.5" role="list">
          {sections.map((section) => (
            <li key={section.id}>
              <Link to={`/handbook/${section.id}`} className="text-inherit hover:text-brand-ink">
                {section.title}
              </Link>
            </li>
          ))}
        </ul>
      ),
    });
  }

  return (
    <Sheet
      kicker="Diagram"
      title={<InlineText text={diagram.title} />}
      lede={<InlineText text={diagram.description} />}
      titleBlock={titleBlock}
      actions={
        <>
          <CopyButton text={diagram.source}>Copy Mermaid source</CopyButton>
          <Button size="sm" onClick={() => downloadText(`${diagram.id}.mmd`, diagram.source)}>
            Download .mmd
          </Button>
          <Button
            size="sm"
            disabled={svg === null}
            onClick={() => {
              if (svg !== null) downloadText(`${diagram.id}.svg`, svgFileText(svg), "image/svg+xml;charset=utf-8");
            }}
          >
            Download SVG
          </Button>
          <Button
            size="sm"
            onClick={() =>
              askClaude({
                context: { kind: "diagram", diagramId: diagram.id },
                label: title,
                draft: "Walk me through this diagram the way I should explain it at a whiteboard.",
              })
            }
          >
            Ask <TutorName /> about this diagram
          </Button>
        </>
      }
    >
      <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-12">
        <DiagramWalkthrough diagram={diagram} onRendered={setSvg} />

        <section className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-3" aria-labelledby={sourceHeading}>
          <h2 id={sourceHeading}>Mermaid source</h2>
          <p className="max-w-[68ch] leading-relaxed text-ink-2">
            This is the text the flowchart is drawn from. Paste it into any Mermaid editor to change it, or keep it next to your notes as{" "}
            <code className="wrap-anywhere">{diagram.id}.mmd</code>.
          </p>
          <details className="min-w-0">
            <summary className="w-fit max-w-full py-1 pr-2 text-sm font-semibold text-brand hover:text-brand-ink">
              {diagram.id}.mmd, {lineCount} {lineCount === 1 ? "line" : "lines"}
            </summary>
            {/* Focusable, so a long line can be scrolled into view from the keyboard. */}
            <pre
              className="mt-3 max-h-[30rem] overflow-auto rounded-xl border border-line bg-mist p-4 text-[0.82rem] leading-normal text-ink [tab-size:2] print:max-h-none print:overflow-visible print:whitespace-pre-wrap"
              tabIndex={0}
              role="region"
              aria-label={`Mermaid source of ${title}`}
            >
              <code className="text-[1em]">{source}</code>
            </pre>
          </details>
        </section>

        <nav className="grid grid-cols-[repeat(auto-fit,minmax(min(16rem,100%),1fr))] gap-3 border-t border-line pt-6 print:hidden" aria-label="Other diagrams">
          {previous ? <PagerLink diagram={previous} label="Previous diagram" /> : null}
          {next ? <PagerLink diagram={next} label="Next diagram" /> : null}
          <Link to="/diagrams" className="col-span-full justify-self-start text-sm">
            All diagrams
          </Link>
        </nav>
      </div>
    </Sheet>
  );
}
