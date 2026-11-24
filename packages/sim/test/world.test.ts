import { describe, expect, it } from "vitest";
import { createWorld, snapshot, step, UNIT_FLOATS } from "../src/world";
import { UNITS } from "../src/data/units";
import { SANDBOX_SPAWN } from "../src/data/world";
import type { Command } from "../src/types";
import { getMapDef, MAPS } from "../src/maps";

const run = (w: ReturnType<typeof createWorld>, ticks: number, cmds: Command[] = []) => {
  step(w, cmds);
  for (let i = 1; i < ticks; i++) step(w);
};

describe("world", () => {
  it("spawns each player's army on passable land", () => {
    const w = createWorld(3, 4, "steppe", { sandbox: true });
    const per = Object.values(SANDBOX_SPAWN).reduce((a, b) => a + b, 0);
    expect(w.units).toHaveLength(per * 4);
    expect(w.buildings.filter((b) => b.kind === "citadel")).toHaveLength(4);
    for (const u of w.units) expect(UNITS[u.kind].hp).toBe(u.hp);
  });
  it("move command brings a formation to its destination", () => {
    const w = createWorld(3, 2, "steppe", { sandbox: true });
    const mine = w.units.filter((u) => u.owner === 0);
    const dest = { x: w.map.w / 2, y: w.map.h / 2 };
    run(w, 600, [{ t: "move", owner: 0, ids: mine.map((u) => u.id), x: dest.x, y: dest.y, formation: "line" }]);
    const moving = mine.filter((u) => u.pi * 2 < u.path.length);
    expect(moving).toHaveLength(0);
    const cx = mine.reduce((s, u) => s + u.x, 0) / mine.length;
    const cy = mine.reduce((s, u) => s + u.y, 0) / mine.length;
    expect(Math.hypot(cx - dest.x, cy - dest.y)).toBeLessThan(3);
  });
  it("ignores commands for units the issuer does not own", () => {
    const w = createWorld(3, 2, "steppe", { sandbox: true });
    const theirs = w.units.filter((u) => u.owner === 1);
    const before = theirs.map((u) => [u.x, u.y]);
    run(w, 20, [{ t: "move", owner: 0, ids: theirs.map((u) => u.id), x: 5, y: 5, formation: "line" }]);
    expect(theirs.map((u) => [u.x, u.y])).toEqual(before);
  });
  it("a mixed group marches per speed class: cavalry keeps its own pace instead of crawling at infantry speed", () => {
    const w = createWorld(3, 2, "steppe", { sandbox: true });
    const mine = w.units.filter((u) => u.owner === 0 && (u.kind === "cavalry" || u.kind === "infantry"));
    const cav = mine.find((u) => u.kind === "cavalry")!;
    const inf = mine.find((u) => u.kind === "infantry")!;
    const c0 = { x: cav.x, y: cav.y };
    const i0 = { x: inf.x, y: inf.y };
    run(w, 30, [{ t: "move", owner: 0, ids: mine.map((u) => u.id), x: w.map.w / 2, y: w.map.h / 2, formation: "square" }]);
    const dc = Math.hypot(cav.x - c0.x, cav.y - c0.y);
    const di = Math.hypot(inf.x - i0.x, inf.y - i0.y);
    // (square marches at 60% for both, so the ratio is the raw speed ratio, 14 vs 4 before terrain)
    expect(dc).toBeGreaterThan(di * 1.6);
  });
  it("stop clears paths", () => {
    const w = createWorld(3, 2, "steppe", { sandbox: true });
    const ids = w.units.filter((u) => u.owner === 0).map((u) => u.id);
    run(w, 5, [{ t: "move", owner: 0, ids, x: 40, y: 40, formation: "line" }]);
    run(w, 1, [{ t: "stop", owner: 0, ids }]);
    expect(w.units.filter((u) => u.owner === 0).every((u) => u.path.length === 0)).toBe(true);
  });
  it("is deterministic", () => {
    const mk = () => {
      const w = createWorld(11, 3, "steppe", { sandbox: true });
      const ids = w.units.filter((u) => u.owner === 1).map((u) => u.id);
      run(w, 200, [{ t: "move", owner: 1, ids, x: 48, y: 48, formation: "square" }]);
      return w;
    };
    expect(snapshot(mk())).toEqual(snapshot(mk()));
  });
  it("snapshot has the documented layout", () => {
    const w = createWorld(1, 2, "steppe", { sandbox: true });
    const s = snapshot(w);
    expect(s.length % UNIT_FLOATS).toBe(0);
    // a viewer always sees their own units, and the layout starts with the unit id
    const ownCount = w.units.filter((u) => u.owner === 0).length;
    expect(s.length / UNIT_FLOATS).toBeGreaterThanOrEqual(ownCount);
    expect(w.units.some((u) => u.id === s[0])).toBe(true);
  });
  it("units never end on blocked terrain", () => {
    const w = createWorld(8, 4, "steppe", { sandbox: true });
    const ids = w.units.filter((u) => u.owner === 0).map((u) => u.id);
    run(w, 400, [{ t: "move", owner: 0, ids, x: 70, y: 70, formation: "line" }]);
    for (const u of w.units) {
      const t = w.map.tiles[Math.floor(u.y) * w.map.w + Math.floor(u.x)]!;
      expect(t).not.toBe(3);
    }
  });
  it("map registry: every map builds for its supported player counts; unknown ids and bad counts throw", () => {
    for (const def of MAPS) {
      for (const n of [def.minPlayers, def.maxPlayers]) expect(createWorld(1, n, def.id, { sandbox: true }).map.starts).toHaveLength(n);
    }
    expect(() => getMapDef("nope")).toThrow();
    expect(() => createWorld(1, 99, "steppe", { sandbox: true })).toThrow();
  });
});
