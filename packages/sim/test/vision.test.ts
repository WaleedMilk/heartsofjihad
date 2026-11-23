import { describe, expect, it } from "vitest";
import { VISION } from "../src/data/combat";
import { T } from "../src/data/terrain";
import { setTile } from "../src/systems/common";
import type { Command, World } from "../src/types";
import { BUILDING_FLOATS, snapshotFor, step, UNIT_FLOATS, worldFromMap } from "../src/world";
import { addBuilding, mapFrom, rows, spawnUnit, testWorld } from "./helpers";

const run = (w: World, n: number, cmds: Command[] = []): void => {
  step(w, cmds);
  for (let i = 1; i < n; i++) step(w);
};
const W = 40;
const fogAt = (w: World, team: number, x: number, y: number): number => w.fog[team]![y * W + x]!;
const seen = (w: World, team: number, id: number): boolean => w.seenUnits[team]!.has(id);
/** put rectangle of a terrain char into rows */
const paint = (r: string[], ch: string, x0: number, x1: number, y0: number, y1: number): string[] =>
  r.map((row, y) => (y >= y0 && y <= y1 ? row.slice(0, x0) + ch.repeat(x1 - x0 + 1) + row.slice(x1 + 1) : row));

describe("open-ground vision", () => {
  it("a unit sees enemies inside its vision radius and not beyond it", () => {
    const w = testWorld(rows(40, 20));
    spawnUnit(w, 0, "settler", 15.5, 10.5);
    const near = spawnUnit(w, 1, "settler", 20.5, 10.5);
    const far = spawnUnit(w, 1, "settler", 23.5, 10.5);
    run(w, 3);
    expect(VISION.unit.settler).toBe(6);
    expect(seen(w, 0, near.id)).toBe(true);
    expect(seen(w, 0, far.id)).toBe(false);
    expect(fogAt(w, 0, 20, 10)).toBe(1);
    expect(fogAt(w, 0, 23, 10)).toBe(0);
  });
  it("vision radii differ by unit kind", () => {
    const w = testWorld(rows(40, 20));
    spawnUnit(w, 0, "cavalry", 12.5, 10.5);
    const e = spawnUnit(w, 1, "settler", 20.5, 10.5); // 8 away: inside cavalry's 9, outside settler's 6
    run(w, 3);
    expect(seen(w, 0, e.id)).toBe(true);
    const w2 = testWorld(rows(40, 20));
    spawnUnit(w2, 0, "settler", 12.5, 10.5);
    const e2 = spawnUnit(w2, 1, "settler", 20.5, 10.5);
    run(w2, 3);
    expect(seen(w2, 0, e2.id)).toBe(false);
  });
  it("your own units are never listed as 'seen enemies', and vision is per team", () => {
    const w = testWorld(rows(40, 20));
    const a = spawnUnit(w, 0, "settler", 15.5, 10.5);
    const b = spawnUnit(w, 1, "settler", 18.5, 10.5);
    run(w, 3);
    expect(seen(w, 0, a.id)).toBe(false);
    expect(seen(w, 0, b.id)).toBe(true);
    expect(seen(w, 1, a.id)).toBe(true);
    expect(seen(w, 1, b.id)).toBe(false);
  });
  it("vision follows units as they move and clears when they leave", () => {
    const w = testWorld(rows(40, 20));
    const spy = spawnUnit(w, 0, "settler", 15.5, 10.5);
    const e = spawnUnit(w, 1, "settler", 20.5, 10.5);
    run(w, 3);
    expect(seen(w, 0, e.id)).toBe(true);
    spy.x = 8.5;
    run(w, 3);
    expect(seen(w, 0, e.id)).toBe(false);
  });
  it("a dead unit stops providing vision", () => {
    const w = testWorld(rows(40, 20));
    const spy = spawnUnit(w, 0, "settler", 15.5, 10.5);
    const e = spawnUnit(w, 1, "settler", 20.5, 10.5);
    run(w, 3);
    spy.dead = true;
    run(w, 3);
    expect(seen(w, 0, e.id)).toBe(false);
  });
  it("buildings see too, once finished", () => {
    const w = testWorld(rows(40, 20));
    const tower = addBuilding(w, 0, "archerTower", 15, 10, false);
    const e = spawnUnit(w, 1, "settler", 21.5, 10.5);
    run(w, 3);
    expect(seen(w, 0, e.id)).toBe(false);
    tower.built = true;
    run(w, 3);
    expect(seen(w, 0, e.id)).toBe(true);
  });
});

describe("forests hide units", () => {
  const forestWorld = (): World => testWorld(paint(rows(40, 20), "t", 20, 22, 8, 12));
  it("an enemy standing in forest isn't seen from a distance, though the tile is lit", () => {
    const w = forestWorld();
    spawnUnit(w, 0, "settler", 16.5, 10.5);
    const e = spawnUnit(w, 1, "settler", 20.5, 10.5);
    run(w, 3);
    expect(fogAt(w, 0, 20, 10)).toBe(1);
    expect(seen(w, 0, e.id)).toBe(false);
  });
  it("it is revealed when a friendly unit gets within forestRevealDist", () => {
    for (const [dist, expected] of [[VISION.forestRevealDist - 0.2, true], [VISION.forestRevealDist + 0.4, false]] as const) {
      const w = forestWorld();
      spawnUnit(w, 0, "settler", 20.5 - dist, 10.5);
      const e = spawnUnit(w, 1, "settler", 20.5, 10.5);
      run(w, 3);
      expect(seen(w, 0, e.id), `distance ${dist}`).toBe(expected);
    }
  });
  it("leaving the forest makes the unit visible again", () => {
    const w = forestWorld();
    spawnUnit(w, 0, "settler", 16.5, 10.5);
    const e = spawnUnit(w, 1, "settler", 20.5, 10.5);
    run(w, 3);
    expect(seen(w, 0, e.id)).toBe(false);
    e.x = 18.5; // out onto grass, 2 tiles from the observer
    run(w, 3);
    expect(seen(w, 0, e.id)).toBe(true);
  });
  it("a viewer standing in a lone forest tile sees only forestViewer tiles around itself", () => {
    const w = testWorld(paint(rows(40, 20), "t", 15, 15, 10, 10));
    spawnUnit(w, 0, "settler", 15.5, 10.5);
    run(w, 3);
    expect(VISION.forestViewer).toBe(2);
    expect(fogAt(w, 0, 17, 10)).toBe(1);
    expect(fogAt(w, 0, 18, 10)).toBe(0);
    const open = testWorld(rows(40, 20));
    spawnUnit(open, 0, "settler", 15.5, 10.5);
    run(open, 3);
    expect(fogAt(open, 0, 18, 10)).toBe(1);
  });
  it("inside dense forest each tree tile blocks the next, so a unit sees only its neighbours", () => {
    // (documents current behaviour: the 2-tile forest radius is further cut by forest line of sight)
    const w = testWorld(paint(rows(40, 20), "t", 10, 30, 6, 14));
    spawnUnit(w, 0, "settler", 15.5, 10.5);
    run(w, 3);
    expect(fogAt(w, 0, 16, 10)).toBe(1);
    expect(fogAt(w, 0, 17, 10)).toBe(0);
  });
});

describe("line of sight", () => {
  const observer = (w: World): void => { spawnUnit(w, 0, "settler", 10.5, 10.5); };
  it("a belt of forest blocks what's behind it, but its near edge is visible", () => {
    const w = testWorld(paint(rows(40, 20), "t", 12, 13, 0, 19));
    observer(w);
    const behind = spawnUnit(w, 1, "settler", 15.5, 10.5);
    run(w, 3);
    expect(fogAt(w, 0, 12, 10)).toBe(1);
    expect(fogAt(w, 0, 13, 10)).toBe(0);
    expect(fogAt(w, 0, 15, 10)).toBe(0);
    expect(seen(w, 0, behind.id)).toBe(false);
    const clear = testWorld(rows(40, 20));
    observer(clear);
    const open = spawnUnit(clear, 1, "settler", 15.5, 10.5);
    run(clear, 3);
    expect(seen(clear, 0, open.id)).toBe(true);
  });
  it("mountains block sight", () => {
    const w = testWorld(paint(rows(40, 20), "m", 12, 12, 0, 19));
    observer(w);
    const behind = spawnUnit(w, 1, "settler", 14.5, 10.5);
    run(w, 3);
    expect(fogAt(w, 0, 12, 10)).toBe(1);
    expect(seen(w, 0, behind.id)).toBe(false);
  });
  it("a palisade blocks the line it stands on and clears when destroyed", () => {
    const w = testWorld(rows(40, 20));
    observer(w);
    const wall = addBuilding(w, 1, "palisade", 12, 10, true);
    const behind = spawnUnit(w, 1, "settler", 14.5, 10.5);
    run(w, 3);
    expect(w.sightBlock[10 * W + 12]).toBe(1);
    expect(seen(w, 0, behind.id)).toBe(false);
    wall.dead = true;
    w.sightBlock[10 * W + 12] = 0;
    run(w, 3);
    expect(seen(w, 0, behind.id)).toBe(true);
  });
  it("fog follows terrain changes: cutting down a forest belt opens the view", () => {
    const w = testWorld(paint(rows(40, 20), "t", 12, 12, 0, 19));
    observer(w);
    const behind = spawnUnit(w, 1, "settler", 14.5, 10.5);
    run(w, 3);
    expect(seen(w, 0, behind.id)).toBe(false);
    for (let y = 8; y <= 12; y++) setTile(w, 12, y, T.STUMP);
    run(w, 3);
    expect(seen(w, 0, behind.id)).toBe(true);
  });
  it("burning forest no longer blocks sight once ash", () => {
    const w = testWorld(paint(rows(40, 20), "t", 12, 12, 0, 19));
    observer(w);
    const behind = spawnUnit(w, 1, "settler", 14.5, 10.5);
    for (let y = 8; y <= 12; y++) setTile(w, 12, y, T.ASH);
    run(w, 3);
    expect(seen(w, 0, behind.id)).toBe(true);
  });
  it("a plateau viewer sees over forest (but not over mountains) and sees farther", () => {
    const base = paint(rows(40, 20), "t", 12, 13, 0, 19);
    const hillRows = paint(base, "h", 10, 10, 10, 10);
    const w = testWorld(hillRows);
    spawnUnit(w, 0, "settler", 10.5, 10.5);
    const behindForest = spawnUnit(w, 1, "settler", 15.5, 10.5);
    const farOut = spawnUnit(w, 1, "settler", 19.5, 10.5); // 9 away, beyond the flat radius of 6: only a plateau viewer reaches it
    run(w, 3);
    expect(seen(w, 0, behindForest.id)).toBe(true);
    expect(VISION.unit.settler + VISION.hillBonus).toBeGreaterThanOrEqual(9);
    expect(VISION.hillBonus).toBeGreaterThan(0);
    expect(seen(w, 0, farOut.id)).toBe(true);
    const flat = testWorld(base);
    spawnUnit(flat, 0, "settler", 10.5, 10.5);
    const f1 = spawnUnit(flat, 1, "settler", 15.5, 10.5);
    run(flat, 3);
    expect(seen(flat, 0, f1.id)).toBe(false);
    // mountains still block, even from the plateau
    const mtn = testWorld(paint(paint(rows(40, 20), "m", 12, 12, 0, 19), "h", 10, 10, 10, 10));
    spawnUnit(mtn, 0, "settler", 10.5, 10.5);
    const m1 = spawnUnit(mtn, 1, "settler", 14.5, 10.5);
    run(mtn, 3);
    expect(seen(mtn, 0, m1.id)).toBe(false);
  });
});

describe("shared team vision", () => {
  it("allies share what they see", () => {
    const w = worldFromMap(mapFrom(rows(40, 20)), 1, 3, { teams: [0, 0, 1] });
    addBuilding(w, 0, "citadel", 0, 0, true);
    addBuilding(w, 1, "citadel", 0, 17, true);
    addBuilding(w, 2, "citadel", 37, 17, true);
    spawnUnit(w, 1, "settler", 20.5, 10.5); // ally scouting
    const enemy = spawnUnit(w, 2, "settler", 24.5, 10.5);
    run(w, 3);
    expect(w.fog[0]).toBe(w.fog[w.ps[1]!.team]); // same team index, same mask
    expect(seen(w, 0, enemy.id)).toBe(true);
    const snap = snapshotFor(w, 0);
    const ids: number[] = [];
    for (let i = 0; i < snap.units.length; i += UNIT_FLOATS) ids.push(snap.units[i]!);
    expect(ids).toContain(enemy.id);
  });
});

describe("snapshotFor", () => {
  const ids = (a: Float32Array, stride: number): number[] => {
    const out: number[] = [];
    for (let i = 0; i < a.length; i += stride) out.push(a[i]!);
    return out;
  };
  const setup = () => {
    const w = testWorld(rows(40, 20));
    const mine = spawnUnit(w, 0, "settler", 15.5, 10.5);
    const farMine = spawnUnit(w, 0, "settler", 5.5, 15.5);
    const visible = spawnUnit(w, 1, "settler", 19.5, 10.5);
    const hidden = spawnUnit(w, 1, "settler", 30.5, 5.5);
    const nearB = addBuilding(w, 1, "barracks", 18, 12, true);
    const farB = addBuilding(w, 1, "barracks", 30, 8, true);
    run(w, 3);
    return { w, mine, farMine, visible, hidden, nearB, farB };
  };
  it("includes own units and visible enemies, excludes the rest", () => {
    const { w, mine, farMine, visible, hidden } = setup();
    const snap = snapshotFor(w, 0);
    const got = ids(snap.units, UNIT_FLOATS);
    expect(got).toContain(mine.id);
    expect(got).toContain(farMine.id); // own units are always listed, even outside vision
    expect(got).toContain(visible.id);
    expect(got).not.toContain(hidden.id);
    expect(snap.viewer).toBe(0);
  });
  it("includes own and visible enemy buildings only", () => {
    const { w, nearB, farB } = setup();
    const own = w.buildings.find((b) => b.owner === 0 && b.kind === "citadel")!;
    const got = ids(snapshotFor(w, 0).buildings, BUILDING_FLOATS);
    expect(got).toContain(own.id);
    expect(got).toContain(nearB.id);
    expect(got).not.toContain(farB.id);
    // and the other player sees the mirror image
    const other = ids(snapshotFor(w, 1).buildings, BUILDING_FLOATS);
    expect(other).toContain(farB.id);
    expect(other).toContain(nearB.id);
  });
  it("snapshot unit rows carry the right data", () => {
    const { w, mine } = setup();
    const snap = snapshotFor(w, 0);
    const i = ids(snap.units, UNIT_FLOATS).indexOf(mine.id) * UNIT_FLOATS;
    expect(snap.units[i + 1]).toBe(0);
    expect(snap.units[i + 3]).toBeCloseTo(15.5, 5);
    expect(snap.units[i + 4]).toBeCloseTo(10.5, 5);
    expect(snap.units[i + 5]).toBeCloseTo(mine.hp, 4);
  });
  it("the vis bitmask matches the viewer team's fog exactly", () => {
    const { w } = setup();
    const snap = snapshotFor(w, 0);
    const fog = w.fog[0]!;
    expect(snap.vis.length).toBe(Math.ceil(fog.length / 8));
    let lit = 0;
    for (let i = 0; i < fog.length; i++) {
      const bit = (snap.vis[i >> 3]! >> (i & 7)) & 1;
      expect(bit).toBe(fog[i]);
      lit += bit;
    }
    expect(lit).toBeGreaterThan(50);
  });
  it("reports resources for every player and no winner mid-game", () => {
    const { w } = setup();
    const snap = snapshotFor(w, 0);
    expect(snap.res).toHaveLength(4);
    expect(snap.res[0]).toBeCloseTo(w.ps[0]!.gold, 3);
    expect(snap.res[3]).toBeCloseTo(w.ps[1]!.wood, 3);
    expect(snap.winner).toBe(-2);
  });
  it("tile changes are listed once, then cleared", () => {
    const { w } = setup();
    snapshotFor(w, 0); // drain
    setTile(w, 20, 10, T.ASH);
    setTile(w, 21, 10, T.STUMP);
    const a = snapshotFor(w, 0);
    expect(Array.from(a.tiles)).toEqual([10 * W + 20, T.ASH, 10 * W + 21, T.STUMP]);
    expect(snapshotFor(w, 0).tiles).toHaveLength(0);
  });
  it("road changes and events are drained too", () => {
    const { w } = setup();
    snapshotFor(w, 0);
    w.map.road[5 * W + 5] = 1;
    w.roadDirty.add(5 * W + 5);
    spawnUnit(w, 0, "settler", 10, 10).hp = 0.001;
    const s = w.units[w.units.length - 1]!;
    s.hp = 0;
    s.dead = true;
    const a = snapshotFor(w, 0);
    expect(Array.from(a.roads)).toEqual([5 * W + 5]);
    expect(snapshotFor(w, 0).roads).toHaveLength(0);
    expect(snapshotFor(w, 0).events).toHaveLength(0);
  });
  it("unit flags report burning, stunned and attacking states", () => {
    const { w, mine } = setup();
    mine.burn = 2;
    mine.stun = 1;
    mine.atkT = 0.3;
    const snap = snapshotFor(w, 0);
    const i = ids(snap.units, UNIT_FLOATS).indexOf(mine.id) * UNIT_FLOATS;
    const f = snap.units[i + 7]!;
    expect(f & 4).toBe(4);
    expect(f & 8).toBe(8);
    expect(f & 2).toBe(2);
  });
});
