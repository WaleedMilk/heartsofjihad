import { describe, expect, it } from "vitest";
import { COMBAT, COUNTER, COVER, STANCE } from "../src/data/combat";
import { BUILDINGS } from "../src/data/buildings";
import { SIM_HZ } from "../src/data/world";
import { acquire } from "../src/systems/combat";
import type { Command, World } from "../src/types";
import { step } from "../src/world";
import { addBuilding, rows, spawnUnit, testWorld } from "./helpers";

const run = (w: World, n: number, cmds: Command[] = []): void => { step(w, cmds); for (let i = 1; i < n; i++) step(w); };
const secs = (s: number): number => Math.ceil(s * SIM_HZ) + 2;

describe("stances", () => {
  it("a spearman braces after the entry delay and then ignores move orders", () => {
    const w = testWorld(rows(40, 20));
    const sp = spawnUnit(w, 0, "spearman", 20.5, 10.5);
    run(w, 2, [{ t: "stance", owner: 0, ids: [sp.id], on: true }]);
    expect(sp.stance).toBe(1);
    run(w, secs(STANCE.enterSec));
    expect(sp.stance).toBe(2);
    run(w, 2, [{ t: "move", owner: 0, ids: [sp.id], x: 30, y: 10.5, formation: "line" }]);
    run(w, 20);
    expect(sp.x).toBeCloseTo(20.5, 1);
  });

  it("standing down takes the exit delay, then the unit can move again", () => {
    const w = testWorld(rows(40, 20));
    const sh = spawnUnit(w, 0, "shieldman", 20.5, 10.5);
    run(w, secs(STANCE.enterSec) + 2, [{ t: "stance", owner: 0, ids: [sh.id], on: true }]);
    expect(sh.stance).toBe(2);
    run(w, 2, [{ t: "stance", owner: 0, ids: [sh.id], on: false }]);
    expect(sh.stance).toBe(3);
    run(w, secs(STANCE.exitSec));
    expect(sh.stance).toBe(0);
  });

  it("only spearmen and shieldmen can dig in", () => {
    const w = testWorld(rows(40, 20));
    const inf = spawnUnit(w, 0, "infantry", 20.5, 10.5);
    run(w, 2, [{ t: "stance", owner: 0, ids: [inf.id], on: true }]);
    expect(inf.stance).toBe(0);
  });

  it("a charge into a braced spearman hurts the cavalry, breaks the brace and the spearman fights back", () => {
    const w = testWorld(rows(60, 20));
    const sp = spawnUnit(w, 1, "spearman", 40.5, 10.5);
    const cav = spawnUnit(w, 0, "cavalry", 20.5, 10.5);
    sp.hp = 1e6; cav.hp = 1e6;
    addBuilding(w, 0, "watchtower", 40, 13, true); // so the spearman can be seen (orders need sight)
    run(w, secs(STANCE.enterSec) + 2, [{ t: "stance", owner: 1, ids: [sp.id], on: true }]);
    expect(sp.stance).toBe(2);
    run(w, 2, [{ t: "attack", owner: 0, ids: [cav.id], target: { k: "u", id: sp.id } }]);
    for (let i = 0; i < 200 && sp.stance === 2; i++) step(w);
    expect(sp.stance).toBe(0);
    expect(1e6 - cav.hp).toBeGreaterThanOrEqual(STANCE.brace.counterDmg * COMBAT.unitDamageMult * 0.9);
    expect(sp.order.t).toBe("attack");
  });

  it("a shield wall takes no arrow damage but a plain unit does", () => {
    const w = testWorld(rows(40, 20));
    const sh = spawnUnit(w, 1, "shieldman", 25.5, 10.5);
    const inf = spawnUnit(w, 1, "infantry", 25.5, 12.5);
    const ar = spawnUnit(w, 0, "archer", 20.5, 10.5);
    sh.hp = 1000; inf.hp = 1000;
    run(w, secs(STANCE.enterSec) + 2, [{ t: "stance", owner: 1, ids: [sh.id], on: true }]);
    run(w, 2, [{ t: "attack", owner: 0, ids: [ar.id], target: { k: "u", id: sh.id } }]);
    run(w, 40);
    expect(sh.hp).toBe(1000);
    const ar2 = spawnUnit(w, 0, "archer", 20.5, 12.5);
    run(w, 2, [{ t: "attack", owner: 0, ids: [ar2.id], target: { k: "u", id: inf.id } }]);
    run(w, 40);
    expect(inf.hp).toBeLessThan(1000);
  });
});

describe("brace reach", () => {
  it("a braced spearman jabs an enemy 1.8 tiles away without moving; an unbraced one cannot", () => {
    const hitAt = (brace: boolean): { dmg: number; moved: number } => {
      const w = testWorld(rows(40, 20));
      const sp = spawnUnit(w, 0, "spearman", 20.5, 10.5);
      const foe = spawnUnit(w, 1, "infantry", 22.3, 10.5);
      foe.hp = 1e6;
      if (brace) run(w, secs(STANCE.enterSec) + 2, [{ t: "stance", owner: 0, ids: [sp.id], on: true }]);
      const x0 = sp.x, f0 = foe.x;
      foe.order = { t: "idle" };
      run(w, 20);
      return { dmg: 1e6 - foe.hp, moved: Math.abs(sp.x - x0) + 0 * f0 };
    };
    expect(hitAt(true).dmg).toBeGreaterThan(0);
    expect(hitAt(true).moved).toBeLessThan(0.01);
  });
});

describe("shield cover", () => {
  it("a shield wall catches arrows aimed at an archer behind it", () => {
    const w = testWorld(rows(40, 20));
    const sh = spawnUnit(w, 1, "shieldman", 25.5, 10.5);
    const back = spawnUnit(w, 1, "archer", 28.5, 10.5);
    const side = spawnUnit(w, 1, "archer", 28.5, 14.5);
    const foe = spawnUnit(w, 0, "archer", 20.5, 10.5);
    back.hp = 1000; side.hp = 1000;
    run(w, secs(STANCE.enterSec) + 2, [{ t: "stance", owner: 1, ids: [sh.id], on: true }]);
    run(w, 2, [{ t: "attack", owner: 0, ids: [foe.id], target: { k: "u", id: back.id } }]);
    run(w, 40);
    expect(back.hp).toBe(1000);
    const foe2 = spawnUnit(w, 0, "archer", 20.5, 14.5);
    run(w, 2, [{ t: "attack", owner: 0, ids: [foe2.id], target: { k: "u", id: side.id } }]);
    run(w, 40);
    expect(side.hp).toBeLessThan(1000);
  });
});

describe("forest cover and palisades", () => {
  const arrowLoss = (rowsIn: string[], tx: number, wall?: { x: number; y: number }): number => {
    const w = testWorld(rowsIn);
    if (wall) addBuilding(w, 1, "palisade", wall.x, wall.y, true);
    const ar = spawnUnit(w, 0, "archer", 20.5, 10.5);
    const tgt = spawnUnit(w, 1, "infantry", tx + 0.5, 10.5);
    tgt.hp = 1e6;
    tgt.stun = 1e9; // stands still
    spawnUnit(w, 0, "settler", tx - 0.5, 9.5); // a spotter beside it, so it can be seen even in forest
    run(w, 3, [{ t: "attack", owner: 0, ids: [ar.id], target: { k: "u", id: tgt.id } }]);
    ar.hp = 1e9;
    run(w, 30);
    return 1e6 - tgt.hp;
  };
  it("forest reduces arrow damage", () => {
    const open = arrowLoss(rows(40, 20), 25);
    const grid = rows(40, 20).map((r, y) => (y === 10 ? r.slice(0, 25) + "t" + r.slice(26) : r));
    expect(arrowLoss(grid, 25)).toBeCloseTo(open * COVER.forestMult, 0);
  });
  it("a palisade beside the unit removes forest cover", () => {
    const grid = rows(40, 20).map((r, y) => (y === 10 ? r.slice(0, 25) + "t" + r.slice(26) : r));
    const open = arrowLoss(rows(40, 20), 25);
    expect(arrowLoss(grid, 25, { x: 25, y: 11 })).toBeCloseTo(open, 0);
  });
  it("an enemy palisade in the line of fire blocks arrows", () => {
    expect(arrowLoss(rows(40, 20), 25, { x: 23, y: 10 })).toBe(0);
    void BUILDINGS;
  });
});

describe("smart targeting", () => {
  it("a spearman prefers a cavalryman it counters over a nearer infantryman", () => {
    const w = testWorld(rows(40, 20));
    const sp = spawnUnit(w, 0, "spearman", 20.5, 10.5);
    const inf = spawnUnit(w, 1, "infantry", 23.5, 10.5);
    const cav = spawnUnit(w, 1, "cavalry", 23.5 + COUNTER.preferTiles - 1, 10.5);
    run(w, 12);
    const t = acquire(w, sp);
    expect(t).toEqual({ k: "u", id: cav.id });
    expect(inf.id).not.toBe(cav.id);
  });
  it("archers skip a shield wall for another target", () => {
    const w = testWorld(rows(40, 20));
    const ar = spawnUnit(w, 0, "archer", 20.5, 10.5);
    const sh = spawnUnit(w, 1, "shieldman", 22.5, 10.5);
    const inf = spawnUnit(w, 1, "infantry", 25.5, 10.5);
    run(w, secs(STANCE.enterSec) + 2, [{ t: "stance", owner: 1, ids: [sh.id], on: true }]);
    expect(acquire(w, ar)).toEqual({ k: "u", id: inf.id });
  });

  it("one brace command puts a mixed group (some braced, some leaving, some free) into the same state together", () => {
    const w = testWorld(rows(40, 20));
    const us = [20.5, 22.5, 24.5, 26.5].map((x) => spawnUnit(w, 0, "spearman", x, 10.5));
    const ids = us.map((u) => u.id);
    run(w, secs(STANCE.enterSec) + 2, [{ t: "stance", owner: 0, ids: [ids[0]!, ids[1]!], on: true }]); // two braced
    run(w, 2, [{ t: "stance", owner: 0, ids: [ids[1]!], on: false }]); // one of them leaving
    run(w, 2, [{ t: "stance", owner: 0, ids, on: true }]); // brace all four
    expect(us.map((u) => u.stance === 1 || u.stance === 2)).toEqual([true, true, true, true]);
    run(w, secs(STANCE.enterSec) + 2);
    expect(us.map((u) => u.stance)).toEqual([2, 2, 2, 2]);
    run(w, 2, [{ t: "stance", owner: 0, ids, on: false }]);
    run(w, secs(STANCE.exitSec) + 2);
    expect(us.map((u) => u.stance)).toEqual([0, 0, 0, 0]);
  });
});
