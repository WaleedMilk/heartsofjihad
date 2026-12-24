import { describe, expect, it } from "vitest";
import { KOTH, SIM_HZ } from "../src/data/world";
import { snapshotFor, step, worldFromMap } from "../src/world";
import { hillOf } from "../src/systems/koth";
import { botStep, newBotMem } from "../src";
import { mapFrom, rows, addBuilding, spawnUnit } from "./helpers";

function hillWorld(koth: boolean) {
  const w = worldFromMap(mapFrom(rows(40, 20)), 1, 2, { koth });
  w.noBorders = true;
  addBuilding(w, 0, "citadel", 0, 0, true); addBuilding(w, 1, "citadel", 37, 17, true);
  w.points.push({ id: 99, kind: "diwan", x: 20, y: 10, team: -1, prog: 0, claimant: -1, swarm: [], garrison: 0, hadGarrison: false } as never);
  return w;
}

describe("King of the Hill", () => {
  it("the team holding the centre banks time and wins after KOTH.holdSec", () => {
    const w = hillWorld(true);
    expect(hillOf(w)).toBeDefined();
    w.points[w.points.length - 1]!.team = 1;
    for (let i = 0; i < (KOTH.holdSec - 5) * SIM_HZ; i++) step(w, []);
    expect(w.winnerTeam).toBeNull();
    expect(w.hold[1]).toBeGreaterThan(KOTH.holdSec - 10);
    for (let i = 0; i < 10 * SIM_HZ; i++) step(w, []);
    expect(w.winnerTeam).toBe(1);
  });
  it("banked time is kept when the hill changes hands, and nobody banks while it is neutral", () => {
    const w = hillWorld(true);
    const hill = w.points[w.points.length - 1]!;
    for (let i = 0; i < 20; i++) step(w, []);
    expect(w.hold.every((s) => s === 0)).toBe(true);
    hill.team = 0;
    for (let i = 0; i < 50; i++) step(w, []);
    hill.team = 1;
    for (let i = 0; i < 50; i++) step(w, []);
    expect(w.hold[0]).toBeGreaterThan(4);
    expect(w.hold[1]).toBeGreaterThan(4);
  });
  it("does nothing when the mutator is off, and the snapshot carries the banked time", () => {
    const off = hillWorld(false);
    off.points[off.points.length - 1]!.team = 0;
    for (let i = 0; i < 30; i++) step(off, []);
    expect(off.hold[0]).toBe(0);
    expect(snapshotFor(off, 0).hold).toEqual([]);
    const on = hillWorld(true);
    on.points[on.points.length - 1]!.team = 0;
    for (let i = 0; i < 30; i++) step(on, []);
    on.leader = 1;
    expect(snapshotFor(on, 0).hold[0]).toBeGreaterThan(2);
  });
});

describe("King of the Hill bots", () => {
  it("send their wave to the hill rather than the enemy Citadel while their team does not hold it", () => {
    const w = hillWorld(true);
    const hill = w.points[w.points.length - 1]!;
    const army = Array.from({ length: 30 }, (_, i) => spawnUnit(w, 0, "infantry", 3 + (i % 5), 3 + Math.floor(i / 5)));
    const mem = newBotMem("hard");
    w.tick = 30;
    const cmds = botStep(w, 0, mem);
    // the wave is the biggest move order (a scout or a capture squad may leave first)
    const mv = cmds.filter((c) => c.t === "move" && army.some((u) => c.ids.includes(u.id))).sort((a, b) => (b.t === "move" ? b.ids.length : 0) - (a.t === "move" ? a.ids.length : 0))[0];
    expect(mv && mv.t === "move" ? Math.hypot(mv.x - 20, mv.y - 10) : 99).toBeLessThan(3);
    expect(hill.kind).toBe("diwan");
  });
});
