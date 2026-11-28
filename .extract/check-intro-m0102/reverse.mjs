// Token multiset difference between PDF pages 1-7 (up to Module 3) and the three JSON files.
import fs from "node:fs";
const H = "C:/Users/sudipta01/Training/architect-prep/content/handbook";
let pdf = fs.readFileSync("pages-1-7.txt", "utf8").replace(/^=== \d+ ===$/gm, " ");
pdf = pdf.slice(0, pdf.indexOf("Module 3 —"));
const strings = [];
for (const id of ["intro", "module-01", "module-02"]) {
  const j = JSON.parse(fs.readFileSync(`${H}/${id}.json`, "utf8"));
  strings.push(j.title, j.summary);
  for (const b of j.blocks) {
    if (b.type === "heading" || b.type === "paragraph") strings.push(b.text);
    if (b.type === "callout") strings.push(b.label, b.text);
    if (b.type === "list") strings.push(...b.items);
    if (b.type === "table") strings.push(...b.columns, ...b.rows.flat());
    if (b.type === "patterns") for (const r of b.rows) strings.push(r.pattern, r.useWhen, r.tradeOff);
    if (b.type === "questions") for (const q of b.items) strings.push(q.question, q.pointer);
    if (b.type === "figure") strings.push(b.caption);
  }
}
const tok = (s) => s.split(/\s+/).filter(Boolean);
const count = (arr) => { const m = new Map(); for (const t of arr) m.set(t, (m.get(t) ?? 0) + 1); return m; };
// rejoin line-break hyphens in table cells is already handled by pages text join; split tokens on whitespace only
const a = count(tok(pdf)), b = count(tok(strings.join(" ")));
const onlyPdf = [], onlyJson = [];
for (const [t, n] of a) { const d = n - (b.get(t) ?? 0); if (d > 0) onlyPdf.push(`${t}×${d}`); }
for (const [t, n] of b) { const d = n - (a.get(t) ?? 0); if (d > 0) onlyJson.push(`${t}×${d}`); }
console.log("PDF tokens not in JSON:", onlyPdf.join("  "));
console.log("JSON tokens not in PDF:", onlyJson.join("  "));
