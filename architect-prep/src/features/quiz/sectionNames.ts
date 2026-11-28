import { getSection, sectionLabel, type Question } from "../../lib/content.ts";
import type { SectionNamer } from "./quizEngine.ts";

/** Names for a section id. Falls back to the id when the section's own file is missing. */
export const sectionName: SectionNamer = (id) => {
  const section = getSection(id);
  if (!section) return { full: id, short: id };
  return {
    full: sectionLabel(section),
    short: section.kind === "module" && section.number ? `Module ${section.number}` : section.title,
  };
};

/** What the Ask Claude panel shows as the thing being asked about. */
export function questionContextLabel(question: Question): string {
  return `Quiz question on ${getSection(question.sectionId)?.title ?? "the handbook"}`;
}
