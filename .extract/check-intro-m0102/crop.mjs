// Render a region of one PDF page at high scale. Usage: node crop.mjs <pdf> <page> <scale> <x0pt> <y0pt> <x1pt> <y1pt> <out.png>
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
const base = "C:/Users/sudipta01/Training/.tools/render/node_modules";
const pkg = path.join(base, "pdfjs-dist");
const { createCanvas } = await import(pathToFileURL(path.join(base, "@napi-rs/canvas/index.js")).href);
const { getDocument } = await import(pathToFileURL(path.join(pkg, "legacy/build/pdf.mjs")).href);
const [, , pdfPath, pageNo, scaleArg, x0, y0, x1, y1, out] = process.argv;
const scale = Number(scaleArg);
const data = new Uint8Array(fs.readFileSync(pdfPath));
const doc = await getDocument({
  data,
  standardFontDataUrl: pathToFileURL(path.join(pkg, "standard_fonts")).href + "/",
  cMapUrl: pathToFileURL(path.join(pkg, "cmaps")).href + "/",
  cMapPacked: true,
}).promise;
const page = await doc.getPage(Number(pageNo));
const viewport = page.getViewport({ scale });
const canvas = createCanvas(Math.ceil(viewport.width), Math.ceil(viewport.height));
const ctx = canvas.getContext("2d");
ctx.fillStyle = "#fff";
ctx.fillRect(0, 0, canvas.width, canvas.height);
await page.render({ canvasContext: ctx, viewport, canvas }).promise;
const cx = Math.round(Number(x0) * scale), cy = Math.round(Number(y0) * scale);
const cw = Math.round((Number(x1) - Number(x0)) * scale), ch = Math.round((Number(y1) - Number(y0)) * scale);
const c2 = createCanvas(cw, ch);
c2.getContext("2d").drawImage(canvas, cx, cy, cw, ch, 0, 0, cw, ch);
fs.writeFileSync(out, c2.toBuffer("image/png"));
console.log(out, cw + "x" + ch, "page pt", viewport.width / scale, viewport.height / scale);
