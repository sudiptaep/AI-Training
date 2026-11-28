import { CircleAlert, CircleCheck, CircleDashed, Flag, Quote, Timer } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useState } from "react";
import { setStory, type Story } from "../../../lib/study.ts";
import { Button, Panel, Tag, cx, ui } from "../../../ui/index.ts";
import { Disclosure, NOTE, Segments, StateChip, TextBox, TextInput } from "./shared.tsx";
import { STORY_PARTS, WRITE_FIRST, oneLine, type StoryBrief, type StoryCheck, type StoryPartKey } from "./storyModel.ts";

const LINES = STORY_PARTS.filter((part) => part.key !== "number");
/** Rehearsals are drawn as dots, five to a row; past five the count is written out. */
const DOTS = 5;

const dayFormat = new Intl.DateTimeFormat(undefined, { day: "numeric", month: "short" });

/** The id of a story's field, so other parts of the page can send focus to it. */
export const storyFieldId = (storyId: string, part: StoryPartKey) => `${storyId}-${part}`;

function Rehearsals({ rehearsals }: { rehearsals: number[] }) {
  const calm = useReducedMotion();
  const count = rehearsals.length;
  const last = rehearsals.at(-1);
  return (
    <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-ink-2">
      <span className="inline-flex items-center gap-1" aria-hidden="true">
        {Array.from({ length: DOTS }, (_, i) => (
          <span key={i} className="relative block size-3 rounded-full inset-ring-2 inset-ring-line">
            <AnimatePresence initial={false}>
              {i < count ? (
                <motion.span key="on" className="absolute inset-0 rounded-full bg-brand" initial={calm ? false : { scale: 0 }} animate={{ scale: 1 }} transition={{ duration: 0.3, ease: [0.2, 0.7, 0.2, 1] }} />
              ) : null}
            </AnimatePresence>
          </span>
        ))}
        {count > DOTS ? <span className="ml-0.5 font-bold tabular-nums text-ink">+{count - DOTS}</span> : null}
      </span>
      <span>{count === 0 ? "Not rehearsed yet" : `${count} ${count === 1 ? "rehearsal" : "rehearsals"}${last ? `, last on ${dayFormat.format(new Date(last))}` : ""}`}</span>
    </p>
  );
}

/**
 * One story: what it answers, its four lines and its number, and how often it has been said aloud.
 * The handbook's note on where the story comes from is shown only when asked for, as a quotation.
 */
export function StoryCard({
  story,
  index,
  brief,
  check,
  handbookPage,
  onRehearse,
}: {
  story: Story;
  index: number;
  brief: StoryBrief | undefined;
  check: StoryCheck;
  handbookPage: number | undefined;
  onRehearse: (storyId: string) => void;
}) {
  const [sourceOpen, setSourceOpen] = useState(false);
  const ready = check.state === "ready";

  return (
    <Panel
      // In the panel's header: the story's number sits on the first line of a title that wraps, and the chip beside the title's top.
      className="[&>header]:items-start [&>header>h3]:items-baseline [&>header>h3]:leading-tight"
      tone={ready ? "stamp" : check.numberMissing ? "redline" : "ochre"}
      title={
        <>
          <span className="flex-none text-xs font-bold tabular-nums text-ink-2" aria-hidden="true">
            {String(index + 1).padStart(2, "0")}
          </span>
          <span>{story.title}</span>
        </>
      }
      action={
        ready ? (
          <StateChip tone="stamp" icon={CircleCheck}>
            Ready
          </StateChip>
        ) : check.numberMissing ? (
          <StateChip tone="redline" icon={CircleAlert}>
            Number missing
          </StateChip>
        ) : (
          <StateChip tone="ochre" icon={CircleDashed}>{`${check.count} of ${check.total} written`}</StateChip>
        )
      }
    >
      <Segments
        tone={ready ? "stamp" : "guide"}
        label={check.summary}
        segments={STORY_PARTS.map((part, i) => ({ filled: check.filled[i]!, letter: part.letter, alert: part.key === "number" }))}
      />

      {WRITE_FIRST.includes(story.id) && !ready ? (
        <p className={cx(NOTE.ochre, "flex items-center gap-2")}>
          <Flag size={15} aria-hidden="true" className="flex-none text-ochre" />
          Write this one first. The handbook names no event for it.
        </p>
      ) : null}

      {brief ? (
        <>
          {brief.answers.length > 0 ? (
            <div className="grid gap-1.5">
              <span className={ui.label} id={`${story.id}-answers`}>
                Answers questions about
              </span>
              <ul className="flex flex-wrap gap-1.5" aria-labelledby={`${story.id}-answers`}>
                {brief.answers.map((answer) => (
                  <li key={answer} className="flex">
                    <Tag tone="guide">{answer}</Tag>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          {brief.drawFrom ? (
            <Disclosure summary="What the handbook says to draw from" icon={Quote} open={sourceOpen} onOpenChange={setSourceOpen}>
              <figure className={cx(ui.well, "p-3")}>
                <blockquote className="font-serif text-base leading-normal text-ink before:content-[open-quote] after:content-[close-quote]">{brief.drawFrom}</blockquote>
                <figcaption className="mt-1.5 text-xs text-ink-2">The handbook{handbookPage ? `, page ${handbookPage}` : ""}</figcaption>
              </figure>
            </Disclosure>
          ) : null}
        </>
      ) : null}

      <div className="grid gap-3 border-t border-line-2 pt-3">
        {LINES.map((part) => (
          <TextBox
            key={part.key}
            id={storyFieldId(story.id, part.key)}
            label={part.label}
            badge={part.letter}
            // One line of the story. The box grows with it where the browser can; elsewhere two rows show a long line whole.
            rows={2}
            value={story[part.key]}
            onChange={(value) => setStory(story.id, { [part.key]: oneLine(value) } as Partial<Pick<Story, StoryPartKey>>)}
          />
        ))}
        <TextInput
          id={storyFieldId(story.id, "number")}
          label="Number in the Result"
          badge="#"
          blank
          value={story.number}
          onChange={(number) => setStory(story.id, { number })}
          hint={check.numberMissing ? "Still blank. Look it up, or ask for it today." : undefined}
        />
      </div>

      <footer className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-t border-line-2 pt-3">
        <Rehearsals rehearsals={story.rehearsals} />
        <Button size="sm" onClick={() => onRehearse(story.id)}>
          <Timer size={16} aria-hidden="true" />
          Rehearse
          <span className="visually-hidden"> the story: {story.title}</span>
        </Button>
      </footer>
    </Panel>
  );
}
