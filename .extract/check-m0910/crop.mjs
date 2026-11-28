// Render one page region at a given scale. Usage: node crop.mjs <pdf> <page> <scale> <x0> <y0> <x1> <y1> <out.png>  (coords in PDF points, top-left origin)
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { createRequire } from "node:module";
const base = "C:/Users/sudipta01/Training/.tools/render/node_modules";
const require = createRequire(pathToFileURL(path.join(base, "x.js")).href);
const { createCanvas } = require("@napi-rs/canvas");
const pkg = path.join(base, "pdfjs-dist");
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
const c = createCanvas(sw, sh);
c.getContext("2d").drawImage(full, sx, sy, sw, sh, 0, 0, sw, sh);
fs.writeFileSync(out, c.toBuffer("image/png"));
console.log(out, sw + "x" + sh, "page", viewport.width / scale, viewport.height / scale);
