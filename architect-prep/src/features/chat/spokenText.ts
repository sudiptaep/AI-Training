const BLOCKS = new Set(["P", "LI", "H1", "H2", "H3", "H4", "H5", "H6", "TR", "PRE", "BLOCKQUOTE"]);

/**
 * A rendered answer as lines of plain text, for one screen-reader announcement.
 * Each paragraph, heading, list item and table row is a line and table cells are separated by commas.
 * A diagram is named, not read out label by label, and buttons are left out.
 */
export function spokenText(root: Element): string[] {
  let text = "";
  const walk = (node: Node) => {
    if (node.nodeType === Node.TEXT_NODE) {
      text += node.textContent ?? "";
      return;
    }
    if (!(node instanceof Element) || node.tagName === "BUTTON") return;
    if (node.classList.contains("diagram")) {
      text += "\nDiagram.\n";
      return;
    }
    node.childNodes.forEach(walk);
    if (node.tagName === "TD" || node.tagName === "TH") text += ", ";
    else if (BLOCKS.has(node.tagName)) text += "\n";
  };
  walk(root);
  return text
    .split("\n")
    .map((line) => line.replace(/\s+/g, " ").replace(/^[\s,]+|[\s,]+$/g, ""))
    .filter(Boolean);
}
