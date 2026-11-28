// Print table-region text items by column (x) and line (y). Usage: node cells.mjs <pdf> <page> <yTop> <yBottom>
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
const pkg = "C:/Users/sudipta01/Training/.tools/render/node_modules/pdfjs-dist";
const { getDocument } = await import(pathToFileURL(path.join(pkg, "legacy/build/pdf.mjs")).href);
const [, , pdfPath, pageNo, yTop, yBottom] = process.argv;
const doc = await getDocument({ data: new Uint8Array(fs.readFileSync(pdfPath)),
  standardFontDataUrl: pathToFileURL(path.join(pkg, "standard_fonts")).href + "/",
  cMapUrl: pathToFileURL(path.join(pkg, "cmaps")).href + "/", cMapPacked: true }).promise;
const page = await doc.getPage(Number(pageNo));
const tc = await page.getTextContent();
const H = page.getViewport({ scale: 1 }).height;
const rows = new Map();
for (const it of tc.items) {
  if (!it.str.trim()) continue;
  const y = Math.round(H - it.transform[5]);
  if (y < Number(yTop) || y > Number(yBottom)) continue;
  const x = Math.round(it.transform[4]);
  const key = y;
  if (!rows.has(key)) rows.set(key, []);
  rows.get(key).push([x, it.str]);
}
for (const [y, items] of [...rows].sort((a, b) => a[0] - b[0])) {
  console.log(String(y).padStart(4), items.sort((a, b) => a[0] - b[0]).map(([x, s]) => `@${x}[${s}]`).join(" "));
}
