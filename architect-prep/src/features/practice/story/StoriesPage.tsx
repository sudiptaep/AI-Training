import { CircleCheck, Hash } from "lucide-react";
import { useMemo, useState } from "react";
import { useScreenContext } from "../../../lib/chat.ts";
import { getSection } from "../../../lib/content.ts";
import { recordRehearsal, useStudy, type Story } from "../../../lib/study.ts";
import { Reveal, Ring, Sheet, clock, cx, type TitleBlockCell } from "../../../ui/index.ts";
import { NarrativePanel } from "./NarrativePanel.tsx";
import { RehearseDialog } from "./RehearseDialog.tsx";
import { Band, PracticeKicker, useAnnouncer } from "./shared.tsx";
import { StoryCard, storyFieldId } from "./StoryCard.tsx";
import {
  REHEARSALS_A_WEEK,
  STORY_PARTS,
  behavioralQuestions,
  briefFor,
  checkStory,
  formatSeconds,
  handbookNarrative,
  numbersToAskFor,
  readyCount,
  rehearsedThisWeek,
  storyBriefs,
  type StoryCheck,
} from "./storyModel.ts";

/** Sends focus to the first part of a story that is still blank, or to its number. */
function goToStory(story: Story, check: StoryCheck) {
  const blank = STORY_PARTS.find((_, i) => !check.filled[i]) ?? STORY_PARTS[0];
  document.getElementById(storyFieldId(story.id, blank.key))?.focus();
}

// The cells of the story map that are still to write: a part, and the number in the Result.
const MAP_EMPTY = "bg-paper inset-ring inset-ring-brand-line group-hover/column:inset-ring-brand";
const MAP_BLANK = "border border-dashed border-redline bg-redline-tint";

/** All six stories at once: a column a story, a row a part (S, T, A, R, #). A column is a button that goes to its story. */
function StoryMap({ stories, checks }: { stories: Story[]; checks: StoryCheck[] }) {
  return (
    <div className="grid w-full max-w-84 min-w-0 grid-cols-[auto_minmax(0,1fr)] items-start gap-2">
      <div className="grid gap-0.5 text-center text-xs font-bold text-ink-2" aria-hidden="true">
        {STORY_PARTS.map((part) => (
          <span key={part.key} className="h-3.5 leading-3.5">
            {part.letter}
          </span>
        ))}
      </div>
      <ol className="flex min-w-0 gap-1" aria-label="The six stories, part by part">
        {stories.map((story, i) => {
          const check = checks[i]!;
          return (
            <li key={story.id} className="grid min-w-0 flex-1">
              <button type="button" className="group/column grid gap-0.5 rounded-sm" data-state={check.state} onClick={() => goToStory(story, check)} aria-label={`Story ${i + 1}, ${story.title}. ${check.summary} Go to it.`}>
                {STORY_PARTS.map((part, row) => (
                  <span
                    key={part.key}
                    className={cx(
                      "block h-3.5 rounded-xs transition-colors duration-300",
                      // A story with all five parts is green from top to bottom. A number still missing is an outlined blank, not just a paler cell.
                      check.state === "ready" ? "bg-stamp" : check.filled[row] ? "bg-brand" : part.key === "number" ? MAP_BLANK : MAP_EMPTY,
                    )}
                    data-filled={check.filled[row] ? "yes" : "no"}
                    data-number={part.key === "number" ? "yes" : undefined}
                  />
                ))}
                <span className="pt-0.5 text-xs font-bold leading-tight tabular-nums text-ink-2 group-hover/column:text-brand-ink">{i + 1}</span>
              </button>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

/**
 * Improvement A5 of the plan critique: the 30-second narrative timed aloud, "why this role" in three sentences,
 * and the six STAR stories as four lines each with the number in the Result as a marked blank.
 */
export function StoriesPage() {
  const study = useStudy();
  const section = getSection("behavioral");
  const briefs = useMemo(() => storyBriefs(section), [section]);
  const questions = useMemo(() => behavioralQuestions(section), [section]);
  const wording = useMemo(() => handbookNarrative(section), [section]);
  const { announce, region } = useAnnouncer();
  const [rehearsing, setRehearsing] = useState<string | null>(null);
  useScreenContext(section ? { kind: "section", sectionId: section.id } : null, "Narrative and stories");

  const { stories, narrative } = study;
  const checks = stories.map(checkStory);
  const ready = readyCount(stories);
  const missing = numbersToAskFor(stories);
  const thisWeek = rehearsedThisWeek(stories);
  const open = stories.find((story) => story.id === rehearsing);

  const titleBlock: TitleBlockCell[] = [
    { label: "Stories ready", value: `${ready} of ${stories.length}` },
    { label: "Numbers missing", value: missing.length },
    { label: "Narrative, last time", value: narrative.bestSeconds === null ? "Not timed" : `${formatSeconds(narrative.bestSeconds)} s` },
    { label: "Rehearsed this week", value: `${thisWeek} of ${REHEARSALS_A_WEEK} stories` },
  ];

  return (
    <Sheet
      title="Narrative and stories"
      kicker={<PracticeKicker improvement="A5" />}
      titleBlock={titleBlock}
    >
      {/* The page measures itself, so its blocks restack by the room they have: a phone, or a laptop with the Ask panel open. */}
      <div className="@container/page min-w-0">
        {region}
        <Reveal className="grid gap-6 *:min-w-0">
          {/* The picture of where things stand: ring, story map, numbers to ask for. On a phone the ring sits above the map, so each column of the map stays wide enough to press. */}
          <Band
            label="Where your stories stand"
            className="grid grid-cols-[minmax(0,1fr)] items-center justify-items-center gap-x-6 gap-y-4 @min-[26rem]/page:grid-cols-[auto_minmax(0,1fr)] @min-[26rem]/page:justify-items-stretch @min-[50rem]/page:grid-cols-[auto_minmax(0,1fr)_minmax(0,1.3fr)] @min-[50rem]/page:items-start"
          >
            <Ring value={ready} max={stories.length} label="Stories ready" size={104} />
            <StoryMap stories={stories} checks={checks} />
            <div className="col-span-full grid w-full min-w-0 gap-2 border-t border-brand-line pt-4 @min-[50rem]/page:col-auto @min-[50rem]/page:border-t-0 @min-[50rem]/page:border-l @min-[50rem]/page:pt-0 @min-[50rem]/page:pl-6">
              <h2 className="flex items-center gap-2 text-base">
                Numbers to ask for
                <span className="grid h-6 min-w-6 place-items-center rounded-full border border-brand-line bg-paper px-1.5 text-xs font-bold tabular-nums text-ink">{missing.length}</span>
              </h2>
              {missing.length > 0 ? (
                <>
                  <p className="text-sm text-ink-2">Figures from a workplace can take weeks. Ask today.</p>
                  <ul className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,13rem),1fr))] gap-x-3 gap-y-0.5">
                    {missing.map((story) => (
                      <li key={story.id}>
                        <button
                          type="button"
                          className="grid w-full grid-cols-[auto_minmax(0,1fr)] items-start gap-1.5 rounded-lg px-1.5 py-1 text-left text-sm leading-snug text-ink transition-colors hover:bg-paper"
                          onClick={() => document.getElementById(storyFieldId(story.id, "number"))?.focus()}
                        >
                          <Hash size={14} aria-hidden="true" className="mt-0.5 text-redline" />
                          <span>{story.title}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </>
              ) : (
                <p className="flex items-center gap-1.5 text-sm text-ink">
                  <CircleCheck size={16} aria-hidden="true" className="flex-none text-stamp" /> Every story has its number.
                </p>
              )}
            </div>
          </Band>

          <NarrativePanel narrative={narrative} wording={wording} announce={announce} />

          <section className="grid gap-4" aria-labelledby="stories-heading">
            <header className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-2 border-b border-line pb-2">
              <h2 id="stories-heading">Six stories</h2>
              <p className="text-sm text-ink-2">Four lines and a number each. About two minutes aloud.</p>
            </header>
            <ul className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,21rem),1fr))] gap-4">
              {stories.map((story, i) => (
                <li key={story.id} className="grid min-w-0">
                  <StoryCard story={story} index={i} brief={briefFor(briefs, story, i)} check={checks[i]!} handbookPage={section?.pages[0]} onRehearse={setRehearsing} />
                </li>
              ))}
            </ul>
          </section>
        </Reveal>
      </div>

      {open ? (
        <RehearseDialog
          key={open.id}
          story={open}
          questions={questions}
          startAt={stories.indexOf(open) + open.rehearsals.length}
          onClose={() => setRehearsing(null)}
          onRecord={(used) => {
            recordRehearsal(open.id);
            setRehearsing(null);
            announce(`Rehearsal recorded in ${clock(used)}: ${open.title}. ${open.rehearsals.length + 1} so far.`);
          }}
        />
      ) : null}
    </Sheet>
  );
}
