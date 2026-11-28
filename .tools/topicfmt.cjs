// Writes a topics file in the layout the files are kept in: one box, line or step per line.
const inline = (v) =>
  Array.isArray(v)
    ? "[" + v.map(inline).join(", ") + "]"
    : v && typeof v === "object"
      ? "{ " + Object.entries(v).map(([k, x]) => JSON.stringify(k) + ": " + inline(x)).join(", ") + " }"
      : JSON.stringify(v);
const rows = (list, pad) => list.map((item) => pad + inline(item)).join(",\n");
function topicText(t) {
  const p = "      ";
  return [
    "    {",
    `${p}"id": ${JSON.stringify(t.id)},`,
    `${p}"title": ${JSON.stringify(t.title)},`,
    `${p}"covers": ${inline(t.covers)},`,
    `${p}"explanation": ${JSON.stringify(t.explanation)},`,
    `${p}"takeaway": ${JSON.stringify(t.takeaway)},`,
    `${p}"diagram": {`,
    `${p}  "direction": ${JSON.stringify(t.diagram.direction)},`,
    `${p}  "nodes": [`,
    rows(t.diagram.nodes, p + "    "),
    `${p}  ],`,
    `${p}  "edges": [`,
    rows(t.diagram.edges, p + "    "),
    `${p}  ]`,
    `${p}},`,
    `${p}"scenario": {`,
    `${p}  "title": ${JSON.stringify(t.scenario.title)},`,
    `${p}  "setting": ${JSON.stringify(t.scenario.setting)},`,
    `${p}  "steps": [`,
    rows(t.scenario.steps, p + "    "),
    `${p}  ],`,
    `${p}  "outcome": ${JSON.stringify(t.scenario.outcome)}`,
    `${p}}`,
    "    }",
  ].join("\n");
}
exports.fileText = (data) => `{\n  "sectionId": ${JSON.stringify(data.sectionId)},\n  "topics": [\n${data.topics.map(topicText).join(",\n")}\n  ]\n}\n`;
