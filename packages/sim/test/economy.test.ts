import { describe, expect, it } from "vitest";
import { BUILDINGS, MAX_QUEUE, TRAIN_SEC } from "../src/data/buildings";
import { ECONOMY } from "../src/data/combat";
import { T } from "../src/data/terrain";
import { UNITS } from "../src/data/units";
import { TREES } from "../src/data/world";
import { setTile } from "../src/systems/common";
import { activate } from "../src/systems/fire";
import type { Command, World } from "../src/types";
import { step } from "../src/world";
import { addBuilding, addVein, rows, spawnUnit, testWorld } from "./helpers";

const run = (w: World, n: number, cmds: Command[] = []): void => {
  step(w, cmds);
  for (let i = 1; i < n; i++) step(w);
};
const open = (): World => testWorld(rows(40, 20));

describe("construction", () => {
  it("deducts wood and creates a construction site", () => {
    const w = open();
    const s = spawnUnit(w, 0, "settler", 10, 10);
    run(w, 1, [{ t: "build", owner: 0, ids: [s.id], kind: "barracks", x: 12, y: 8 }]);
    const b = w.buildings.find((x) => x.kind === "barracks")!;
    expect(b).toBeDefined();
    expect(b.built).toBe(false);
    expect(w.ps[0]!.wood).toBe(ECONOMY.startWood - BUILDINGS.barracks.costWood);
    expect(w.map.blocked[8 * w.map.w + 12]).toBe(1);
    expect(s.order).toEqual({ t: "build", bid: b.id });
  });
  it("rejects building when the player can't afford it, and leaves resources alone", () => {
    const w = open();
    w.ps[0]!.wood = 100;
    const s = spawnUnit(w, 0, "settler", 10, 10);
    run(w, 2, [{ t: "build", owner: 0, ids: [s.id], kind: "barracks", x: 12, y: 8 }]);
    expect(w.buildings.some((x) => x.kind === "barracks")).toBe(false);
    expect(w.ps[0]!.wood).toBe(100);
    expect(s.order.t).toBe("idle");
  });
  it("rejects illegal spots (on water) and non-settlers can't build", () => {
    const r = rows(40, 20);
    r[8] = r[8]!.slice(0, 12) + "ww" + r[8]!.slice(14);
    const w = testWorld(r);
    const s = spawnUnit(w, 0, "settler", 10, 10);
    const inf = spawnUnit(w, 0, "infantry", 11, 10);
    run(w, 1, [{ t: "build", owner: 0, ids: [s.id], kind: "palisade", x: 12, y: 8 }]);
    run(w, 1, [{ t: "build", owner: 0, ids: [inf.id], kind: "palisade", x: 20, y: 8 }]);
    expect(w.buildings.filter((b) => b.kind === "palisade")).toHaveLength(0);
    expect(w.ps[0]!.wood).toBe(ECONOMY.startWood);
  });
  it("a settler builds a barracks: progress and hp ramp up, then it's finished at full hp", () => {
    const w = open();
    const s = spawnUnit(w, 0, "settler", 10, 10);
    run(w, 1, [{ t: "build", owner: 0, ids: [s.id], kind: "barracks", x: 12, y: 8 }]);
    const b = w.buildings.find((x) => x.kind === "barracks")!;
    expect(b.hp).toBeCloseTo(b.maxHp * 0.1, 3);
    run(w, 120);
    expect(b.progress).toBeGreaterThan(0);
    expect(b.built).toBe(false);
    expect(b.hp).toBeGreaterThan(b.maxHp * 0.1);
    expect(b.hp).toBeLessThan(b.maxHp);
    const mid = b.hp;
    run(w, 600);
    expect(b.built).toBe(true);
    expect(b.hp).toBe(b.maxHp);
    expect(b.hp).toBeGreaterThan(mid);
  });
  it("more workers finish faster (diminishing returns, but clearly faster)", () => {
    const ticksToBuild = (workers: number): number => {
      const w = open();
      const ids: number[] = [];
      for (let i = 0; i < workers; i++) ids.push(spawnUnit(w, 0, "settler", 11 + (i % 2) * 0.8, 10 + Math.floor(i / 2) * 0.8).id);
      step(w, [{ t: "build", owner: 0, ids, kind: "barracks", x: 12, y: 8 }]);
      const b = w.buildings.find((x) => x.kind === "barracks")!;
      let t = 1;
      while (!b.built && t < 2000) { step(w); t++; }
      return t;
    };
    const one = ticksToBuild(1);
    const four = ticksToBuild(4);
    expect(one).toBeLessThan(2000);
    expect(four).toBeLessThan(one * 0.6);
    expect(four).toBeGreaterThan(one / 4); // not perfectly linear
  });
  it("assist sends settlers to finish an existing site", () => {
    const w = open();
    w.ps[0]!.wood = 500;
    const a = spawnUnit(w, 0, "settler", 10, 10);
    const b2 = spawnUnit(w, 0, "settler", 10, 11);
    run(w, 1, [{ t: "build", owner: 0, ids: [a.id], kind: "stable", x: 14, y: 8 }]);
    const site = w.buildings.find((x) => x.kind === "stable")!;
    run(w, 1, [{ t: "assist", owner: 0, ids: [b2.id], building: site.id }]);
    expect(b2.order).toEqual({ t: "build", bid: site.id });
    run(w, 800);
    expect(site.built).toBe(true);
    expect(a.order.t).toBe("idle");
    expect(b2.order.t).toBe("idle");
  });
});

describe("gold income", () => {
  it("only the small passive trickle comes without settlers; a vein alone pays nothing", () => {
    const w = open();
    addVein(w, 20, 10);
    const g0 = w.ps[0]!.gold;
    run(w, 100);
    expect(w.ps[0]!.gold - g0).toBeCloseTo(ECONOMY.baseGoldPerSec * 10, 1);
  });
});

describe("mining and depositing", () => {
  const setup = (): { w: World; mine: { id: number } } => {
    const w = open();
    addVein(w, 12, 3);
    return { w, mine: { id: 0 } };
  };
  it("a settler digs gold into its pack, not into the treasury", () => {
    const { w, mine } = setup();
    const s = spawnUnit(w, 0, "settler", 11, 5);
    run(w, 1, [{ t: "mine", owner: 0, ids: [s.id], vein: mine.id }]);
    const g0 = w.ps[0]!.gold;
    run(w, 40);
    expect(s.carryK).toBe("gold");
    expect(s.carry).toBeGreaterThan(1);
    expect(w.ps[0]!.gold - g0).toBeLessThan(ECONOMY.baseGoldPerSec * 4.1 + 0.01); // only the trickle
  });
  it("a full settler walks to the Citadel, banks the load and returns to the mine", () => {
    const { w, mine } = setup();
    const s = spawnUnit(w, 0, "settler", 11, 5);
    run(w, 1, [{ t: "mine", owner: 0, ids: [s.id], vein: mine.id }]);
    let sawBack = false;
    let deposits = 0;
    let last = w.ps[0]!.stats.goldMined;
    for (let i = 0; i < 1500; i++) {
      step(w);
      if (s.order.t === "mine" && s.order.back) sawBack = true;
      if (w.ps[0]!.stats.goldMined > last) { deposits++; last = w.ps[0]!.stats.goldMined; }
    }
    expect(sawBack).toBe(true);
    expect(deposits).toBeGreaterThanOrEqual(2);
    expect(w.ps[0]!.stats.goldMined).toBeGreaterThanOrEqual(ECONOMY.carryCapacity.gold * 2 - 1e-6);
    expect(s.order.t).toBe("mine");
  });
  it("more settlers mine faster, but only a few can dig at once", () => {
    const { w, mine } = setup();
    const ids = Array.from({ length: 8 }, (_, i) => spawnUnit(w, 0, "settler", 10 + i * 0.3, 5).id);
    const us = ids.map((id) => w.unitById.get(id)!);
    run(w, 1, [{ t: "mine", owner: 0, ids, vein: mine.id }]);
    run(w, 80); // everyone arrives
    const before = us.map((u) => u.carry);
    step(w);
    const digging = us.filter((u, i) => u.carry > before[i]! + 1e-9).length;
    expect(digging).toBe(ECONOMY.minersPerVein);
    // and four settlers out-earn one
    const earn = (n: number): number => {
      const x = setup();
      const sid = Array.from({ length: n }, (_, i) => spawnUnit(x.w, 0, "settler", 10 + i * 0.3, 5).id);
      run(x.w, 1, [{ t: "mine", owner: 0, ids: sid, vein: x.mine.id }]);
      run(x.w, 1200);
      return x.w.ps[0]!.stats.goldMined;
    };
    expect(earn(4)).toBeGreaterThan(earn(1) * 2.5);
  });
  it("a vein takes at most minersPerVein settlers: the rest are sent to another vein or stay idle", () => {
    const { w, mine } = setup();
    addVein(w, 12, 12);
    const ids = Array.from({ length: 6 }, (_, i) => spawnUnit(w, 0, "settler", 10 + i * 0.3, 6).id);
    run(w, 1, [{ t: "mine", owner: 0, ids, vein: mine.id }]);
    const on = (v: number): number => ids.filter((id) => { const o = w.unitById.get(id)!.order; return o.t === "mine" && o.vein === v; }).length;
    expect(on(0)).toBe(ECONOMY.minersPerVein);
    expect(on(1)).toBe(2);
    // with no other vein in reach the surplus does nothing
    const solo = setup();
    const ids2 = Array.from({ length: 6 }, (_, i) => spawnUnit(solo.w, 0, "settler", 10 + i * 0.3, 6).id);
    run(solo.w, 1, [{ t: "mine", owner: 0, ids: ids2, vein: 0 }]);
    expect(ids2.filter((id) => solo.w.unitById.get(id)!.order.t === "mine")).toHaveLength(ECONOMY.minersPerVein);
  });
  it("veins run dry: diggers bank what they hold, then move to another vein or rest", () => {
    const { w, mine } = setup();
    addVein(w, 12, 14, 3500);
    w.veinLeft[0] = 15;
    const s = spawnUnit(w, 0, "settler", 11, 5);
    run(w, 1, [{ t: "mine", owner: 0, ids: [s.id], vein: mine.id }]);
    run(w, 1500);
    expect(w.veinLeft[0]).toBe(0);
    expect(w.ps[0]!.stats.goldMined).toBeGreaterThanOrEqual(15 - 1e-6);
    expect(s.order.t === "mine" && s.order.vein === 1).toBe(true);
    // a dry vein cannot be assigned
    const t = spawnUnit(w, 0, "settler", 11, 6);
    run(w, 1, [{ t: "mine", owner: 0, ids: [t.id], vein: 0 }]);
    expect(t.order.t).toBe("idle");
  });
  it("only settlers can mine", () => {
    const { w, mine } = setup();
    const inf = spawnUnit(w, 0, "infantry", 11, 5);
    const foe = spawnUnit(w, 1, "settler", 11, 6);
    run(w, 1, [{ t: "mine", owner: 0, ids: [inf.id], vein: mine.id }]);
    expect(inf.order.t).toBe("idle");
    void foe;
  });
  it("deposits at the nearest Citadel still standing", () => {
    const { w, mine } = setup();
    addBuilding(w, 0, "citadel", 34, 15, true);
    const s = spawnUnit(w, 0, "settler", 11, 5);
    run(w, 1, [{ t: "mine", owner: 0, ids: [s.id], vein: mine.id }]);
    for (const b of w.buildings) if (b.kind === "citadel" && b.owner === 0 && b.x === 0) b.dead = true;
    run(w, 1500);
    expect(w.ps[0]!.stats.goldMined).toBeGreaterThanOrEqual(ECONOMY.carryCapacity.gold - 1e-6);
  });
});

describe("production", () => {
  const citadel = (w: World) => w.buildings.find((b) => b.kind === "citadel" && b.owner === 0)!;
  it("train deducts cost, queues, and spawns the unit after TRAIN_SEC", () => {
    const w = open();
    const c = citadel(w);
    run(w, 1, [{ t: "train", owner: 0, building: c.id, unit: "settler" }]);
    expect(w.ps[0]!.gold).toBeCloseTo(ECONOMY.startGold - UNITS.settler.costGold, 0);
    expect(c.queue).toHaveLength(1);
    const before = w.units.length;
    run(w, TRAIN_SEC.settler * 10 - 10);
    expect(w.units).toHaveLength(before);
    run(w, 20);
    expect(c.queue).toHaveLength(0);
    expect(w.units).toHaveLength(before + 1);
    expect(w.units[w.units.length - 1]!.kind).toBe("settler");
    expect(w.units[w.units.length - 1]!.owner).toBe(0);
  });
  it("rejects training the wrong unit, with too little gold, at an unfinished or foreign building", () => {
    const w = open();
    const c = citadel(w);
    const enemyCitadel = w.buildings.find((b) => b.owner === 1 && b.kind === "citadel")!;
    const raw = addBuilding(w, 0, "barracks", 12, 8, false);
    const done = addBuilding(w, 0, "barracks", 16, 8, true);
    run(w, 1, [{ t: "train", owner: 0, building: c.id, unit: "cavalry" }]); // citadel only trains settlers
    run(w, 1, [{ t: "train", owner: 0, building: raw.id, unit: "infantry" }]);
    run(w, 1, [{ t: "train", owner: 0, building: enemyCitadel.id, unit: "settler" }]);
    w.ps[0]!.gold = 10;
    run(w, 1, [{ t: "train", owner: 0, building: done.id, unit: "infantry" }]);
    expect(c.queue).toHaveLength(0);
    expect(raw.queue).toHaveLength(0);
    expect(enemyCitadel.queue).toHaveLength(0);
    expect(done.queue).toHaveLength(0);
    expect(w.ps[0]!.gold).toBeLessThan(11);
  });
  it("archers cost wood too", () => {
    const w = open();
    const rax = addBuilding(w, 0, "barracks", 12, 8, true);
    w.ps[0]!.wood = 5;
    run(w, 1, [{ t: "train", owner: 0, building: rax.id, unit: "archer" }]);
    expect(rax.queue).toHaveLength(0);
    w.ps[0]!.wood = 100;
    run(w, 1, [{ t: "train", owner: 0, building: rax.id, unit: "archer" }]);
    expect(rax.queue).toHaveLength(1);
    expect(w.ps[0]!.wood).toBe(100 - UNITS.archer.costWood);
  });
  it("respects MAX_QUEUE and only charges for queued units", () => {
    const w = open();
    const rax = addBuilding(w, 0, "barracks", 12, 8, true);
    w.ps[0]!.gold = 10000;
    for (let i = 0; i < MAX_QUEUE + 2; i++) run(w, 1, [{ t: "train", owner: 0, building: rax.id, unit: "infantry" }]);
    expect(rax.queue).toHaveLength(MAX_QUEUE);
    // only the five queued units were paid for (plus a few ticks of base income)
    const spent = 10000 - w.ps[0]!.gold;
    expect(spent).toBeGreaterThan(MAX_QUEUE * UNITS.infantry.costGold - 2);
    expect(spent).toBeLessThan(MAX_QUEUE * UNITS.infantry.costGold);
  });
  it("units come out one at a time, in order", () => {
    const w = open();
    const rax = addBuilding(w, 0, "barracks", 12, 8, true);
    w.ps[0]!.gold = 1000;
    run(w, 1, [{ t: "train", owner: 0, building: rax.id, unit: "infantry" }]);
    run(w, 1, [{ t: "train", owner: 0, building: rax.id, unit: "infantry" }]);
    run(w, TRAIN_SEC.infantry * 10 + 5);
    expect(w.units.filter((u) => u.kind === "infantry")).toHaveLength(1);
    run(w, TRAIN_SEC.infantry * 10);
    expect(w.units.filter((u) => u.kind === "infantry")).toHaveLength(2);
  });
  it("rally point sends fresh units walking there", () => {
    const w = open();
    const rax = addBuilding(w, 0, "barracks", 20, 10, true);
    run(w, 1, [{ t: "rally", owner: 0, building: rax.id, x: 12, y: 6 }]);
    run(w, 1, [{ t: "train", owner: 0, building: rax.id, unit: "infantry" }]);
    run(w, TRAIN_SEC.infantry * 10 + 300);
    const u = w.units.find((x) => x.kind === "infantry")!;
    expect(Math.hypot(u.x - 12, u.y - 6)).toBeLessThan(1.5);
    expect(u.order.t).toBe("idle");
  });
  it("can't set a rally on someone else's building", () => {
    const w = open();
    const rax = addBuilding(w, 1, "barracks", 20, 10, true);
    run(w, 1, [{ t: "rally", owner: 0, building: rax.id, x: 12, y: 6 }]);
    expect(rax.rally).toBeNull();
  });
});

describe("unreachable gather targets", () => {
  it("a settler sent to a tree walled in by rock does not re-run pathfinding every tick", () => {
    const r = rows(40, 20);
    // a forest tile at (14,10) sealed in by a ring of rock
    for (const [x, y] of [[13, 9], [14, 9], [15, 9], [13, 10], [15, 10], [13, 11], [14, 11], [15, 11]] as const) r[y] = r[y]!.slice(0, x) + "r" + r[y]!.slice(x + 1);
    r[10] = r[10]!.slice(0, 14) + "t" + r[10]!.slice(15);
    const w = testWorld(r);
    const s = spawnUnit(w, 0, "settler", 6, 10.5);
    step(w, [{ t: "chop", owner: 0, ids: [s.id], tx: 14, ty: 10 }]);
    let replans = 0;
    let last = s.path;
    for (let i = 0; i < 300; i++) {
      step(w);
      if (s.path !== last) { replans++; last = s.path; }
    }
    // it backs off between attempts instead of replanning on every one of the 300 ticks
    expect(replans).toBeLessThan(30);
  });
});

describe("chopping", () => {
  const forestMap = (): string[] => {
    const r = rows(40, 20);
    for (const y of [9, 10, 11]) r[y] = r[y]!.slice(0, 14) + "tttt" + r[y]!.slice(18);
    return r;
  };
  it("a chopping settler fills its pack at the chop rate (wood is not banked yet)", () => {
    const w = testWorld(forestMap());
    const s = spawnUnit(w, 0, "settler", 13, 10);
    run(w, 1, [{ t: "chop", owner: 0, ids: [s.id], tx: 14, ty: 10 }]);
    run(w, 30); // walk + settle in
    const w0 = w.ps[0]!.wood;
    const c0 = s.carry;
    const left0 = w.woodLeft[10 * w.map.w + 14]!;
    run(w, 50);
    expect(s.carryK).toBe("wood");
    expect(s.carry - c0).toBeCloseTo(ECONOMY.chopWoodPerSec * 5, 1);
    expect(left0 - w.woodLeft[10 * w.map.w + 14]!).toBeCloseTo(ECONOMY.chopWoodPerSec * 5, 1);
    expect(w.ps[0]!.wood).toBe(w0);
  });
  it("a full settler walks to the Citadel, deposits the wood and goes back to chopping", () => {
    const w = testWorld(forestMap());
    const s = spawnUnit(w, 0, "settler", 13, 10);
    run(w, 1, [{ t: "chop", owner: 0, ids: [s.id], tx: 14, ty: 10 }]);
    const w0 = w.ps[0]!.wood;
    let sawBack = false;
    for (let i = 0; i < 1500; i++) {
      step(w);
      if (s.order.t === "chop" && s.order.back) sawBack = true;
    }
    expect(sawBack).toBe(true);
    expect(w.ps[0]!.wood - w0).toBeGreaterThanOrEqual(ECONOMY.carryCapacity.wood * 2 - 1e-6);
    expect(w.ps[0]!.stats.woodChopped).toBeGreaterThan(0);
    expect(s.order.t).toBe("chop");
  });
  it("a depleted tile becomes a stump and the settler moves on to the next forest tile", () => {
    const w = testWorld(forestMap());
    const i = 10 * w.map.w + 14;
    w.woodLeft[i] = 2;
    const s = spawnUnit(w, 0, "settler", 13, 10);
    run(w, 1, [{ t: "chop", owner: 0, ids: [s.id], tx: 14, ty: 10 }]);
    run(w, 100);
    expect(w.map.tiles[i]).toBe(T.STUMP);
    expect(w.dirty.has(i)).toBe(true);
    expect(s.order.t).toBe("chop");
    const o = s.order as { t: "chop"; tx: number; ty: number };
    expect(w.map.tiles[o.ty * w.map.w + o.tx]).toBe(T.FOREST);
    expect(`${o.tx},${o.ty}`).not.toBe("14,10");
    const c = s.carry;
    run(w, 60);
    expect(s.carry).toBeGreaterThan(c); // still gathering from the next tile
  });
  it("settlers go idle when there is no forest left in reach", () => {
    const r = rows(40, 20);
    r[10] = r[10]!.slice(0, 14) + "t" + r[10]!.slice(15);
    const w = testWorld(r);
    w.woodLeft[10 * w.map.w + 14] = 1;
    const s = spawnUnit(w, 0, "settler", 13, 10);
    run(w, 1, [{ t: "chop", owner: 0, ids: [s.id], tx: 14, ty: 10 }]);
    run(w, 600); // banks the last splinter at the Citadel, then rests
    expect(s.order.t).toBe("idle");
    expect(s.carry).toBe(0);
  });
  it("only settlers chop, and only forest tiles", () => {
    const w = testWorld(forestMap());
    const inf = spawnUnit(w, 0, "infantry", 13, 10);
    const s = spawnUnit(w, 0, "settler", 12, 12);
    run(w, 1, [{ t: "chop", owner: 0, ids: [inf.id], tx: 14, ty: 10 }]);
    run(w, 1, [{ t: "chop", owner: 0, ids: [s.id], tx: 5, ty: 5 }]); // grass
    expect(inf.order.t).toBe("idle");
    expect(s.order.t).toBe("idle");
  });
  it("a chopped-out tree leaves a stump that never regrows", () => {
    const w = testWorld(forestMap());
    const i = 10 * w.map.w + 14;
    w.woodLeft[i] = 0.05;
    const s = spawnUnit(w, 0, "settler", 13, 10);
    run(w, 1, [{ t: "chop", owner: 0, ids: [s.id], tx: 14, ty: 10 }]);
    run(w, 60);
    expect(w.map.tiles[i]).toBe(T.STUMP);
    expect(w.tileTimer[i]!).toBe(0);
    run(w, 6000);
    expect(w.map.tiles[i]).toBe(T.STUMP);
  });
});

describe("roads", () => {
  it("a road order costs wood per tile, paints the road, and flags the diff", () => {
    const w = open();
    const s = spawnUnit(w, 0, "settler", 10, 10);
    run(w, 1, [{ t: "road", owner: 0, ids: [s.id], tiles: [11, 10, 12, 10, 13, 10] }]);
    run(w, 200);
    for (const x of [11, 12, 13]) expect(w.map.road[10 * w.map.w + x]).toBe(1);
    expect(w.ps[0]!.wood).toBeCloseTo(ECONOMY.startWood - 3 * ECONOMY.roadCostWood, 5);
    expect(w.roadDirty.size).toBe(3);
    expect(s.order.t).toBe("idle");
  });
  it("roads skip water, forest and already-paved tiles without charging", () => {
    const r = rows(40, 20);
    r[10] = r[10]!.slice(0, 12) + "w" + r[10]!.slice(13);
    r[10] = r[10]!.slice(0, 13) + "t" + r[10]!.slice(14);
    const w = testWorld(r);
    w.map.road[10 * w.map.w + 11] = 1;
    const s = spawnUnit(w, 0, "settler", 10, 10);
    run(w, 1, [{ t: "road", owner: 0, ids: [s.id], tiles: [11, 10, 12, 10, 13, 10, 14, 10] }]);
    run(w, 200);
    expect(w.map.road[10 * w.map.w + 12]).toBe(0);
    expect(w.map.road[10 * w.map.w + 13]).toBe(0);
    expect(w.map.road[10 * w.map.w + 14]).toBe(1);
    expect(w.ps[0]!.wood).toBe(ECONOMY.startWood - ECONOMY.roadCostWood);
  });
  it("building stops when the player runs out of wood", () => {
    const w = open();
    w.ps[0]!.wood = 4;
    const s = spawnUnit(w, 0, "settler", 10, 10);
    run(w, 1, [{ t: "road", owner: 0, ids: [s.id], tiles: [11, 10, 12, 10, 13, 10, 14, 10] }]);
    run(w, 300);
    const paved = [11, 12, 13, 14].filter((x) => w.map.road[10 * w.map.w + x]).length;
    expect(paved).toBe(2);
    expect(s.order.t).toBe("idle");
  });
  it("units cover ground faster on a road", () => {
    const travel = (paved: boolean): number => {
      const w = open();
      if (paved) for (let x = 0; x < 40; x++) w.map.road[10 * w.map.w + x] = 1;
      const u = spawnUnit(w, 0, "infantry", 6.5, 10.5);
      step(w, [{ t: "move", owner: 0, ids: [u.id], x: 30.5, y: 10.5, formation: "line" }]);
      let t = 1;
      while (u.order.t !== "idle" && t < 3000) { step(w); t++; }
      return t;
    };
    const slow = travel(false);
    const fast = travel(true);
    expect(fast).toBeLessThan(slow);
    expect(slow / fast).toBeGreaterThan(1.25);
    expect(slow / fast).toBeLessThan(1.45);
  });
});

describe("demolish", () => {
  it("refunds half the cost, frees the tiles and removes the building", () => {
    const w = open();
    const b = addBuilding(w, 0, "barracks", 12, 8, true);
    w.ps[0]!.wood = 0;
    run(w, 1, [{ t: "demolish", owner: 0, building: b.id }]);
    expect(w.ps[0]!.wood).toBe(BUILDINGS.barracks.costWood * ECONOMY.demolishRefund);
    expect(w.buildings.includes(b)).toBe(false);
    expect(w.map.blocked[8 * w.map.w + 12]).toBe(0);
    expect(w.occ[8 * w.map.w + 12]).toBe(0);
  });
  it("can't demolish a citadel or someone else's building", () => {
    const w = open();
    const mine = w.buildings.find((b) => b.kind === "citadel" && b.owner === 0)!;
    const theirs = addBuilding(w, 1, "barracks", 25, 8, true);
    run(w, 1, [{ t: "demolish", owner: 0, building: mine.id }]);
    run(w, 1, [{ t: "demolish", owner: 0, building: theirs.id }]);
    expect(w.buildings.includes(mine)).toBe(true);
    expect(w.buildings.includes(theirs)).toBe(true);
  });
});

describe("vein kinds", () => {
  it("home, natural and rich veins start with their own gold and take their own crews", async () => {
    const { VEINS } = await import("../src/data/combat");
    const { veinMiners } = await import("../src/systems/economy");
    const { mapFrom } = await import("./helpers");
    const { worldFromMap } = await import("../src/world");
    const map = mapFrom(rows(30, 30));
    map.gold.push({ x: 5, y: 5, kind: "main" }, { x: 15, y: 5, kind: "rich" }, { x: 25, y: 5 });
    const w = worldFromMap(map, 1, 2);
    expect(Array.from(w.veinLeft)).toEqual([VEINS.main.gold, VEINS.rich.gold, VEINS.natural.gold]);
    expect([0, 1, 2].map((i) => veinMiners(w, i))).toEqual([VEINS.main.miners, VEINS.rich.miners, VEINS.natural.miners]);
    expect(VEINS.main.gold).toBeLessThan(VEINS.natural.gold);
    expect(VEINS.rich.gold).toBeGreaterThan(VEINS.natural.gold);
  });
});
