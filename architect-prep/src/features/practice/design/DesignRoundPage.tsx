import { MotionConfig } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useScreenContext } from "../../../lib/chat.ts";
import { countOf } from "../../../lib/practice.ts";
import { DESIGN_MAX, DESIGN_PASS, designTotal, useStudy } from "../../../lib/study.ts";
import { Sheet, type TitleBlockCell } from "../../../ui/index.ts";
import { useAnnouncer } from "./parts.tsx";
import { ROUNDS_TARGET, startRun, stepRun, type RoundPlan, type Run } from "./round.ts";
import { clearRound, loadRound, storeRound, type WaitingRound } from "./roundStore.ts";
import { RoundRun } from "./RoundRun.tsx";
import { RoundScore } from "./RoundScore.tsx";
import { RoundSetup } from "./RoundSetup.tsx";

type Stage =
  | { name: "setup" }
  | { name: "run"; plan: RoundPlan; resume: { run: Run; elapsed: number } | null }
  | { name: "score"; round: WaitingRound };

/**
 * The timed design round (plan critique, improvement A1): set one up, answer it against the clock through the
 * eight steps, then score it out of 16.
 *
 * The round in hand is kept in the browser from its first second to the moment it is saved or discarded (see
 * roundStore.ts). A round that was running when the page was left comes back paused where it stood; a round that
 * is over waits on the set-up screen until it is scored, which the critique puts on the day after.
 */
export function DesignRoundPage() {
  const study = useStudy();
  const [stage, setStage] = useState<Stage>(() => {
    const kept = loadRound();
    return kept?.stage === "run" ? { name: "run", plan: kept.plan, resume: { run: kept.run, elapsed: kept.elapsed } } : { name: "setup" };
  });
  const [waiting, setWaiting] = useState<WaitingRound | null>(() => {
    const kept = loadRound();
    return kept?.stage === "score" ? kept : null;
  });
  const { announce, region } = useAnnouncer();
  const title = useRef<HTMLSpanElement>(null);
  const left = useRef(false);

  useScreenContext({ kind: "section", sectionId: "case-studies" }, "System design case studies");

  // Coming back to set-up after a round, focus returns to the top of the page. Run and score focus their own headings.
  useEffect(() => {
    if (stage.name !== "setup") left.current = true;
    else if (left.current) title.current?.focus();
  }, [stage.name]);

  /**
   * True when no round is being kept. Another tab of the app may have left one since this page opened; it is
   * shown here instead of being written over.
   */
  const nothingKept = () => {
    const kept = loadRound();
    if (!kept) return true;
    if (kept.stage === "run") {
      setStage({ name: "run", plan: kept.plan, resume: { run: kept.run, elapsed: kept.elapsed } });
    } else {
      setWaiting(kept);
      announce("A round is waiting to be scored. Score or discard it before you start another.");
    }
    return false;
  };

  const score = (round: WaitingRound) => {
    storeRound(round);
    setWaiting(round);
    setStage({ name: "score", round });
  };
  const letGo = (message: string) => {
    clearRound();
    setWaiting(null);
    announce(message);
    setStage({ name: "setup" });
  };

  const rounds = study.designRounds;
  const totals = rounds.map(designTotal);
  const outOf = (total: number | undefined) => (total === undefined ? "None yet" : `${total} of ${DESIGN_MAX}`);
  const titleBlock: TitleBlockCell[] = [
    { label: "Rounds done", value: countOf(rounds.length, ROUNDS_TARGET) },
    { label: `At ${DESIGN_PASS} or more`, value: String(totals.filter((total) => total >= DESIGN_PASS).length) },
    { label: "Best total", value: outOf(totals.length ? Math.max(...totals) : undefined) },
    { label: "Latest total", value: outOf(totals.at(-1)) },
  ];
  const running = stage.name === "run";

  return (
    <MotionConfig reducedMotion="user">
      <Sheet
        title={
          <span ref={title} tabIndex={-1} className="rounded-lg">
            Timed design round
          </span>
        }
        // A link is a way out of the page. While a round is being run or scored the line is only words.
        kicker={
          stage.name === "setup" ? (
            <>
              Carries out <Link to="/critique#A1">improvement A1 of the plan critique</Link>
            </>
          ) : (
            "Carries out improvement A1 of the plan critique"
          )
        }
        // While the clock runs the page is the round and nothing else.
        lede={running ? undefined : "Answer one design prompt out loud against the clock, then score it out of 16."}
        titleBlock={running ? undefined : titleBlock}
      >
        {region}
        {stage.name === "setup" ? (
          <RoundSetup
            study={study}
            onAnnounce={announce}
            waiting={waiting}
            onScoreWaiting={() => waiting && setStage({ name: "score", round: waiting })}
            onDiscardWaiting={() => letGo("Round discarded.")}
            focusAfterDiscard={title}
            onStart={(plan) => {
              if (!nothingKept()) return;
              storeRound({ stage: "run", plan, run: startRun(), elapsed: 0 });
              setStage({ name: "run", plan, resume: null });
            }}
            // A round run away from this screen has no step times: it is scored as a full-length round.
            onScoreOnly={(plan) => {
              if (nothingKept()) score({ stage: "score", plan, run: stepRun(startRun(), { type: "finish", elapsed: plan.minutes * 60 }), timeUp: false, endedAt: null, draft: null });
            }}
          />
        ) : stage.name === "run" ? (
          <RoundRun
            plan={stage.plan}
            resume={stage.resume}
            onAnnounce={announce}
            onProgress={(run, elapsed) => storeRound({ stage: "run", plan: stage.plan, run, elapsed })}
            onFinish={(run, timeUp) => {
              announce(timeUp ? "Time is up. Score the round." : "Round ended. Score the round.");
              score({ stage: "score", plan: stage.plan, run, timeUp, endedAt: Date.now(), draft: null });
            }}
          />
        ) : (
          <RoundScore
            plan={stage.round.plan}
            run={stage.round.run}
            timeUp={stage.round.timeUp}
            endedAt={stage.round.endedAt}
            draft={stage.round.draft}
            onDraft={(draft) => storeRound({ ...stage.round, draft })}
            onAnnounce={announce}
            onSaved={(total) => letGo(`Round saved: ${total} of ${DESIGN_MAX}.`)}
            onDiscard={() => letGo("Round discarded.")}
            onLater={() => {
              // The score sheet as it stands was written down with its last change: pick that up.
              const kept = loadRound();
              setWaiting(kept?.stage === "score" ? kept : stage.round);
              announce("The round is kept. It waits here until you score it.");
              setStage({ name: "setup" });
            }}
          />
        )}
      </Sheet>
    </MotionConfig>
  );
}
