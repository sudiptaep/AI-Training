// @vitest-environment jsdom
/**
 * What a request to the tutor carries: `toMessages` turns the transcript on screen into the history the server gets.
 */
import { describe, expect, it } from "vitest";
import { toMessages, type ChatTurn } from "./chat.ts";

let next = 0;
const ask = (content: string): ChatTurn => ({ id: `t${next++}`, role: "user", content });
const answer = (content: string, status: ChatTurn["status"] = "done"): ChatTurn => ({ id: `t${next++}`, role: "assistant", content, status });
const failed = (code: NonNullable<ChatTurn["error"]>["code"], content = ""): ChatTurn => ({
  id: `t${next++}`,
  role: "assistant",
  content,
  status: "error",
  error: { code, message: "It failed." },
});

/** `count` finished exchanges, numbered from 1. */
const exchanges = (count: number): ChatTurn[] => Array.from({ length: count }, (_, i) => [ask(`q${i + 1}`), answer(`a${i + 1}`)]).flat();
const contents = (turns: ChatTurn[]) => toMessages(turns).map((message) => message.content);

describe("toMessages", () => {
  it("sends the questions and the finished answers in order, with each question's context", () => {
    const turns: ChatTurn[] = [
      { ...ask("What is hybrid search?"), context: { kind: "section", sectionId: "module-04" }, contextLabel: "Module 4" },
      answer("  Keyword and vector search together.  "),
      ask("And reranking?"),
    ];
    expect(toMessages(turns)).toEqual([
      { role: "user", content: "What is hybrid search?", context: { kind: "section", sectionId: "module-04" } },
      { role: "assistant", content: "Keyword and vector search together." },
      { role: "user", content: "And reranking?" },
    ]);
  });

  it("keeps a stopped answer and leaves out an answer that failed", () => {
    expect(contents([ask("q1"), answer("half an answer", "stopped"), ask("q2"), failed("network", "partial text"), ask("q3")])).toEqual([
      "q1",
      "half an answer",
      "q2",
      "q3",
    ]);
  });

  describe("after Claude declined a question", () => {
    it("does not send the declined question again with the next one", () => {
      expect(contents([...exchanges(1), ask("declined question"), failed("refused"), ask("rephrased question")])).toEqual(["q1", "a1", "rephrased question"]);
    });

    it("drops every question of the declined request, which went out as one turn", () => {
      const turns = [...exchanges(1), ask("first try"), failed("network"), ask("second try"), failed("refused"), ask("rephrased question")];
      expect(contents(turns)).toEqual(["q1", "a1", "rephrased question"]);
    });

    it("keeps it out of every later request, not only the next", () => {
      const turns = [ask("declined question"), failed("refused"), ask("q1"), answer("a1"), ask("q2")];
      expect(contents(turns)).toEqual(["q1", "a1", "q2"]);
    });

    it("still sends it for Try again, which removes the declined turn first", () => {
      expect(contents([...exchanges(1), ask("declined question")])).toEqual(["q1", "a1", "declined question"]);
    });

    it("keeps a question whose answer failed for another reason", () => {
      expect(contents([ask("q1"), failed("overloaded"), ask("q2")])).toEqual(["q1", "q2"]);
    });
  });

  describe("a long conversation", () => {
    /** The request for question `n`, after `n - 1` finished exchanges. */
    const request = (n: number) => contents([...exchanges(n - 1), ask(`q${n}`)]);

    it("sends everything for the first 20 questions", () => {
      expect(request(20)).toHaveLength(39);
      expect(request(20)[0]).toBe("q1");
    });

    it("never sends more than 40 messages and always starts on a question", () => {
      for (let n = 1; n <= 75; n++) {
        const messages = toMessages([...exchanges(n - 1), ask(`q${n}`)]);
        expect(messages.length).toBeLessThanOrEqual(40);
        expect(messages[0]!.role).toBe("user");
        expect(messages.at(-1)!.content).toBe(`q${n}`);
      }
    });

    it("moves the start of the history ten exchanges at a time, so the cached prefix is read in between", () => {
      const starts = Array.from({ length: 30 }, (_, i) => request(21 + i)[0]);
      expect(starts.slice(0, 10)).toEqual(Array(10).fill("q11"));
      expect(starts.slice(10, 20)).toEqual(Array(10).fill("q21"));
      expect(starts.slice(20, 30)).toEqual(Array(10).fill("q31"));
    });

    it("only appends to the previous request between two moves", () => {
      for (let n = 22; n <= 30; n++) {
        const previous = request(n - 1);
        expect(request(n).slice(0, previous.length)).toEqual(previous);
      }
    });

    it("starts on a question when a cut lands on an answer", () => {
      // One question went unanswered, so questions and answers swap places from there on.
      const turns = [ask("unanswered"), failed("network"), ...exchanges(20), ask("q21")];
      const messages = toMessages(turns);
      expect(messages[0]).toEqual({ role: "user", content: "q11" });
      expect(messages).toHaveLength(21);
    });
  });
});
