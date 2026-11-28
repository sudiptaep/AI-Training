import { useEffect, useId, useMemo, useRef, useState } from "react";
import { askClaude, useScreenContext } from "../../lib/chat.ts";
import { MODULE_EXAMPLE_SECTION, getSection, moduleExample, pageLabel } from "../../lib/content.ts";
import { Button, ButtonLink, CopyButton, EmptyState, Markdown, Sheet, cx, downloadText, extractOutline, type TitleBlockCell } from "../../ui/index.ts";
import { countWords, currentHeading, nestOutline, readingLine, readingMinutes, splitTitle, type OutlineGroup } from "./outline.ts";

// A link in the "On this page" list. Where the reader is, it is tinted, like the current page in the app's contents.
const OUTLINE_LINK =
  "block rounded-lg py-1.5 pr-3 leading-snug no-underline transition-colors hover:bg-mist hover:text-ink aria-[current=location]:bg-brand-tint aria-[current=location]:text-brand-ink";
// A part of the document, and a heading inside a part.
const OUTLINE_PART = "pl-3 text-sm font-semibold text-ink";
const OUTLINE_SUB = "pl-6 text-xs font-medium text-ink-2";

const SCREEN_LABEL = "Complete module example";
/** The name `npm run export` gives the same file in deliverables/, so a download and an export are recognisably one document. */
const FILE_NAME = "module-4-rag-architecture-complete.md";

/** The complete module example: Module 4 written out as a full study guide, made to be copied. */
export function ModuleExamplePage() {
  const markdown = moduleExample?.trim() ? moduleExample : null;
  const source = getSection(MODULE_EXAMPLE_SECTION);
  const moduleName = source?.number ? `Module ${source.number}` : "Module 4";
  const handbookPath = `/handbook/${MODULE_EXAMPLE_SECTION}`;

  useScreenContext(markdown ? { kind: "module-example" } : null, SCREEN_LABEL);

  if (!markdown) {
    return (
      <EmptyState
        level={1}
        title="The complete module example is not here yet"
        action={
          <ButtonLink to={handbookPath} variant="primary">
            Open the handbook's {moduleName}
          </ButtonLink>
        }
      >
        This page shows the file <code>content/module-example.md</code>, and that file is missing or empty. Once it is added, the study guide appears here.
        Until then, the handbook's own {moduleName} covers the same ground.
      </EmptyState>
    );
  }

  return (
    <ExampleSheet
      markdown={markdown}
      basedOn={source ? `${moduleName}, ${pageLabel(source.pages)}` : "Module 4, pages 9-12"}
      moduleName={moduleName}
      handbookPath={handbookPath}
    />
  );
}

function ExampleSheet({
  markdown,
  basedOn,
  moduleName,
  handbookPath,
}: {
  markdown: string;
  basedOn: string;
  moduleName: string;
  handbookPath: string;
}) {
  const sideTitleId = useId();
  const doc = useMemo(() => {
    const { title, body } = splitTitle(markdown);
    const words = countWords(markdown);
    const outline = extractOutline(body);
    return { title, body, words, minutes: readingMinutes(words), groups: nestOutline(outline), ids: outline.map((item) => item.id) };
  }, [markdown]);
  const current = useCurrentHeading(doc.ids);
  useHashOnArrival();

  // The list beside the text scrolls by itself when it is taller than the window: keep the marked entry in sight.
  const side = useRef<HTMLElement>(null);
  useEffect(() => {
    const nav = side.current;
    const link = nav?.querySelector("a[aria-current]");
    if (!nav || !link) return;
    const box = nav.getBoundingClientRect();
    const rect = link.getBoundingClientRect();
    if (rect.top < box.top) nav.scrollTop -= box.top - rect.top;
    else if (rect.bottom > box.bottom) nav.scrollTop += rect.bottom - box.bottom;
  }, [current]);

  const titleBlock: TitleBlockCell[] = [
    { label: "Based on", value: basedOn },
    { label: "Length", value: `${doc.words.toLocaleString("en")} words` },
    { label: "Reading time", value: `About ${doc.minutes} ${doc.minutes === 1 ? "minute" : "minutes"}` },
    { label: "Format", value: "Markdown" },
  ];

  return (
    <Sheet
      kicker="Complete module example"
      title={doc.title ?? `${moduleName}, complete edition`}
      lede={`This is the handbook's ${moduleName} rewritten as a full study guide, in simple steps. Study from it as it is, or copy it and use it as the template for writing up the other modules.`}
      titleBlock={titleBlock}
      actions={
        <>
          <CopyButton text={markdown} variant="primary" size="md">
            Copy as Markdown
          </CopyButton>
          <Button onClick={() => downloadText(FILE_NAME, markdown, "text/markdown;charset=utf-8")}>Download Markdown</Button>
          <ButtonLink to={handbookPath}>Open the handbook's {moduleName}</ButtonLink>
          <Button onClick={() => askClaude({ context: { kind: "module-example" }, label: SCREEN_LABEL })}>Ask Claude</Button>
        </>
      }
    >
      {/* The frame is measured, not the window: the column narrows when the Ask Claude dock opens. */}
      <div className="@container">
        <div className="grid grid-cols-[minmax(0,1fr)] gap-6 @min-[46rem]:grid-cols-[minmax(0,1fr)_13rem] @min-[46rem]:items-start @min-[46rem]:gap-x-8 print:block">
          {doc.groups.length > 0 ? (
            <>
              {/* Narrow column: a list the reader opens, above the text. */}
              <details className="group rounded-xl border border-line @min-[46rem]:hidden print:hidden">
                <summary className="p-3 text-sm font-semibold text-ink group-open:border-b group-open:border-line">On this page</summary>
                <nav className="p-2" aria-label="On this page">
                  <Contents groups={doc.groups} current={current} />
                </nav>
              </details>
              {/* Wide column: the same list, always open, staying beside the text and scrolling by itself when it is taller than the window. */}
              <nav
                ref={side}
                className="sticky top-17 col-start-2 row-start-1 hidden max-h-[calc(100vh-5.25rem)] overflow-y-auto overscroll-contain border-l border-line pl-3 @min-[46rem]:block print:hidden"
                aria-labelledby={sideTitleId}
              >
                <h2 id={sideTitleId} className="px-3 pb-2 text-sm font-semibold tracking-normal text-ink-2">
                  On this page
                </h2>
                <Contents groups={doc.groups} current={current} />
              </nav>
            </>
          ) : null}
          <div className="min-w-0 @min-[46rem]:col-start-1 @min-[46rem]:row-start-1">
            <Markdown>{doc.body}</Markdown>
          </div>
        </div>
      </div>
    </Sheet>
  );
}

function Contents({ groups, current }: { groups: OutlineGroup[]; current: string | null }) {
  const link = (id: string, text: string, look: string) => (
    <a href={`#${id}`} className={cx(OUTLINE_LINK, look)} aria-current={current === id ? "location" : undefined}>
      {text}
    </a>
  );
  return (
    <ul className="grid gap-1">
      {groups.map((group, i) => (
        <li key={i}>
          {link(group.item.id, group.item.text, OUTLINE_PART)}
          {group.children.length > 0 ? (
            <ul>
              {group.children.map((child, j) => (
                <li key={j}>{link(child.id, child.text, OUTLINE_SUB)}</li>
              ))}
            </ul>
          ) : null}
        </li>
      ))}
    </ul>
  );
}

/** The heading the reader has scrolled to, so the contents list can mark the place. */
function useCurrentHeading(ids: string[]): string | null {
  const [current, setCurrent] = useState<string | null>(null);
  const key = ids.join("|");

  useEffect(() => {
    const list = key ? key.split("|") : [];
    if (list.length === 0) return;
    let frame = 0;
    const px = (value: string) => Number.parseFloat(value) || 0;
    const measure = () => {
      frame = 0;
      const headings = list.flatMap((id) => {
        const element = document.getElementById(id);
        return element ? [element] : [];
      });
      const tops = headings.map((element) => ({ id: element.id, top: element.getBoundingClientRect().top }));
      // A heading counts once it is at the reading line: a little below where a contents link lands it.
      // That place is read from the styles, so the marker stays right if the top bar or the spacing changes.
      const root = getComputedStyle(document.documentElement);
      const first = headings[0];
      const line = readingLine(px(root.scrollPaddingTop), first ? px(getComputedStyle(first).scrollMarginTop) : 0, px(root.fontSize) * 2);
      // At the very end of the page a short last part never reaches the reading line, so it is marked by rule.
      const atEnd = window.scrollY > 0 && window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2;
      const last = tops[tops.length - 1];
      setCurrent(atEnd && last ? last.id : currentHeading(tops, line));
    };
    const onMove = () => {
      frame ||= requestAnimationFrame(measure);
    };
    measure();
    window.addEventListener("scroll", onMove, { passive: true });
    window.addEventListener("resize", onMove);
    return () => {
      if (frame) cancelAnimationFrame(frame);
      window.removeEventListener("scroll", onMove);
      window.removeEventListener("resize", onMove);
    };
  }, [key]);

  return current;
}

/** Opening the page with a heading in the address (a shared or reloaded link) goes to that heading. */
function useHashOnArrival() {
  useEffect(() => {
    let id = "";
    try {
      id = decodeURIComponent(window.location.hash.slice(1));
    } catch {
      return;
    }
    if (!id) return;
    // One frame later, after the app shell has put the new page at the top.
    const frame = requestAnimationFrame(() => document.getElementById(id)?.scrollIntoView());
    return () => cancelAnimationFrame(frame);
  }, []);
}
