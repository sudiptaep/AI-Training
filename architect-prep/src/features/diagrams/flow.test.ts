import { describe, expect, it } from "vitest";
import { leadIns, parseFlow } from "./flow.ts";

describe("parseFlow", () => {
  it("reads declarations and links, ignoring label text", () => {
    const flow = parseFlow(`flowchart TD
  budgets["Set budgets:<br/>steps, tokens,<br/>cost, timeout"]
  observe["Observe"]
  done_check{"Task done?"}
  budgets --> observe
  observe --> done_check`);
    expect(flow.nodes).toEqual(["budgets", "observe", "done_check"]);
    expect(flow.links).toEqual([
      ["budgets", "observe"],
      ["observe", "done_check"],
    ]);
  });

  it("reads links that carry a label, in each of Mermaid's spellings", () => {
    const flow = parseFlow(`flowchart TD
  a -- "no" --> b
  a -- yes, go on --> c
  b -->|approved| d
  c -. maybe .-> d
  d == "always" ==> e`);
    expect(flow.nodes).toEqual(["a", "b", "c", "d", "e"]);
    expect(flow.links).toEqual([
      ["a", "b"],
      ["a", "c"],
      ["b", "d"],
      ["c", "d"],
      ["d", "e"],
    ]);
  });

  it("reads chains, groups, links without spaces and nodes declared inside a link", () => {
    const flow = parseFlow(`graph LR
  a --> b --> c
  a & b --> d
  c-->d
  d ~~~ e
  e --- f[Unquoted (label) text]; f -.-> g{{"Hexagon"}}
  g --o h
  h --x box`);
    expect(flow.links).toEqual([
      ["a", "b"],
      ["b", "c"],
      ["a", "d"],
      ["b", "d"],
      ["c", "d"],
      ["d", "e"],
      ["e", "f"],
      ["f", "g"],
      ["g", "h"],
      ["h", "box"],
    ]);
    expect(flow.nodes).toEqual(["a", "b", "c", "d", "e", "f", "g", "h", "box"]);
  });

  it("does not take a subgraph for a node, or a link between subgraphs for a link between nodes", () => {
    const flow = parseFlow(`flowchart LR
  subgraph ingest["Ingestion pipeline"]
    direction TB
    load["Load"]
    parse["Parse<br/>PDFs, tables,<br/>scans, slides"]
    load --> parse
  end
  index_store["Hybrid index<br/>BM25 + vectors"]
  subgraph query["Query pipeline"]
    direction TB
    rewrite["Rewrite<br/>the query"]
  end
  ingest --> index_store
  index_store --> query`);
    expect(flow.nodes).toEqual(["load", "parse", "index_store", "rewrite"]);
    expect(flow.links).toEqual([["load", "parse"]]);
  });

  it("skips comments, styling and lines it cannot read", () => {
    const flow = parseFlow(`%% a --> comment
flowchart TD
  classDef loud fill:#f00
  class a loud
  style a stroke-width:2px
  a --> b
  this is not mermaid
  b -->
  click a callback`);
    expect(flow.nodes).toEqual(["a", "b"]);
    expect(flow.links).toEqual([["a", "b"]]);
  });

  it("gives an empty flow for empty source", () => {
    expect(parseFlow("")).toEqual({ nodes: [], links: [] });
  });
});

describe("leadIns", () => {
  const flow = parseFlow(`flowchart TD
  parse --> clean
  clean --> chunk
  chunk --> split_a
  chunk --> split_b
  split_a --> merge
  split_b --> merge
  merge --> embed
  loose`);
  const named = new Set(["parse", "chunk", "embed"]);

  it("maps each unnamed node to the named nodes that lead to it", () => {
    const leads = leadIns(flow, named);
    expect([...leads.keys()]).toEqual(["clean", "split_a", "split_b", "merge", "loose"]);
    expect(leads.get("clean")).toEqual(["parse"]);
    expect(leads.get("split_a")).toEqual(["chunk"]);
    expect(leads.get("merge")).toEqual(["chunk"]);
    expect(leads.get("loose")).toEqual([]);
  });

  it("does not look past a named node", () => {
    expect(leadIns(flow, named).get("merge")).not.toContain("parse");
  });

  it("copes with a loop of unnamed nodes", () => {
    const loop = parseFlow("flowchart TD\n  start --> a\n  a --> b\n  b --> a");
    expect(leadIns(loop, new Set(["start"])).get("b")).toEqual(["start"]);
  });
});
