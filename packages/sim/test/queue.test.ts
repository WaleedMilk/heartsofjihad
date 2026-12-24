import { describe, expect, it } from "vitest";
import { UNITS } from "../src/data/units";
import { step } from "../src/world";
import type { Command, World } from "../src/types";
import { addBuilding, rows, spawnUnit, testWorld } from "./helpers";

const run = (w: World, cmds: Command[] = []): void => step(w, cmds);

describe("cancelling production", () => {
  it("removes the chosen queued unit and refunds exactly what was paid", () => {
    const w = testWorld(rows(40, 40));
    const b = addBuilding(w, 0, "barracks", 10, 10, true);
    w.ps[0]!.gold = 500; w.ps[0]!.wood = 500;
    run(w, [{ t: "train", owner: 0, building: b.id, unit: "infantry" }, { t: "train", owner: 0, building: b.id, unit: "archer" }]);
    expect(b.queue.map((q) => q.kind)).toEqual(["infantry", "archer"]);
    const afterGold = w.ps[0]!.gold, afterWood = w.ps[0]!.wood;
    run(w, [{ t: "cancelTrain", owner: 0, building: b.id, index: 1 }]);
    expect(b.queue.map((q) => q.kind)).toEqual(["infantry"]);
    expect(w.ps[0]!.gold).toBeCloseTo(afterGold + UNITS.archer.costGold, 0); // (a little passive income lands each tick)
    expect(w.ps[0]!.wood).toBeCloseTo(afterWood + UNITS.archer.costWood, 0);
  });
  it("ignores bad indexes and other players' buildings", () => {
    const w = testWorld(rows(40, 40));
    const b = addBuilding(w, 0, "barracks", 10, 10, true);
    w.ps[0]!.gold = 500;
    run(w, [{ t: "train", owner: 0, building: b.id, unit: "infantry" }]);
    const g = w.ps[0]!.gold, g1 = w.ps[1]!.gold;
    run(w, [{ t: "cancelTrain", owner: 0, building: b.id, index: 5 }, { t: "cancelTrain", owner: 0, building: b.id, index: -1 }, { t: "cancelTrain", owner: 1, building: b.id, index: 0 }]);
    expect(b.queue).toHaveLength(1);
    expect(w.ps[0]!.gold).toBeCloseTo(g, 0);
    expect(w.ps[1]!.gold).toBeCloseTo(g1, 0);
  });
});

describe("resigning", () => {
  it("eliminates the player at once and can end the match", () => {
    const w = testWorld(rows(40, 40));
    spawnUnit(w, 0, "infantry", 5.5, 5.5);
    spawnUnit(w, 1, "infantry", 30.5, 30.5);
    run(w, [{ t: "surrender", owner: 0 }]);
    expect(w.ps[0]!.alive).toBe(false);
    expect(w.units.filter((u) => u.owner === 0 && !u.dead)).toHaveLength(0);
    for (let i = 0; i < 12; i++) step(w);
    expect(w.winnerTeam).toBe(1);
  });
});

describe("roster", () => {
  it("spearmen and shieldmen join infantry and archers at the barracks; knights only at the stable, behind an upgrade", async () => {
    const { BUILDINGS } = await import("../src/data/buildings");
    const { upgradeNeededFor } = await import("../src/data/upgrades");
    const trainers = Object.entries(BUILDINGS).filter(([, b]) => b.trains.includes("knight")).map(([k]) => k);
    expect(BUILDINGS.barracks.trains).toEqual(["infantry", "archer", "spearman", "shieldman"]);
    expect(trainers).toEqual(["stable"]);
    expect(upgradeNeededFor("knight")).toBe("stables");
    expect(BUILDINGS.workshop.trains).toEqual(["mangonel"]);
  });
});

describe("training queue in snapshots", () => {
  it("packs every queued kind exactly, with room for the leaders' new units", async () => {
    const { MAX_QUEUE } = await import("../src/data/buildings");
    const { UNIT_KINDS } = await import("../src/data/units");
    const { BUILDING_FLOATS, QUEUE_BASE, snapshotFor } = await import("../src/world");
    // every kind fits a digit, and a full queue stays exact in a Float32 (2^24)
    expect(UNIT_KINDS.length).toBeLessThan(QUEUE_BASE);
    expect(QUEUE_BASE ** MAX_QUEUE).toBeLessThanOrEqual(2 ** 24);
    const w = testWorld(rows(40, 20));
    const b = addBuilding(w, 0, "barracks", 10, 10, true);
    const last = UNIT_KINDS[UNIT_KINDS.length - 1]!;
    b.queue = Array.from({ length: MAX_QUEUE }, (_, i) => ({ kind: i % 2 ? last : "infantry", left: 10, paid: 0 }));
    const s = snapshotFor(w, 0);
    const i = s.buildings.findIndex((v, j) => j % BUILDING_FLOATS === 0 && v === b.id);
    const kinds: string[] = [];
    for (let p = s.buildings[i + 12]!; p >= 1; p = Math.floor(p / QUEUE_BASE)) kinds.push(UNIT_KINDS[(p % QUEUE_BASE) - 1]!);
    expect(kinds).toEqual(b.queue.map((q) => q.kind));
  });
});
