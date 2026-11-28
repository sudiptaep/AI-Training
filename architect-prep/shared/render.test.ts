import { describe, expect, it } from "vitest";
import { diagramToMarkdown } from "./render.ts";
import type { Diagram } from "./schema.ts";

const diagram: Diagram = {
  id: "agent-loop",
  title: "The agent loop",
  description: "How an agent decides, acts and checks.",
  sectionIds: ["module-05"],
  steps: [
    { title: "Read the goal", detail: "The model reads the task.", node: "goal" },
    { title: "Is the task done?", detail: "The loop repeats until it is.", node: "done" },
    { title: "Stop.", detail: "Return the result.", node: "stop" },
    { title: "Two exits:", detail: "Finished, or out of budget.", node: "stop" },
  ],
};

describe("diagramToMarkdown", () => {
  const markdown = diagramToMarkdown(diagram, 'flowchart TD\n  goal["Goal"] --> done{"Done?"}\n');

  it("gives the title, the description, the source in a mermaid fence and a numbered walkthrough", () => {
    expect(markdown.split("\n\n").slice(0, 4)).toEqual([
      "## The agent loop",
      "How an agent decides, acts and checks.",
      '```mermaid\nflowchart TD\n  goal["Goal"] --> done{"Done?"}\n```',
      "Walkthrough:",
    ]);
  });

  it("ends a step title with a full stop only when it has no closing punctuation of its own", () => {
    expect(markdown.split("\n\n")[4]!.split("\n")).toEqual([
      "1. **Read the goal.** The model reads the task.",
      "2. **Is the task done?** The loop repeats until it is.",
      "3. **Stop.** Return the result.",
      "4. **Two exits:** Finished, or out of budget.",
    ]);
  });
});
