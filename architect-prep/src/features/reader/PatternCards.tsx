import { Crosshair, Scale, type LucideIcon } from "lucide-react";
import { InlineText, TONE, cx } from "../../ui/index.ts";
import { TurnBar, TurnCard } from "./Turn.tsx";
import { useTurned } from "./useTurned.ts";

type Row = { pattern: string; useWhen: string; tradeOff: string };

/** The two faces of a turned card: when to use the pattern is stamp green, what it costs is ochre. */
const FACE = { when: TONE.stamp, cost: TONE.ochre } as const;

function Face({ tone, icon: Icon, label, text }: { tone: "when" | "cost"; icon: LucideIcon; label: string; text: string }) {
  return (
    <div className={cx("grid gap-0.5 border-l-[3px] pl-3", FACE[tone].border)} data-tone={tone}>
      <dt className={cx("inline-flex items-center gap-1.5 text-xs font-semibold", FACE[tone].text)}>
        <Icon size={15} aria-hidden="true" />
        {label}
      </dt>
      <dd className="text-sm leading-snug text-ink wrap-anywhere">
        <InlineText text={text} />
      </dd>
    </div>
  );
}

/**
 * The handbook's pattern table as cards that test the learner. A card shows only the pattern's name until it is
 * turned; then it shows when to reach for the pattern and what it costs. That three-part answer is what the
 * handbook asks for in an interview. A turned card stays turned until it is covered again or the page is left.
 */
export function PatternCards({ rows }: { rows: Row[] }) {
  const deck = useTurned(rows.length);
  return (
    <div className="grid min-w-0 gap-4">
      <TurnBar deck={deck} hint="Say when you would use the pattern and what it costs. Then turn the card to check." />
      <ul className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,17rem),1fr))] gap-3">
        {rows.map((row, index) => (
          // A list item is as tall as its row, and the card inside it fills the item.
          <li key={index} className="grid min-w-0">
            <TurnCard name={<InlineText text={row.pattern} />} mark={String(index + 1).padStart(2, "0")} turned={deck.isTurned(index)} onTurn={() => deck.toggle(index)}>
              <dl className="grid gap-3">
                <Face tone="when" icon={Crosshair} label="Use when" text={row.useWhen} />
                <Face tone="cost" icon={Scale} label="Trade-off" text={row.tradeOff} />
              </dl>
            </TurnCard>
          </li>
        ))}
      </ul>
    </div>
  );
}
