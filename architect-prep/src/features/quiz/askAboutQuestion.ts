import { askClaude } from "../../lib/chat.ts";
import { plainText } from "../../ui/index.ts";
import type { SessionQuestion } from "./quizEngine.ts";
import { questionContextLabel } from "./sectionNames.ts";

/**
 * Opens Ask Claude on one quiz question with a first message ready to edit.
 * Before the answer is shown the tutor is told so, and the draft asks only for a hint.
 * The server knows the question by id but not what the learner picked, so the draft quotes it.
 */
export function askAboutQuestion(item: SessionQuestion, chosenIndex: number | null, revealed: boolean) {
  const label = questionContextLabel(item.question);
  const context = { kind: "quiz-question", questionId: item.question.id, revealed } as const;
  if (!revealed) {
    askClaude({ context, label, draft: "Give me a hint without telling me the answer." });
    return;
  }
  const correct = plainText(item.options[item.correctIndex]?.text ?? "");
  const chosen = chosenIndex === null ? null : plainText(item.options[chosenIndex]?.text ?? "");
  const draft =
    chosen === null
      ? `I did not answer this one. Why is "${correct}" the correct answer?`
      : chosenIndex === item.correctIndex
        ? `I chose "${correct}" and it was right. Explain why it is correct and why each of the other options is not.`
        : `Why is "${correct}" the correct answer, and why is my answer, "${chosen}", not right?`;
  askClaude({ context, label, draft });
}
