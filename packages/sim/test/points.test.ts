import { describe, expect, it } from "vitest";
import { POINTS } from "../src/data/points";
import { step } from "../src/world";
import { addBuilding, addVein, rows, spawnUnit, testWorld } from "./helpers";
import type { Command, World } from "../src/types";

const run = (w: World, ticks: number, cmds: Command[] = []): void => { for (let i = 0; i < ticks; i++) step(w, i === 0 ? cmds : []); };
const mk = (kind: "mosque" | "oasis" | "ruins" | "ruinTower" | "pyramid", x = 15, y = 15): World => {
  const w = testWorld(rows(30, 30));
  w.points.push({ id: 5000, kind, x, y, team: -1, prog: 0, claimant: -1, looted: false, garrison: 0, hadGarrison: false, swarm: [0, 0] });
  return w;
};

describe("capture points", () => {
  it("a lone team standing on a point captures it", () => {
    const w = mk("mosque");
    spawnUnit(w, 0, "infantry", 15.5, 15.5);
    run(w, (POINTS.captureSec + 1) * 10);
    expect(w.points[0]!.team).toBe(0);
  });

  it("is paused while contested and not captured", () => {
    const w = mk("mosque");
    spawnUnit(w, 0, "infantry", 15, 15.5);
    spawnUnit(w, 1, "infantry", 16, 15.5);
    for (const u of w.units) u.order = { t: "idle" };
    run(w, (POINTS.captureSec + 2) * 10);
    expect(w.points[0]!.team).toBe(-1);
  });

  it("holders heal nearby units at a mosque", () => {
    const w = mk("mosque");
    const a = spawnUnit(w, 0, "infantry", 15.5, 15.5);
    run(w, (POINTS.captureSec + 1) * 10);
    a.hp = 20;
    run(w, 50);
    expect(a.hp).toBeGreaterThan(30);
  });

  it("ruins pay a one-time loot to the capturer", () => {
    const w = mk("ruins");
    const gold = w.ps[0]!.gold;
    spawnUnit(w, 0, "infantry", 15.5, 15.5);
    run(w, (POINTS.captureSec + 1) * 10);
    expect(w.ps[0]!.gold).toBeGreaterThanOrEqual(gold + POINTS.ruins.gold);
    const after = w.ps[0]!.gold;
    w.points[0]!.team = 1;
    run(w, (POINTS.captureSec + 1) * 10);
    expect(w.points[0]!.team).toBe(0);
    expect(w.ps[0]!.gold - after).toBeLessThan(POINTS.ruins.gold);
  });

  it("a held ruined tower reveals its surroundings", () => {
    const w = mk("ruinTower", 20, 20);
    const e = spawnUnit(w, 1, "infantry", 20.5, 12.5);
    run(w, 4);
    expect(w.seenUnits[0]!.has(e.id)).toBe(false);
    w.points[0]!.team = 0;
    run(w, 4);
    expect(w.seenUnits[0]!.has(e.id)).toBe(true);
  });

  it("an oasis boosts nearby gold veins", () => {
    const base = testWorld(rows(30, 30));
    const boosted = mk("oasis", 12, 12);
    boosted.points[0]!.team = 0;
    const out: number[] = [];
    for (const w of [base, boosted]) {
      addVein(w, 10, 10);
      const s = spawnUnit(w, 0, "settler", 10.5, 12.5);
      run(w, 1, [{ t: "mine", owner: 0, ids: [s.id], vein: 0 }]);
      run(w, 30);
      out.push(s.carry);
    }
    expect(out[1]!).toBeGreaterThan(out[0]!);
  });

  it("striking a mosque calls the Ababil on the attackers, not the mosque", () => {
    const w = mk("mosque");
    const a = spawnUnit(w, 0, "infantry", 14, 15.5);
    const hp = a.hp;
    run(w, 2, [{ t: "attack", owner: 0, ids: [a.id], target: { k: "n", id: 5000 } }]);
    run(w, 30);
    expect(a.hp).toBeLessThan(hp);
    expect(w.points[0]!.swarm[0]).toBeGreaterThan(0);
  });

  it("cannot attack a mosque your team holds", () => {
    const w = mk("mosque");
    w.points[0]!.team = 0;
    const a = spawnUnit(w, 0, "infantry", 14, 15.5);
    run(w, 1, [{ t: "attack", owner: 0, ids: [a.id], target: { k: "n", id: 5000 } }]);
    expect(a.order.t).not.toBe("attack");
  });
});

describe("the Great Pyramid", () => {
  const pyr = (): World => {
    const w = mk("pyramid", 14, 14);
    w.points[0]!.team = 0;
    return w;
  };
  it("holders garrison up to ten units, who are protected and shoot from inside", () => {
    const w = pyr();
    const us = Array.from({ length: 12 }, (_, i) => spawnUnit(w, 0, "infantry", 10 + (i % 4) * 0.6, 12 + Math.floor(i / 4) * 0.6));
    run(w, 1, [{ t: "garrison", owner: 0, ids: us.map((u) => u.id), point: 5000 }]);
    run(w, 120);
    expect(us.filter((u) => u.inside).length).toBe(10);
    expect(w.points[0]!.garrison).toBe(10);
    const e = spawnUnit(w, 1, "infantry", 22, 15);
    e.order = { t: "idle" };
    const hp = e.hp;
    run(w, 10);
    expect(e.hp).toBeLessThan(hp);
  });
  it("an enemy cannot capture a garrisoned pyramid by standing on it", () => {
    const w = pyr();
    const a = spawnUnit(w, 0, "infantry", 11, 13);
    run(w, 1, [{ t: "garrison", owner: 0, ids: [a.id], point: 5000 }]);
    run(w, 60);
    expect(a.inside).toBe(5000);
    const e = spawnUnit(w, 1, "infantry", 11, 17);
    e.order = { t: "idle" };
    e.hp = 100000;
    run(w, 150);
    expect(w.points[0]!.team).toBe(0);
  });
  it("attackers must grind down the garrison, and wiping it out loses the fortress", () => {
    const w = pyr();
    const a = spawnUnit(w, 0, "infantry", 11, 13);
    run(w, 1, [{ t: "garrison", owner: 0, ids: [a.id], point: 5000 }]);
    run(w, 60);
    const atk = Array.from({ length: 4 }, (_, i) => spawnUnit(w, 1, "infantry", 10 + i * 0.5, 18));
    for (const u of atk) u.hp = 1e6;
    run(w, 1, [{ t: "attack", owner: 1, ids: atk.map((u) => u.id), target: { k: "n", id: 5000 } }]);
    run(w, 400);
    expect(a.dead).toBe(true);
    expect(w.points[0]!.team).not.toBe(0); // lost, and the attackers standing there take it
  });
  it("ungarrison steps everyone back out", () => {
    const w = pyr();
    const a = spawnUnit(w, 0, "infantry", 11, 13);
    run(w, 1, [{ t: "garrison", owner: 0, ids: [a.id], point: 5000 }]);
    run(w, 60);
    run(w, 1, [{ t: "ungarrison", owner: 0, point: 5000 }]);
    expect(a.inside).toBe(0);
    expect(Math.hypot(a.x - 14, a.y - 14)).toBeGreaterThan(2);
  });
});
