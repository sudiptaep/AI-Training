/** Helpers for the SVG markup a rendered diagram hands back. */

/** The drawing's size at scale 1, in CSS pixels, read from the root element's viewBox. Null when it has none. */
export function svgNaturalSize(markup: string): { width: number; height: number } | null {
  const root = /<svg\b[^>]*>/i.exec(markup)?.[0];
  const box = root && /\bviewBox\s*=\s*["']([^"']+)["']/i.exec(root)?.[1];
  if (!box) return null;
  const numbers = box.trim().split(/[\s,]+/).map(Number);
  if (numbers.length !== 4 || numbers.some((n) => !Number.isFinite(n))) return null;
  const [, , width, height] = numbers as [number, number, number, number];
  return width > 0 && height > 0 ? { width, height } : null;
}

/**
 * A tag of an HTML element that never has a closing tag, with its attributes. HTML writes it "<br>".
 * Attribute values are always in double quotes in what the browser writes, so a ">" inside one is skipped.
 */
const VOID_TAG = /<(area|base|br|col|embed|hr|img|input|link|meta|param|source|track|wbr)(?=[\s/>])((?:[^>"]|"[^"]*")*?)\s*\/?>/gi;

/**
 * The markup as the text of a standalone .svg file.
 *
 * Mermaid hands the drawing back written the way HTML writes it, and the labels inside it are HTML. An .svg
 * file is XML, which is stricter: the line break in a label has to be "<br/>", not "<br>", and "&nbsp;" is a
 * name XML does not know. Left as they are, the file does not open: the browser reports a parsing error.
 */
export function svgFileText(markup: string): string {
  let svg = markup.trim().replace(VOID_TAG, "<$1$2/>").replace(/&nbsp;/g, "&#160;");
  if (!/<svg\b[^>]*\sxmlns=/i.test(svg)) svg = svg.replace(/<svg\b/i, '<svg xmlns="http://www.w3.org/2000/svg"');
  return `<?xml version="1.0" encoding="UTF-8"?>\n${svg}\n`;
}
