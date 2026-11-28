/**
 * Reads the nodes and links out of Mermaid flowchart source.
 *
 * This is not a Mermaid parser. It understands the statements the app's diagrams use (node declarations,
 * links with or without labels, chains, "&" groups, subgraphs) and skips any line it cannot read, so a
 * diagram it only half understands still gets a walkthrough: the nodes it missed are simply not tracked.
 */

export type Link = readonly [from: string, to: string];

export type Flow = {
  /** Node ids in the order they first appear. Subgraph ids are not nodes. */
  nodes: string[];
  links: Link[];
};

const NODE_ID = /^\w[\w-]*$/;
/** Statements that are not about nodes or links. */
const KEYWORDS = new Set(["flowchart", "graph", "direction", "end", "subgraph", "classDef", "class", "style", "linkStyle", "click", "accTitle", "accDescr"]);
/** A whole link ("-->", "---", "-.->", "==>", "~~~", "--x") or one half of a labelled link ("--", ".->"). */
const LINK = /^[<xo]?[-=.~]{2,}[>xo]?$/;
/** The opening half of a link that carries its label in the middle: A -- label --> B. */
const OPENS_LABEL = /^(?:--|==|-\.)$/;
/** The same as LINK, found inside a statement. An "x" or "o" end only counts when it is not part of an id. */
const LINK_IN_TEXT = /(?:(?<![\w-])[xo]|<)?[-=.~]{2,}(?:>|[xo](?=\s|$))?/g;

/** Removes everything that is label text, leaving ids and link operators. */
function stripLabels(line: string): string {
  let text = line.replace(/"[^"]*"/g, "").replace(/\|[^|]*\|/g, " ");
  // Node shapes: [text], (text), {text}. Repeated, because shapes nest: ([text]), [[text]], {{text}}.
  for (let before = ""; before !== text; ) {
    before = text;
    text = text.replace(/[[({][^[\](){}]*[\])}]/g, "");
  }
  return text.replace(/@/g, "");
}

/** The node groups of one statement, in order: "a & b --> c" gives [["a", "b"], ["c"]]. Null when it cannot be read. */
function readChain(statement: string): string[][] | null {
  const tokens = statement.replace(LINK_IN_TEXT, " $& ").replace(/&/g, " & ").trim().split(/\s+/).filter(Boolean);
  if (tokens.length === 0 || KEYWORDS.has(tokens[0]!)) return null;

  const chain: string[][] = [[]];
  let inLabel = false;
  for (const token of tokens) {
    if (LINK.test(token)) {
      if (inLabel) inLabel = false;
      else {
        chain.push([]);
        inLabel = OPENS_LABEL.test(token);
      }
    } else if (!inLabel && token !== "&") {
      if (!NODE_ID.test(token)) return null;
      chain[chain.length - 1]!.push(token);
    }
  }
  if (inLabel || chain.some((group) => group.length === 0)) return null;
  // Without a link, only a single id is a statement (a node declaration).
  if (chain.length === 1 && chain[0]!.length !== 1) return null;
  return chain;
}

export function parseFlow(source: string): Flow {
  const nodes = new Set<string>();
  const subgraphs = new Set<string>();
  const links: Link[] = [];

  for (const line of source.split(/\r?\n/)) {
    if (line.trim().startsWith("%%")) continue;
    for (const statement of stripLabels(line).split(";")) {
      const subgraph = /^\s*subgraph\s+(\w[\w-]*)/.exec(statement);
      if (subgraph) subgraphs.add(subgraph[1]!);
      const chain = readChain(statement);
      if (!chain) continue;
      chain.flat().forEach((id) => nodes.add(id));
      for (let i = 1; i < chain.length; i++) {
        for (const from of chain[i - 1]!) for (const to of chain[i]!) links.push([from, to]);
      }
    }
  }

  // A link to or from a subgraph is not a link between nodes.
  return {
    nodes: [...nodes].filter((id) => !subgraphs.has(id)),
    links: links.filter(([from, to]) => !subgraphs.has(from) && !subgraphs.has(to)),
  };
}

/**
 * For every node that `named` leaves out: the named nodes that lead to it without passing through
 * another named node. In "parse --> clean --> chunk" with parse and chunk named, clean is led to by parse.
 */
export function leadIns(flow: Flow, named: ReadonlySet<string>): Map<string, string[]> {
  const incoming = new Map<string, string[]>();
  for (const [from, to] of flow.links) incoming.set(to, [...(incoming.get(to) ?? []), from]);

  const result = new Map<string, string[]>();
  for (const node of flow.nodes) {
    if (named.has(node)) continue;
    const found = new Set<string>();
    const seen = new Set([node]);
    const queue = [node];
    while (queue.length > 0) {
      for (const from of incoming.get(queue.pop()!) ?? []) {
        if (seen.has(from)) continue;
        seen.add(from);
        if (named.has(from)) found.add(from);
        else queue.push(from);
      }
    }
    result.set(node, [...found]);
  }
  return result;
}
