import { useId } from "react";
import { InlineText, Tag, cx } from "../../ui/index.ts";
import type { SessionOption } from "./quizEngine.ts";

// One option: a paper card. Its border and ground carry its state, and the tags inside say the same in words.
const OPTION = "grid items-start gap-3 rounded-lg border py-3 pr-4 transition-colors";
// In a session the card holds a radio button, and the number key that chooses it where a keyboard is likely.
// The focus ring is drawn round the card, not the radio inside it.
const LIVE =
  "grid-cols-[auto_minmax(0,1fr)] pl-3 pointer-fine:grid-cols-[auto_auto_minmax(0,1fr)] has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-brand";
const LISTED = "grid-cols-[minmax(0,1fr)] pl-4";
const STATE = {
  open: "cursor-pointer border-line bg-paper hover:border-brand-line hover:bg-mist",
  chosen: "cursor-pointer border-brand bg-brand-tint",
  correct: "border-stamp bg-stamp-tint",
  wrong: "border-redline bg-redline-tint",
  other: "border-line bg-paper",
} as const;
type State = keyof typeof STATE;
// One width for the stem and the options, so their edges line up.
const MEASURE = "max-w-[44rem]";

/** The words that go with the colours: an option is never marked by colour alone. */
function Marks({ isKey, isChosen }: { isKey: boolean; isChosen: boolean }) {
  if (!isKey && !isChosen) return null;
  return (
    <span className="flex flex-wrap gap-2">
      {isChosen ? <Tag tone={isKey ? "stamp" : "redline"}>Your answer</Tag> : null}
      {isKey ? <Tag tone="stamp">Correct answer</Tag> : null}
    </span>
  );
}

const stateOf = (isKey: boolean, isChosen: boolean): State => (isKey ? "correct" : isChosen ? "wrong" : "other");
/** What an option says. One that was neither right nor chosen reads quieter once the answer is out. */
const textLook = (state: State) => cx("leading-normal wrap-anywhere", state === "other" ? "text-ink-2" : "text-ink");

/**
 * The question as a radio group: the stem is the legend, the options follow in this session's order.
 * While `revealedKey` is null the options can be chosen. Once it is set they lock, the keyed option is
 * stamped "Correct answer" and the learner's choice is marked "Your answer".
 * Each option carries data-option="<index>" so the session can move focus to it from the keyboard.
 */
export function QuestionOptions({
  stem,
  options,
  chosen,
  onChoose,
  revealedKey,
}: {
  stem: string;
  options: readonly SessionOption[];
  chosen: number | null;
  onChoose: (index: number) => void;
  revealedKey: number | null;
}) {
  const name = useId();
  const locked = revealedKey !== null;
  return (
    <fieldset className={cx(MEASURE, "min-w-0")}>
      {/* The legend floats so that it takes part in normal flow: it wraps and spaces like a paragraph. */}
      <legend className="float-left mb-4 w-full text-lg leading-snug font-semibold text-ink wrap-anywhere @min-[38rem]/quiz:text-xl [&_strong]:font-extrabold">
        <InlineText text={stem} />
      </legend>
      <div className="clear-both grid gap-2">
        {options.map((option, index) => {
          const isChosen = chosen === index;
          const isKey = revealedKey === index;
          const state: State = locked ? stateOf(isKey, isChosen) : isChosen ? "chosen" : "open";
          return (
            <label key={option.sourceIndex} className={cx(OPTION, LIVE, STATE[state])} data-option={index}>
              <input
                className="mt-0.5 size-4.5 cursor-[inherit] accent-brand focus-visible:outline-none"
                type="radio"
                name={name}
                value={index}
                checked={isChosen}
                disabled={locked}
                onChange={() => onChoose(index)}
              />
              <span
                className="hidden min-w-6 rounded-md border border-line bg-paper px-1 text-center font-mono text-xs leading-normal font-semibold text-ink-2 pointer-fine:block"
                aria-hidden="true"
              >
                {index + 1}
              </span>
              <span className="grid min-w-0 gap-2">
                <span className={textLook(state)}>
                  <InlineText text={option.text} />
                </span>
                {locked ? <Marks isKey={isKey} isChosen={isChosen} /> : null}
              </span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

/** The same options as a plain list, for looking back at a finished question. */
export function OptionsReview({
  options,
  correctIndex,
  chosenIndex,
}: {
  options: readonly SessionOption[];
  correctIndex: number;
  /** Null when the question was not answered. */
  chosenIndex: number | null;
}) {
  return (
    <ul className={cx(MEASURE, "grid gap-2")} role="list">
      {options.map((option, index) => {
        const isChosen = chosenIndex === index;
        const isKey = correctIndex === index;
        const state = stateOf(isKey, isChosen);
        return (
          <li key={option.sourceIndex} className={cx(OPTION, LISTED, STATE[state])}>
            <span className="grid min-w-0 gap-2">
              <span className={textLook(state)}>
                <InlineText text={option.text} />
              </span>
              <Marks isKey={isKey} isChosen={isChosen} />
            </span>
          </li>
        );
      })}
    </ul>
  );
}
