/**
 * The weekly re-ask (critique, improvement A7): 25 minutes on old material at the start of one session a week.
 * Five oldest misses, five random questions and five pattern names, drawn the same way all week from the modules
 * already studied. Questions are recorded on the scoreboard; pattern names count towards the session's score only.
 *
 * Every session that is run is recorded (`recordReask`), and the weeks 2 to 12 are drawn as a strip of which had one.
 * The page has a second thing to run, the catalog check of weeks 10 and 11: open it with /practice/re-ask?mode=catalog.
 */
import { CalendarClock, Check, Dices, History, Hourglass, Layers, Play, Repeat, Shuffle, X, Zap, type LucideIcon } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { Switch } from "radix-ui";
import { useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { getSection, type SectionId } from "../../../lib/content.ts";
import { currentWeek, missList, recordReask, useStudy } from "../../../lib/study.ts";
import { Button, ButtonLink, EmptyState, Panel, Reveal, Sheet, TabPanel, Tabs, cx, plainText, ui, type TitleBlockCell } from "../../../ui/index.ts";
import { shorten } from "../../reader/text.ts";
import { CATALOG_COUNT, CATALOG_PASS } from "./catalog.ts";
import { CatalogCheck } from "./CatalogCheck.tsx";
import { Band, BandButton, CAPTION, STACK, formatDay } from "./parts.tsx";
import { QuestionRun } from "./QuestionRun.tsx";
import { GROUPS, RAPID_FROM_WEEK, buildReaskSet, isLateWeek, reaskItems, reaskProgress, reaskSize, sessionCount, weekKey } from "./reask.ts";
import { ReaskWeeks } from "./ReaskWeeks.tsx";
import { RunSummary } from "./RunSummary.tsx";
import { RAPID_SECONDS, getQuestion, questionNumber, runMinutes, sectionShort, type RunItem, type RunResult } from "./run.ts";

// A notice for a particular week of the plan: a tinted line with an icon.
const NOTICE = "flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border px-4 py-3 text-sm text-ink";
// The small print beside the band's buttons.
const HERO_NOTE = "text-xs leading-snug text-ink-2";
// A round mark of the rule that takes a question off the list: red for the miss, green for a clean answer.
const RULE_DOT = "grid size-6 place-items-center rounded-full text-white data-[kind=clean]:bg-stamp data-[kind=miss]:bg-redline";
const RULE_LINE = "h-0 w-[1.4rem] border-t-2 border-line";
// One of the two clean answers a question on the list still needs: an empty dashed ring, filled green once given.
const SLOT = "grid size-[1.15rem] place-items-center rounded-full border-[1.5px] border-dashed border-ink-3 text-white data-[filled=true]:border-0 data-[filled=true]:bg-stamp";

/** How many questions of the re-ask list are shown in full. The rest are on the scoreboard. */
const LISTED = 6;

/** The two things the page runs: this week's re-ask, and the catalog check. Each is recorded under its own kind. */
type Mode = "re-ask" | "catalog";
const MODE_LABEL: Record<Mode, string> = { "re-ask": "Weekly re-ask", catalog: "Catalog check" };

type Tile = { key: string; top: string; bottom: string; words: string };

/** "M4" for a module, "Beh" for the behavioral round. */
const tileName = (id: SectionId) => {
  const section = getSection(id);
  return section?.number ? `M${section.number}` : sectionShort(id).slice(0, 3);
};
const questionTile = (id: string): Tile | null => {
  const question = getQuestion(id);
  return question ? { key: id, top: tileName(question.sectionId), bottom: `Q${questionNumber(id)}`, words: `${sectionShort(question.sectionId)}, question ${questionNumber(id)}` } : null;
};

export function ReaskPage() {
  const study = useStudy();
  const [params] = useSearchParams();
  const [now] = useState(() => Date.now());
  const [mode, setMode] = useState<Mode>(() => (params.get("mode") === "catalog" ? "catalog" : "re-ask"));
  const [draw, setDraw] = useState(0);
  const [rapidWanted, setRapid] = useState(false);
  const [run, setRun] = useState<{ id: number; mode: Mode; items: RunItem[] } | null>(null);
  const [results, setResults] = useState<{ mode: Mode; results: RunResult[] } | null>(null);
  const runs = useRef(0);

  const week = currentWeek(study, now);
  const seed = `${weekKey(now)}:${draw}`;
  const set = buildReaskSet(study, { seed, now });
  const waiting = missList(study);
  const held = new Set(set.held);
  // What is due comes first in the list; what waits for its module follows.
  const listed = [...waiting.filter((id) => !held.has(id)), ...set.held];
  const canRapid = week !== null && week >= RAPID_FROM_WEEK;
  const rapid = canRapid && rapidWanted;
  const items = reaskItems(set, study.customPointers, rapid);
  const size = reaskSize(set);
  const minutes = runMinutes(items);

  const cells: TitleBlockCell[] = [
    { label: "Re-ask list", value: waiting.length },
    { label: "This week's set", value: size === 0 ? "Nothing yet" : `${size} items` },
    { label: "Time", value: size === 0 ? "25 minutes" : `About ${minutes} minutes` },
    { label: "Plan week", value: week === null ? "Not set" : week === 0 ? "Not started" : week > 12 ? "Plan finished" : `Week ${week}` },
  ];

  const start = (kind: Mode, list: RunItem[]) => {
    if (list.length === 0) return;
    setResults(null);
    setRun({ id: ++runs.current, mode: kind, items: list });
  };

  if (run) {
    return (
      <Sheet kicker="Practice" title="Weekly re-ask" titleBlock={cells}>
        <QuestionRun
          key={run.id}
          label={MODE_LABEL[run.mode]}
          items={run.items}
          onFinish={(all) => {
            // The session is on the record once anything was answered, whether it ran to its end or was ended early.
            if (all.length > 0) recordReask({ ...sessionCount(all), kind: run.mode });
            setRun(null);
            setResults({ mode: run.mode, results: all });
          }}
        />
      </Sheet>
    );
  }

  if (results) {
    const catalog = results.mode === "catalog";
    return (
      <Sheet kicker="Practice" title="Weekly re-ask" titleBlock={cells}>
        <div className={STACK}>
          <RunSummary
            title={catalog ? "This check" : "This session"}
            results={results.results}
            passAt={catalog ? { needed: CATALOG_PASS, of: CATALOG_COUNT } : undefined}
            byModule={!catalog}
            actions={
              <>
                <Button variant="primary" onClick={() => setResults(null)}>
                  {catalog ? "Back to the catalog check" : "Back to this week's set"}
                </Button>
                <ButtonLink to="/practice/scoreboard">Open the scoreboard</ButtonLink>
              </>
            }
          />
          <ReaskWeeks study={study} now={now} />
        </div>
      </Sheet>
    );
  }

  return (
    <Sheet kicker="Practice" title="Weekly re-ask" titleBlock={cells}>
      <Tabs
        value={mode}
        onChange={(value) => setMode(value === "catalog" ? "catalog" : "re-ask")}
        label="What to run"
        tabs={[
          { value: "re-ask", label: "This week's set", icon: Repeat },
          { value: "catalog", label: MODE_LABEL.catalog, icon: Layers, count: CATALOG_COUNT },
        ]}
      >
        <TabPanel value="re-ask">
          {size === 0 ? (
            <div className={STACK}>
              <EmptyState
                title="Nothing to re-ask yet"
                action={
                  <div className="flex flex-wrap gap-2">
                    {week === null ? (
                      <ButtonLink to="/" variant="primary">
                        Set your start date
                      </ButtonLink>
                    ) : null}
                    <ButtonLink to="/practice/baseline" variant={week === null ? "secondary" : "primary"}>
                      Take the cold baseline
                    </ButtonLink>
                    {week === null ? null : <ButtonLink to="/handbook/module-01?view=questions">Answer Module 1's questions</ButtonLink>}
                  </div>
                }
              >
                The re-ask draws on the modules you have finished, from week 2 of your plan.
                {set.held.length > 0 ? ` ${set.held.length} ${set.held.length === 1 ? "miss waits" : "misses wait"} for their module.` : ""}
              </EmptyState>
              <ReaskWeeks study={study} now={now} />
              <RulePicture />
            </div>
          ) : (
            <Reveal className={STACK}>
              <Band label="This week's set">
                {/* The set as three rows of tiles, and the buttons beside them. One column on a narrow sheet. */}
                <div className="grid grid-cols-[minmax(0,1fr)_minmax(15rem,auto)] items-center gap-x-8 gap-y-4 @max-[50rem]/sheet:grid-cols-1">
                  <div className="grid min-w-0 gap-4">
                    <h2 className="flex flex-wrap items-baseline gap-x-3 gap-y-2">
                      <span className={cx(ui.figure, "text-[clamp(3.2rem,2rem_+_7cqi,5rem)]")}>{minutes}</span> minutes on old material
                    </h2>
                    <ol className="grid gap-3" aria-label="This week's set" key={seed}>
                      <Lane icon={History} name={GROUPS.misses} tiles={set.misses.flatMap((id) => questionTile(id) ?? [])} empty="No misses waiting" animate={draw > 0} tone="redline" />
                      <Lane icon={Shuffle} name={GROUPS.random} tiles={set.random.flatMap((id) => questionTile(id) ?? [])} empty="None" animate={draw > 0} />
                      <Lane
                        icon={Layers}
                        name={GROUPS.patterns}
                        tiles={set.patterns.map((row, i) => ({ key: `${i}-${row.sectionId}-${row.pattern}`, top: tileName(row.sectionId), bottom: "?", words: `A pattern from ${sectionShort(row.sectionId)}` }))}
                        empty="None"
                        animate={draw > 0}
                      />
                    </ol>
                  </div>

                  <div className="grid content-center justify-items-stretch gap-3">
                    <BandButton onClick={() => start("re-ask", items)}>
                      <Play size={18} aria-hidden="true" />
                      Start the re-ask
                    </BandButton>
                    <Button variant="inverse" onClick={() => setDraw(draw + 1)}>
                      <Dices size={16} aria-hidden="true" />
                      Draw a different set
                    </Button>
                    <p className="visually-hidden" role="status">
                      {draw > 0 ? `A different set is drawn: number ${draw + 1} this week.` : ""}
                    </p>
                    {canRapid ? (
                      <div className="grid gap-1">
                        <label className="inline-flex cursor-pointer items-center gap-2 text-sm font-semibold text-ink">
                          {/* Off: an outlined track with a grey knob. On: a cobalt track with a white knob at the far end. */}
                          <Switch.Root
                            className="inline-flex h-6 w-[2.6rem] flex-none items-center rounded-full border border-ink-3 bg-paper transition-colors data-[state=checked]:border-brand data-[state=checked]:bg-brand"
                            checked={rapidWanted}
                            onCheckedChange={setRapid}
                          >
                            <Switch.Thumb className="block size-[1.05rem] translate-x-[0.18rem] rounded-full bg-ink-3 transition-[translate,background-color] duration-150 data-[state=checked]:translate-x-[1.28rem] data-[state=checked]:bg-white" />
                          </Switch.Root>
                          <span className="inline-flex items-center gap-1">
                            <Zap size={15} aria-hidden="true" /> Rapid-fire: {RAPID_SECONDS} seconds an answer
                          </span>
                        </label>
                        <p className={HERO_NOTE}>Misses keep two minutes. The rest go rapid-fire.</p>
                      </div>
                    ) : (
                      <p className={HERO_NOTE}>
                        <Zap className="inline align-[-2px]" size={14} aria-hidden="true" /> Rapid-fire opens in week {RAPID_FROM_WEEK}. {week === null ? <Link to="/">Set your start date</Link> : null}
                      </p>
                    )}
                  </div>
                </div>
              </Band>

              {week === 11 ? (
                <p className={cx(NOTICE, "border-ochre-line bg-ochre-tint")} data-tone="ochre">
                  <CalendarClock className="flex-none text-ochre" size={18} aria-hidden="true" />
                  <span>Week 11: repeat the 33 baseline questions in place of this re-ask.</span>
                  <Link to="/practice/baseline">Open the baseline</Link>
                </p>
              ) : isLateWeek(week) ? (
                <p className={cx(NOTICE, "border-brand-line bg-brand-tint")}>
                  <CalendarClock className="flex-none text-brand" size={18} aria-hidden="true" />
                  <span>Weeks 10 to 12: fifteen questions, with Modules 1 and 2 every time.</span>
                </p>
              ) : null}

              <ReaskWeeks study={study} now={now} />

              <Panel title="The re-ask list" icon={Repeat} headingLevel={2}>
                <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
                  <p className="text-sm text-ink">
                    <strong className={cx(ui.figure, "mr-1 text-4xl")}>{waiting.length}</strong> {waiting.length === 1 ? "question" : "questions"} waiting
                    {set.held.length > 0 ? (
                      <span className={cx(ui.chip, "ml-2")}>
                        <Hourglass size={13} aria-hidden="true" />
                        {set.held.length} for {set.held.length === 1 ? "its" : "their"} module
                      </span>
                    ) : null}
                  </p>
                  <RulePicture />
                </div>
                {listed.length > 0 ? (
                  <ul className="grid">
                    {listed.slice(0, LISTED).map((id) => {
                      const question = getQuestion(id);
                      if (!question) return null;
                      const progress = reaskProgress(study.attempts[id]);
                      return (
                        // A miss that waits for its module is on the list but not yet in the set: it is written in grey.
                        <li
                          key={id}
                          className="group grid grid-cols-[9.5rem_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 border-t border-line-2 py-2 @max-[44rem]/sheet:grid-cols-1"
                          data-held={held.has(id) ? "true" : undefined}
                        >
                          <span className="text-xs font-semibold text-redline group-data-[held=true]:text-ink-2">
                            {sectionShort(question.sectionId)}, question {questionNumber(id)}
                          </span>
                          <span className="leading-snug wrap-anywhere text-ink group-data-[held=true]:text-ink-2">{shorten(plainText(question.question), 96)}</span>
                          {held.has(id) ? (
                            // A miss in a module the plan has not reached: it is asked once that module has been studied.
                            <span className="inline-flex items-center gap-1 rounded-full border border-dashed border-line px-2 py-0.5 text-xs font-semibold whitespace-nowrap text-ink-2">
                              <Hourglass size={12} aria-hidden="true" />
                              After its module
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1">
                              <span className={SLOT} data-filled={progress.clean >= 1 ? "true" : "false"}>
                                {progress.clean >= 1 ? <Check size={11} strokeWidth={3.2} aria-hidden="true" /> : null}
                              </span>
                              <span className={SLOT} data-filled="false" />
                              <span className="ml-1 text-xs tabular-nums text-ink-2">
                                {progress.clean} of 2 clean
                                {progress.secondCountsFrom ? (now >= progress.secondCountsFrom ? ": one more takes it off" : `: the second counts from ${formatDay(progress.secondCountsFrom)}`) : ""}
                              </span>
                            </span>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                ) : (
                  <p className={CAPTION}>No misses on the list. This week's set is random questions and pattern names.</p>
                )}
                {listed.length > LISTED ? (
                  <p className={CAPTION}>
                    And {listed.length - LISTED} more. <Link to="/practice/scoreboard">See them all on the scoreboard</Link>
                  </p>
                ) : null}
              </Panel>
            </Reveal>
          )}
        </TabPanel>

        <TabPanel value="catalog">
          <CatalogCheck study={study} week={week} onStart={(list) => start("catalog", list)} />
        </TabPanel>
      </Tabs>
    </Sheet>
  );
}

/** One part of the set as a row of tiles: where each item comes from, never what it asks. */
function Lane({ icon: Icon, name, tiles, empty, animate, tone }: { icon: LucideIcon; name: string; tiles: Tile[]; empty: string; animate: boolean; tone?: "redline" }) {
  const calm = useReducedMotion();
  return (
    <li className="grid grid-cols-[11.5rem_minmax(0,1fr)] items-center gap-x-3 gap-y-2 @max-[36rem]/sheet:grid-cols-1" data-tone={tone}>
      <span className="inline-flex items-center gap-2 text-sm font-semibold tabular-nums text-ink">
        <Icon className={cx("flex-none", tone === "redline" ? "text-redline" : "text-brand")} size={16} aria-hidden="true" />
        {tiles.length} {name.toLowerCase()}
      </span>
      {tiles.length > 0 ? (
        <ul className="flex flex-wrap gap-1">
          {tiles.map((tile, i) => (
            <motion.li
              key={tile.key}
              className={cx("grid size-[2.6rem] place-items-center content-center rounded-md border bg-paper text-xs leading-tight font-bold text-ink", tone === "redline" ? "border-redline-line" : "border-brand-line")}
              title={tile.words}
              initial={animate && !calm ? { opacity: 0, scale: 0.6 } : false}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.24, delay: 0.03 * i, ease: [0.2, 0.7, 0.2, 1] }}
            >
              <span aria-hidden="true">{tile.top}</span>
              <span className="text-[0.66rem] font-medium text-ink-2" aria-hidden="true">
                {tile.bottom}
              </span>
              <span className="visually-hidden">{tile.words}</span>
            </motion.li>
          ))}
        </ul>
      ) : (
        <span className="text-xs text-ink-2">{empty}</span>
      )}
    </li>
  );
}

/** How a question leaves the re-ask list, as a picture: a miss, then two clean answers a week or more apart. */
function RulePicture() {
  return (
    <figure className="grid gap-2">
      <div className="flex flex-wrap items-center gap-1.5" aria-hidden="true">
        <span className={RULE_DOT} data-kind="miss">
          <X size={13} strokeWidth={3.2} />
        </span>
        <span className={RULE_LINE} />
        <span className={RULE_DOT} data-kind="clean">
          <Check size={13} strokeWidth={3.2} />
        </span>
        <span className="border-y-2 border-dashed border-brand-line px-2 py-0.5 text-xs font-semibold text-ink">a week or more</span>
        <span className={RULE_DOT} data-kind="clean">
          <Check size={13} strokeWidth={3.2} />
        </span>
        <span className={RULE_LINE} />
        <span className="rounded-full border border-stamp-line bg-stamp-tint px-2.5 py-0.5 text-xs font-bold text-stamp">Off the list</span>
      </div>
      <figcaption className={CAPTION}>Two clean answers, at least a week apart, take a question off the list.</figcaption>
    </figure>
  );
}
