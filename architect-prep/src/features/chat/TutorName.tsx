import { useTutorName } from "../../lib/chat.ts";

/**
 * Who the Ask panel answers with right now: "Claude", or "the handbook" when no API key is set or the server is
 * not running. Buttons use it in their labels ("Ask <TutorName /> about this"), so none promises Claude when
 * there is none.
 */
export function TutorName() {
  return <>{useTutorName()}</>;
}
