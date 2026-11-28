// Reconstruct three-column tables from text item coordinates. Usage: node table.mjs <pdf> <page>
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
const pkg = "C:/Users/sudipta01/Training/.tools/render/node_modules/pdfjs-dist";
const { getDocument } = await import(pathToFileURL(path.join(pkg, "legacy/build/pdf.mjs")).href);
const [, , pdfPath, pageNo] = process.argv;
const data = new Uint8Array(fs.readFileSync(pdfPath));
const doc = await getDocument({
  data,
  standardFontDataUrl: pathToFileURL(path.join(pkg, "standard_fonts")).href + "/",
  cMapUrl: pathToFileURL(path.join(pkg, "cmaps")).href + "/",
  cMapPacked: true,
}).promise;
const page = await doc.getPage(Number(pageNo));
const tc = await page.getTextContent();
const items = tc.items.filter((it) => it.str.trim() !== "").map((it) => ({ x: Math.round(it.transform[4] * 10) / 10, y: Math.round(it.transform[5] * 10) / 10, s: it.str }));
// find header row
const hdr = items.find((it) => it.s.trim() === "Pattern");
const useHdr = items.find((it) => it.s.trim() === "Use when");
const tradeHdr = items.find((it) => it.s.trim() === "Trade-off");
if (!hdr || !useHdr || !tradeHdr) { console.log("no table header found"); process.exit(0); }
const colX = [hdr.x, useHdr.x, tradeHdr.x];
console.log("column x:", colX.join(", "), "header y:", hdr.y);
const colOf = (x) => (x >= colX[2] - 1 ? 2 : x >= colX[1] - 1 ? 1 : 0);
// table items: below the header, and x aligned to one of the columns (first item on a line)
const below = items.filter((it) => it.y < hdr.y - 1);
// merge items on the same line & column
const lines = new Map();
for (const it of below) {
  const c = colOf(it.x);
  const key = c + "@" + it.y;
  if (!lines.has(key)) lines.set(key, { c, y: it.y, x: it.x, s: "" });
  const l = lines.get(key);
  l.s += it.s;
  l.x = Math.min(l.x, it.x);
}
const all = [...lines.values()].sort((a, b) => b.y - a.y);
// stop at first line whose x is not a column x (text below the table)
const table = [];
for (const l of all) {
  if (!colX.some((x) => Math.abs(l.x - x) < 1.5)) break;
  table.push(l);
}
// row starts = y values of first-column lines that start a new cell (gap > line spacing * 1.3)
const perCol = [0, 1, 2].map((c) => table.filter((l) => l.c === c));
const cells = perCol.map((ls) => {
  const out = [];
  let prev = null;
  for (const l of ls) {
    if (prev === null || prev - l.y > 20) out.push({ top: l.y, lines: [l.s] });
    else out[out.length - 1].lines.push(l.s);
    prev = l.y;
  }
  return out;
});
console.log("cells per column:", cells.map((c) => c.length).join(", "));
const tops = [...new Set(cells.flat().map((c) => c.top))].sort((a, b) => b - a);
for (const top of tops) {
  const row = cells.map((col) => {
    const cell = col.find((c) => Math.abs(c.top - top) < 1);
    return cell ? cell.lines.map((s) => s.trim()).join(" ").replace(/- (?=sensitive)/, "-") : "<<none>>";
  });
  console.log(JSON.stringify({ top, row }));
}
