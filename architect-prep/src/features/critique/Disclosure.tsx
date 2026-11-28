import { ChevronRight } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useId, useState, type ReactNode } from "react";
import { cx } from "../../ui/index.ts";

/**
 * Long text kept out of sight until it is asked for: a quiet button with a chevron that turns, and the text
 * beneath it. Closed, the text is not in the page at all.
 */
export function Disclosure({ label, children, defaultOpen = false, className }: { label: ReactNode; children: ReactNode; defaultOpen?: boolean; className?: string }) {
  const [open, setOpen] = useState(defaultOpen);
  const region = useId();
  const calm = useReducedMotion();
  return (
    <div className={cx("grid min-w-0 grid-cols-[minmax(0,1fr)] justify-items-start", className)}>
      {/* The hover wash is see-through cobalt, so it shows on paper and on a tinted band alike. */}
      <button
        type="button"
        className="group -ml-1.5 inline-flex min-h-7 items-center gap-1.5 rounded-lg py-0.5 pr-2 pl-1.5 text-left text-sm leading-snug font-semibold text-brand transition-colors hover:bg-brand/10 hover:text-brand-ink"
        aria-expanded={open}
        aria-controls={open ? region : undefined}
        onClick={() => setOpen(!open)}
      >
        <ChevronRight size={16} aria-hidden="true" className="flex-none transition-transform duration-200 group-aria-expanded:rotate-90" />
        <span>{label}</span>
      </button>
      <AnimatePresence initial={false}>
        {open ? (
          <motion.div
            id={region}
            className="min-w-0 justify-self-stretch overflow-hidden"
            initial={calm ? false : { height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={calm ? undefined : { height: 0, opacity: 0 }}
            transition={{ duration: 0.24, ease: [0.2, 0.7, 0.2, 1] }}
          >
            <div className="grid gap-3 pt-2">{children}</div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
