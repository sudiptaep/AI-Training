import { Fragment, type ReactNode } from "react";

/**
 * Renders the inline subset the handbook content uses: **bold**, *italic* and `code`.
 * Everything else is shown as plain text, so content can never inject markup.
 */
export function InlineText({ text }: { text: string }) {
  return <>{parse(text)}</>;
}

const TOKEN = /(\*\*[^*]+?\*\*|\*[^*\s][^*]*?\*|`[^`]+?`)/g;

function parse(text: string): ReactNode[] {
  return text.split(TOKEN).map((part, i) => {
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) return <strong key={i}>{part.slice(2, -2)}</strong>;
    if (part.startsWith("`") && part.endsWith("`") && part.length > 2) return <code key={i}>{part.slice(1, -1)}</code>;
    if (part.startsWith("*") && part.endsWith("*") && part.length > 2) return <em key={i}>{part.slice(1, -1)}</em>;
    return <Fragment key={i}>{part}</Fragment>;
  });
}

/** The same text with the inline markers removed, for labels, titles and aria text. */
export function plainText(text: string): string {
  return text.replace(/\*\*([^*]+?)\*\*/g, "$1").replace(/\*([^*\s][^*]*?)\*/g, "$1").replace(/`([^`]+?)`/g, "$1");
}
