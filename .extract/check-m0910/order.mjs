// Ordered check: every JSON string must appear in the PDF text after the previous one (tables excluded), with no gap other than known furniture.
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
const pkg = "C:/Users/sudipta01/Training/.tools/render/node_modules/pdfjs-dist";
const { getDocument } = await import(pathToFileURL(path.join(pkg, "legacy/build/pdf.mjs")).href);
const doc = await getDocument({
  data: new Uint8Array(fs.readFileSync("C:/Users/sudipta01/Training/AI_Architect_InterviewHandbook.pdf")),
  standardFontDataUrl: pathToFileURL(path.join(pkg, "standard_fonts")).href + "/",
  cMapUrl: pathToFileURL(path.join(pkg, "cmaps")).href + "/",
  cMapPacked: true,
}).promise;
const tableY = { 23: [70, 445], 24: [660, 760], 25: [55, 300] };
let body = "";
const pageStart = {};
for (let p = 21; p <= 26; p++) {
  const page = await doc.getPage(p);
  const tc = await page.getTextContent();
  // reading order: sort lines by y so that tables (emitted last by the PDF) do not displace body text
  const items = tc.items.filter((it) => it.str !== "").map((it) => ({ x: it.transform[4], y: 792 - it.transform[5], str: it.str }))
    .filter((it) => !(tableY[p] && it.y > tableY[p][0] && it.y < tableY[p][1]) && it.y > 40 && it.y < 760);
  const byLine = new Map();
  for (const it of items) { const k = Math.round(it.y); byLine.set(k, [...(byLine.get(k) ?? []), it]); }
  pageStart[p] = body.length;
  for (const k of [...byLine.keys()].sort((a, b) => a - b)) {
    const t = byLine.get(k).sort((a, b) => a.x - b.x).map((i) => i.str).join("").replace(/\s+/g, " ").trim();
    body += (body.endsWith("-") || body === "" ? "" : " ") + t;
  }
}
const dir = "C:/Users/sudipta01/Training/architect-prep/content/handbook/";
const strip = (s) => s.replace(/\*\*/g, "").replace(/\s+/g, " ").trim();
let pos = body.indexOf("Module 9 —");
const pageOf = (i) => Object.entries(pageStart).filter(([, s]) => s <= i).pop()[0];
const expect = (label, s) => {
  const t = strip(s);
  const i = body.indexOf(t, pos);
  if (i < 0) { console.log("OUT OF ORDER / MISSING:", label, JSON.stringify(t.slice(0, 60))); return; }
  const gap = body.slice(pos, i).trim();
  if (gap) console.log("  gap before", label, "->", JSON.stringify(gap));
  pos = i + t.length;
  return [pageOf(i), pageOf(pos - 1)];
};
for (const f of ["module-09", "module-10", "reference-architecture"]) {
  const s = JSON.parse(fs.readFileSync(dir + f + ".json", "utf8"));
  const prefix = s.kind === "module" ? `Module ${s.number} — ` : "";
  const first = expect(f + " title", prefix + s.title);
  expect(f + " summary", s.summary);
  let last = first;
  s.blocks.forEach((b, i) => {
    const L = `${f} blocks.${i}`;
    let r;
    if (b.type === "heading" || b.type === "paragraph") r = expect(L, b.text);
    if (b.type === "list") b.items.forEach((it, n) => (r = expect(`${L}.items.${n}`, it)));
    if (b.type === "questions") b.items.forEach((it, n) => (r = expect(`${L}.items.${n}`, `${n + 1}. ${it.question} ${it.pointer}`)));
    if (b.type === "figure") r = expect(L + " caption", b.caption);
    if (r) last = r;
  });
  console.log(f, "declared pages", JSON.stringify(s.pages), "text spans pages", first[0], "to", last[1]);
}
console.log("tail after last block:", JSON.stringify(body.slice(pos).trim()));
