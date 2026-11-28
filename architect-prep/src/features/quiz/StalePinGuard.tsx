import { useEffect } from "react";
import { clearPinned, useChat } from "../../lib/chat.ts";

/**
 * Keeps Ask Claude from answering about a quiz question that is no longer the one on screen.
 *
 * An "Ask Claude" button pins its question to the next message, and the pin stays until a message is sent.
 * If the learner asks for a hint, sends nothing and carries on, the pin would still name the old question,
 * or still say its answer is hidden after it has been shown, and the tutor would answer to that.
 * This drops a quiz pin as soon as it disagrees with the screen; the next message then goes with what is
 * on screen. Pins made anywhere else in the app are left alone.
 *
 * In a session, pass the question on screen and whether its answer is out. On the results page every
 * answer is out and no single question is on screen: pass `questionId={null}` and `revealed`.
 *
 * It renders nothing, and it is its own component so that only it re-renders as the conversation changes.
 */
export function StalePinGuard({ questionId, revealed }: { questionId: string | null; revealed: boolean }) {
  const pinned = useChat().pinned?.context;
  const stale =
    pinned?.kind === "quiz-question" && (pinned.revealed !== revealed || (questionId !== null && pinned.questionId !== questionId));
  useEffect(() => {
    if (stale) clearPinned();
  }, [stale]);
  return null;
}
