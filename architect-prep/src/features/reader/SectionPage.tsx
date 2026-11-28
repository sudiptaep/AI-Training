import { BookOpen, CircleAlert, CircleCheck, Layers, LayoutDashboard, Mic, Workflow } from "lucide-react";
import { Suspense, lazy, useEffect, useId, useMemo } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { longDay, sectionToMarkdown } from "../../../shared/render.ts";
import { askClaude, openChat, useScreenContext } from "../../lib/chat.ts";
import { TutorName } from "../chat/TutorName.tsx";
import {
  MODULE_EXAMPLE_SECTION,
  SECTION_IDS,
  diagramsFor,
  factCheck,
  factsFor,
  getSection,
  moduleExample,
  needsCare,
  neighbours,
  pageLabel,
  phaseOf,
  sectionLabel,
  sections,
  sheetNumber,
  topicsFor,
  wasCorrected,
  type FactCheckItem,
  type Section,
} from "../../lib/content.ts";
import { sectionMastery, setLastSection, useProgress } from "../../lib/progress.ts";
import { markTopicOpened, useStudy } from "../../lib/study.ts";
import { Button, ButtonLink, CopyButton, EmptyState, InlineText, Sheet, TabPanel, Tabs, cx, plainText, ui, type TabItem, type TitleBlockCell } from "../../ui/index.ts";
import { BlockView } from "./Blocks.tsx";
import { InterviewQuestions } from "./InterviewQuestions.tsx";
import { PatternCards } from "./PatternCards.tsx";
import { SectionBoard } from "./SectionBoard.tsx";
import { ASK_SCOPE, SelectionAsk } from "./SelectionAsk.tsx";
import { boardFor } from "./boards.ts";
import { selectionDraft } from "./selection.ts";
import { capitalise } from "./text.ts";

/**
 * Says, at the top of a section, which of its statements the fact check corrected (the PDF still reads the old
 * way), and which it flagged that still wait for a correction.
 */
function FactNotice({ sectionId }: { sectionId: Section["id"] }) {
  const facts = factsFor(sectionId);
  const corrected = facts.filter(wasCorrected);
  const open = facts.filter(needsCare);
  if (!factCheck || (corrected.length === 0 && open.length === 0)) return null;
  return (
    <div className="mb-6 grid gap-2">
      {corrected.length > 0 ? (
        <FactBand
          label="Corrections"
          tone="stamp"
          items={corrected}
          lead={`${corrected.length === 1 ? "One statement on this sheet was corrected" : `${corrected.length} statements on this sheet were corrected`}${factCheck.correctedOn ? ` on ${longDay(factCheck.correctedOn)}` : ""}. The PDF still has the old wording.`}
        />
      ) : null}
      {open.length > 0 ? (
        <FactBand
          label="Fact check"
          tone="ochre"
          items={open}
          lead={`${open.length === 1 ? "One statement on this sheet needs care" : `${open.length} statements on this sheet need care`}, as checked on ${longDay(factCheck.checkedOn)}.`}
        />
      ) : null}
    </div>
  );
}

const BAND = {
  stamp: { box: "border-stamp-line bg-stamp-tint", icon: "text-stamp", chip: "border-stamp-line hover:border-stamp" },
  ochre: { box: "border-ochre-line bg-ochre-tint", icon: "text-ochre", chip: "border-ochre-line hover:border-ochre" },
} as const;

function FactBand({ label, tone, lead, items }: { label: string; tone: keyof typeof BAND; lead: string; items: FactCheckItem[] }) {
  const look = BAND[tone];
  const Icon = tone === "stamp" ? CircleCheck : CircleAlert;
  return (
    <aside className={cx("grid grid-cols-[auto_minmax(0,1fr)] gap-3 rounded-xl border px-4 py-3", look.box)} aria-label={label}>
      <Icon size={18} className={cx("mt-0.5", look.icon)} aria-hidden="true" />
      <div className="grid gap-2">
        <p className="text-sm font-semibold text-ink">{lead}</p>
        <ul className="flex flex-wrap gap-1.5">
          {items.map((item) => (
            <li key={item.id}>
              <Link to={`/fact-check#${item.id}`} className={cx("inline-flex rounded-full border bg-paper px-2.5 py-0.5 text-xs font-semibold text-ink no-underline hover:text-ink", look.chip)}>
                {item.topic}
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </aside>
  );
}

// The blueprint canvas is the heaviest part of the app, so it loads when a section that has topics is opened.
const TopicDeck = lazy(() => import("../topics/TopicDeck.tsx").then((module) => ({ default: module.TopicDeck })));

const LAST_SHEET = sheetNumber(SECTION_IDS[SECTION_IDS.length - 1]);
const askScope = { [ASK_SCOPE]: "" };

// "Practise this section": each row says what kind of practice it is, then gives the link and a line about it.
// The kind moves above the link on a narrow sheet.
const PRACTICE_ROW = "flex flex-wrap items-baseline gap-x-4 gap-y-1 border-b border-line-2 py-3";
const KIND = "label w-22 flex-none";
const PRACTICE_LINK = "grid min-w-0 flex-[1_1_16rem] justify-items-start gap-0.5";
const NOTE = "max-w-[68ch] text-sm text-ink-2";

/** One handbook section, as the handbook has it, with the study tools around it. */
export function SectionPage() {
  const { sectionId } = useParams();
  const section = getSection(sectionId);

  if (!section) {
    const planLink = (
      <ButtonLink to="/" variant="primary">
        Go to the 12-week plan
      </ButtonLink>
    );
    return sections.length === 0 ? (
      <EmptyState level={1} title="The handbook has not been loaded" action={planLink}>
        No section files were found in <code>content/handbook</code>. Add them, then reload this page.
      </EmptyState>
    ) : (
      <EmptyState level={1} title="This handbook section does not exist" action={planLink}>
        Nothing in the handbook has the address "{sectionId}". Pick a section from the contents, or start from the plan.
      </EmptyState>
    );
  }

  // The key gives every section a fresh component: shown answer pointers, the timer and the selection button all reset.
  return <SectionSheet key={section.id} section={section} />;
}

function SectionSheet({ section }: { section: Section }) {
  const progress = useProgress();
  const label = sectionLabel(section);
  const practiseId = useId();

  useEffect(() => {
    setLastSection(section.id);
  }, [section.id]);

  // The visual topics, and which way of studying the section is open (kept in the address as ?view=...).
  const topics = topicsFor(section.id);
  const study = useStudy();
  const opened = useMemo(() => new Set(Object.keys(study.topicsOpened)), [study.topicsOpened]);
  const [params, setParams] = useSearchParams();
  const hasTopics = topics.length > 0;
  // A section with no blueprints of its own (the catalog, the cheat sheet) is drawn as a board from its own blocks.
  const board = useMemo(() => boardFor(section), [section]);
  // The patterns and the interview questions get tabs of their own beside the blueprints. Elsewhere they stay in the text.
  const patternRows = hasTopics ? section.blocks.flatMap((block) => (block.type === "patterns" ? block.rows : [])) : [];
  const questionBlocks = hasTopics ? section.blocks.flatMap((block) => (block.type === "questions" ? [block] : [])) : [];
  const questionCount = questionBlocks.reduce((sum, block) => sum + block.items.length, 0);
  const tabs: TabItem[] = [
    ...(hasTopics ? [{ value: "topics", label: "Blueprints", count: topics.length, icon: Workflow }] : []),
    ...(board ? [{ value: "board", label: "Board", icon: LayoutDashboard }] : []),
    ...(patternRows.length > 0 ? [{ value: "patterns", label: "Patterns", count: patternRows.length, icon: Layers }] : []),
    ...(questionCount > 0 ? [{ value: "questions", label: "Interview questions", count: questionCount, icon: Mic }] : []),
    { value: "text", label: "Handbook text", icon: BookOpen },
  ];
  // With nothing drawn for the section there is one way to study it, and no tabs: the text.
  const tabbed = tabs.length > 1;
  const firstView = tabs[0]!.value;
  // A link to a section's interview questions (the scoreboard has one for every section) lands where they are:
  // on their own tab beside the blueprints, in the handbook text everywhere else.
  const asked = params.get("view");
  const wanted = asked === "questions" && questionCount === 0 ? "text" : asked;
  const view = tabs.some((tab) => tab.value === wanted) ? wanted! : firstView;
  const setView = (next: string) => {
    const search = new URLSearchParams(params);
    if (next === firstView) search.delete("view");
    else search.set("view", next);
    setParams(search, { replace: true, preventScrollReset: true });
  };
  // What the Ask panel is told is on screen: the open topic while the blueprints are showing, else the section.
  const openTopic = view === "topics" ? (topics.find((topic) => topic.id === params.get("topic")) ?? topics[0]) : undefined;
  useScreenContext(
    openTopic ? { kind: "topic", sectionId: section.id, topicId: openTopic.id } : { kind: "section", sectionId: section.id },
    openTopic ? `${openTopic.title} (${label})` : label,
  );

  const askAboutSelection = (text: string) =>
    askClaude({
      draft: selectionDraft(text),
      context: { kind: "section", sectionId: section.id },
      label: `Selected text in ${label}`,
    });

  const mastery = sectionMastery(progress, section.id);
  const hasQuiz = mastery.total > 0;
  const quizPath = `/quiz?sections=${section.id}`;
  const phase = phaseOf(section.id);
  const relatedDiagrams = diagramsFor(section.id);
  const hasExample = section.id === MODULE_EXAMPLE_SECTION && Boolean(moduleExample);
  const { previous, next } = neighbours(section.id);

  const titleBlock: TitleBlockCell[] = [
    { label: "Sheet", value: `${sheetNumber(section.id)} of ${LAST_SHEET}` },
    { label: "Handbook", value: capitalise(pageLabel(section.pages)) },
    { label: "Study plan", value: phase?.weeks ?? "Any time" },
    { label: "Quiz", value: hasQuiz ? `${mastery.correct} of ${mastery.total} right` : "No questions yet" },
  ];

  // The section as the handbook has it. Beside the blueprints the interview questions have a tab of their own;
  // everywhere else they are part of the text.
  // No overflow on it: the interview bar inside is sticky to the page.
  const handbookText = (
    <div className="min-w-0" {...askScope}>
      {section.blocks.map((block, i) => {
        // The questions have their own tab beside the blueprints, so their heading would stand over nothing here.
        if (hasTopics && block.type === "heading" && section.blocks[i + 1]?.type === "questions") return null;
        if (block.type !== "questions") return <BlockView key={i} block={block} />;
        return hasTopics ? null : <InterviewQuestions key={i} sectionId={section.id} items={block.items} />;
      })}
    </div>
  );

  return (
    <Sheet
      kicker={section.kind === "module" && section.number ? `Module ${section.number}` : undefined}
      title={<InlineText text={section.title} />}
      lede={
        <span {...askScope}>
          <InlineText text={section.summary} />
        </span>
      }
      titleBlock={titleBlock}
      actions={
        <>
          {hasQuiz ? (
            <ButtonLink to={quizPath} variant="primary">
              Quiz this section
            </ButtonLink>
          ) : null}
          <CopyButton text={() => sectionToMarkdown(section)} size="md">
            Copy as Markdown
          </CopyButton>
          <Button onClick={openChat}>
            Ask <TutorName />
          </Button>
        </>
      }
    >
      <FactNotice sectionId={section.id} />
      {tabbed ? (
        // A section opens on its drawings: its blueprints, or its board. The handbook's own words are one tab away.
        <Tabs value={view} onChange={setView} tabs={tabs} label="Ways to study this section">
          {hasTopics ? (
            <TabPanel value="topics">
              <Suspense fallback={<p className="rounded-xl border border-dashed border-line p-8 text-sm text-ink-2">Laying out the blueprints</p>}>
                <TopicDeck sectionId={section.id} topics={topics} opened={opened} onOpened={markTopicOpened} />
              </Suspense>
            </TabPanel>
          ) : null}
          {/* Kept in the page behind the other tabs, like the text: a card that was turned is still turned on coming back. */}
          {board ? (
            <TabPanel value="board" keep>
              <div {...askScope}>
                <SectionBoard section={section} zones={board} />
              </div>
            </TabPanel>
          ) : null}
          {patternRows.length > 0 ? (
            <TabPanel value="patterns" keep>
              <div {...askScope}>
                <PatternCards rows={patternRows} />
              </div>
            </TabPanel>
          ) : null}
          {questionBlocks.length > 0 ? (
            <TabPanel value="questions" keep>
              {questionBlocks.map((block, i) => (
                <InterviewQuestions key={i} sectionId={section.id} items={block.items} />
              ))}
            </TabPanel>
          ) : null}
          <TabPanel value="text" keep>
            {handbookText}
          </TabPanel>
        </Tabs>
      ) : (
        handbookText
      )}
      {/*
        Once, after everything that can be selected, whichever tab is open: inside a tab panel the button would be
        hidden with the panel while the summary under the title can still be selected. It sits after the content
        in the page order, so that Tab moves on from the button to what follows the section.
      */}
      <SelectionAsk onAsk={askAboutSelection} />

      <section className="mt-12 print:hidden" aria-labelledby={practiseId}>
        <h2 id={practiseId} className="border-b border-line pb-2">
          Practise this section
        </h2>
        <ul>
          <li className={PRACTICE_ROW}>
            <span className={KIND}>Quiz</span>
            {hasQuiz ? (
              <span className={PRACTICE_LINK}>
                <Link to={quizPath} className="font-semibold">
                  Quiz this section
                </Link>
                <span className={NOTE}>
                  {mastery.total} {mastery.total === 1 ? "question" : "questions"}, {mastery.correct} right so far
                </span>
              </span>
            ) : (
              <span className={cx(NOTE, "min-w-0 flex-[1_1_16rem]")}>The quiz has no questions for this section yet.</span>
            )}
          </li>
          {relatedDiagrams.map((diagram) => (
            <li key={diagram.id} className={PRACTICE_ROW}>
              <span className={KIND}>Diagram</span>
              <span className={PRACTICE_LINK}>
                <Link to={`/diagrams/${diagram.id}`} className="font-semibold">
                  {plainText(diagram.title)}
                </Link>
                <span className={NOTE}>
                  <InlineText text={diagram.description} />
                </span>
              </span>
            </li>
          ))}
          {hasExample ? (
            <li className={PRACTICE_ROW}>
              <span className={KIND}>Study guide</span>
              <span className={PRACTICE_LINK}>
                <Link to="/module-example" className="font-semibold">
                  Read the complete edition of this module
                </Link>
                <span className={NOTE}>The same module rewritten as a full study guide, in simple steps.</span>
              </span>
            </li>
          ) : null}
        </ul>
      </section>

      {previous || next ? (
        <nav className="mt-12 grid grid-cols-[repeat(auto-fit,minmax(min(100%,15rem),1fr))] gap-3 border-t border-line pt-6 print:hidden" aria-label="Previous and next sheet">
          {previous ? <SheetLink direction="Previous sheet" section={previous} /> : null}
          {next ? <SheetLink direction="Next sheet" section={next} /> : null}
        </nav>
      ) : null}
    </Sheet>
  );
}

function SheetLink({ direction, section }: { direction: "Previous sheet" | "Next sheet"; section: Section }) {
  return (
    <Link to={`/handbook/${section.id}`} className={cx(ui.card, "group grid content-start gap-0.5 px-4 py-3 no-underline transition-colors hover:border-brand-line hover:bg-brand-tint")}>
      <span className="label">{direction}</span>
      <span className="text-base leading-snug font-bold text-ink group-hover:text-brand-ink">{sectionLabel(section)}</span>
    </Link>
  );
}
