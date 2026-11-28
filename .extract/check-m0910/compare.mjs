// Compare handbook JSON strings against positioned PDF text for pages 21-26.
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
const pkg = "C:/Users/sudipta01/Training/.tools/render/node_modules/pdfjs-dist";
const { getDocument } = await import(pathToFileURL(path.join(pkg, "legacy/build/pdf.mjs")).href);
const pdfPath = "C:/Users/sudipta01/Training/AI_Architect_InterviewHandbook.pdf";
const doc = await getDocument({
  data: new Uint8Array(fs.readFileSync(pdfPath)),
  standardFontDataUrl: pathToFileURL(path.join(pkg, "standard_fonts")).href + "/",
  cMapUrl: pathToFileURL(path.join(pkg, "cmaps")).href + "/",
  cMapPacked: true,
}).promise;

// Build per-page streams: items grouped into lines (by y), table columns kept apart by x.
const tableX = { 23: [62.2, 243.6, 382.3], 24: [62.2, 240.5, 392.1], 25: [62.2, 240.5, 392.1] };
const tableY = { 23: [70, 445], 24: [660, 760], 25: [55, 300] };
let body = "";         // non-table text, lines joined
const cells = [];      // table cells in reading order
for (let p = 21; p <= 26; p++) {
  const page = await doc.getPage(p);
  const tc = await page.getTextContent();
  const items = tc.items.filter((it) => it.str !== "").map((it) => ({ x: it.transform[4], y: 792 - it.transform[5], str: it.str, eol: it.hasEOL }));
  const inTable = (it) => tableY[p] && it.y > tableY[p][0] && it.y < tableY[p][1];
  // body
  let lastY = null, line = "";
  const lines = [];
  for (const it of items.filter((it) => !inTable(it))) {
    if (lastY !== null && Math.abs(it.y - lastY) > 2) { lines.push(line); line = ""; }
    lastY = it.y; line += it.str;
  }
  lines.push(line);
  for (const l of lines) {
    const t = l.trim();
    if (!t || /^Page \d+ of 34$/.test(t) || t === "AI Architect Interview Handbook") continue;
    body += (body.endsWith("-") ? "" : " ") + t;
  }
  // table
  if (tableY[p]) {
    const t = items.filter(inTable).sort((a, b) => a.y - b.y || a.x - b.x);
    const rows = [];
    for (const it of t) {
      const col = tableX[p].findIndex((x) => Math.abs(x - it.x) < 1);
      if (col < 0) { console.log("UNPLACED", p, it); continue; }
      let row = rows[rows.length - 1];
      // a new row starts when the gap from the previous line in ANY column exceeds 20pt
      if (!row || it.y - row.lastY > 20) { row = { cells: ["", "", ""], lastY: it.y, page: p }; rows.push(row); }
      row.lastY = Math.max(row.lastY, it.y);
      const cur = row.cells[col];
      row.cells[col] = cur + (cur === "" || cur.endsWith("-") ? "" : " ") + it.str.trim();
    }
    cells.push(...rows);
  }
}
body = body.replace(/\s+/g, " ").trim();
console.log("TABLE ROWS FROM PDF:");
for (const r of cells) console.log(r.page, JSON.stringify(r.cells));

const dir = "C:/Users/sudipta01/Training/architect-prep/content/handbook/";
const strip = (s) => s.replace(/\*\*/g, "").replace(/\s+/g, " ").trim();
let remaining = body;
const take = (label, s) => {
  const t = strip(s);
  const i = remaining.indexOf(t);
  if (i < 0) { console.log("NOT FOUND:", label, JSON.stringify(t)); return; }
  remaining = remaining.slice(0, i) + " ¦ " + remaining.slice(i + t.length);
};
const pdfRows = cells.filter((r) => r.cells[0] !== "Pattern");
let rowIdx = 0;
for (const f of ["module-09", "module-10", "reference-architecture"]) {
  const s = JSON.parse(fs.readFileSync(dir + f + ".json", "utf8"));
  take(f + " summary", s.summary);
  s.blocks.forEach((b, i) => {
    const L = `${f} blocks.${i}`;
    if (b.type === "heading" || b.type === "paragraph") take(L, b.text);
    if (b.type === "list") b.items.forEach((it, n) => take(`${L}.items.${n}`, it));
    if (b.type === "questions") b.items.forEach((it, n) => take(`${L}.items.${n}`, `${n + 1}. ${it.question} ${it.pointer}`));
    if (b.type === "patterns") b.rows.forEach((r, n) => {
      const pr = pdfRows[rowIdx++];
      const ok = pr && pr.cells[0] === r.pattern && pr.cells[1] === r.useWhen && pr.cells[2] === r.tradeOff;
      console.log(ok ? "row ok  " : "ROW MISMATCH", `${L}.rows.${n}`, ok ? "" : JSON.stringify(pr?.cells) + " vs " + JSON.stringify([r.pattern, r.useWhen, r.tradeOff]));
    });
    if (b.type === "figure") take(L + " caption", b.caption);
  });
  // non-ASCII inventory
  const raw = fs.readFileSync(dir + f + ".json", "utf8");
  const odd = new Map();
  for (const ch of raw) { const cp = ch.codePointAt(0); if (cp > 126 || cp === 9) odd.set(cp, (odd.get(cp) ?? 0) + 1); }
  console.log(f, "non-ASCII:", [...odd].map(([c, n]) => `U+${c.toString(16).toUpperCase().padStart(4, "0")}x${n}`).join(" "));
}
console.log("PDF table rows used:", rowIdx, "of", pdfRows.length);
console.log("LEFTOVER BODY TEXT:\n" + remaining);
