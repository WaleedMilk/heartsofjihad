import { describe, expect, it } from "vitest";
import { MOVEMENT } from "../src/data/world";
import type { Command, World } from "../src/types";
import { step } from "../src/world";
import { rows, spawnUnit, testWorld } from "./helpers";

const run = (w: World, n: number, cmds: Command[] = []): void => { step(w, cmds); for (let i = 1; i < n; i++) step(w); };

describe("formation march", () => {
  it("stragglers run to catch up while units already in place keep their normal pace", () => {
    const w = testWorld(rows(80, 30));
    const far = spawnUnit(w, 0, "infantry", 10.5, 15.5);
    const near = spawnUnit(w, 0, "infantry", 30.5, 15.5);
    run(w, 2, [{ t: "move", owner: 0, ids: [far.id, near.id], x: 45, y: 15.5, formation: "line" }]);
    expect(near.run).toBe(1);
    expect(far.run).toBeGreaterThan(1);
    expect(far.run).toBeLessThanOrEqual(MOVEMENT.catchUpMax);
    expect(near.speedCap).toBe(far.speedCap); // nobody is slowed down for the others
    let tFar = 0, tNear = 0;
    for (let i = 0; i < 600 && (!tFar || !tNear); i++) {
      step(w);
      if (!tFar && far.order.t === "idle") tFar = i;
      if (!tNear && near.order.t === "idle") tNear = i;
    }
    expect(tNear).toBeLessThan(tFar);
    expect(tFar - tNear).toBeLessThan(60); // hurrying closes most of the gap (it would be about 85 ticks at one pace)
    expect(far.run).toBe(1); // the hurry ends with the march
  });
  it("a lone unit does not hurry", () => {
    const w = testWorld(rows(80, 30));
    const u = spawnUnit(w, 0, "infantry", 10.5, 15.5);
    run(w, 2, [{ t: "move", owner: 0, ids: [u.id], x: 45, y: 15.5, formation: "line" }]);
    expect(u.run).toBe(1);
  });
});

describe("passing", () => {
  it("a column marches straight through a settled group without stalling, and nobody ends up stacked", () => {
    const w = testWorld(rows(80, 20));
    const standing = Array.from({ length: 6 }, (_, i) => spawnUnit(w, 0, "infantry", 40.5, 8.5 + i * 0.5));
    const col = Array.from({ length: 6 }, (_, i) => spawnUnit(w, 0, "infantry", 20.5 - i * 0.9, 10.5));
    run(w, 2, [{ t: "move", owner: 0, ids: col.map((u) => u.id), x: 60, y: 10.5, formation: "line" }]);
    run(w, 260);
    for (const u of col) expect(u.x).toBeGreaterThan(54);
    const all = [...standing, ...col];
    for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) expect(Math.hypot(all[i]!.x - all[j]!.x, all[i]!.y - all[j]!.y)).toBeGreaterThan(MOVEMENT.radius * 2 * MOVEMENT.settleOverlap - 0.1);
  });
  it("two columns marching toward each other pass", () => {
    const w = testWorld(rows(80, 20));
    const a = Array.from({ length: 5 }, (_, i) => spawnUnit(w, 0, "infantry", 20.5, 8.5 + i * 0.8));
    const b = Array.from({ length: 5 }, (_, i) => spawnUnit(w, 0, "infantry", 50.5, 8.5 + i * 0.8));
    run(w, 2, [{ t: "move", owner: 0, ids: a.map((u) => u.id), x: 50, y: 10.5, formation: "line" }, { t: "move", owner: 0, ids: b.map((u) => u.id), x: 20, y: 10.5, formation: "line" }]);
    run(w, 300);
    for (const u of a) expect(u.x).toBeGreaterThan(44);
    for (const u of b) expect(u.x).toBeLessThan(26);
  });
});

describe("no stacking", () => {
  it("settled units dropped on the same spot ease apart", () => {
    const w = testWorld(rows(40, 20));
    const a = spawnUnit(w, 0, "infantry", 20.5, 10.5);
    const b = spawnUnit(w, 0, "infantry", 20.55, 10.5);
    const c = spawnUnit(w, 0, "archer", 20.5, 10.55);
    run(w, 60);
    for (const [p, q] of [[a, b], [a, c], [b, c]] as const) expect(Math.hypot(p.x - q.x, p.y - q.y)).toBeGreaterThan(MOVEMENT.radius * 2 * MOVEMENT.settleOverlap - 0.05);
  });
  it("a dug-in shieldman is not shoved by others", () => {
    const w = testWorld(rows(40, 20));
    const sh = spawnUnit(w, 0, "shieldman", 20.5, 10.5);
    run(w, 40, [{ t: "stance", owner: 0, ids: [sh.id], on: true }]);
    const x = sh.x;
    spawnUnit(w, 0, "infantry", 20.6, 10.5);
    run(w, 30);
    expect(sh.x).toBeCloseTo(x, 3);
  });
});
