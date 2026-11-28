import { describe, expect, it } from "vitest";
import critique from "../../../content/plan-critique.json";
import { critique as fixture } from "../../../server/testing/fixtures.ts";
import { COMPRESSED_CHIPS, compressedStrip, cutsNothing, periodChips } from "./compressed.ts";

// The chips of the compressed plans are phrases of the critique. These tests hold them to its wording.

const plan = (name: string) => critique.compressedPlans.find((candidate) => candidate.name === name)!;

describe("the chips of the compressed plans", () => {
  it("covers every period of every plan the critique gives", () => {
    expect(Object.keys(COMPRESSED_CHIPS)).toEqual(critique.compressedPlans.map((candidate) => candidate.name));
    for (const candidate of critique.compressedPlans) {
      expect(Object.keys(COMPRESSED_CHIPS[candidate.name]!), candidate.name).toEqual(candidate.rows.map((row) => row.period));
    }
  });

  it("are the critique's own words: what a period holds is in its focus, what it cuts is in its cut", () => {
    for (const candidate of critique.compressedPlans) {
      for (const row of candidate.rows) {
        const chips = COMPRESSED_CHIPS[candidate.name]![row.period]!;
        for (const phrase of chips.keep) expect(row.focus.toLowerCase(), `${candidate.name}, ${row.period}`).toContain(phrase.toLowerCase());
        for (const phrase of chips.cut) expect(row.cut.toLowerCase(), `${candidate.name}, ${row.period}`).toContain(phrase.toLowerCase());
        expect(chips.keep.length).toBeGreaterThan(0);
        // A period cuts something unless the critique says it cuts nothing more.
        expect(chips.cut.length > 0).toBe(!cutsNothing(row.cut));
      }
    }
  });

  it("start with a capital, and are short", () => {
    for (const candidate of critique.compressedPlans) {
      for (const row of candidate.rows) {
        const chips = periodChips(candidate.name, row);
        for (const chip of [...chips.keep, ...chips.cut]) {
          expect(chip.charAt(0)).toBe(chip.charAt(0).toUpperCase());
          expect(chip.length, chip).toBeLessThanOrEqual(48);
        }
      }
    }
  });

  it("fall back to the period's own sentences when the wording is not the one the table was read from", () => {
    // The fixture also has a "Four-week plan" with a "Week 1", and says something else in it.
    const other = fixture.compressedPlans[0]!;
    expect(other.name).toBe("Four-week plan");
    expect(periodChips(other.name, other.rows[0]!)).toEqual({ keep: ["Modules 1-4"], cut: ["Optional reading"] });
    expect(periodChips("constructor", { period: "Week 1", focus: "Read. Then speak.", cut: "The build. The books." })).toEqual({ keep: ["Read"], cut: ["The build", "The books"] });
  });
});

describe("a compressed plan on the twelve weeks", () => {
  it("lays the eight-week plan on eight weeks and counts four as cut", () => {
    const strip = compressedStrip(plan("Eight-week plan"));
    expect(strip.blocks.map((block) => [block.order, block.period, block.first, block.last])).toEqual([
      [1, "Weeks 1-2", 1, 2],
      [2, "Week 3", 3, 3],
      [3, "Weeks 4-5", 4, 5],
      [4, "Weeks 6-7", 6, 7],
      [5, "Week 8", 8, 8],
    ]);
    expect([strip.weeks, strip.weeksCut]).toEqual([8, 4]);
  });

  it("counts eight weeks cut from the four-week plan and ten from the two-week plan", () => {
    expect(compressedStrip(plan("Four-week plan"))).toMatchObject({ weeks: 4, weeksCut: 8 });
    expect(compressedStrip(plan("Two-week plan"))).toMatchObject({ weeks: 2, weeksCut: 10 });
  });

  it("strikes nothing through in a period that cuts nothing more, and says so in the critique's words", () => {
    const last = compressedStrip(plan("Eight-week plan")).blocks.at(-1)!;
    expect(last.cut).toEqual([]);
    expect(last.uncut).toBe("Nothing more: this is week 12 of the revised plan");
    expect(compressedStrip(plan("Eight-week plan")).blocks[0]!.uncut).toBe("");
  });

  it("leaves a period whose weeks cannot be read off the strip, and keeps the rest inside the twelve", () => {
    const strip = compressedStrip({ name: "Odd", when: "", rows: [{ period: "Later", focus: "", cut: "" }, { period: "Weeks 11-14", focus: "Design practice.", cut: "Nothing more." }] });
    expect(strip.blocks.map((block) => [block.order, block.first, block.last])).toEqual([[1, 11, 12]]);
    expect(strip.weeksCut).toBe(0);
    expect(compressedStrip({ name: "Empty", when: "", rows: [] })).toEqual({ blocks: [], weeks: 0, weeksCut: 0 });
  });
});
