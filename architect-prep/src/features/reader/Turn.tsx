/**
 * Cards that test the learner: the prompt is on show, the answer is covered until the card is turned.
 *
 *   const deck = useTurned(rows.length);
 *   <TurnBar deck={deck} noun="cards" hint="Say it first, then turn the card." />
 *   <TurnCard name="Router" turned={deck.isTurned(0)} onTurn={() => deck.toggle(0)}> the answer </TurnCard>
 *   <TurnLine label="Answer pointer"> one covered line inside a card that is otherwise open </TurnLine>
 *
 * A covered answer is not in the page at all, so a screen reader meets the prompt first too. The button says
 * whether its card is turned (aria-expanded), and the answer follows it in reading order.
 */
import { Eye, EyeOff, Quote, RotateCw, type LucideIcon } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { useId, useState, type ReactNode } from "react";
import { Button, Ring, cx } from "../../ui/index.ts";
import type { Deck } from "./useTurned.ts";

// The small pill on a card or a line that says what a press will do: "Turn" or "Cover". It lights up with its button.
const PILL =
  "inline-flex items-center gap-1 rounded-full border border-line bg-paper px-2 py-0.5 text-xs font-semibold leading-normal whitespace-nowrap transition-colors group-hover/turn:border-brand-line group-hover/turn:bg-brand-tint";

/** The answer coming into view: it swings down from its top edge, once, when the card is turned. */
export function Flap({ id, className, children }: { id?: string; className?: string; children: ReactNode }) {
  const calm = useReducedMotion();
  return (
    <motion.div
      id={id}
      className={className}
      initial={calm ? false : { rotateX: -70, opacity: 0 }}
      animate={{ rotateX: 0, opacity: 1 }}
      transition={{ duration: 0.32, ease: [0.2, 0.7, 0.2, 1] }}
      style={{ originY: 0, transformPerspective: 900 }}
    >
      {children}
    </motion.div>
  );
}

/** How many cards are turned, with "Show all" and "Cover all". `noun` names the cards in the spoken count. */
export function TurnBar({ deck, hint, noun = "cards" }: { deck: Deck; hint: string; noun?: string }) {
  const all = deck.count === deck.total;
  const none = deck.count === 0;
  return (
    <div className="flex flex-wrap items-center gap-x-6 gap-y-3 rounded-xl border border-line-2 bg-mist px-4 py-3 print:hidden" role="group" aria-label={`Turn the ${noun}`}>
      <Ring value={deck.count} max={deck.total} label="Turned" size={64} tone={all ? "stamp" : "brand"} />
      <p className="max-w-[46ch] flex-[1_1_14rem] text-sm leading-snug text-ink-2">{hint}</p>
      {/* The ring is a picture; this line is what a screen reader hears when a card turns. */}
      <p className="visually-hidden" role="status">
        {deck.count} of {deck.total} {noun} turned
      </p>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" aria-disabled={all} onClick={all ? undefined : deck.showAll}>
          <Eye size={15} aria-hidden="true" />
          Show all
        </Button>
        <Button size="sm" aria-disabled={none} onClick={none ? undefined : deck.coverAll}>
          <EyeOff size={15} aria-hidden="true" />
          Cover all
        </Button>
      </div>
    </div>
  );
}

/**
 * One card. Covered, the whole card is the button and shows only `name`. Turned, the answer sits under the name,
 * where its text can be selected. `mark` is a small figure before the name, such as the card's number.
 */
export function TurnCard({
  name,
  turned,
  onTurn,
  children,
  mark,
  headingLevel = 3,
}: {
  name: ReactNode;
  turned: boolean;
  onTurn: () => void;
  children: ReactNode;
  mark?: ReactNode;
  headingLevel?: 2 | 3 | 4;
}) {
  const answer = useId();
  const Heading = `h${headingLevel}` as "h2" | "h3" | "h4";
  return (
    <div className="group/card relative grid h-full min-w-0 grid-rows-[auto_minmax(0,1fr)] rounded-xl border border-line bg-paper" data-turned={turned ? "true" : "false"}>
      <Heading className="text-base leading-snug">
        <button
          type="button"
          className={cx(
            "group/turn grid w-full items-baseline gap-x-3 gap-y-2 rounded-xl px-4 py-3 text-left",
            mark ? "grid-cols-[auto_minmax(0,1fr)_auto]" : "grid-cols-[minmax(0,1fr)_auto]",
            // Covered, a press anywhere on the card turns it. Turned, only the name does, so the answer can be selected.
            !turned && "after:absolute after:inset-0 after:content-['']",
          )}
          aria-expanded={turned}
          aria-controls={turned ? answer : undefined}
          onClick={onTurn}
        >
          {mark ? (
            <span className="font-mono text-xs font-semibold tabular-nums text-ink-3" aria-hidden="true">
              {mark}
            </span>
          ) : null}
          <span className="min-w-0 wrap-anywhere">{name}</span>
          <span className={cx(PILL, turned ? "text-ink-2" : "text-brand")} aria-hidden="true">
            {turned ? <EyeOff size={13} /> : <RotateCw size={13} />}
            {turned ? "Cover" : "Turn"}
          </span>
        </button>
      </Heading>
      {turned ? (
        // A turned face is plain paper.
        <Flap id={answer} className="grid min-w-0 content-start gap-2 px-4 pb-4">
          {children}
        </Flap>
      ) : (
        // A covered face is hatched, the way a drawing marks a part that is cut away.
        <div className="mx-4 mb-4 min-h-12 rounded-lg border border-dashed border-line bg-mist bg-hatch transition-colors group-hover/card:border-brand-line" aria-hidden="true" />
      )}
    </div>
  );
}

/** One covered line inside a card: a small button that names what is under it, and the text it turns up. */
export function TurnLine({ label, icon: Icon = Quote, describedBy, children }: { label: ReactNode; icon?: LucideIcon; describedBy?: string; children: ReactNode }) {
  const [turned, setTurned] = useState(false);
  const region = useId();
  return (
    <div className="grid min-w-0 justify-items-start gap-2">
      <button
        type="button"
        className="group/turn inline-flex min-h-8 items-center gap-1.5 rounded-lg py-0.5 pr-1 text-left text-sm font-semibold leading-snug text-brand transition-colors hover:text-brand-ink"
        aria-expanded={turned}
        aria-controls={turned ? region : undefined}
        aria-describedby={describedBy}
        onClick={() => setTurned(!turned)}
      >
        <Icon size={14} aria-hidden="true" />
        <span>{label}</span>
        <span className={PILL} aria-hidden="true">
          {turned ? "Cover" : "Turn"}
        </span>
      </button>
      {turned ? (
        <Flap id={region} className="min-w-0 justify-self-stretch">
          {children}
        </Flap>
      ) : null}
    </div>
  );
}
