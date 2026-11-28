// Deals a subset of questions (by id) into one key-free file. Usage: node deal-subset.mjs <quizDir> <outFile> <keyFile> id1,id2,...
import fs from "node:fs";
import path from "node:path";
const [, , quizDir, outFile, keyFile, idList] = process.argv;
const ids = new Set(idList.split(","));
const hash = (s) => [...s].reduce((h, c) => (Math.imul(h, 33) + c.charCodeAt(0)) >>> 0, 11);
const blind = [];
const key = {};
for (const f of fs.readdirSync(quizDir)) {
  for (const q of JSON.parse(fs.readFileSync(path.join(quizDir, f), "utf8")).questions) {
    if (!ids.has(q.id)) continue;
    const h = hash(q.id);
    const order = [0, 1, 2, 3].map((i) => (i + 1 + (h % 3)) % 4);
    if (h % 2) [order[1], order[2]] = [order[2], order[1]];
    blind.push({ id: q.id, sectionId: q.sectionId, sourcePage: q.source.page, stem: q.stem, options: order.map((i) => q.options[i]) });
    key[q.id] = { keyIndex: order.indexOf(q.answerIndex), order };
  }
}
fs.writeFileSync(outFile, JSON.stringify(blind, null, 1));
fs.writeFileSync(keyFile, JSON.stringify(key));
console.log("dealt", blind.length, "of", ids.size);
