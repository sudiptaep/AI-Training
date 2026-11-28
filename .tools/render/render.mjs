// Render every page of a PDF to PNG. Usage: node render.mjs <pdf> <outDir> [scale]
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { createCanvas } from "@napi-rs/canvas";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const [, , pdfPath, outDir, scaleArg] = process.argv;
const scale = Number(scaleArg ?? 1.6);
const pkg = path.join(here, "node_modules", "pdfjs-dist");

fs.mkdirSync(outDir, { recursive: true });
const data = new Uint8Array(fs.readFileSync(pdfPath));
const doc = await getDocument({
  data,
  standardFontDataUrl: pathToFileURL(path.join(pkg, "standard_fonts")).href + "/",
  cMapUrl: pathToFileURL(path.join(pkg, "cmaps")).href + "/",
  cMapPacked: true,
}).promise;

for (let i = 1; i <= doc.numPages; i++) {
  const page = await doc.getPage(i);
  const viewport = page.getViewport({ scale });
  const canvas = createCanvas(Math.ceil(viewport.width), Math.ceil(viewport.height));
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  await page.render({ canvasContext: ctx, viewport, canvas }).promise;
  const out = path.join(outDir, `page-${String(i).padStart(2, "0")}.png`);
  fs.writeFileSync(out, canvas.toBuffer("image/png"));
  console.log(out, canvas.width + "x" + canvas.height);
}
