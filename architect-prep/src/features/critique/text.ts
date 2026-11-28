/**
 * Pure text helpers. The critique is written as prose; the plan pages show it a sentence at a time,
 * as labels, checklists and one-line captions. No React and no content imports.
 */

/**
 * Splits prose into sentences. A full stop inside a number ("3.5 hours") is not a break, because a break
 * needs white space after it and a capital letter, a digit or an opening quote to start the next sentence.
 */
export function sentences(text: string): string[] {
  return text
    .trim()
    .split(/(?<=[.!?]["”’)]?)\s+(?=["“‘(]?[A-Z0-9])/)
    .map((part) => part.trim())
    .filter(Boolean);
}

/** A sentence used as a list item or a label: without its closing full stop. */
export function withoutFullStop(text: string): string {
  return text.trim().replace(/\.$/, "");
}

/** Shortens text at a word so that it fits in `max` characters, ending in an ellipsis when something was cut. */
export function clip(text: string, max: number): string {
  const whole = text.trim();
  if (whole.length <= max) return whole;
  const cut = whole.slice(0, max);
  // The cut may already fall between two words; if not, go back to the last whole word.
  const betweenWords = /\s/.test(whole.charAt(max));
  const lastSpace = cut.lastIndexOf(" ");
  const kept = betweenWords || lastSpace <= 0 ? cut : cut.slice(0, lastSpace);
  return `${kept.replace(/[\s,;:.]+$/, "")}…`;
}

/** The first sentence of a passage, short enough for one line. */
export function firstLine(text: string, max = 140): string {
  return clip(sentences(text)[0] ?? "", max);
}

/** What is left of a passage after its first sentence, or "" when it has only one. */
export function afterFirstSentence(text: string): string {
  return sentences(text).slice(1).join(" ");
}

/**
 * The verdict in one or two lines: the claim of each of its first two sentences, without the reasons that
 * follow a colon. "The calendar is the weak part: timed design, the mocks and ..." becomes "The calendar is the weak part."
 * A colon near the start of a sentence is a label, not a claim followed by reasons, so that sentence is kept whole.
 */
export function verdictLines(verdict: string): string[] {
  return sentences(verdict)
    .slice(0, 2)
    .map((sentence) => {
      const colon = sentence.indexOf(": ");
      return colon >= 24 ? `${sentence.slice(0, colon)}.` : clip(sentence, 170);
    });
}
