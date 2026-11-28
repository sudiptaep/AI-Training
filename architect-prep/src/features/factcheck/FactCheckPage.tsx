import { CircleAlert, CircleCheck, CircleHelp, ExternalLink, History, MessageSquareQuote, PencilLine, type LucideIcon } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { VERDICT_WORDS, factCheckOrder, factCheckToMarkdown, longDay } from "../../../shared/render.ts";
import { factCheck, getSection, needsCare, sectionLabel, wasCorrected, type FactCheckItem, type FactVerdict } from "../../lib/content.ts";
import { ButtonLink, CopyButton, EmptyState, Sheet, TONE, cx, ui, type TitleBlockCell, type Tone } from "../../ui/index.ts";
import { countsOf, filtersFor, shown, type Filter } from "./factModel.ts";

/** How each verdict looks: its tone, its icon, and the chip's classes written out whole. */
const LOOK: Record<FactVerdict, { tone: Tone; icon: LucideIcon; chip: string; edge: string }> = {
  holds: { tone: "stamp", icon: CircleCheck, chip: "border-stamp-line bg-stamp-tint text-stamp", edge: "border-l-stamp" },
  imprecise: { tone: "ochre", icon: CircleAlert, chip: "border-ochre-line bg-ochre-tint text-ochre", edge: "border-l-ochre" },
  outdated: { tone: "redline", icon: History, chip: "border-redline-line bg-redline-tint text-redline", edge: "border-l-redline" },
  wrong: { tone: "redline", icon: CircleAlert, chip: "border-redline-line bg-redline-tint text-redline", edge: "border-l-redline" },
  unconfirmed: { tone: "sky", icon: CircleHelp, chip: "border-sky-line bg-sky-tint text-sky", edge: "border-l-sky" },
};

/** The verdicts in the order the strip and the legend show them: what was flagged first. */
const ORDER: FactVerdict[] = ["wrong", "outdated", "imprecise", "unconfirmed", "holds"];

const CHIP = "inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-bold whitespace-nowrap";
const QUOTE = "rounded-lg border border-l-4 border-line px-4 py-3";

function VerdictChip({ verdict }: { verdict: FactVerdict }) {
  const { icon: Icon, chip } = LOOK[verdict];
  return (
    <span className={cx(CHIP, chip)}>
      <Icon size={14} aria-hidden="true" />
      {VERDICT_WORDS[verdict]}
    </span>
  );
}

/** One statement: what the handbook said, what it says now, what is true, what to say, and where that comes from. */
function Fact({ item }: { item: FactCheckItem }) {
  const section = getSection(item.sectionId);
  const look = LOOK[item.verdict];
  return (
    <article id={item.id} tabIndex={-1} className={cx(ui.card, "@container/fact grid min-w-0 scroll-mt-20 grid-cols-[minmax(0,1fr)] gap-4 p-5 outline-none target:border-brand focus-visible:border-brand")} aria-labelledby={`${item.id}-title`}>
      <header className="flex min-w-0 flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div className="grid min-w-0 justify-items-start gap-1.5">
          <p className="flex flex-wrap gap-1.5">
            <VerdictChip verdict={item.verdict} />
            {item.corrected ? (
              <span className={cx(CHIP, "border-stamp-line bg-stamp-tint text-stamp")}>
                <PencilLine size={14} aria-hidden="true" />
                Corrected in the handbook
              </span>
            ) : null}
          </p>
          <h2 id={`${item.id}-title`} className="text-lg">
            {item.topic}
          </h2>
        </div>
        <Link to={`/handbook/${item.sectionId}?view=text`} className="min-w-0 text-xs font-semibold">
          {section ? sectionLabel(section) : item.sectionId}, page {item.page}
        </Link>
      </header>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 @min-[44rem]/fact:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <div className="grid content-start gap-3">
          <figure className={cx(QUOTE, "bg-mist", look.edge)}>
            <figcaption className={ui.label}>{item.corrected ? "The PDF says" : "The handbook says"}</figcaption>
            <blockquote className={cx("mt-1 font-serif text-[1.02rem] leading-relaxed", item.corrected ? "text-ink-2" : "text-ink")}>{item.handbook}</blockquote>
          </figure>
          {item.corrected ? (
            <figure className={cx(QUOTE, "border-l-stamp bg-paper")}>
              <figcaption className={ui.label}>The handbook in the app now says</figcaption>
              <blockquote className="mt-1 font-serif text-[1.02rem] leading-relaxed text-ink">{item.corrected}</blockquote>
            </figure>
          ) : null}
        </div>

        <div className="grid content-start gap-3">
          <div>
            <p className={ui.label}>What is true now</p>
            <p className="mt-1 text-[0.95rem] leading-relaxed text-ink">{item.now}</p>
          </div>
          <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-3 rounded-lg border border-brand-line bg-brand-tint px-4 py-3">
            <MessageSquareQuote size={18} className="mt-0.5 text-brand" aria-hidden="true" />
            <div>
              <p className="text-xs font-bold text-brand-ink">Say it like this</p>
              <p className="mt-0.5 text-[0.95rem] leading-relaxed font-medium text-ink">{item.say}</p>
            </div>
          </div>
        </div>
      </div>

      <footer className="grid gap-2 border-t border-line-2 pt-3">
        {item.sources.length > 0 ? (
          <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs" aria-label="Sources">
            {item.sources.map((source) => (
              <li key={source.url} className="max-w-full min-w-0">
                <a href={source.url} target="_blank" rel="noreferrer" className="inline-flex max-w-full items-baseline gap-1 font-semibold">
                  <span className="truncate">{source.title}</span>
                  <ExternalLink size={11} className="flex-none translate-y-px" aria-hidden="true" />
                  <span className="visually-hidden">(opens in a new tab)</span>
                </a>
                <span className="ml-1.5 text-ink-3">{[source.publisher, source.year].filter(Boolean).join(", ")}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-xs text-ink-2">No source that settles this could be opened.</p>
        )}
        <p className="text-xs text-ink-2">
          <span className="font-semibold text-ink">Confidence: {item.confidence}.</span> {item.note ?? ""}
        </p>
      </footer>
    </article>
  );
}

/**
 * The handbook's statements that were checked against current sources: what holds, what was loose or had moved,
 * and what the app's handbook now says in its place. The PDF is quoted as it is and is never changed.
 */
export function FactCheckPage() {
  const [filter, setFilter] = useState<Filter>("all");
  const { hash } = useLocation();
  const items = useMemo(() => (factCheck ? factCheckOrder(factCheck) : []), []);
  const counts = useMemo(() => countsOf(items), [items]);
  const filters = useMemo(() => filtersFor(items), [items]);
  const wanted = hash.slice(1);

  // A link to one statement (from a search result, a section, or Claude) lands on it, whatever filter was left on.
  useEffect(() => {
    if (!wanted || !items.some((item) => item.id === wanted)) return;
    setFilter("all");
    const frame = requestAnimationFrame(() => {
      const target = document.getElementById(wanted);
      target?.scrollIntoView?.({ block: "start" });
      target?.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(frame);
  }, [wanted, items]);

  if (!factCheck) {
    return (
      <EmptyState level={1} title="No fact check has been run" action={<ButtonLink to="/">Go to the plan</ButtonLink>}>
        The file <code>content/fact-check.json</code> does not exist yet.
      </EmptyState>
    );
  }

  const corrected = items.filter(wasCorrected).length;
  const open = items.filter(needsCare).length;
  const titleBlock: TitleBlockCell[] = [
    { label: "Checked on", value: longDay(factCheck.checkedOn) },
    { label: "Statements", value: items.length },
    { label: "Corrected", value: factCheck.correctedOn && corrected > 0 ? `${corrected}, on ${longDay(factCheck.correctedOn)}` : corrected },
    { label: "Still to correct", value: open },
  ];
  const list = shown(items, filter);

  return (
    <Sheet
      title="Handbook fact check"
      kicker="Checked against current sources"
      lede={
        corrected > 0
          ? "Statements of the handbook that a review flagged, each checked against the vendor, the standard or the paper. Where one was loose or had moved, the handbook in this app now carries the corrected wording; the PDF is quoted here as it was."
          : "Statements of the handbook that a review flagged, each checked against the vendor, the standard or the paper."
      }
      titleBlock={titleBlock}
      actions={
        <CopyButton text={() => factCheckToMarkdown(factCheck!)} size="md">
          Copy as Markdown
        </CopyButton>
      }
    >
      <div className="grid grid-cols-[minmax(0,1fr)] gap-6">
        <section className={cx(ui.band, "grid gap-4 p-5")} aria-label="Summary">
          {/* One strip, a part for each verdict, as wide as its share. */}
          <div
            className="flex h-3 overflow-hidden rounded-full bg-paper"
            role="img"
            aria-label={ORDER.filter((verdict) => counts[verdict] > 0)
              .map((verdict) => `${counts[verdict]} ${VERDICT_WORDS[verdict].toLowerCase()}`)
              .join(", ")}
          >
            {ORDER.filter((verdict) => counts[verdict] > 0).map((verdict) => (
              <span key={verdict} className={cx("h-full border-r-2 border-paper last:border-r-0", TONE[LOOK[verdict].tone].bg)} style={{ width: `${(counts[verdict] / items.length) * 100}%` }} />
            ))}
          </div>
          <ul className="flex flex-wrap gap-x-6 gap-y-2">
            {ORDER.filter((verdict) => counts[verdict] > 0).map((verdict) => (
              <li key={verdict} className="flex items-baseline gap-2">
                <span className={cx(ui.figure, "text-3xl", TONE[LOOK[verdict].tone].text)}>{counts[verdict]}</span>
                <span className="text-sm font-semibold text-ink-2">{VERDICT_WORDS[verdict].toLowerCase()}</span>
              </li>
            ))}
          </ul>
          <p className="max-w-[72ch] text-sm text-ink-2">
            {corrected > 0 ? (
              <>
                <strong className="font-bold text-ink">
                  {open === 0 ? `All ${corrected} that did not hold are corrected in the handbook` : `${corrected} corrected in the handbook, ${open} still to correct`}.
                </strong>{" "}
              </>
            ) : null}
            Prices, product names, protocol versions and regulations move. The facts here were right on {longDay(factCheck.checkedOn)}: check the dated ones again in the week of an interview.
          </p>
        </section>

        <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Which statements to show">
          {filters.map(({ id, label, count }) => (
            <button
              key={id}
              type="button"
              aria-pressed={filter === id}
              onClick={() => setFilter(id)}
              className="inline-flex items-center gap-2 rounded-full border border-line bg-paper px-3.5 py-1.5 text-sm font-semibold text-ink-2 transition-colors hover:border-brand-line hover:text-ink aria-pressed:border-brand-line aria-pressed:bg-brand-tint aria-pressed:text-brand-ink"
            >
              {label}
              <span className="tabular-nums text-ink-3">{count}</span>
            </button>
          ))}
          <p className="visually-hidden" role="status">
            Showing {list.length} of {items.length} statements.
          </p>
        </div>

        <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
          {list.map((item) => (
            <Fact key={item.id} item={item} />
          ))}
        </div>
      </div>
    </Sheet>
  );
}
