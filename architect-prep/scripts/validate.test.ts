/**
 * Tests for the command line of the content validator (scripts/validate.ts). The validator is the only check on
 * content/ before the browser bundles it, so a run that checks nothing must not look like a pass.
 */
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

/** Runs the validator the way `npx tsx scripts/validate.ts ...` does, without going through a shell. */
function validate(...args: string[]) {
  return spawnSync(process.execPath, ["--import", "tsx", path.join("scripts", "validate.ts"), ...args], {
    cwd: root,
    encoding: "utf8",
  });
}

describe("validate.ts modes", () => {
  it("rejects a misspelt mode instead of reporting 0 errors", () => {
    const run = validate("quizz");
    expect(run.status).toBe(2);
    expect(run.stderr).toContain('Unknown mode "quizz"');
    expect(run.stderr).toContain("handbook | quiz | critique | diagrams | plan | markdown | topics | factcheck | all");
    expect(run.stdout).not.toContain("0 error(s)");
  }, 30_000);

  it("rejects a file given where the mode belongs", () => {
    const run = validate("content/quiz/module-04.json");
    expect(run.status).toBe(2);
    expect(run.stderr).toContain('Unknown mode "content/quiz/module-04.json"');
    expect(run.stdout).not.toContain("0 error(s)");
  }, 30_000);

  it("still runs a known mode", () => {
    const run = validate("plan");
    expect(run.status).toBe(0);
    expect(run.stdout).toContain("ok    content/study-plan.json");
    expect(run.stdout).toContain("0 error(s)");
  }, 30_000);
});
