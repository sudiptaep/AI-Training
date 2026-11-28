import { describe, expect, it } from "vitest";
import { getSection, type Section } from "../../../lib/content.ts";
import { DESIGN_STEPS } from "../../../lib/study.ts";
import {
  antiPatterns,
  architecture,
  caseLabel,
  cases,
  designStages,
  flagshipCase,
  framework,
  parseAntiPatterns,
  parseArchitecture,
  parseCases,
  parseFramework,
  parsePrompts,
  plain,
  prompts,
  splitPoints,
} from "./handbook.ts";

const section = (blocks: Section["blocks"]): Section => ({ id: "case-studies", kind: "cases", title: "Fixture", pages: [1, 2], summary: "", blocks });

describe("text helpers", () => {
  it("removes bold marks and the closing full stop", () => {
    expect(plain("**Design**: a → b.")).toBe("Design: a → b");
    expect(plain("No stop")).toBe("No stop");
  });

  it("splits on commas, but not inside brackets or quotes", () => {
    expect(splitPoints("users, scale (users, QPS, corpus size), budget.")).toEqual(["users", "scale (users, QPS, corpus size)", "budget"]);
    expect(splitPoints('stale ACLs, "I don\'t know, sorry" behaviour')).toEqual(["stale ACLs", '"I don\'t know, sorry" behaviour']);
  });

  it("splits on semicolons when the line has them, keeping the commas inside each point", () => {
    expect(splitPoints("autonomy vs risk; workflow for refunds (deterministic) vs agent, for open questions.")).toEqual([
      "autonomy vs risk",
      "workflow for refunds (deterministic) vs agent, for open questions",
    ]);
  });

  it("drops the joining word before the last point", () => {
    expect(splitPoints("rules, classical ML, LLM workflow, or agent")).toEqual(["rules", "classical ML", "LLM workflow", "agent"]);
  });

  it("reads a one-line design as stages, with a side note after a semicolon", () => {
    expect(designStages("planner → coder → PR with human review; MCP for tools (Git, Jira, CI).")).toEqual({
      stages: ["planner", "coder", "PR with human review"],
      aside: "MCP for tools (Git, Jira, CI)",
    });
    expect(designStages("a → b")).toEqual({ stages: ["a", "b"], aside: null });
    expect(designStages("")).toEqual({ stages: [], aside: null });
  });
});

describe("parsing a fixture", () => {
  const fixture = section([
    { type: "heading", text: "The 3-step answer framework" },
    {
      type: "list",
      ordered: true,
      items: ["**Clarify** (5-8 min): users, budget.", "**Decide** and which kind: rules, or agent.", "**Deep-dive the hardest part** (usually retrieval or serving)."],
    },
    { type: "heading", text: 'Case 7 — Search assistant ("find anything")' },
    { type: "list", ordered: false, items: ["**Requirements**: 10 users, fast.", "**Design**: a → b.", "**Key trade-offs**: x vs y.", "**Watch-outs**: z."] },
    { type: "heading", text: "Case 8 — No list follows" },
    { type: "paragraph", text: "Not a case." },
    { type: "heading", text: "Case 9 — Plain title" },
    { type: "list", ordered: false, items: ["**Design**: only a design."] },
    { type: "callout", label: "More practice prompts:", text: "first prompt; second prompt, with a comma; third." },
  ]);

  it("reads each step's name, time guidance and cues", () => {
    expect(parseFramework(fixture)).toEqual([
      { name: "Clarify", time: "5-8 min", cues: ["users", "budget"] },
      { name: "Decide", time: null, cues: ["rules", "agent"] },
      { name: "Deep-dive the hardest part", time: null, cues: ["usually retrieval or serving"] },
    ]);
  });

  it("reads a case from its heading and the list under it", () => {
    expect(parseCases(fixture)).toEqual([
      { id: "case-7", number: 7, title: "Search assistant", aside: '"find anything"', requirements: "10 users, fast", design: "a → b", tradeOffs: "x vs y", watchOuts: "z" },
      { id: "case-9", number: 9, title: "Plain title", aside: null, requirements: "", design: "only a design", tradeOffs: "", watchOuts: "" },
    ]);
  });

  it("reads the practice prompts, one per semicolon", () => {
    expect(parsePrompts(fixture)).toEqual(["First prompt", "Second prompt, with a comma", "Third"]);
  });

  it("returns nothing for a section that is missing or has no such content", () => {
    for (const empty of [undefined, section([{ type: "paragraph", text: "Nothing here." }])]) {
      expect(parseFramework(empty)).toEqual([]);
      expect(parseCases(empty)).toEqual([]);
      expect(parsePrompts(empty)).toEqual([]);
      expect(parseAntiPatterns(empty)).toEqual([]);
    }
  });

  it("reads the anti-patterns from the list after their callout, not from an earlier list", () => {
    const catalog = section([
      { type: "list", ordered: false, items: ["Not an anti-pattern."] },
      { type: "callout", label: "Common anti-patterns to call out", text: "(interviewers love these):" },
      { type: "list", ordered: false, items: ["Agent for a workflow.", "No eval set."] },
    ]);
    expect(parseAntiPatterns(catalog)).toEqual(["Agent for a workflow", "No eval set"]);
  });

  it("falls back to the handbook's eight boxes when the figure cannot be read", () => {
    const { layers, concerns } = parseArchitecture(section([{ type: "paragraph", text: "No figure." }]));
    expect(layers.map((part) => part.name)).toEqual(["Channels", "AI gateway and policy layer", "Orchestration", "Capabilities", "Data foundation"]);
    expect(concerns.map((part) => part.name)).toEqual(["Evaluation", "Observability", "Governance"]);
    expect([...layers, ...concerns].every((part) => part.hint === "")).toBe(true);
  });
});

describe("the app's handbook", () => {
  it("has a cue list for each of the eight scored steps, and the two time rules the round checks", () => {
    expect(framework).toHaveLength(DESIGN_STEPS.length);
    expect(framework[0]).toMatchObject({ name: "Clarify", time: "5-8 min" });
    expect(framework[0]!.cues).toContain("success metric");
    expect(framework.every((step) => step.cues.length > 0)).toBe(true);
    // round.ts holds these two rules as numbers; this fails if the handbook's wording moves away from them.
    expect(getSection("reference-architecture")?.summary).toContain("first 10 minutes");
  });

  it("has five cases, each with all four lines", () => {
    expect(cases.map((item) => item.number)).toEqual([1, 2, 3, 4, 5]);
    for (const item of cases) {
      expect(item.title).not.toMatch(/[()]/);
      expect(item.requirements).not.toBe("");
      expect(designStages(item.design).stages.length).toBeGreaterThan(3);
      expect(splitPoints(item.tradeOffs).length).toBeGreaterThan(1);
      expect(splitPoints(item.watchOuts).length).toBeGreaterThan(2);
    }
    expect(caseLabel(cases[0]!)).toBe("Case 1: Enterprise knowledge assistant");
    expect(flagshipCase?.number).toBe(3);
  });

  it("has six practice prompts", () => {
    expect(prompts).toHaveLength(6);
    expect(prompts[0]).toBe("AI code reviewer for a 500-engineer org");
    expect(prompts[5]).toBe("Meeting-notes summariser with action items pushed to Jira");
  });

  it("has eight anti-patterns", () => {
    expect(antiPatterns).toHaveLength(8);
    expect(antiPatterns[0]).toBe("Agent for a problem a 5-step workflow solves");
    expect(antiPatterns.every((text) => !text.endsWith("."))).toBe(true);
  });

  it("has five layers and three cross-cutting concerns, each with a hint from the diagram", () => {
    expect(architecture.layers.map((part) => part.name)).toEqual(["Channels", "AI gateway and policy layer", "Orchestration", "Capabilities", "Data foundation"]);
    expect(architecture.concerns.map((part) => part.name)).toEqual(["Evaluation", "Observability", "Governance"]);
    expect(architecture.layers[1]!.hint).toBe("auth, quotas, routing, cache, guardrails");
    expect(architecture.layers[3]!.hint).toBe("Retrieval, tools via MCP, models");
    expect(architecture.concerns[0]!.hint).toBe("golden sets, LLM judges, eval gate");
    // The names go into the record separated by commas.
    expect([...architecture.layers, ...architecture.concerns].every((part) => !part.name.includes(","))).toBe(true);
  });
});
