import { describe, expect, it } from "vitest";
import { critique } from "../../../lib/content.ts";
import type { ReaskSession } from "../../../lib/study.ts";
import {
  CATALOG_COUNT,
  CATALOG_MINUTES,
  CATALOG_PASS,
  CATALOG_SECONDS,
  CATALOG_WEEKS,
  TRADE_OFF_POINT,
  USE_POINT,
  bestCatalog,
  catalogItems,
  catalogMet,
  catalogNames,
  catalogSessions,
  catalogSpread,
  classicNames,
  drawCatalog,
  ownTradeOff,
  tradeOffKey,
  tradeOffsWritten,
} from "./catalog.ts";
import { runMinutes } from "./run.ts";

const session = (clean: number, asked = CATALOG_COUNT, kind: ReaskSession["kind"] = "catalog"): ReaskSession => ({ at: 0, week: 10, asked, clean, kind });

describe("the catalog", () => {
  it("is the handbook's 73 names in 11 rows, each with its row's rule", () => {
    expect(catalogNames.length).toBe(73);
    expect(new Set(catalogNames.map((entry) => entry.category)).size).toBe(11);
    expect(new Set(catalogNames.map((entry) => entry.id)).size).toBe(73);
    expect(catalogNames.every((entry) => entry.name && entry.rule && /^[A-Z0-9]/.test(entry.name))).toBe(true);
    expect(catalogNames[0]).toEqual({ id: "model-usage/router", name: "Router", gloss: "", category: "Model usage", rule: "Pay for intelligence only where the task needs it", classic: false });
    // The same name stands in two rows, and is two entries.
    expect(catalogNames.filter((entry) => entry.name === "Router").map((entry) => entry.category)).toEqual(["Model usage", "Agent control"]);
    // A comma inside brackets does not cut a name, and no name is left with a stray bracket.
    expect(catalogNames.every((entry) => !/[()]/.test(entry.name))).toBe(true);
  });

  it("has the six classic-architecture names, asked without the gloss that gives the use away", () => {
    expect(classicNames.map((entry) => entry.name)).toEqual(["Strangler fig", "Anti-corruption layer", "CQRS", "Saga for multi-step actions", "Circuit breaker", "Bulkhead"]);
    expect(classicNames[0]).toMatchObject({ gloss: "migrate legacy to AI gradually", rule: "AI systems are distributed systems", classic: true });
    expect(catalogNames.filter((entry) => entry.classic)).toEqual(classicNames);
  });

  it("uses the numbers of the revised plan's weeks 10-11 row", () => {
    const row = critique!.revisedPlan.find((entry) => entry.weeks === "Weeks 10-11")!;
    expect(row.checkpoint).toContain(`${CATALOG_PASS} of ${CATALOG_COUNT} random catalog names with a use and one trade-off in ${CATALOG_SECONDS} seconds each`);
    expect(row.deliverable).toContain(`${CATALOG_COUNT} catalog names drawn at random`);
    expect(row.focus).toContain(`the ${["zero", "one", "two", "three", "four", "five", "six"][classicNames.length]} names in the catalog's classic architecture row`);
    expect(CATALOG_WEEKS).toEqual([10, 11]);
  });
});

describe("a check", () => {
  it("draws twenty different names, the same for a seed and others for another", () => {
    const a = drawCatalog("catalog:0:0");
    expect(a.length).toBe(CATALOG_COUNT);
    expect(new Set(a.map((entry) => entry.id)).size).toBe(CATALOG_COUNT);
    expect(drawCatalog("catalog:0:0")).toEqual(a);
    expect(drawCatalog("catalog:1:0").map((entry) => entry.id)).not.toEqual(a.map((entry) => entry.id));
    expect(drawCatalog("catalog:0:1").map((entry) => entry.id)).not.toEqual(a.map((entry) => entry.id));
    // Over many draws every name comes up: nothing is left out of the pool.
    const seen = new Set(Array.from({ length: 60 }, (_, i) => drawCatalog(`s${i}`)).flatMap((names) => names.map((entry) => entry.id)));
    expect(seen.size).toBe(catalogNames.length);
  });

  it("shows where a set comes from without naming a name", () => {
    const names = drawCatalog("catalog:0:0");
    const spread = catalogSpread(names);
    expect(spread.reduce((sum, entry) => sum + entry.count, 0)).toBe(CATALOG_COUNT);
    expect(spread.every((entry) => entry.count > 0)).toBe(true);
    expect(catalogSpread(classicNames)).toEqual([{ category: "Classic architecture still applies", count: 6 }]);
  });

  it("asks each name on a twenty-second clock, marked on a use and a trade-off", () => {
    const names = drawCatalog("catalog:0:0");
    const items = catalogItems(names);
    expect(items.length).toBe(CATALOG_COUNT);
    expect(new Set(items.map((item) => item.key)).size).toBe(CATALOG_COUNT);
    expect(items.every((item) => item.kind === "pattern" && item.source === "catalog" && item.seconds === CATALOG_SECONDS && item.questionId === undefined)).toBe(true);
    expect(items.every((item) => item.points.length === 2 && item.points[0] === USE_POINT)).toBe(true);
    // 20 names at 20 seconds is 6 minutes 40.
    expect(runMinutes(items)).toBe(7);
    expect(CATALOG_MINUTES).toBe(7);

    const router = catalogItems([catalogNames[0]!])[0]!;
    expect(router).toMatchObject({ prompt: "Router", where: "Pattern catalog", group: "Model usage", points: [USE_POINT, TRADE_OFF_POINT], note: "**Model usage:** Pay for intelligence only where the task needs it" });
  });

  it("marks a classic name against the learner's own trade-off once it is written", () => {
    const [strangler, layer] = classicNames;
    expect(tradeOffKey(strangler!)).toBe("catalog:classic-architecture-still-applies/strangler-fig");
    const own = { [tradeOffKey(strangler!)]: "  Two systems to run  until the old one is retired ", "behavioral-iq01": "One\nTwo\nThree" };
    expect(ownTradeOff(own, strangler!)).toBe("Two systems to run until the old one is retired");
    expect(ownTradeOff(own, layer!)).toBe("");
    expect(ownTradeOff(undefined, layer!)).toBe("");
    // A behavioral pointer kept in the same place is not counted as a trade-off.
    expect(tradeOffsWritten(own)).toBe(1);
    expect(tradeOffsWritten({})).toBe(0);

    const items = catalogItems([strangler!, layer!], own);
    expect(items[0]!.points).toEqual([USE_POINT, "**Your trade-off:** Two systems to run until the old one is retired"]);
    // The gloss the handbook gives is shown with the row, after the answer, not in the name asked.
    expect(items[0]!.prompt).toBe("Strangler fig");
    expect(items[0]!.note).toBe("**Classic architecture still applies:** AI systems are distributed systems (migrate legacy to AI gradually)");
    expect(items[1]!.points).toEqual([USE_POINT, TRADE_OFF_POINT]);
    // A trade-off written for a name outside the classic row is never used.
    expect(catalogItems([catalogNames[0]!], { [tradeOffKey(catalogNames[0]!)]: "Mine" })[0]!.points).toEqual([USE_POINT, TRADE_OFF_POINT]);
  });
});

describe("the record of checks", () => {
  it("meets the checkpoint at 18 clean of all 20, and not on a check ended early", () => {
    expect(catalogMet(session(18))).toBe(true);
    expect(catalogMet(session(20))).toBe(true);
    expect(catalogMet(session(17))).toBe(false);
    expect(catalogMet(session(18, 18))).toBe(false);
  });

  it("keeps the catalog checks apart from the weekly re-asks, and finds the best one", () => {
    const reasks = [session(15, 15, "re-ask"), session(5, 5), session(16), session(19), session(17)];
    expect(catalogSessions({ reasks }).length).toBe(4);
    expect(bestCatalog({ reasks })).toMatchObject({ clean: 19, asked: 20 });
    // A whole check counts before a part of one, however clean the part was.
    expect(bestCatalog({ reasks: [session(12, 12), session(9)] })).toMatchObject({ clean: 9, asked: 20 });
    expect(bestCatalog({ reasks: [session(15, 15, "re-ask")] })).toBeNull();
  });
});
