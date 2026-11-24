import { describe, expect, it } from "vitest";
import { COMMANDER, CROWN, GHOST, SIM_HZ } from "../src/data/world";
import { heroOf } from "../src/systems/commanders";
import { areEnemies, damageBuilding, damageUnit } from "../src/systems/common";
import { snapshotFor, step } from "../src/world";
import { rows, spawnUnit, testWorld } from "./helpers";

/** Three players: 0 and 2 on a team, 1 against; player 1 has a commander and loses their Citadel. */
function fallen() {
  const w = testWorld(rows(40, 40), 3);
  w.ps[0]!.team = 0; w.ps[1]!.team = 1; w.ps[2]!.team = 0;
  w.ps[1]!.commander = "salahuddin";
  const cit = w.buildings.find((b) => b.owner === 1 && b.kind === "citadel")!;
  damageBuilding(w, cit, 1e6, 0);
  for (let i = 0; i < 12; i++) step(w, []);
  return w;
}

describe("ghost commander", () => {
  it("a defeated player's commander returns at the map centre after the respawn wait", () => {
    const w = fallen();
    expect(w.ps[1]!.alive).toBe(false);
    expect(w.ps[1]!.ghost).toBe(true);
    expect(heroOf(w, 1)).toBeNull();
    for (let i = 0; i < (GHOST.respawnSec - 10) * SIM_HZ; i++) step(w, []);
    expect(heroOf(w, 1)).toBeNull(); // still waiting: the ghost wait is five minutes
    for (let i = 0; i < 15 * SIM_HZ; i++) step(w, []);
    const h = heroOf(w, 1)!;
    expect(h).not.toBeNull();
    expect(Math.hypot(h.x - w.map.w / 2, h.y - w.map.h / 2)).toBeLessThan(5);
    expect(w.ps[1]!.alive).toBe(false);
  });
  it("the ghost commander walks slower than a living one", () => {
    const run = (ghost: boolean) => {
      const w = testWorld(rows(60, 20), 2);
      w.ps[0]!.ghost = ghost;
      const u = spawnUnit(w, 0, "infantry", 5, 10); u.hero = "salahuddin";
      step(w, [{ t: "move", owner: 0, ids: [u.id], x: 50, y: 10, formation: "line" }]);
      for (let i = 0; i < 50; i++) step(w, []);
      return u.x - 5;
    };
    expect(run(true)).toBeLessThan(run(false) * 0.8);
  });
  it("is neutral to everyone until it attacks, then hostile to the attacked team for 30 s", () => {
    const w = fallen();
    expect(areEnemies(w, 1, 0)).toBe(false);
    expect(areEnemies(w, 0, 1)).toBe(false);
    expect(areEnemies(w, 1, 2)).toBe(false);
    const g = spawnUnit(w, 1, "cavalry", 20, 20); g.hero = "salahuddin";
    const foe = spawnUnit(w, 0, "infantry", 21, 20);
    damageUnit(w, foe, 1, 1, g);
    expect(areEnemies(w, 0, 1)).toBe(true);
    expect(areEnemies(w, 2, 1)).toBe(true); // the whole team
    w.tick += GHOST.provokeSec * SIM_HZ + 1;
    expect(areEnemies(w, 0, 1)).toBe(false);
  });
  it("earns no spoils and cannot build, train or capture", () => {
    const w = fallen();
    const g = spawnUnit(w, 1, "cavalry", 20, 20); g.hero = "salahuddin";
    const gold = w.ps[1]!.gold;
    damageUnit(w, spawnUnit(w, 0, "infantry", 21, 20), 1e5, 1, g);
    expect(w.ps[1]!.gold).toBe(gold);
    expect(w.ps[1]!.stats.kills).toBe(0);
    const n = w.buildings.length;
    step(w, [{ t: "build", owner: 1, ids: [g.id], kind: "barracks", x: 20, y: 20 } as never]);
    expect(w.buildings.length).toBe(n);
  });
  it("sees the whole map", () => {
    const w = fallen();
    spawnUnit(w, 0, "infantry", 5, 5);
    const far = spawnUnit(w, 2, "infantry", 35, 35);
    const s = snapshotFor(w, 1);
    const ids: number[] = [];
    for (let o = 0; o < s.units.length; o += 12) ids.push(s.units[o]!);
    expect(ids).toContain(far.id);
    expect(s.vis[0]).toBe(255);
  });
});

describe("the crown", () => {
  it("goes to a clear leader after the opening minutes, and not in two-player games", () => {
    const w = testWorld(rows(40, 40), 3);
    for (let i = 0; i < 20; i++) spawnUnit(w, 0, "infantry", 10 + (i % 5), 10 + Math.floor(i / 5));
    w.tick = CROWN.afterSec * SIM_HZ - 10;
    step(w, []);
    expect(w.leader).toBe(-1);
    w.tick = CROWN.afterSec * SIM_HZ;
    step(w, []);
    expect(w.leader).toBe(0);
    const two = testWorld(rows(40, 40), 2);
    for (let i = 0; i < 20; i++) spawnUnit(two, 0, "infantry", 10 + i % 5, 10);
    two.tick = CROWN.afterSec * SIM_HZ;
    step(two, []);
    expect(two.leader).toBe(-1);
  });
});
