/**
 * What a finished run adds up to: the score as a ring, a bar for each module with the 80% pass mark drawn in,
 * and the questions missed with the points that were not hit.
 */
import { ChartNoAxesColumn, CircleAlert, CircleCheck, X } from "lucide-react";
import { useEffect, useId, useRef, type ReactNode } from "react";
import { PASS_MARK } from "../../../lib/study.ts";
import { Bars, InlineText, Panel, Ring } from "../../../ui/index.ts";
import { CAPTION } from "./parts.tsx";
import { questionNumber, runScore, sectionShort, tallyBars, tallyResults, type RunResult } from "./run.ts";

const PASS_PERCENT = Math.round(PASS_MARK * 100);

// The summary's own blocks, one under another. It stops clear of the top bar when it is scrolled to.
const SUMMARY = "grid min-w-0 scroll-mt-16 gap-4";
const LINE = "text-xl font-semibold tabular-nums text-ink";
const ACTIONS = "flex flex-wrap gap-2";

export function RunSummary({
  results,
  title,
  actions,
  passAt,
  byModule = true,
}: {
  results: RunResult[];
  title: string;
  actions?: ReactNode;
  /** A pass mark of its own, in answers: the catalog check passes at 18 of 20. Without it the mark is 80% of what was asked. */
  passAt?: { needed: number; of: number };
  /** Draw the bar for each module. Off for a run that is not about modules. */
  byModule?: boolean;
}) {
  const headingId = useId();
  const heading = useRef<HTMLHeadingElement>(null);
  const score = runScore(results);
  const missed = results.filter((result) => !result.passed);
  const met = passAt ? score.total >= passAt.of && score.passed >= passAt.needed : score.meetsPassMark;
  const markWords = passAt ? `${met ? "At" : "Under"} the pass mark of ${passAt.needed} of ${passAt.of}` : `${met ? "At" : "Under"} the ${PASS_PERCENT}% pass mark`;

  // The run has just been replaced by this summary: keyboard and screen-reader users land on its title.
  useEffect(() => {
    heading.current?.focus({ preventScroll: true });
    heading.current?.closest("section")?.scrollIntoView?.({ block: "nearest" });
  }, []);

  if (results.length === 0) {
    return (
      <section className={SUMMARY} aria-labelledby={headingId}>
        <h2 id={headingId} ref={heading} tabIndex={-1} className="rounded-lg">
          {title}
        </h2>
        <p className={LINE}>Nothing was answered, so nothing was saved.</p>
        {actions ? <div className={ACTIONS}>{actions}</div> : null}
      </section>
    );
  }

  return (
    <section className={SUMMARY} aria-labelledby={headingId}>
      <div className="flex flex-wrap items-center gap-x-6 gap-y-4">
        <Ring value={score.passed} max={passAt ? Math.max(passAt.of, score.total) : score.total} label="Passed" tone={met ? "stamp" : "redline"} size={104} />
        <div className="grid min-w-0 gap-1">
          <h2 id={headingId} ref={heading} tabIndex={-1} className="rounded-lg">
            {title}
          </h2>
          <p className={LINE} role="status">
            {score.passed} of {score.total} passed, {score.percent}%.
          </p>
          <p className="inline-flex items-center gap-1.5 text-sm font-semibold text-redline data-[met=true]:text-stamp" data-met={met ? "true" : "false"}>
            {met ? <CircleCheck size={16} aria-hidden="true" /> : <CircleAlert size={16} aria-hidden="true" />}
            {markWords}
          </p>
        </div>
      </div>

      {byModule ? (
        <Panel title="By module" icon={ChartNoAxesColumn}>
          <Bars rows={tallyBars(tallyResults(results))} unit="%" />
          <p className={CAPTION}>The line on each bar is the {PASS_PERCENT}% pass mark.</p>
        </Panel>
      ) : null}

      {missed.length > 0 ? (
        <Panel title={`Missed: ${missed.length}`} icon={X} tone="redline">
          <ul className="grid divide-y divide-line-2">
            {missed.map((result) => (
              <li key={result.item.key}>
                <details className="group">
                  {/* The summary draws its own marker: a small arrow that turns when the question is opened. */}
                  <summary className="relative grid list-none gap-0.5 rounded-lg py-2 pr-2 pl-6 before:absolute before:top-4 before:left-1.5 before:size-[0.45rem] before:-rotate-45 before:border-r-2 before:border-b-2 before:border-brand before:transition-transform before:content-[''] group-open:before:rotate-45 hover:bg-brand-tint [&::-webkit-details-marker]:hidden">
                    <span className="text-xs font-semibold text-redline">
                      {result.item.where
                        ? `${result.item.where}${result.item.group ? `, ${result.item.group.toLowerCase()}` : ""}`
                        : `${sectionShort(result.item.sectionId)}${result.item.kind === "pattern" ? ", pattern" : `, question ${questionNumber(result.item.questionId ?? "")}`}`}
                    </span>
                    <span className="leading-snug wrap-anywhere text-ink">
                      <InlineText text={result.item.prompt} />
                    </span>
                  </summary>
                  {result.timedOut ? <p className="pl-6 text-sm font-semibold text-redline">The clock ran out.</p> : null}
                  {result.missed.length > 0 ? (
                    // The handbook's own words, in the reading face; a bold lead-in stays in the interface face.
                    <ul
                      className="grid list-disc gap-1 pt-1 pr-2 pb-3 pl-[2.6rem] font-serif leading-normal text-ink [&_strong]:font-sans [&_strong]:text-sm [&_strong]:font-bold"
                      aria-label="Points not hit"
                    >
                      {result.missed.map((point, i) => (
                        <li key={i}>
                          <InlineText text={point} />
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </details>
              </li>
            ))}
          </ul>
        </Panel>
      ) : (
        <p className="inline-flex items-center gap-2 font-semibold text-stamp">
          <CircleCheck size={18} aria-hidden="true" />
          Nothing missed.
        </p>
      )}

      {actions ? <div className={ACTIONS}>{actions}</div> : null}
    </section>
  );
}
