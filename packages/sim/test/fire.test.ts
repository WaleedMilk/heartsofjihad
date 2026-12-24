import { describe, expect, it } from "vitest";
import { BUILDINGS } from "../src/data/buildings";
import { FIRE } from "../src/data/combat";
import { T } from "../src/data/terrain";
import { UNITS } from "../src/data/units";
import { BRIDGE, SIM_HZ, TREES } from "../src/data/world";
import { tileMult } from "../src/pathfinding";
import { damageBuilding, setTile } from "../src/systems/common";
import { activate, torchBridge, torchForest, torchPalisade } from "../src/systems/fire";
import type { Command, World } from "../src/types";
import { step, worldFromMap } from "../src/world";
import { addBuilding, mapFrom, rows, spawnUnit, testWorld } from "./helpers";

const run = (w: World, n: number, cmds: Command[] = []): void => {
  step(w, cmds);
  for (let i = 1; i < n; i++) step(w);
};
const sec = (s: number): number => Math.round(s * SIM_HZ);
const tile = (w: World, x: number, y: number): number => w.map.tiles[y * w.map.w + x]!;

/** rows(40,20) with a rectangle of forest */
const withForest = (x0: number, x1: number, y0: number, y1: number, base: string[] = rows(40, 20)): string[] =>
  base.map((r, y) => (y >= y0 && y <= y1 ? r.slice(0, x0) + "t".repeat(x1 - x0 + 1) + r.slice(x1 + 1) : r));
const countTiles = (w: World, code: number, x0 = 0, x1 = w.map.w - 1): number => {
  let n = 0;
  for (let y = 0; y < w.map.h; y++) for (let x = x0; x <= x1; x++) if (tile(w, x, y) === code) n++;
  return n;
};
const nonForest = (w: World, x0: number, x1: number): number => {
  let n = 0;
  for (let y = 0; y < w.map.h; y++) for (let x = x0; x <= x1; x++) if (tile(w, x, y) !== T.FOREST && tile(w, x, y) !== T.STEPPE) n++;
  return n;
};

describe("the Fire match option", () => {
  it("is on by default; off, torch orders are refused and nothing is ever lit", async () => {
    const { createWorld } = await import("../src/world");
    expect(createWorld(1, 2, "steppe").fire).toBe(true);
    expect(createWorld(1, 2, "steppe", { fire: false }).fire).toBe(false);
    const w = testWorld(withForest(14, 14, 10, 10));
    w.fire = false;
    const inf = spawnUnit(w, 0, "infantry", 13.5, 10.5);
    run(w, 1, [{ t: "torch", owner: 0, ids: [inf.id], tx: 14, ty: 10 }]);
    expect(inf.order.t).not.toBe("torch");
    run(w, sec(FIRE.torchSec) + 20);
    expect(tile(w, 14, 10)).toBe(T.FOREST);
    expect(w.ps[0]!.stats.treesBurned).toBe(0);
  });
});

describe("forest fire life cycle", () => {
  it("an infantry torch order: forest -> smoulder -> burning -> ash -> forest again", () => {
    const w = testWorld(withForest(14, 14, 10, 10));
    const inf = spawnUnit(w, 0, "infantry", 13.5, 10.5);
    run(w, 1, [{ t: "torch", owner: 0, ids: [inf.id], tx: 14, ty: 10 }]);
    expect(inf.order.t).toBe("torch");
    expect(tile(w, 14, 10)).toBe(T.FOREST); // takes torchSec to light
    run(w, sec(FIRE.torchSec) - 5);
    expect(tile(w, 14, 10)).toBe(T.FOREST);
    run(w, 15);
    expect(tile(w, 14, 10)).toBe(T.SMOLDER);
    expect(w.ps[0]!.stats.treesBurned).toBe(1);
    expect(w.events.some((e) => e.k === "ignite")).toBe(true);
    expect(["move", "idle"]).toContain(inf.order.t); // the torch-bearer backs away from the flames
    // smoke warning, then flames
    run(w, sec(FIRE.smolderSec) - 20);
    expect(tile(w, 14, 10)).toBe(T.SMOLDER);
    run(w, 40);
    expect(tile(w, 14, 10)).toBe(T.BURNING);
    // burns for burnSec..burnSec+jitter, then ash
    run(w, sec(FIRE.burnSec) - 10);
    expect(tile(w, 14, 10)).toBe(T.BURNING);
    run(w, sec(FIRE.burnJitterSec) + 20);
    expect(tile(w, 14, 10)).toBe(T.ASH);
    // ash lasts burntRegrowSec, then the forest grows back (ash began 31-39 s in, we're ~43 s in)
    run(w, sec(TREES.burntRegrowSec) - 150);
    expect(tile(w, 14, 10)).toBe(T.ASH);
    run(w, 150);
    expect(tile(w, 14, 10)).toBe(T.FOREST);
    expect(w.woodLeft[10 * w.map.w + 14]).toBeGreaterThan(0);
  });
  it("walks up to the tree before lighting it", () => {
    const w = testWorld(withForest(20, 20, 10, 10));
    const inf = spawnUnit(w, 0, "infantry", 12, 10.5);
    run(w, 1, [{ t: "torch", owner: 0, ids: [inf.id], tx: 20, ty: 10 }]);
    run(w, 30);
    expect(tile(w, 20, 10)).toBe(T.FOREST); // still walking
    let closest = Infinity;
    let litAt = -1;
    for (let t = 0; t < 300; t++) {
      step(w);
      closest = Math.min(closest, Math.hypot(inf.x - 20.5, inf.y - 10.5));
      if (litAt < 0 && tile(w, 20, 10) !== T.FOREST) litAt = Math.hypot(inf.x - 20.5, inf.y - 10.5);
    }
    expect(tile(w, 20, 10)).not.toBe(T.FOREST);
    expect(closest).toBeLessThan(1.4); // had to get next to the tree
    expect(litAt).toBeLessThan(1.7); // and was there when it caught (reach 1.3 plus the step back out measured one tick later)
  });
  it("after lighting a tree the torch-bearer steps back out of the flames", () => {
    const w = testWorld(withForest(20, 20, 10, 10));
    const inf = spawnUnit(w, 0, "infantry", 19.5, 10.5);
    run(w, 1, [{ t: "torch", owner: 0, ids: [inf.id], tx: 20, ty: 10 }]);
    run(w, 200);
    expect(inf.order.t).toBe("idle");
    expect(Math.hypot(inf.x - 20.5, inf.y - 10.5)).toBeGreaterThan(3);
    expect(inf.hp).toBe(UNITS.infantry.hp);
  });
  it("only infantry can torch, and only flammable things", () => {
    const w = testWorld(withForest(14, 14, 10, 10));
    const s = spawnUnit(w, 0, "settler", 13.5, 10.5);
    const a = spawnUnit(w, 0, "archer", 13.5, 11.5);
    const c = spawnUnit(w, 0, "cavalry", 13.5, 9.5);
    run(w, 1, [{ t: "torch", owner: 0, ids: [s.id, a.id, c.id], tx: 14, ty: 10 }]);
    expect(s.order.t).toBe("idle");
    expect(a.order.t).toBe("idle");
    expect(c.order.t).toBe("idle");
    const inf = spawnUnit(w, 0, "infantry", 5.5, 5.5);
    run(w, 1, [{ t: "torch", owner: 0, ids: [inf.id], tx: 5, ty: 6 }]); // bare steppe
    expect(inf.order.t).toBe("idle");
  });
  it("torchForest ignores non-forest tiles", () => {
    const w = testWorld(rows(40, 20));
    torchForest(w, 10, 10);
    expect(tile(w, 10, 10)).toBe(T.STEPPE);
    expect(w.active.size).toBe(0);
  });
  it("the wind changes direction every windChangeSec and is always a unit vector", () => {
    const w = testWorld(rows(40, 20));
    expect(Math.hypot(w.wind.x, w.wind.y)).toBeCloseTo(1, 5);
    const first = w.windT;
    run(w, 10);
    expect(w.windT).toBeLessThan(first);
    run(w, sec(FIRE.windChangeSec));
    expect(w.windT).toBeGreaterThan(0);
    expect(w.windT).toBeLessThanOrEqual(FIRE.windChangeSec);
    expect(Math.hypot(w.wind.x, w.wind.y)).toBeCloseTo(1, 5);
  });
});

describe("fire spread", () => {
  const ignite = (w: World, x: number, y: number): void => {
    torchForest(w, x, y);
  };
  it("spreads through a contiguous forest", () => {
    const w = testWorld(withForest(8, 25, 6, 14));
    ignite(w, 16, 10);
    run(w, sec(60));
    expect(nonForest(w, 8, 25)).toBeGreaterThan(20);
    expect(w.ps[0]!.stats.treesBurned).toBe(0); // stat only counts infantry torching
  });
  it("never crosses a gap of grass, even a single tile wide", () => {
    for (const gap of [1, 2, 3]) {
      const a0 = 4, a1 = 13;
      const b0 = a1 + gap + 1, b1 = b0 + 9;
      const w = testWorld(withForest(b0, b1, 6, 14, withForest(a0, a1, 6, 14)));
      ignite(w, 8, 10);
      let maxA = 0;
      for (let t = 0; t < sec(150); t++) {
        step(w);
        if (t % 50 === 0) maxA = Math.max(maxA, nonForest(w, a0, a1));
      }
      expect(maxA).toBeGreaterThan(15);
      expect(nonForest(w, b0, b1), `gap ${gap}`).toBe(0);
    }
  });
  it("never crosses water or ash", () => {
    const r = withForest(4, 13, 6, 14).map((row, y) => (y >= 6 && y <= 14 ? row.slice(0, 14) + "w" + row.slice(15) : row));
    const w = testWorld(withForest(16, 25, 6, 14, r));
    ignite(w, 8, 10);
    run(w, sec(150));
    expect(nonForest(w, 16, 25)).toBe(0);
  });
  it("spreads diagonally between touching corners", () => {
    const r = rows(40, 20).map((row, y) => (y === 10 ? row.slice(0, 10) + "t" + row.slice(11) : y === 11 ? row.slice(0, 11) + "t" + row.slice(12) : row));
    let spread = 0;
    for (let seed = 1; seed <= 6; seed++) {
      const w = worldFromMap(mapFrom(r), seed, 2);
      torchForest(w, 10, 10);
      run(w, sec(60));
      if (tile(w, 11, 11) !== T.FOREST) spread++;
    }
    expect(spread).toBeGreaterThanOrEqual(5);
  });
  it("one fire never ignites more than FIRE.maxTilesPerFire tiles (hard cap, 60 seeds)", () => {
    let atCap = 0;
    for (let seed = 1; seed <= 60; seed++) {
      const w = worldFromMap(mapFrom(rows(40, 20, "t")), seed, 2);
      ignite(w, 20, 10);
      run(w, sec(120));
      const burnt = countTiles(w, T.ASH) + countTiles(w, T.BURNING) + countTiles(w, T.SMOLDER);
      expect(burnt, `seed ${seed}`).toBeLessThanOrEqual(FIRE.maxTilesPerFire);
      if (burnt === FIRE.maxTilesPerFire) atCap++;
    }
    expect(atCap).toBeGreaterThanOrEqual(54); // the cap, not luck, is what stops a fire in open forest
  });
  it("separate fires have separate caps", () => {
    const w = worldFromMap(mapFrom(rows(40, 20, "t")), 3, 2);
    ignite(w, 5, 5);
    ignite(w, 34, 14);
    run(w, sec(100));
    const burnt = countTiles(w, T.ASH) + countTiles(w, T.BURNING);
    expect(burnt).toBeGreaterThan(FIRE.maxTilesPerFire);
    expect(burnt).toBeLessThanOrEqual(FIRE.maxTilesPerFire * 2);
  });
  it("fire travels faster downwind than upwind", () => {
    let right = 0;
    let left = 0;
    for (let seed = 1; seed <= 8; seed++) {
      const r = rows(40, 20).map((row, y) => (y === 10 ? row.slice(0, 5) + "t".repeat(30) + row.slice(35) : row));
      const w = worldFromMap(mapFrom(r), seed, 2);
      w.wind = { x: 1, y: 0 };
      torchForest(w, 20, 10);
      run(w, sec(20));
      for (let x = 21; x < 35; x++) if (tile(w, x, 10) !== T.FOREST) right++;
      for (let x = 19; x >= 5; x--) if (tile(w, x, 10) !== T.FOREST) left++;
    }
    expect(right).toBeGreaterThan(left * 1.2);
  });
});

describe("burning units", () => {
  const burningWorld = (): World => {
    const w = testWorld(withForest(14, 18, 8, 12));
    for (let x = 14; x <= 18; x++) {
      setTile(w, x, 10, T.BURNING);
      activate(w, 10 * w.map.w + x, 1000);
    }
    return w;
  };
  it("units standing in flames take damage and catch fire", () => {
    const w = burningWorld();
    const u = spawnUnit(w, 0, "infantry", 16.5, 10.5);
    u.order = { t: "idle" };
    run(w, 10);
    const lost = UNITS.infantry.hp - u.hp;
    expect(lost).toBeGreaterThan((FIRE.tileDps + FIRE.onFireDps) * 0.9);
    expect(lost).toBeLessThan((FIRE.tileDps + FIRE.onFireDps) * 1.2);
    expect(u.burn).toBeGreaterThan(0);
  });
  it("a unit that leaves the flames keeps burning for a few seconds, then stops", () => {
    const w = burningWorld();
    const u = spawnUnit(w, 0, "infantry", 16.5, 10.5);
    run(w, 10);
    const hp1 = u.hp;
    u.x = 16.5;
    u.y = 4.5; // step out onto bare ground
    u.path = [];
    run(w, 20);
    expect(u.burn).toBeGreaterThan(0);
    expect(u.hp).toBeLessThan(hp1);
    run(w, sec(FIRE.onFireSec) + 5);
    expect(u.burn).toBeLessThanOrEqual(0);
    const settled = u.hp;
    run(w, 30);
    expect(u.hp).toBe(settled);
    const extra = hp1 - settled;
    expect(extra).toBeGreaterThan(FIRE.onFireDps * FIRE.onFireSec * 0.8);
    expect(extra).toBeLessThan(FIRE.onFireDps * FIRE.onFireSec * 1.05);
  });
  it("smouldering tiles are safe, and fire can kill", () => {
    const w = testWorld(withForest(14, 18, 8, 12));
    setTile(w, 16, 10, T.SMOLDER);
    const u = spawnUnit(w, 0, "infantry", 16.5, 10.5);
    run(w, 10);
    expect(u.hp).toBe(UNITS.infantry.hp);
    const s = spawnUnit(w, 0, "settler", 17.5, 10.5);
    s.hp = 3;
    setTile(w, 17, 10, T.BURNING);
    activate(w, 10 * w.map.w + 17, 1000);
    run(w, 10);
    expect(w.units.includes(s)).toBe(false);
  });
});

describe("palisades", () => {
  it("do not burn without fire", () => {
    const w = testWorld(rows(40, 20));
    const p = addBuilding(w, 0, "palisade", 20, 10, true);
    run(w, 300);
    expect(p.hp).toBe(BUILDINGS.palisade.hp);
    expect(p.burning).toBe(0);
  });
  it("torchPalisade burns it down at buildingBurnDps", () => {
    const w = testWorld(rows(40, 20));
    const p = addBuilding(w, 0, "palisade", 20, 10, true);
    torchPalisade(w, p);
    expect(p.burning).toBeGreaterThan(0);
    run(w, sec(BUILDINGS.palisade.hp / FIRE.buildingBurnDps) + 15);
    expect(p.dead).toBe(true);
    expect(w.map.blocked[10 * w.map.w + 20]).toBe(0);
    expect(w.sightBlock[10 * w.map.w + 20]).toBe(0);
  });
  it("catch from burning forest next to them", () => {
    let burned = 0;
    for (let seed = 1; seed <= 5; seed++) {
      const w = worldFromMap(mapFrom(rows(40, 20)), seed, 2);
      const p = addBuilding(w, 0, "palisade", 20, 10, true);
      for (const [x, y] of [[19, 9], [19, 10], [19, 11]] as const) {
        setTile(w, x, y, T.BURNING);
        activate(w, y * w.map.w + x, 25);
      }
      run(w, sec(30));
      if (p.burning > 0 || p.dead) burned++;
    }
    expect(burned).toBeGreaterThanOrEqual(4);
  });
  it("fire runs along a palisade wall", () => {
    let dead = 0;
    for (let seed = 1; seed <= 5; seed++) {
      const w = worldFromMap(mapFrom(rows(40, 20)), seed, 2);
      const wall = [0, 1, 2, 3, 4, 5].map((i) => addBuilding(w, 0, "palisade", 15 + i, 10, true));
      torchPalisade(w, wall[0]!);
      run(w, sec(60));
      dead += wall.filter((b) => b.dead).length;
    }
    expect(dead / 5).toBeGreaterThanOrEqual(2.5);
  });
});

describe("bridges", () => {
  const river = (): string[] => rows(40, 20).map((r) => r.slice(0, 18) + "wwww" + r.slice(22));
  const bridgeWorld = (tiles: number[] = [18, 19, 20, 21]): { w: World; bridges: ReturnType<typeof addBuilding>[] } => {
    const w = testWorld(river());
    const bridges = tiles.map((x) => addBuilding(w, 0, "bridge", x, 10, true));
    return { w, bridges };
  };

  it("a finished bridge turns water into a walkable tile; without it the river blocks", () => {
    const cross = (bridged: boolean): number => {
      const w = testWorld(river());
      if (bridged) for (const x of [18, 19, 20, 21]) addBuilding(w, 0, "bridge", x, 10, true);
      const u = spawnUnit(w, 0, "infantry", 14.5, 10.5);
      run(w, 1, [{ t: "move", owner: 0, ids: [u.id], x: 26.5, y: 10.5, formation: "line" }]);
      run(w, 400);
      return u.x;
    };
    expect(cross(true)).toBeGreaterThan(25);
    expect(cross(false)).toBeLessThan(18);
    const { w } = bridgeWorld();
    expect(tile(w, 19, 10)).toBe(T.BRIDGE);
    expect(w.map.blocked[10 * w.map.w + 19]).toBe(0);
  });
  it("settlers build a bridge across water for wood", () => {
    const w = testWorld(river());
    const s = spawnUnit(w, 0, "settler", 16, 10.5);
    run(w, 1, [{ t: "build", owner: 0, ids: [s.id], kind: "bridge", x: 18, y: 10 }]);
    expect(w.ps[0]!.wood).toBe(200 - BUILDINGS.bridge.costWood);
    expect(tile(w, 18, 10)).toBe(T.WATER); // not walkable until finished
    run(w, 250);
    expect(tile(w, 18, 10)).toBe(T.BRIDGE);
    // the next span can be built from the first
    run(w, 1, [{ t: "build", owner: 0, ids: [s.id], kind: "bridge", x: 19, y: 10 }]);
    expect(w.buildings.filter((b) => b.kind === "bridge")).toHaveLength(2);
  });
  it("infantry can set a bridge on fire with a torch order", () => {
    const { w } = bridgeWorld();
    const inf = spawnUnit(w, 1, "infantry", 17.5, 10.5);
    run(w, 1, [{ t: "torch", owner: 1, ids: [inf.id], tx: 18, ty: 10 }]);
    run(w, sec(FIRE.torchSec) + 10);
    expect(tile(w, 18, 10)).toBe(T.BURNING_BRIDGE);
    expect(w.ps[1]!.stats.bridgesBurned).toBe(1);
  });
  it("a burning bridge hurts units on it for ~5 s, then collapses into water", () => {
    const { w } = bridgeWorld([19]);
    const u = spawnUnit(w, 1, "infantry", 19.5, 10.5);
    u.hp = 1000;
    u.order = { t: "idle" };
    torchBridge(w, 19, 10, 0);
    expect(tile(w, 19, 10)).toBe(T.BURNING_BRIDGE);
    let ticks = 0;
    let hpBefore = u.hp;
    while (tile(w, 19, 10) === T.BURNING_BRIDGE && ticks < 200) {
      hpBefore = u.hp;
      step(w);
      ticks++;
    }
    expect(ticks).toBeGreaterThanOrEqual(sec(BRIDGE.burnSec) - 2);
    expect(ticks).toBeLessThanOrEqual(sec(BRIDGE.burnSec) + 3);
    expect(tile(w, 19, 10)).toBe(T.WATER);
    // fire damage accumulated while it burned
    expect(1000 - hpBefore).toBeGreaterThan(FIRE.tileDps * (BRIDGE.burnSec - 1));
    expect(w.events.some((e) => e.k === "bridge")).toBe(true);
  });
  it("on collapse, units still on the bridge are swept ashore: heavy damage, stunned, no longer in the water", () => {
    const { w } = bridgeWorld([19]);
    const u = spawnUnit(w, 1, "infantry", 19.5, 10.5);
    u.hp = 1000;
    u.order = { t: "idle" };
    torchBridge(w, 19, 10, 0);
    let hpBefore = u.hp;
    let guard = 0;
    while (tile(w, 19, 10) === T.BURNING_BRIDGE && guard++ < 200) {
      hpBefore = u.hp;
      step(w);
    }
    const sweepLoss = hpBefore - u.hp;
    const expected = UNITS.infantry.hp * BRIDGE.sweepHpLossFraction;
    expect(sweepLoss).toBeGreaterThanOrEqual(expected - 0.5);
    expect(sweepLoss).toBeLessThan(expected + FIRE.tileDps + FIRE.onFireDps); // plus at most one tick of burning
    expect(u.stun).toBeGreaterThan(BRIDGE.sweepStunSec - 0.3);
    expect(u.stun).toBeLessThanOrEqual(BRIDGE.sweepStunSec);
    expect(tileMult(w.map, "infantry", Math.floor(u.x), Math.floor(u.y))).toBeGreaterThan(0);
    expect([T.WATER, T.FORD].includes(tile(w, Math.floor(u.x), Math.floor(u.y)) as 3 | 4)).toBe(false);
    expect(u.order.t).toBe("idle");
    expect(w.events.some((e) => e.k === "sweep")).toBe(true);
    // stunned units can't move until it wears off (walk back along the same bank: the bridge is gone)
    const x0 = u.x;
    const y0 = u.y;
    run(w, 1, [{ t: "move", owner: 1, ids: [u.id], x: 8.5, y: y0, formation: "line" }]);
    expect(Math.hypot(u.x - x0, u.y - y0)).toBeLessThan(0.01);
    run(w, sec(BRIDGE.sweepStunSec) + 20);
    expect(Math.hypot(u.x - x0, u.y - y0)).toBeGreaterThan(0.3);
  });
  it("a weak unit on a burning bridge simply drowns", () => {
    const { w } = bridgeWorld([19]);
    const u = spawnUnit(w, 1, "settler", 19.5, 10.5);
    u.order = { t: "idle" };
    torchBridge(w, 19, 10, 0);
    run(w, sec(BRIDGE.burnSec) + 10);
    expect(w.units.includes(u)).toBe(false);
  });
  it("a unit that runs off in time is not swept", () => {
    const { w } = bridgeWorld(); // four spans; only the middle-left one is lit, the unit sprints east to land
    const u = spawnUnit(w, 1, "infantry", 19.5, 10.5);
    u.hp = 1000;
    torchBridge(w, 19, 10, 0);
    run(w, 1, [{ t: "move", owner: 1, ids: [u.id], x: 25.5, y: 10.5, formation: "line" }]);
    run(w, sec(BRIDGE.burnSec) + 20);
    expect(tile(w, 19, 10)).toBe(T.WATER);
    expect(u.stun).toBe(0);
    expect(u.x).toBeGreaterThan(22);
    // only fire damage, nowhere near a sweep
    expect(1000 - u.hp).toBeLessThan(UNITS.infantry.hp * BRIDGE.sweepHpLossFraction);
    expect(w.events.some((e) => e.k === "sweep")).toBe(false);
  });
  it("destroying a bridge by damage collapses it too, sweeping whoever is on it", () => {
    const { w, bridges } = bridgeWorld([19]);
    const u = spawnUnit(w, 1, "infantry", 19.5, 10.5);
    u.hp = 1000;
    damageBuilding(w, bridges[0]!, 1e5, 1);
    expect(tile(w, 19, 10)).toBe(T.WATER);
    expect(1000 - u.hp).toBeCloseTo(UNITS.infantry.hp * BRIDGE.sweepHpLossFraction, 3);
    expect(tile(w, Math.floor(u.x), Math.floor(u.y))).not.toBe(T.WATER);
    run(w, 2);
    expect(w.buildings.includes(bridges[0]!)).toBe(false);
  });
  it("fire spreads along a chain of bridge tiles", () => {
    let burnt = 0;
    for (let seed = 1; seed <= 5; seed++) {
      const w = worldFromMap(mapFrom(river()), seed, 2);
      for (const x of [18, 19, 20, 21]) addBuilding(w, 0, "bridge", x, 10, true);
      torchBridge(w, 18, 10, 0);
      run(w, sec(30));
      burnt += 4 - countTiles(w, T.BRIDGE);
    }
    expect(burnt / 5).toBeGreaterThanOrEqual(2); // on average at least two spans gone
  });
  it("demolishing your own bridge collapses it and sweeps anyone on it", () => {
    const { w, bridges } = bridgeWorld([19]);
    const u = spawnUnit(w, 0, "infantry", 19.5, 10.5);
    u.hp = 1000;
    run(w, 1, [{ t: "demolish", owner: 0, building: bridges[0]!.id }]);
    expect(tile(w, 19, 10)).toBe(T.WATER);
    expect(1000 - u.hp).toBeGreaterThan(UNITS.infantry.hp * BRIDGE.sweepHpLossFraction - 1);
    expect(w.ps[0]!.wood).toBeCloseTo(200 + BUILDINGS.bridge.costWood * 0.5, 0);
  });
});

describe("bridge fire is survivable but costly", () => {
  const bridgeOnly = (): World => {
    const base = rows(40, 20).map((r, y) => (y === 10 ? r.slice(0, 19) + "w" + r.slice(20) : r));
    const w = testWorld(base.map((r, y) => (y === 9 || y === 11 ? r : r)));
    // a 1-tile river column at x=19 spanning the map height
    for (let y = 0; y < w.map.h; y++) setTile(w, 19, y, T.WATER);
    addBuilding(w, 0, "bridge", 19, 10, true);
    return w;
  };
  it("burns units at BRIDGE.burnDps (not stacked with the on-fire tick) for the burn duration", () => {
    const w = bridgeOnly();
    const u = spawnUnit(w, 1, "cavalry", 19.5, 10.5);
    u.hp = 1000;
    torchBridge(w, 19, 10, 0);
    let before = u.hp;
    let guard = 0;
    while (tile(w, 19, 10) === T.BURNING_BRIDGE && guard++ < 200) { before = u.hp; step(w); }
    const burned = 1000 - before;
    expect(burned).toBeGreaterThan(BRIDGE.burnDps * (BRIDGE.burnSec - 0.6));
    expect(burned).toBeLessThan(BRIDGE.burnDps * (BRIDGE.burnSec + 0.4));
  });
  it("a healthy infantry that stays on the whole time survives: fire, then a sweep that leaves it alive", () => {
    const w = bridgeOnly();
    const u = spawnUnit(w, 1, "infantry", 19.5, 10.5);
    torchBridge(w, 19, 10, 0);
    run(w, sec(BRIDGE.burnSec) + 3);
    expect(w.units.includes(u)).toBe(true);
    expect(u.hp).toBeGreaterThanOrEqual(1);
    expect(u.hp).toBeLessThan(UNITS.infantry.hp * 0.5); // badly hurt
    expect(u.stun).toBeGreaterThan(0);
  });
  it("the river itself never delivers the killing blow", () => {
    const w = bridgeOnly();
    const u = spawnUnit(w, 1, "infantry", 19.5, 10.5);
    u.hp = 10;
    run(w, 1, [{ t: "demolish", owner: 0, building: w.buildings.find((b) => b.kind === "bridge")!.id }]);
    expect(w.units.includes(u)).toBe(true);
    expect(u.hp).toBeCloseTo(1, 0);
  });
});
