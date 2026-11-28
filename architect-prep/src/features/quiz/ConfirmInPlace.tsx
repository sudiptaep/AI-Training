import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { Button } from "../../ui/index.ts";

/**
 * A button that asks before it acts, in the same spot: the button gives way to a question and two answers.
 * Focus goes to the answer that changes nothing, Escape backs out, and focus returns to the button afterwards.
 */
export function ConfirmInPlace({
  label,
  question,
  detail,
  cancelLabel,
  onConfirm,
}: {
  /** The name of the action. The button that opens the question and the one that confirms it both carry it. */
  label: string;
  question: string;
  detail?: ReactNode;
  cancelLabel: string;
  onConfirm: () => void;
}) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const wasOpen = useRef(false);
  const id = useId();

  useEffect(() => {
    if (open) box.current?.querySelector<HTMLElement>("[data-cancel]")?.focus();
    else if (wasOpen.current) box.current?.querySelector<HTMLElement>("[data-trigger]")?.focus();
    wasOpen.current = open;
  }, [open]);

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (open && event.key === "Escape") {
      // Handled here, so the same press does not also close the Ask Claude panel.
      event.preventDefault();
      event.stopPropagation();
      setOpen(false);
    }
  };

  return (
    <div ref={box} className="grid min-w-0 justify-items-start" onKeyDown={onKeyDown}>
      {open ? (
        // A caution note, so it is ochre.
        <div
          className="grid max-w-[68ch] justify-items-start gap-2 rounded-lg border border-ochre-line bg-ochre-tint px-4 py-3"
          role="group"
          aria-labelledby={`${id}-q`}
          aria-describedby={detail ? `${id}-d` : undefined}
        >
          <p className="font-bold text-ink" id={`${id}-q`}>
            {question}
          </p>
          {detail ? (
            <p className="text-sm leading-normal text-ink" id={`${id}-d`}>
              {detail}
            </p>
          ) : null}
          <div className="mt-1 flex flex-wrap gap-2">
            <Button
              size="sm"
              variant="primary"
              onClick={() => {
                setOpen(false);
                onConfirm();
              }}
            >
              {label}
            </Button>
            <Button size="sm" data-cancel onClick={() => setOpen(false)}>
              {cancelLabel}
            </Button>
          </div>
        </div>
      ) : (
        <Button size="sm" variant="quiet" data-trigger onClick={() => setOpen(true)}>
          {label}
        </Button>
      )}
    </div>
  );
}
