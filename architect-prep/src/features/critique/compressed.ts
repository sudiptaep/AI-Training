/**
 * A compressed plan as a strip: its periods laid on the same twelve weeks as the full plan, so the weeks it gives
 * up show as weeks cut, with what each period holds and what it drops as short chips.
 *
 * The chips are phrases of the critique, word for word (a capital is added where one starts a chip). They are
 * kept in a fixed table, and a test checks every one against content/plan-critique.json. A period the table does
 * not know, or whose wording has since changed, falls back to its own sentences, so a chip never says something
 * the critique does not.
 */
import { weekRange } from "../../lib/study.ts";
import { PLAN_WEEKS } from "./planDiff.ts";
import { firstLine, sentences, withoutFullStop } from "./text.ts";

type Chips = { keep: string[]; cut: string[] };

/** By plan name, then by period, as the critique writes them. */
export const COMPRESSED_CHIPS: Record<string, Record<string, Chips>> = {
  "Eight-week plan": {
    "Weeks 1-2": {
      keep: ["the 17 Module 1-2 questions cold", "Modules 3-4 and the RAG build", "One timed design a week"],
      cut: ["The second week of Foundations", "the 16 baseline questions from Modules 3-10", "one hour of the RAG build cap"],
    },
    "Week 3": { keep: ["Modules 5-6", "Timed designs on Case 2 and Case 3", "your flagship platform as the agent story"], cut: ["The MCP server and agent build"] },
    "Weeks 4-5": {
      keep: ["Module 7", "Module 8 with tracing and an eval gate", "Module 9", "Module 10's five questions"],
      cut: ["The third production week", "the flex week", "the written threat model", "Module 10's reading"],
    },
    "Weeks 6-7": { keep: ["three timed designs a week", "the catalog check", "the weekly critique drill", "Mock loop 1"], cut: ["One of the three mock loops", "the week-11 repeat of the baseline"] },
    "Week 8": { keep: ["Mock loop 2", "Six stories", "the narrative", "the cheat sheet"], cut: [] },
  },
  "Four-week plan": {
    "Week 1": { keep: ["Cold pass of all 78 module questions", "Timed designs on Cases 1 and 4", "the six story skeletons"], cut: ["All three builds", "all first-pass reading"] },
    "Week 2": {
      keep: ["Restudy the lowest-scoring modules", "the Module 7 arithmetic", "Timed designs on Cases 2, 3 and 5"],
      cut: ["Reading for any module at 80% or more", "Module 10 beyond its five questions", "the three books on page 33"],
    },
    "Week 3": { keep: ["Two timed designs on the page 29 prompts", "Catalog check", "Mock loop 1"], cut: ["One of the three mock loops", "the critique drill", "the code review"] },
    "Week 4": { keep: ["Mock loop 2", "Six stories under 2 minutes each", "the cheat sheet"], cut: [] },
  },
  "Two-week plan": {
    "Week 1": {
      keep: ["the 35 questions of Modules 4, 5, 7 and 8", "Timed designs on Cases 1, 2 and 3", "the six story skeletons"],
      cut: ["All builds", "Modules 1, 2, 3, 6, 9 and 10", "The catalog as a milestone"],
    },
    "Week 2": {
      keep: ["Timed designs on Cases 4 and 5", "One mock loop with another person", "the cheat sheet", "the six stories"],
      cut: ["Two of the three mock loops", "the six practice prompts on page 29", "the critique drill", "any re-ask outside your miss list"],
    },
  },
};

export type CompressedRow = { period: string; focus: string; cut: string };
export type CompressedPlan = { name: string; when: string; rows: CompressedRow[] };

export type CompressedBlock = {
  key: string;
  /** Its place in the plan, from 1: the number that ties a block on the strip to its line beneath. */
  order: number;
  period: string;
  first: number;
  last: number;
  /** What the period holds, a few words a chip. */
  keep: string[];
  /** What it drops, a few words a chip. Empty when the critique says nothing more is cut. */
  cut: string[];
  /** The critique's own words when nothing is cut ("Nothing more: this is week 12 of the revised plan"); otherwise "". */
  uncut: string;
};

export type CompressedStrip = {
  blocks: CompressedBlock[];
  /** How many weeks the plan runs. */
  weeks: number;
  /** How many of the twelve weeks it gives up. */
  weeksCut: number;
};

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
const says = (text: string, phrase: string) => text.toLowerCase().includes(phrase.toLowerCase());

/** True when a period's "cut" says that nothing is: it is then shown as a note and not struck through. */
export const cutsNothing = (cut: string) => /^nothing\b/i.test(cut.trim());

/** The chips of one period: the table's when every one of them is still in the critique's text, else the text's own sentences. */
export function periodChips(planName: string, row: CompressedRow): Chips {
  const known = Object.hasOwn(COMPRESSED_CHIPS, planName) && Object.hasOwn(COMPRESSED_CHIPS[planName]!, row.period) ? COMPRESSED_CHIPS[planName]![row.period]! : null;
  if (known && known.keep.every((phrase) => says(row.focus, phrase)) && known.cut.every((phrase) => says(row.cut, phrase))) {
    return { keep: known.keep.map(capital), cut: cutsNothing(row.cut) ? [] : known.cut.map(capital) };
  }
  const lead = withoutFullStop(firstLine(row.focus, 72));
  return { keep: lead ? [lead] : [], cut: cutsNothing(row.cut) ? [] : sentences(row.cut).map(withoutFullStop) };
}

/** A compressed plan laid on the twelve weeks. A period whose weeks cannot be read is left off the strip. */
export function compressedStrip(plan: CompressedPlan): CompressedStrip {
  const placed = plan.rows.flatMap((row, index): Omit<CompressedBlock, "order">[] => {
    const range = weekRange(row.period);
    if (!range) return [];
    const first = Math.max(1, Math.min(range[0], range[1]));
    const last = Math.min(PLAN_WEEKS, Math.max(range[0], range[1]));
    if (first > last) return [];
    return [{ key: `${index}-${row.period}`, period: row.period, first, last, ...periodChips(plan.name, row), uncut: cutsNothing(row.cut) ? withoutFullStop(row.cut) : "" }];
  });
  const blocks = placed.map((block, index) => ({ ...block, order: index + 1 }));
  const weeks = blocks.reduce((latest, block) => Math.max(latest, block.last), 0);
  return { blocks, weeks, weeksCut: blocks.length > 0 ? PLAN_WEEKS - weeks : 0 };
}
