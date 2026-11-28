// Exact-substring check of JSON strings against PDF text. Usage: node compare.mjs <pdf> <json...>
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
const pkg = "C:/Users/sudipta01/Training/.tools/render/node_modules/pdfjs-dist";
const { getDocument } = await import(pathToFileURL(path.join(pkg, "legacy/build/pdf.mjs")).href);
const [, , pdfPath, ...jsons] = process.argv;
const doc = await getDocument({ data: new Uint8Array(fs.readFileSync(pdfPath)),
  standardFontDataUrl: pathToFileURL(path.join(pkg, "standard_fonts")).href + "/",
  cMapUrl: pathToFileURL(path.join(pkg, "cmaps")).href + "/", cMapPacked: true }).promise;
const pageText = {};
for (let i = 1; i <= 8; i++) {
  const page = await doc.getPage(i);
  const tc = await page.getTextContent();
  let lines = [], line = "", lastY = null;
  for (const it of tc.items) {
    const y = Math.round(it.transform[5]);
    if (lastY !== null && Math.abs(y - lastY) > 2) { lines.push(line); line = ""; }
    lastY = y; line += it.str;
  }
  lines.push(line);
  lines = lines.map((l) => l.replace(/[\u200b\u00a0]/g, " ").replace(/\s+/g, " ").trim()).filter(Boolean)
    .filter((l) => !/^Page \d+ of 34$/.test(l) && l !== "AI Architect Interview Handbook");
  let out = "";
  for (const l of lines) out += (out.endsWith("-") ? "" : " ") + l;
  pageText[i] = out;
}
const all = Object.values(pageText).join(" ");
// list items lose their number prefix; strip "N. " markers for matching
const norm = (s) => s.replace(/\s+/g, " ").trim();
let bad = 0, n = 0;
const check = (file, label, s) => {
  n++;
  if (!all.includes(norm(s))) { bad++; console.log(`MISS ${path.basename(file)} ${label}: ${s}`); }
};
for (const file of jsons) {
  const j = JSON.parse(fs.readFileSync(file, "utf8"));
  const raw = fs.readFileSync(file, "utf8");
  const odd = [...new Set([...raw].filter((c) => c.codePointAt(0) > 126 || (c.codePointAt(0) < 32 && c !== "\n" && c !== "\r")))];
  console.log(path.basename(file), "non-ASCII chars:", odd.map((c) => `${c} U+${c.codePointAt(0).toString(16).toUpperCase().padStart(4, "0")}`).join(", ") || "none", "| CRLF:", raw.includes("\r\n"), "| BOM:", raw.charCodeAt(0) === 0xfeff);
  check(file, "title", j.title);
  check(file, "summary", j.summary);
  j.blocks.forEach((b, i) => {
    const L = `blocks[${i}](${b.type})`;
    if (b.type === "heading" || b.type === "paragraph") check(file, L, b.text);
    if (b.type === "callout") { check(file, L + ".label", b.label); check(file, L + ".text", b.text); }
    if (b.type === "list") b.items.forEach((t, k) => check(file, `${L}[${k}]`, (b.ordered ? `${k + 1}. ` : "") + t));
    if (b.type === "questions") b.items.forEach((q, k) => check(file, `${L}[${k}]`, `${k + 1}. ${q.question} ${q.pointer}`));
    if (b.type === "figure") check(file, L + ".caption", b.caption);
  });
}
console.log(`${n} strings checked, ${bad} missing`);
// Also dump the joined text of pages for reverse coverage check
fs.writeFileSync("pages-1-7.txt", Object.entries(pageText).map(([p, t]) => `=== ${p} ===\n${t}`).join("\n"));
