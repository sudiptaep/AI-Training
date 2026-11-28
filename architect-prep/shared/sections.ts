/** Handbook sections in handbook order. Kept free of zod so the browser bundle can import it. */
export const SECTION_IDS = [
  "intro",
  "module-01",
  "module-02",
  "module-03",
  "module-04",
  "module-05",
  "module-06",
  "module-07",
  "module-08",
  "module-09",
  "module-10",
  "reference-architecture",
  "case-studies",
  "patterns-catalog",
  "behavioral",
  "cheat-sheet",
] as const;

export type SectionId = (typeof SECTION_IDS)[number];
