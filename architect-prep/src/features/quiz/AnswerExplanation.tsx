import { Link } from "react-router-dom";
import { getSection, sectionLabel, type Question } from "../../lib/content.ts";
import { InlineText } from "../../ui/index.ts";

/**
 * Why the keyed answer is right, then the handbook text that supports it, with its page.
 * The section opens in a new tab so that following the source does not abandon a quiz in progress.
 */
export function AnswerExplanation({ question }: { question: Question }) {
  const section = getSection(question.sectionId);
  return (
    <div className="grid min-w-0 gap-4">
      <p className="max-w-[68ch] leading-relaxed text-ink wrap-anywhere">
        <InlineText text={question.explanation} />
      </p>
      <figure className="grid max-w-[68ch] gap-2">
        {/* A passage lifted from the handbook: its own words, so serif, set against a guide line. */}
        <blockquote className="border-l-[3px] border-brand-line py-1 pl-4 font-serif leading-relaxed text-ink italic wrap-anywhere">
          <p>
            <InlineText text={question.source.quote} />
          </p>
        </blockquote>
        {/* Indented to line up with the passage: its padding plus its rule. */}
        <figcaption className="flex flex-wrap gap-x-3 gap-y-1 pl-[calc(1rem+3px)] text-sm text-ink-2">
          <span>Handbook, page {question.source.page}.</span>
          {section ? (
            <span>
              <Link to={`/handbook/${section.id}`} target="_blank" rel="noopener" className="font-semibold">
                Open {sectionLabel(section)}
              </Link>{" "}
              <span className="text-xs">(opens in a new tab)</span>
            </span>
          ) : null}
        </figcaption>
      </figure>
    </div>
  );
}
