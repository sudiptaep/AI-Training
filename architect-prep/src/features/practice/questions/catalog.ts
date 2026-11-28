/**
 * The catalog check of weeks 10 and 11 (the revised plan's "System design practice" row, and improvement A7's
 * "final check"): twenty names drawn at random from the handbook's pattern catalog, twenty seconds each, to say
 * when to use it and one trade-off. The checkpoint is 18 of the 20.
 *
 * The catalog gives a category and a one-line rule for each row of names, and no use or trade-off to mark against,
 * so the learner marks what they said. For the six names of its classic-architecture row the plan asks for a
 * trade-off of the learner's own; once written, that is what a classic name is marked against.
 *
 * The trade-offs are kept with the learner's own pointers (`customPointers`), under keys that begin "catalog:".
 */
import { getSection, type SectionId } from "../../../lib/content.ts";
import { slugify } from "../../../lib/slug.ts";
import type { ReaskSession, Study } from "../../../lib/study.ts";
import { seededOrder } from "./reask.ts";
import type { RunItem } from "./run.ts";

/** The numbers of the plan's checkpoint: "18 of 20 random catalog names with a use and one trade-off in 20 seconds each". */
export const CATALOG_COUNT = 20;
export const CATALOG_PASS = 18;
export const CATALOG_SECONDS = 20;
/** The weeks the plan gives the check to. */
export const CATALOG_WEEKS: readonly number[] = [10, 11];

export const CATALOG_SECTION: SectionId = "patterns-catalog";

export type CatalogName = {
  /** Unique in the catalog: the same name can stand in two rows ("Router"). */
  id: string;
  /** The name as it is asked, without any gloss the handbook adds in brackets. */
  name: string;
  /** What the handbook adds in brackets, e.g. "migrate legacy to AI gradually". Empty for most names. */
  gloss: string;
  category: string;
  /** The row's one-line rule. */
  rule: string;
  /** One of the names of the classic-architecture row, which take a trade-off of the learner's own. */
  classic: boolean;
};

/** The two things said for every name, as the points to tick. */
export const USE_POINT = "I said when to use it";
export const TRADE_OFF_POINT = "I gave one trade-off";

/** A row's names, cut at the commas that are not inside brackets. */
function splitNames(text: string): string[] {
  const names: string[] = [];
  let current = "";
  let depth = 0;
  for (const char of text) {
    if (char === "(") depth++;
    else if (char === ")") depth = Math.max(0, depth - 1);
    if (char === "," && depth === 0) {
      names.push(current);
      current = "";
    } else current += char;
  }
  names.push(current);
  return names.map((name) => name.replace(/\s+/g, " ").trim()).filter(Boolean);
}

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

function readCatalog(): CatalogName[] {
  const section = getSection(CATALOG_SECTION);
  // The catalog is the section's table of three columns: category, the names to name, the one-line rule.
  const table = section?.blocks.find((block) => block.type === "table");
  if (!table || table.type !== "table") return [];
  return table.rows.flatMap((row) => {
    const [category = "", names = "", rule = ""] = row;
    const classic = /classic/i.test(category);
    return splitNames(names).map((entry) => {
      const gloss = /\(([^)]*)\)\s*$/.exec(entry)?.[1]?.trim() ?? "";
      const name = capital(gloss ? entry.replace(/\s*\([^)]*\)\s*$/, "") : entry);
      return { id: `${slugify(category)}/${slugify(name)}`, name, gloss, category, rule, classic };
    });
  });
}

/** Every name of the catalog, in handbook order. */
export const catalogNames: CatalogName[] = readCatalog();

/** The names of the classic-architecture row: the ones the plan asks the learner to write a trade-off for. */
export const classicNames: CatalogName[] = catalogNames.filter((entry) => entry.classic);

/* ---------------- The learner's own trade-offs ---------------- */

/** Where a classic name's trade-off is kept among the learner's own pointers. */
export const tradeOffKey = (entry: Pick<CatalogName, "id">) => `catalog:${entry.id}`;

export const ownTradeOff = (customPointers: Record<string, string> | undefined, entry: Pick<CatalogName, "id">): string => (customPointers?.[tradeOffKey(entry)] ?? "").replace(/\s+/g, " ").trim();

/** How many of the classic names have a trade-off written. */
export const tradeOffsWritten = (customPointers: Record<string, string> | undefined): number => classicNames.filter((entry) => ownTradeOff(customPointers, entry)).length;

/* ---------------- A check ---------------- */

/** Twenty names in an order fixed by the seed, so a set holds still until it is run or another is drawn. */
export function drawCatalog(seed: string, count: number = CATALOG_COUNT): CatalogName[] {
  return seededOrder(catalogNames, seed, (entry) => entry.id).slice(0, count);
}

/** The drawn names by category, in handbook order, for a picture of the set that does not give the names away. */
export function catalogSpread(names: CatalogName[]): { category: string; count: number }[] {
  const order = [...new Set(catalogNames.map((entry) => entry.category))];
  return order.map((category) => ({ category, count: names.filter((entry) => entry.category === category).length })).filter((entry) => entry.count > 0);
}

/** The names as a run: each is one answer on a twenty-second clock, marked on a use and a trade-off. */
export function catalogItems(names: CatalogName[], customPointers: Record<string, string> = {}, seconds: number = CATALOG_SECONDS): RunItem[] {
  return names.map((entry, i) => {
    const own = entry.classic ? ownTradeOff(customPointers, entry) : "";
    return {
      key: `catalog-${i}-${entry.id}`,
      kind: "pattern" as const,
      sectionId: CATALOG_SECTION,
      prompt: entry.name,
      points: [USE_POINT, own ? `**Your trade-off:** ${own}` : TRADE_OFF_POINT],
      source: "catalog" as const,
      seconds,
      where: "Pattern catalog",
      group: entry.category,
      note: `**${entry.category}:** ${entry.rule}${entry.gloss ? ` (${entry.gloss})` : ""}`,
    };
  });
}

/** Minutes a check takes when every answer uses its whole clock. */
export const CATALOG_MINUTES = Math.ceil((CATALOG_COUNT * CATALOG_SECONDS) / 60);

/* ---------------- The record ---------------- */

/** The catalog checks that were run, oldest first. */
export const catalogSessions = (study: Pick<Study, "reasks">): ReaskSession[] => study.reasks.filter((session) => session.kind === "catalog");

/** The checkpoint: all twenty asked, and 18 or more of them clean. */
export const catalogMet = (session: Pick<ReaskSession, "asked" | "clean">): boolean => session.asked >= CATALOG_COUNT && session.clean >= CATALOG_PASS;

/** The best check so far: a whole check before a part of one, then the most clean. Null when none was run. */
export function bestCatalog(study: Pick<Study, "reasks">): ReaskSession | null {
  const whole = (session: ReaskSession) => (session.asked >= CATALOG_COUNT ? 1 : 0);
  return catalogSessions(study).reduce<ReaskSession | null>((best, session) => (!best || whole(session) > whole(best) || (whole(session) === whole(best) && session.clean > best.clean) ? session : best), null);
}
