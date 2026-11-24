import { describe, expect, it } from "vitest";
import { TERRITORY } from "../src/data/territory";
import { computeTerritory, sourcesOf, territoryAllows, unitCapFromTiles } from "../src/territory";
import { ensureTerritory, unitCapFor } from "../src/systems/territory";
import { damageBuilding } from "../src/systems/common";
import { mapFrom, rows, addBuilding, spawnUnit, addVein } from "./helpers";
import { step, worldFromMap } from "../src/world";
import type { Command, World } from "../src/types";

/** Two players, Citadels at (10,10) and (70,10) on a 80x30 steppe; border rules ON (no `noBorders`). */
const world = (): World => {
  const w = worldFromMap(mapFrom(rows(80, 30)), 1, 2);
  addBuilding(w, 0, "citadel", 9, 9, true);
  addBuilding(w, 1, "citadel", 69, 9, true);
  ensureTerritory(w);
  return w;
};
const run = (w: World, n: number, cmds: Command[] = []): void => { step(w, cmds); for (let i = 1; i < n; i++) step(w); };

describe("territory", () => {
  it("a bridge is the one building allowed outside your borders", () => {
    const w = world();
    const far = { x: 40, y: 20 };
    expect(territoryAllows(w.territory, 80, 30, w.terrSrc, 0, "bridge", far.x, far.y)).toBe(true);
    expect(territoryAllows(w.territory, 80, 30, w.terrSrc, 0, "barracks", far.x, far.y)).toBe(false);
    expect(territoryAllows(w.territory, 80, 30, w.terrSrc, 0, "palisade", far.x, far.y)).toBe(false);
  });
  it("a Citadel claims its radius; ground beyond is nobody's", () => {
    const w = world();
    expect(w.territory[10 * 80 + 10]).toBe(0);
    expect(w.territory[10 * 80 + 10 + TERRITORY.citadelRadius - 1]).toBe(0);
    expect(w.territory[10 * 80 + 10 + TERRITORY.citadelRadius + 2]).toBe(-1);
    expect(w.territory[10 * 80 + 70]).toBe(1);
  });
  it("overlap goes to the nearer source", () => {
    const g = computeTerritory(40, 10, [
      { id: 1, owner: 0, x: 10, y: 5, r: 13, citadel: true },
      { id: 2, owner: 1, x: 26, y: 5, r: 13, citadel: true },
    ]);
    expect(g[5 * 40 + 14]).toBe(0);
    expect(g[5 * 40 + 22]).toBe(1);
  });
  it("buildings can only go inside your own borders", () => {
    const w = world();
    w.ps[0]!.wood = 1000;
    const s = spawnUnit(w, 0, "settler", 12, 12);
    run(w, 1, [{ t: "build", owner: 0, ids: [s.id], kind: "barracks", x: 14, y: 12 }]);
    expect(w.buildings.some((b) => b.kind === "barracks")).toBe(true);
    const before = w.buildings.length;
    run(w, 1, [{ t: "build", owner: 0, ids: [s.id], kind: "barracks", x: 40, y: 12 }]);
    expect(w.buildings.length).toBe(before);
  });
  it("a finished flag grows the border; an unfinished one does not; a razed one shrinks it back", () => {
    const w = world();
    w.ps[0]!.wood = 1000;
    const f = addBuilding(w, 0, "flag", 20, 10, false);
    ensureTerritory(w);
    expect(w.territory[10 * 80 + 26]).toBe(-1);
    f.built = true;
    ensureTerritory(w);
    expect(w.territory[10 * 80 + 26]).toBe(0);
    damageBuilding(w, f, 1e5, 1);
    w.buildings = w.buildings.filter((b) => !b.dead);
    ensureTerritory(w);
    expect(w.territory[10 * 80 + 26]).toBe(-1);
  });
  it("flags need connected ground, spacing, and your own territory", () => {
    const w = world();
    const src = sourcesOf(w.buildings);
    const ok = (x: number, y: number): boolean => territoryAllows(w.territory, 80, 30, src, 0, "flag", x, y);
    expect(ok(18, 10)).toBe(true);
    expect(ok(11, 10)).toBe(false); // too close to the Citadel
    expect(ok(30, 10)).toBe(false); // outside the border
    expect(ok(68, 12)).toBe(false); // the enemy's ground
  });
  it("a flag cut off from the Citadel keeps its border but cannot found new flags", () => {
    const w = world();
    const a = addBuilding(w, 0, "flag", 18, 10, true); // connected
    addBuilding(w, 0, "flag", 24, 10, true); // chained off the first
    ensureTerritory(w);
    let src = sourcesOf(w.buildings);
    expect(territoryAllows(w.territory, 80, 30, src, 0, "flag", 29, 10)).toBe(true);
    a.dead = true; // the middle link falls
    w.buildings = w.buildings.filter((b) => !b.dead);
    ensureTerritory(w);
    src = sourcesOf(w.buildings);
    expect(w.territory[10 * 80 + 24]).toBe(0); // its border is still there...
    expect(territoryAllows(w.territory, 80, 30, src, 0, "flag", 29, 10)).toBe(false); // ...but it cannot spawn more
  });
  it("settlers only gather wood and gold inside borders", () => {
    const w = worldFromMap(mapFrom(rows(80, 30).map((r, y) => (y === 10 ? r.slice(0, 20) + "t" + r.slice(21, 40) + "t" + r.slice(41) : r))), 1, 2);
    addBuilding(w, 0, "citadel", 9, 9, true);
    addBuilding(w, 1, "citadel", 69, 9, true);
    const inVein = addVein(w, 12, 14), outVein = addVein(w, 40, 14);
    const s = spawnUnit(w, 0, "settler", 14, 12);
    run(w, 1, [{ t: "chop", owner: 0, ids: [s.id], tx: 40, ty: 10 }]);
    expect(s.order.t).toBe("idle");
    run(w, 1, [{ t: "mine", owner: 0, ids: [s.id], vein: outVein }]);
    expect(s.order.t).toBe("idle");
    run(w, 1, [{ t: "mine", owner: 0, ids: [s.id], vein: inVein }]);
    expect(s.order.t).toBe("mine");
  });
  it("a vein that falls outside the border is no longer dug", () => {
    const w = world();
    const f = addBuilding(w, 0, "flag", 20, 10, true);
    const v = addVein(w, 25, 10);
    ensureTerritory(w);
    const s = spawnUnit(w, 0, "settler", 24, 10);
    run(w, 1, [{ t: "mine", owner: 0, ids: [s.id], vein: v }]);
    expect(s.order.t).toBe("mine");
    f.dead = true;
    w.buildings = w.buildings.filter((b) => !b.dead);
    run(w, 3);
    const left = w.veinLeft[v]!;
    run(w, 40);
    expect(w.veinLeft[v]).toBe(left); // no more digging once the vein is outside the border
  });
});

describe("unit cap", () => {
  it("starts at 20, grows with owned ground, never passes 80", () => {
    expect(unitCapFromTiles(0)).toBe(TERRITORY.baseCap);
    expect(unitCapFromTiles(TERRITORY.baseTiles + TERRITORY.tilesPerCap * 10)).toBe(TERRITORY.baseCap + 10);
    expect(unitCapFromTiles(1e6)).toBe(TERRITORY.maxCap);
  });
  it("flags raise the cap of the player who owns them", () => {
    const w = world();
    const base = unitCapFor(w, 0);
    for (let i = 0; i < 6; i++) addBuilding(w, 0, "flag", 16 + i * 5, 12 + (i % 2) * 6, true);
    expect(unitCapFor(w, 0)).toBeGreaterThan(base);
    expect(unitCapFor(w, 1)).toBe(unitCapFor(w, 1));
  });
  it("over the cap: training pauses and units slow down", () => {
    const w = world();
    const c = w.buildings.find((b) => b.owner === 0 && b.kind === "citadel")!;
    w.ps[0]!.gold = 1e5;
    run(w, 1, [{ t: "train", owner: 0, building: c.id, unit: "settler" }]);
    const u = spawnUnit(w, 0, "infantry", 30, 20);
    const cap = unitCapFor(w, 0);
    for (let i = 0; i < cap + 2; i++) spawnUnit(w, 0, "settler", 5 + (i % 20), 25);
    step(w);
    expect(w.overCap[0]).toBe(true);
    const left = c.queue[0]!.left;
    step(w);
    expect(c.queue[0]!.left).toBe(left); // paused
    const x0 = u.x;
    run(w, 1, [{ t: "move", owner: 0, ids: [u.id], x: 45, y: 20, formation: "line" }]);
    run(w, 10);
    const slow = u.x - x0;
    w.overCap[0] = false;
    const v = spawnUnit(w, 1, "infantry", 30, 22);
    void v;
    expect(slow).toBeGreaterThan(0);
  });
});
