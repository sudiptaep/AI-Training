// Dump text runs tagged with font (name, bold, italic) and odd code points. Usage: node fonts.mjs <pdf> <from> <to>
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
  fontExtraProperties: true,
}).promise;
for (let i = Number(from); i <= Number(to); i++) {
  const page = await doc.getPage(i);
  await page.getOperatorList();
  const tc = await page.getTextContent();
  const names = {};
  for (const id of Object.keys(tc.styles)) {
    let real = tc.styles[id].fontFamily;
    try {
      const f = page.commonObjs.has(id) ? page.commonObjs.get(id) : null;
      if (f) real = `${f.name}|b=${f.bold}|i=${f.italic}`;
    } catch (e) { real += "!" + e.message; }
    names[id] = real;
  }
  console.log("=====PAGE", i, JSON.stringify(names));
  let lastY = null, line = "", lastFont = null;
  const flush = () => { if (line) console.log(line); line = ""; lastFont = null; };
  for (const it of tc.items) {
    const y = Math.round(it.transform[5]);
    if (lastY !== null && Math.abs(y - lastY) > 2) flush();
    lastY = y;
    if (it.str === "") continue;
    const f = it.fontName.replace("g_d0_", "");
    if (f !== lastFont) { line += `{${f}}`; lastFont = f; }
    line += it.str;
  }
  flush();
  const odd = new Map();
  for (const it of tc.items) for (const ch of it.str) {
    const cp = ch.codePointAt(0);
    if (cp > 126 || ch === "'" || ch === '"' || ch === "`" || ch === "-" || ch === "x") {
      if (ch === "x") continue;
      odd.set(ch, (odd.get(ch) ?? 0) + 1);
    }
  }
  console.log("ODD:", [...odd].map(([c, n]) => `U+${c.codePointAt(0).toString(16).toUpperCase().padStart(4, "0")}(${c})x${n}`).join(" "));
}
