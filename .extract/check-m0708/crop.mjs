// Render a region of one PDF page at high zoom.
// Usage: node crop.mjs <pdf> <page> <scale> <x0> <y0> <x1> <y1> <out.png>   (coordinates in PDF points, origin top-left)
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
const root = "C:/Users/sudipta01/Training/.tools/render/node_modules";
const { createCanvas } = await import(pathToFileURL(path.join(root, "@napi-rs/canvas/index.js")).href);
const pkg = path.join(root, "pdfjs-dist");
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
const full = createCanvas(Math.ceil(viewport.width), Math.ceil(viewport.height));
const ctx = full.getContext("2d");
ctx.fillStyle = "#fff";
ctx.fillRect(0, 0, full.width, full.height);
await page.render({ canvasContext: ctx, viewport, canvas: full }).promise;
const sx = Math.round(Number(x0) * scale), sy = Math.round(Number(y0) * scale);
const sw = Math.round((Number(x1) - Number(x0)) * scale), sh = Math.round((Number(y1) - Number(y0)) * scale);
const crop = createCanvas(sw, sh);
crop.getContext("2d").drawImage(full, sx, sy, sw, sh, 0, 0, sw, sh);
fs.writeFileSync(out, crop.toBuffer("image/png"));
console.log(out, sw + "x" + sh);
