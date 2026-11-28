// Deals the quiz bank into key-free files for a blind re-solve, and keeps the key separately.
// Usage: node deal.mjs <quizDir> <blindDir> <keyFile>
import fs from "node:fs";
import path from "node:path";
const [, , quizDir, blindDir, keyFile] = process.argv;
const GROUPS = {
  A: ["intro", "module-01", "module-02"],
  B: ["module-03", "module-04"],
  C: ["module-05", "module-06"],
  D: ["module-07", "module-08"],
  E: ["module-09", "module-10", "reference-architecture"],
  F: ["case-studies", "patterns-catalog", "behavioral", "cheat-sheet"],
};
const hash = (s) => [...s].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) >>> 0, 7);
const key = {};
for (const [group, sections] of Object.entries(GROUPS)) {
  const blind = [];
  for (const id of sections) {
    const file = JSON.parse(fs.readFileSync(path.join(quizDir, `${id}.json`), "utf8"));
    for (const q of file.questions) {
      // Deterministic rotation plus a swap, so option order differs from the source file.
      const h = hash(q.id);
      const order = [0, 1, 2, 3].map((i) => (i + (h % 4)) % 4);
      if (h % 2) [order[0], order[3]] = [order[3], order[0]];
      blind.push({ id: q.id, sectionId: q.sectionId, stem: q.stem, options: order.map((i) => q.options[i]) });
      key[q.id] = { keyIndex: order.indexOf(q.answerIndex), order };
    }
  }
  fs.writeFileSync(path.join(blindDir, `group-${group}.json`), JSON.stringify(blind, null, 1));
  console.log(group, sections.join(","), blind.length);
}
fs.writeFileSync(keyFile, JSON.stringify(key));
console.log("total", Object.keys(key).length);
