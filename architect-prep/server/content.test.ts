/**
 * Tests for the content loader (server/content.ts): what it leaves out when a file cannot be used, and that it
 * says so in the server log. Each case works on a copy of /content in a temporary folder.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from "vitest";
import { SECTION_IDS } from "../shared/schema.ts";
import { appRoot, loadContent } from "./content.ts";

let dir: string;
let warn: MockInstance<typeof console.warn>;

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "architect-prep-content-"));
  fs.cpSync(path.join(appRoot, "content"), dir, { recursive: true });
  warn = vi.spyOn(console, "warn").mockImplementation(() => {});
});

afterEach(() => {
  vi.restoreAllMocks();
  fs.rmSync(dir, { recursive: true, force: true });
});

/** The lines written to the log, one string each. */
const logged = () => warn.mock.calls.map((call) => String(call[0]));

const readJson = (file: string) => JSON.parse(fs.readFileSync(path.join(dir, file), "utf8")) as Record<string, unknown>;
const writeJson = (file: string, value: unknown) => fs.writeFileSync(path.join(dir, file), JSON.stringify(value, null, 2));

describe("loadContent", () => {
  it("loads every section of the content on disk and logs nothing", () => {
    const content = loadContent(dir, "a-signature");
    expect(content.sections.map((section) => section.id)).toEqual([...SECTION_IDS]);
    expect(content.questions.size).toBeGreaterThan(0);
    expect(content.diagrams.length).toBeGreaterThan(0);
    expect(content.studyPlan).not.toBeNull();
    expect(content.critique).not.toBeNull();
    expect(content.moduleExample).not.toBeNull();
    expect(content.signature).toBe("a-signature");
    expect(logged()).toEqual([]);
  });

  it("leaves out a section that fails its schema, and names the file and the first problem in the log", () => {
    const section = readJson("handbook/module-04.json") as { blocks: { type: string; items?: unknown[] }[] };
    const list = section.blocks.findIndex((block) => block.type === "list");
    expect(list, "module-04 should have a list block to break").toBeGreaterThanOrEqual(0);
    section.blocks[list]!.items = [];
    writeJson("handbook/module-04.json", section);

    const content = loadContent(dir);

    expect(content.sections.map((s) => s.id)).toEqual(SECTION_IDS.filter((id) => id !== "module-04"));
    expect(logged()).toHaveLength(2);
    expect(logged()[0]).toMatch(/^\[content\] content\/handbook\/module-04\.json does not match its schema \(/);
    expect(logged()[0]).toContain(`blocks.${list}.items: `);
    expect(logged()[0]).toMatch(/, so it is left out\.$/);
    expect(logged()[1]).toContain("npm run validate");
  });

  it("leaves out a quiz file with one bad question, and names the file and the question in the log", () => {
    const quiz = readJson("quiz/module-04.json") as { questions: { id: string; options: string[] }[] };
    const ids = quiz.questions.map((question) => question.id);
    quiz.questions[1]!.options = quiz.questions[1]!.options.slice(0, 3);
    writeJson("quiz/module-04.json", quiz);

    const content = loadContent(dir);

    for (const id of ids) expect(content.questions.has(id)).toBe(false);
    expect(content.questions.size).toBeGreaterThan(0);
    expect(logged()[0]).toContain("content/quiz/module-04.json does not match its schema (questions.1.options: ");
  });

  it("leaves out a file that is not valid JSON, and says so in the log", () => {
    fs.writeFileSync(path.join(dir, "plan-critique.json"), '{ "verdict": "A sound plan", }');

    const content = loadContent(dir);

    expect(content.critique).toBeNull();
    expect(content.sections).toHaveLength(SECTION_IDS.length);
    expect(logged()[0]).toMatch(/^\[content\] content\/plan-critique\.json is not valid JSON \(.+\), so it is left out\.$/);
  });

  it("names every file that is missing: a section, a diagram's source and the module example", () => {
    const [firstDiagram] = loadContent(dir).diagrams;
    fs.rmSync(path.join(dir, "handbook", "module-02.json"));
    fs.rmSync(path.join(dir, "diagrams", `${firstDiagram!.id}.mmd`));
    fs.rmSync(path.join(dir, "module-example.md"));

    const content = loadContent(dir);

    expect(content.sections.some((section) => section.id === "module-02")).toBe(false);
    expect(content.diagrams.some((diagram) => diagram.id === firstDiagram!.id)).toBe(false);
    expect(content.moduleExample).toBeNull();
    expect(logged()).toEqual([
      "[content] content/handbook/module-02.json could not be read, so it is left out.",
      `[content] content/diagrams/${firstDiagram!.id}.mmd could not be read, so it is left out.`,
      "[content] content/module-example.md could not be read, so it is left out.",
      expect.stringContaining("npm run validate"),
    ]);
  });
});
