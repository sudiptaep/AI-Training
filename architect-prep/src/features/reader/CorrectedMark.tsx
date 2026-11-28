import { Link } from "react-router-dom";
import { correctionsIn } from "../../lib/content.ts";

/**
 * A small mark after a passage whose wording the fact check corrected, linking to what it said before and why.
 * It draws nothing for a passage that is as the PDF has it.
 */
export function CorrectedMark({ text }: { text: string }) {
  const corrections = correctionsIn(text);
  if (corrections.length === 0) return null;
  return (
    <>
      {corrections.map((item) => (
        <Link
          key={item.id}
          to={`/fact-check#${item.id}`}
          className="ml-1.5 inline-flex items-center rounded-full border border-stamp-line bg-stamp-tint px-1.5 align-middle font-sans text-[0.68rem] leading-[1.5] font-semibold text-stamp no-underline hover:border-stamp hover:text-stamp print:hidden"
          title={`Corrected: ${item.topic}. See what the PDF says and why it changed.`}
        >
          Corrected<span className="visually-hidden">: {item.topic}</span>
        </Link>
      ))}
    </>
  );
}
