// Compares blind-solve answers with the key. Usage: node compare.mjs <workflowOutput> <keyFile> <quizDir>
import fs from "node:fs";
import path from "node:path";
const [, , outFile, keyFile, quizDir] = process.argv;
const raw = fs.readFileSync(outFile, "utf8");
let parsed = JSON.parse(raw.slice(raw.indexOf("[") < raw.indexOf("{") && raw.indexOf("[") !== -1 ? raw.indexOf("[") : raw.indexOf("{")));
const results = Array.isArray(parsed) ? parsed : parsed.result;
const key = JSON.parse(fs.readFileSync(keyFile, "utf8"));
const bank = {};
for (const f of fs.readdirSync(quizDir)) for (const q of JSON.parse(fs.readFileSync(path.join(quizDir, f), "utf8")).questions) bank[q.id] = q;

const byId = {};
for (const r of results) for (const a of r.answers) (byId[a.id] ??= []).push({ lens: r.lens, ...a });
let agree = 0, total = 0;
const issues = [];
for (const [id, k] of Object.entries(key)) {
  const answers = byId[id] ?? [];
  if (answers.length < 2) issues.push({ id, kind: "missing", note: `only ${answers.length} solver answer(s)` });
  for (const a of answers) {
    total++;
    const ok = a.choice === k.keyIndex;
    if (ok) agree++;
    if (!ok || a.problems || a.confidence === "low") {
      const q = bank[id];
      issues.push({
        id, lens: a.lens, kind: ok ? "flag" : "DISAGREE", confidence: a.confidence,
        solverPicked: q.options[k.order[a.choice]], key: q.options[q.answerIndex], problems: a.problems,
      });
    }
  }
}
console.log(`answers: ${total}, agree with key: ${agree}, questions: ${Object.keys(key).length}`);
console.log(`disagreements: ${issues.filter((i) => i.kind === "DISAGREE").length}, flags: ${issues.filter((i) => i.kind === "flag").length}, missing: ${issues.filter((i) => i.kind === "missing").length}`);
fs.writeFileSync(path.join(path.dirname(keyFile), "issues.json"), JSON.stringify(issues, null, 1));
for (const i of issues) {
  console.log(`\n[${i.kind}] ${i.id} (${i.lens ?? "-"}, ${i.confidence ?? "-"})`);
  if (i.kind === "DISAGREE") console.log(`  solver: ${i.solverPicked}\n  key:    ${i.key}`);
  if (i.problems) console.log(`  ${i.problems}`);
  if (i.note) console.log(`  ${i.note}`);
}
