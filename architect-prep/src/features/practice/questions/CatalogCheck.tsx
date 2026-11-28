/**
 * The catalog check, as the second thing the re-ask page runs (the revised plan, weeks 10 and 11): twenty names
 * drawn at random from the handbook's pattern catalog, twenty seconds each, passing at 18 of 20. Below it, the
 * checks run so far against that mark, and the learner's own trade-off for the six classic-architecture names.
 */
import { CalendarClock, Clock, Dices, Layers, ListChecks, PencilLine, Play, Scale, Target } from "lucide-react";
import { useId, useState, type FormEvent } from "react";
import { setCustomPointer, type Study } from "../../../lib/study.ts";
import { Bars, Button, Panel, Reveal, Ring, Tag, cx, ui, type BarRow } from "../../../ui/index.ts";
import {
  CATALOG_COUNT,
  CATALOG_MINUTES,
  CATALOG_PASS,
  CATALOG_SECONDS,
  CATALOG_WEEKS,
  bestCatalog,
  catalogItems,
  catalogMet,
  catalogSessions,
  catalogSpread,
  classicNames,
  drawCatalog,
  ownTradeOff,
  tradeOffKey,
  tradeOffsWritten,
} from "./catalog.ts";
import { Band, BandButton, CAPTION, FACT, STACK, formatDay } from "./parts.tsx";
import type { RunItem } from "./run.ts";

export function CatalogCheck({ study, week, onStart }: { study: Study; week: number | null; onStart: (items: RunItem[]) => void }) {
  const [draw, setDraw] = useState(0);
  const sessions = catalogSessions(study);
  // Every check that is run moves the draw on, so the next sitting never meets the same twenty.
  const seed = `catalog:${sessions.length}:${draw}`;
  const names = drawCatalog(seed);
  const best = bestCatalog(study);
  const written = tradeOffsWritten(study.customPointers);
  const inItsWeeks = week !== null && CATALOG_WEEKS.includes(week);

  const rows: BarRow[] = sessions.map((session, i) => ({
    label: `Check ${i + 1}, ${formatDay(session.at)}`,
    value: session.clean,
    max: CATALOG_COUNT,
    mark: CATALOG_PASS,
    tone: catalogMet(session) ? "stamp" : session.asked < CATALOG_COUNT ? "guide" : "redline",
    note: session.asked < CATALOG_COUNT ? `of ${session.asked} asked` : `of ${CATALOG_COUNT}`,
  }));

  return (
    <Reveal className={STACK}>
      <Band label="Catalog check">
        {/* What the check is and the set drawn for it, and the buttons beside them. One column on a narrow sheet. */}
        <div className="grid grid-cols-[minmax(0,1fr)_minmax(15rem,auto)] items-center gap-x-8 gap-y-4 @max-[50rem]/sheet:grid-cols-1">
          <div className="grid min-w-0 gap-4">
            <h2 className="flex flex-wrap items-baseline gap-x-3 gap-y-2">
              <span className={cx(ui.figure, "text-[clamp(3.2rem,2rem_+_7cqi,5rem)]")}>{CATALOG_COUNT}</span> names, {CATALOG_SECONDS} seconds each
            </h2>
            <ul className="flex flex-wrap gap-2">
              <li className={FACT}>
                <Scale size={15} aria-hidden="true" /> A use and one trade-off
              </li>
              <li className={FACT}>
                <Target size={15} aria-hidden="true" /> Pass at {CATALOG_PASS} of {CATALOG_COUNT}
              </li>
              <li className={FACT}>
                <Clock size={15} aria-hidden="true" /> About {CATALOG_MINUTES} minutes
              </li>
              {/* In weeks 10 and 11 the check is due, and its weeks are filled in. */}
              <li className={cx(FACT, "data-[now=true]:border-brand data-[now=true]:bg-brand-tint data-[now=true]:text-brand-ink")} data-now={inItsWeeks ? "true" : undefined}>
                <CalendarClock size={15} aria-hidden="true" /> Weeks {CATALOG_WEEKS.join(" and ")}
              </li>
            </ul>
            {/* Where the twenty come from, never which they are. */}
            <ul className="flex flex-wrap gap-1" aria-label="This set, by catalog row" key={seed}>
              {catalogSpread(names).map((entry) => (
                <li key={entry.category} className="inline-flex items-center gap-1.5 rounded-md border border-brand-line bg-paper py-1 pr-1 pl-2 text-xs font-semibold text-ink">
                  <span>{entry.category}</span>
                  <strong className="min-w-5 rounded bg-brand-tint px-1 text-center tabular-nums text-brand-ink">{entry.count}</strong>
                </li>
              ))}
            </ul>
          </div>

          <div className="grid content-center justify-items-stretch gap-3">
            {best ? (
              <div className="flex items-center gap-3">
                <Ring value={best.clean} max={CATALOG_COUNT} label="Best check" size={96} />
                <p className="text-sm font-semibold text-ochre data-[met=true]:text-stamp" data-met={catalogMet(best) ? "true" : "false"}>
                  {catalogMet(best) ? "Checkpoint met" : `${CATALOG_PASS} of ${CATALOG_COUNT} to pass`}
                </p>
              </div>
            ) : null}
            <BandButton onClick={() => onStart(catalogItems(names, study.customPointers))}>
              <Play size={18} aria-hidden="true" />
              Start the catalog check
            </BandButton>
            <Button variant="inverse" onClick={() => setDraw(draw + 1)}>
              <Dices size={16} aria-hidden="true" />
              Draw a different set
            </Button>
            <p className="visually-hidden" role="status">
              {draw > 0 ? `A different set is drawn: number ${draw + 1}.` : ""}
            </p>
          </div>
        </div>
      </Band>

      <Panel title="Your checks" icon={ListChecks} headingLevel={2}>
        {rows.length > 0 ? (
          <>
            <Bars rows={rows} />
            <p className={CAPTION}>
              The line on each bar is the pass mark, {CATALOG_PASS} of {CATALOG_COUNT}.
            </p>
          </>
        ) : (
          <p className={CAPTION}>No check run yet.</p>
        )}
      </Panel>

      <Panel
        title="Classic architecture: your trade-offs"
        icon={PencilLine}
        headingLevel={2}
        action={
          <Tag tone={written === classicNames.length ? "stamp" : "guide"}>
            {written} of {classicNames.length} written
          </Tag>
        }
      >
        <TradeOffs customPointers={study.customPointers} />
      </Panel>
    </Reveal>
  );
}

/**
 * The learner's own trade-off for each name of the catalog's classic-architecture row, which the handbook gives
 * none for. Once written, it is what that name is marked against in a check.
 */
function TradeOffs({ customPointers }: { customPointers: Record<string, string> }) {
  const fieldId = useId();
  const saved = classicNames.map((entry) => ownTradeOff(customPointers, entry));
  const [lines, setLines] = useState<string[]>(saved);
  const [note, setNote] = useState("");
  const tidy = (text: string) => text.replace(/\s+/g, " ").trim();
  const changed = lines.some((line, i) => tidy(line) !== saved[i]);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    classicNames.forEach((entry, i) => {
      if (tidy(lines[i] ?? "") !== saved[i]) setCustomPointer(tradeOffKey(entry), tidy(lines[i] ?? ""));
    });
    setNote("Your trade-offs are saved.");
  };

  if (classicNames.length === 0) return <p className={CAPTION}>The catalog has no classic-architecture row.</p>;

  return (
    <form className="grid min-w-0 gap-3" onSubmit={submit}>
      <ol className="grid gap-2">
        {classicNames.map((entry, i) => (
          // The line down its side turns green once a trade-off is saved for the name.
          <li
            key={entry.id}
            className="grid grid-cols-[13rem_minmax(0,1fr)] items-center gap-x-3 gap-y-1 border-l-2 border-line pl-3 data-[written=true]:border-stamp @max-[40rem]/sheet:grid-cols-1"
            data-written={saved[i] ? "true" : "false"}
          >
            <label className="inline-flex items-center gap-1.5 text-sm font-bold text-ink" htmlFor={`${fieldId}-${i}`}>
              <Layers className="flex-none text-brand" size={14} aria-hidden="true" />
              {entry.name}
            </label>
            <input
              id={`${fieldId}-${i}`}
              className={ui.field}
              type="text"
              value={lines[i] ?? ""}
              maxLength={160}
              placeholder="What it costs you"
              autoComplete="off"
              onChange={(event) => {
                setNote("");
                setLines(lines.map((value, at) => (at === i ? event.target.value : value)));
              }}
            />
          </li>
        ))}
      </ol>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <Button type="submit" size="sm" variant="secondary" disabled={!changed}>
          Save your trade-offs
        </Button>
        <p className="text-xs font-semibold text-stamp empty:hidden" role="status">
          {note}
        </p>
      </div>
    </form>
  );
}
