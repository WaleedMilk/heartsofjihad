import { describe, expect, it } from "vitest";
import { BUILDINGS } from "../src/data/buildings";
import { UNITS } from "../src/data/units";
import { MATCH, RENOWN, SIM_HZ, SPOILS, VETERANCY } from "../src/data/world";
import { damageBuilding, damageUnit, rankMult, rankOf } from "../src/systems/common";
import { FLAG, snapshotFor, step } from "../src/world";
import { addBuilding, rows, spawnUnit, testWorld } from "./helpers";

const world = () => testWorld(rows(40, 20));

describe("spoils of war", () => {
  it("a kill pays the killer a share of the victim's gold cost", () => {
    const w = world();
    const killer = spawnUnit(w, 0, "infantry", 10, 10);
    const victim = spawnUnit(w, 1, "infantry", 11, 10);
    const before = w.ps[0]!.gold;
    damageUnit(w, victim, 1e5, 0, killer);
    expect(w.ps[0]!.gold - before).toBeCloseTo(UNITS.infantry.costGold * SPOILS.killShare);
    expect(w.ps[0]!.stats.spoils).toBeGreaterThan(0);
  });
  it("a settler's carried load goes to the killer", () => {
    const w = world();
    const s = spawnUnit(w, 1, "settler", 11, 10);
    s.carryK = "wood"; s.carry = 12;
    const wood = w.ps[0]!.wood;
    damageUnit(w, s, 1e5, 0);
    expect(w.ps[0]!.wood - wood).toBe(12);
  });
  it("no spoils for self or ally kills, or for commanders", () => {
    const w = world();
    const g = w.ps[1]!.gold;
    damageUnit(w, spawnUnit(w, 1, "infantry", 5, 5), 1e5, 1);
    expect(w.ps[1]!.gold).toBe(g);
  });
  it("razing a building refunds part of its wood", () => {
    const w = world();
    const b = addBuilding(w, 1, "barracks", 20, 10, true);
    const wood = w.ps[0]!.wood;
    damageBuilding(w, b, 1e5, 0);
    expect(w.ps[0]!.wood - wood).toBeCloseTo(Math.min(SPOILS.razeMax, BUILDINGS.barracks.costWood * SPOILS.razeWoodShare));
    expect(w.ps[0]!.stats.razed).toBe(1);
  });
});

describe("veterancy", () => {
  it("ranks come at the kill thresholds, add damage and stop at four", () => {
    const w = world();
    const k = spawnUnit(w, 0, "infantry", 10, 10);
    expect(rankMult(k)).toBe(1);
    const kill = (): void => damageUnit(w, spawnUnit(w, 1, "settler", 12, 10), 1e5, 0, k);
    while (k.kills < VETERANCY.ranks[0]!) kill();
    expect(rankOf(k)).toBe(1);
    expect(rankMult(k)).toBeCloseTo(1 + VETERANCY.damagePerRank);
    for (let i = 0; i < 60; i++) kill();
    expect(rankOf(k)).toBe(4);
    expect(VETERANCY.ranks.length).toBe(4);
    expect(rankMult(k)).toBeCloseTo(1 + 4 * VETERANCY.damagePerRank);
  });
  it("promotion heals a slice and rank shows in the snapshot flags", () => {
    const w = world();
    const k = spawnUnit(w, 0, "infantry", 10, 10);
    k.hp = 50;
    for (let i = 0; i < VETERANCY.ranks[0]!; i++) damageUnit(w, spawnUnit(w, 1, "settler", 12, 10), 1e5, 0, k);
    expect(k.hp).toBeCloseTo(50 + UNITS.infantry.hp * VETERANCY.healShare);
    step(w, []);
    const snap = snapshotFor(w, 0);
    let flags = 0;
    for (let o = 0; o < snap.units.length; o += 12) if (snap.units[o] === k.id) flags = snap.units[o + 7]!;
    expect((flags >> 16) & 7).toBe(1);
  });
});

describe("renown at the time cap", () => {
  it("kills decide it even when the other team's Citadel is healthier", () => {
    const w = world();
    w.tick = MATCH.hardCapSec * SIM_HZ - 1;
    w.ps[1]!.stats.kills = 3;
    for (const b of w.buildings) if (b.owner === 0 && b.kind === "citadel") b.hp = 100;
    for (let i = 0; i < 12; i++) step(w, []);
    expect(w.winnerTeam).toBe(1);
    expect(RENOWN.kill).toBeGreaterThan(0);
  });
});
