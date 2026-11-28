// Dump text items with x,y for given pages. Usage: node items.mjs <pdf> <from> <to>
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
const pkg = "C:/Users/sudipta01/Training/.tools/render/node_modules/pdfjs-dist";
const { getDocument } = await import(pathToFileURL(path.join(pkg, "legacy/build/pdf.mjs")).href);
const [, , pdfPath, from, to] = process.argv;
const data = new Uint8Array(fs.readFileSync(pdfPath));
const doc = await getDocument({
  data,
  standardFontDataUrl: pathToFileURL(path.join(pkg, "standard_fonts")).href + "/",
  cMapUrl: pathToFileURL(path.join(pkg, "cmaps")).href + "/",
  cMapPacked: true,
}).promise;
const out = [];
for (let i = Number(from); i <= Number(to); i++) {
  const page = await doc.getPage(i);
  const tc = await page.getTextContent();
  for (const it of tc.items) {
    if (it.str.trim() === "") continue;
    out.push({ page: i, x: Math.round(it.transform[4] * 10) / 10, y: Math.round((792 - it.transform[5]) * 10) / 10, font: it.fontName.replace("g_d0_", ""), str: it.str });
  }
}
fs.writeFileSync("C:/Users/sudipta01/Training/.extract/check-m0910/items.json", JSON.stringify(out, null, 0));
for (const o of out) console.log(o.page, String(o.x).padStart(6), String(o.y).padStart(6), o.font, JSON.stringify(o.str));
