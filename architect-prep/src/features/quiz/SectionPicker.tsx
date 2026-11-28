import type { SectionId } from "../../lib/content.ts";
import { sectionMastery, type Progress } from "../../lib/progress.ts";
import { Button, cx, ui } from "../../ui/index.ts";
import { countWord } from "./quizEngine.ts";
import { sectionName } from "./sectionNames.ts";

export type SectionRow = { id: SectionId; count: number };

/** The checkbox list behind "Chosen sections": every section that has questions, with its count and score. */
export function SectionPicker({
  id,
  rows,
  ticked,
  onChange,
  progress,
  unavailable,
}: {
  id: string;
  rows: readonly SectionRow[];
  ticked: ReadonlySet<SectionId>;
  onChange: (next: ReadonlySet<SectionId>) => void;
  progress: Progress;
  /** Sections the address asked for that have no questions, so their absence is explained. */
  unavailable: readonly SectionId[];
}) {
  const toggle = (sectionId: SectionId) => {
    const next = new Set(ticked);
    if (next.has(sectionId)) next.delete(sectionId);
    else next.add(sectionId);
    onChange(next);
  };

  return (
    <fieldset className={cx(ui.well, "mt-3 min-w-0 px-4 pt-3 pb-2")} id={id}>
      {/* The legend floats so that it shares a line with the two buttons. */}
      <legend className="float-left mt-1 text-sm font-bold text-ink">Sections to practise</legend>
      <div className="flex justify-end gap-1">
        <Button size="sm" variant="quiet" onClick={() => onChange(new Set(rows.map((row) => row.id)))} disabled={ticked.size === rows.length}>
          Tick all
        </Button>
        <Button size="sm" variant="quiet" onClick={() => onChange(new Set())} disabled={ticked.size === 0}>
          Clear all
        </Button>
      </div>
      {/* The list is its own container: where it is wide enough, each note moves to the end of its row. */}
      <ul className="@container clear-both mt-2 divide-y divide-line-2" role="list">
        {rows.map((row) => {
          const mastery = sectionMastery(progress, row.id);
          return (
            <li key={row.id}>
              <label className="grid cursor-pointer grid-cols-[auto_minmax(0,1fr)] items-start gap-x-3 py-2 @min-[34rem]:grid-cols-[auto_minmax(0,1fr)_auto] @min-[34rem]:items-baseline">
                <input type="checkbox" className="mt-0.5 size-4.5 cursor-[inherit] accent-brand" checked={ticked.has(row.id)} onChange={() => toggle(row.id)} />
                <span className="text-sm leading-snug font-medium text-ink">{sectionName(row.id).full}</span>
                <span className="col-start-2 text-xs text-ink-2 tabular-nums @min-[34rem]:col-start-auto @min-[34rem]:text-right">
                  {countWord(row.count, "question")}, {mastery.answered > 0 ? `${mastery.correct} right on the last try` : "none tried yet"}
                </span>
              </label>
            </li>
          );
        })}
      </ul>
      {unavailable.length > 0 ? (
        <p className="mt-2 mb-1 text-xs text-ink-2">
          Not listed because {unavailable.length === 1 ? "it has" : "they have"} no questions yet:{" "}
          {unavailable.map((sectionId) => sectionName(sectionId).full).join("; ")}.
        </p>
      ) : null}
    </fieldset>
  );
}
