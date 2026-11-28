import { describe, expect, it } from "vitest";
import { questions, sections } from "./content.ts";
import { handbookAnswer, handbookStarters, search, stem } from "./handbookSearch.ts";

const top = (question: string) => search(question)[0]?.passage;

describe("stem", () => {
  it("brings the handbook's word forms together", () => {
    expect(stem("chunks")).toBe(stem("chunking"));
    expect(stem("evaluate")).toBe(stem("evaluation"));
    expect(stem("evals")).toBe(stem("evaluating"));
    expect(stem("retrieve")).toBe(stem("retrieval"));
    expect(stem("embeddings")).toBe(stem("embed"));
    expect(stem("agentic")).toBe(stem("agents"));
    expect(stem("cached")).toBe(stem("caching"));
  });

  it("keeps different words apart", () => {
    expect(stem("interview")).not.toBe(stem("internal"));
    expect(stem("model")).not.toBe(stem("module"));
  });
});

describe("search", () => {
  it("finds the section a question belongs to", () => {
    expect(top("Why add BM25 if I already have embeddings?")?.sectionId).toBe("module-04");
    expect(top("MCP vs A2A")?.sectionId).toBe("module-05");
    expect(top("why does temperature 0 still give different outputs")?.sectionId).toBe("module-02");
    expect(top("indirect prompt injection in an email agent")?.sectionId).toBe("module-09");
    expect(top("LoRA adapters")?.sectionId).toBe("module-06");
    expect(top("continuous batching vLLM")?.sectionId).toBe("module-07");
    expect(top("how do you trust an LLM-as-judge")?.sectionId).toBe("module-08");
  });

  it("returns an interview question with its answer pointer", () => {
    const passage = top("When would you pick pgvector over a dedicated vector DB?");
    expect(passage?.body).toContain("pgvector");
    expect(passage?.body).toContain("Answer pointer:");
  });

  it("searches the diagrams, the plan critique and the module example as well", () => {
    const groups = new Set(
      ["timed system design starts too late in the plan", "how to debug wrong RAG answers step by step", "golden set lab recall@k"].flatMap((q) =>
        search(q, { limit: 6 }).map((hit) => hit.passage.group),
      ),
    );
    expect(groups.has("critique")).toBe(true);
    expect(groups.has("diagram")).toBe(true);
    expect(groups.has("module-example")).toBe(true);
  });

  it("links every passage to a page of the app", () => {
    for (const hit of search("reranker", { limit: 10 })) expect(hit.passage.href).toMatch(/^\/(handbook\/|diagrams\/|critique|module-example|$)/);
  });

  it("returns nothing for words the handbook does not use", () => {
    expect(search("kubernetes ingress controller yaml")).toEqual([]);
    expect(search("???")).toEqual([]);
    expect(search("what is the")).toEqual([]);
  });

  it("never returns quiz questions, which would give their own answers away", () => {
    const stems = new Set(questions.map((q) => q.stem));
    for (const q of questions.slice(0, 40)) for (const hit of search(q.stem, { limit: 6 })) expect(stems.has(hit.passage.body)).toBe(false);
  });

  it("ranks the section on screen first when it has a match", () => {
    const hits = search("evaluation", { sectionId: "module-10", limit: 8 });
    const elsewhere = search("evaluation", { limit: 8 });
    const position = (list: typeof hits) => list.findIndex((hit) => hit.passage.sectionId === "module-10");
    if (position(hits) !== -1 && position(elsewhere) !== -1) expect(position(hits)).toBeLessThanOrEqual(position(elsewhere));
  });
});

describe("handbookAnswer", () => {
  it("answers a general question with linked passages", () => {
    const answer = handbookAnswer("Why add BM25 if I already have embeddings?");
    expect(answer).toContain("](/handbook/module-04");
    expect(answer).toMatch(/BM25/);
  });

  it("says so when nothing matches", () => {
    expect(handbookAnswer("kubernetes ingress controller")).toMatch(/^Nothing in the handbook matches/);
  });

  it("gives the answer pointer for the interview question on screen", () => {
    const section = sections.find((s) => s.id === "module-05")!;
    const item = section.blocks.flatMap((block) => (block.type === "questions" ? block.items : []))[0]!;
    const answer = handbookAnswer("Ask me this question, wait for my answer, then grade it against the answer pointer.", {
      kind: "interview-question",
      sectionId: "module-05",
      questionId: item.id,
    });
    expect(answer).toContain(item.question);
    expect(answer).toContain(item.pointer);
    // The same question is not listed again as a related passage.
    expect(answer.split(item.question).length - 1).toBe(1);
  });

  it("says where to look as a hint, and keeps the passage and the answer back until it is checked", () => {
    const quiz = questions[0]!;
    const hint = handbookAnswer("Give me a hint without telling me the answer.", { kind: "quiz-question", questionId: quiz.id, revealed: false });
    expect(hint).toContain(`page ${quiz.source.page}`);
    expect(hint).toContain(`](/handbook/${quiz.sectionId}?view=text)`);
    // No question's hint may contain what would settle it.
    for (const q of questions) {
      const text = handbookAnswer("Give me a hint", { kind: "quiz-question", questionId: q.id, revealed: false });
      expect(text).not.toContain(q.source.quote);
      expect(text).not.toContain(q.explanation);
      expect(text).not.toContain(q.options[q.answerIndex]!);
    }

    const after = handbookAnswer("Why is that right?", { kind: "quiz-question", questionId: quiz.id, revealed: true });
    expect(after).toContain(quiz.explanation);
    expect(after).toContain(quiz.source.quote);
  });

  it("lists the steps of the diagram on screen", () => {
    const answer = handbookAnswer("Walk me through this diagram.", { kind: "diagram", diagramId: "rag-pipeline" });
    expect(answer).toContain("](/diagrams/rag-pipeline)");
    expect(answer).toMatch(/^1\. \*\*/m);
  });

  it("falls back to a general search when the context names something that no longer exists", () => {
    const answer = handbookAnswer("hybrid search", { kind: "diagram", diagramId: "no-such-diagram" });
    expect(answer).toContain("](/handbook/module-04");
  });
});

describe("handbookStarters", () => {
  it("offers the section's own interview questions", () => {
    const starters = handbookStarters({ kind: "section", sectionId: "module-04" });
    expect(starters.length).toBeGreaterThan(0);
    for (const starter of starters) expect(handbookAnswer(starter, { kind: "section", sectionId: "module-04" })).not.toMatch(/^Nothing in the handbook/);
  });

  it("offers questions that have answers when nothing is on screen", () => {
    for (const starter of handbookStarters()) expect(handbookAnswer(starter)).not.toMatch(/^Nothing in the handbook/);
  });
});
