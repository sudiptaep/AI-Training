import { cx } from "../../ui/index.ts";
import type { Mark, MarkKind } from "./critiqueModel.ts";
import { JumpLink } from "./jump.tsx";

const KIND_NAME: Record<MarkKind, string> = { strength: "Strength", gap: "Gap", improvement: "Improvement" };

/** Review marks: strengths are stamped green, gaps are redlined, improvements are drawn in cobalt. */
const KIND_LOOK: Record<MarkKind, string> = {
  strength: "border-stamp-line bg-stamp-tint text-stamp",
  gap: "border-redline-line bg-redline-tint text-redline",
  improvement: "border-brand-line bg-brand-tint text-brand-ink",
};

// What the link and the plain sample share: a finding's id in small, even figures.
const MARK = "inline-flex items-center justify-center border px-2 text-xs leading-none font-bold whitespace-nowrap tabular-nums";

/** A review mark on the plan: a finding's id, toned by kind. Selecting it moves to the finding and focuses it. */
export function MarkLink({ mark }: { mark: Mark }) {
  return (
    <JumpLink
      to={mark.id}
      className={cx(MARK, "min-h-7 min-w-10 rounded-full no-underline transition-colors hover:bg-paper hover:underline hover:decoration-2", KIND_LOOK[mark.kind])}
      data-kind={mark.kind}
      title={mark.title}
    >
      <span className="visually-hidden">{KIND_NAME[mark.kind]} </span>
      {mark.id}
    </JumpLink>
  );
}

/** The same mark as a plain sample, for the key and for ids that have nothing to link to. Squarer, so it does not read as something to press. */
export function MarkSample({ kind, children }: { kind: MarkKind; children: string }) {
  return (
    <span className={cx(MARK, "min-h-6 min-w-7 rounded-md", KIND_LOOK[kind])} data-kind={kind}>
      {children}
    </span>
  );
}
