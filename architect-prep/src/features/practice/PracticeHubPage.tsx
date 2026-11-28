import { CircleCheck, CircleHelp } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { Link } from "react-router-dom";
import { critique, questions } from "../../lib/content.ts";
import { TOOLS, standing } from "../../lib/practice.ts";
import { overallMastery, useProgress } from "../../lib/progress.ts";
import { currentWeek, useStudy } from "../../lib/study.ts";
import { Sheet, type TitleBlockCell } from "../../ui/index.ts";

// The parts of a tile, the same for the eight tools and the quiz. A tile is a `group`: its icon and its bar turn green when data-done is "yes".
const TILE = "group relative grid rounded-xl border border-line bg-paper transition-[translate,border-color] duration-150 hover:-translate-y-0.5 hover:border-brand-line data-[done=yes]:border-stamp-line";
const TILE_LINK = "grid content-start gap-2 rounded-xl p-4 text-ink no-underline";
const TILE_ICON = "grid size-11 place-items-center rounded-full bg-brand-tint text-brand group-data-[done=yes]:bg-stamp-tint group-data-[done=yes]:text-stamp";
const TILE_NAME = "text-lg leading-tight font-bold tracking-tight text-ink";
const TILE_PURPOSE = "min-h-[2.6em] text-sm leading-snug text-ink-2";
const TILE_BAR = "block h-1.5 overflow-hidden rounded-full bg-line";
const TILE_FILL = "block h-full rounded-full bg-brand transition-[width] duration-300 group-data-[done=yes]:bg-stamp";
const TILE_STANDING = "inline-flex items-center gap-1 text-xs font-semibold text-ink [&_svg]:text-stamp";

/**
 * Every practice tool on one sheet, each with where the learner stands on it.
 * The tools are the plan critique made usable: each tile names the improvement it carries out.
 */
export function PracticeHubPage() {
  const study = useStudy();
  const progress = useProgress();
  const calm = useReducedMotion();
  const week = currentWeek(study);
  const quiz = overallMastery(progress);
  const done = TOOLS.filter((tool) => standing(study, tool.improvements[0]!).done).length;

  const titleBlock: TitleBlockCell[] = [
    { label: "Week", value: week === null ? "Not started" : week === 0 ? "Starts soon" : week > 12 ? "Plan finished" : `${week} of 12` },
    { label: "Tools on target", value: `${done} of ${TOOLS.length}` },
  ];

  return (
    <Sheet title="Practice" lede="Eight tools, one for each thing the plan critique said was missing. Each tile shows where you stand." titleBlock={titleBlock}>
      <ul className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,15.5rem),1fr))] gap-3">
        {TOOLS.map((tool, i) => {
          const at = standing(study, tool.improvements[0]!);
          const share = at.max > 0 ? Math.min(1, at.value / at.max) : 0;
          const Icon = tool.icon;
          const improvement = critique?.improvements.find((a) => a.id === tool.improvements[0]);
          return (
            <motion.li
              key={tool.id}
              className={TILE}
              data-done={at.done ? "yes" : "no"}
              initial={calm ? false : { opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35, delay: i * 0.05 }}
            >
              <Link to={tool.path} className={TILE_LINK}>
                <span className={TILE_ICON} aria-hidden="true">
                  <Icon size={22} />
                </span>
                <span className={TILE_NAME}>{tool.title}</span>
                <span className={TILE_PURPOSE}>{tool.purpose}</span>
                <span className={TILE_BAR} aria-hidden="true">
                  <span className={TILE_FILL} style={{ width: `${share * 100}%` }} />
                </span>
                <span className={TILE_STANDING}>
                  {at.done ? <CircleCheck size={15} aria-hidden="true" /> : null}
                  {at.label}
                </span>
              </Link>
              {improvement ? (
                // The improvement of the critique this tool carries out, as a small tab on the tile's corner.
                <Link
                  to={`/critique#${improvement.id}`}
                  className="absolute top-3 right-3 rounded-full border border-line bg-paper px-2 py-0.5 text-xs font-semibold text-brand no-underline hover:border-brand-line hover:bg-brand-tint hover:text-brand-ink"
                  title={improvement.title}
                >
                  Critique {improvement.id}
                </Link>
              ) : null}
            </motion.li>
          );
        })}

        {questions.length > 0 ? (
          <li className={TILE} data-done={quiz.total > 0 && quiz.correct === quiz.total ? "yes" : "no"}>
            <Link to="/quiz" className={TILE_LINK}>
              <span className={TILE_ICON} aria-hidden="true">
                <CircleHelp size={22} />
              </span>
              <span className={TILE_NAME}>Practice quiz</span>
              <span className={TILE_PURPOSE}>Multiple choice from the handbook, with the page behind each answer</span>
              <span className={TILE_BAR} aria-hidden="true">
                <span className={TILE_FILL} style={{ width: `${quiz.total ? (quiz.correct / quiz.total) * 100 : 0}%` }} />
              </span>
              <span className={TILE_STANDING}>
                {quiz.correct} of {quiz.total} right
              </span>
            </Link>
          </li>
        ) : null}
      </ul>
    </Sheet>
  );
}
