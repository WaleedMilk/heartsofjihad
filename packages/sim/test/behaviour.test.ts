import { TERRITORY } from "../src/data/territory";
import { describe, expect, it } from "vitest";
import { COMBAT, ECONOMY, VISION } from "../src/data/combat";
import { BUILDINGS } from "../src/data/buildings";
import { UNITS } from "../src/data/units";
import { findPath } from "../src/pathfinding";
import { FLAG, snapshotFor, step, UNIT_FLOATS } from "../src/world";
import { spawnHero } from "../src/systems/commanders";
import { unitCount } from "../src/systems/economy";
import { addBuilding, rows, spawnUnit, testWorld } from "./helpers";
import type { Command, World } from "../src/types";

const run = (w: World, ticks: number, cmds: Command[] = []): void => { for (let i = 0; i < ticks; i++) step(w, i === 0 ? cmds : []); };
const field = (): World => testWorld(rows(60, 30));

describe("auto-attack", () => {
  it("idle soldiers engage enemies well beyond their weapon range, and walk back afterwards", () => {
    const w = field();
    const u = spawnUnit(w, 0, "infantry", 20.5, 15.5);
    const e = spawnUnit(w, 1, "infantry", 20.5 + 6, 15.5);
    e.order = { t: "idle" };
    e.hp = 10;
    run(w, 8);
    expect(u.order.t).toBe("attack");
    run(w, 200);
    expect(e.dead).toBe(true);
    run(w, 200);
    expect(Math.hypot(u.x - 20.5, u.y - 15.5)).toBeLessThan(1.6);
    expect(u.guard).toBeNull();
  });

  it("they chase only up to the leash, then give up and return", () => {
    const w = field();
    const u = spawnUnit(w, 0, "cavalry", 10.5, 15.5);
    const runner = spawnUnit(w, 1, "archer", 18.5, 15.5);
    runner.hp = 1e6;
    runner.order = { t: "idle" };
    run(w, 9);
    expect(u.order.t).toBe("attack");
    // the archer flees along the map; the cavalry must not follow forever
    run(w, 1, [{ t: "move", owner: 1, ids: [runner.id], x: 58.5, y: 15.5, formation: "line" }]);
    run(w, 400);
    expect(u.x).toBeLessThan(10.5 + COMBAT.leash + 6);
  });

  it("armed enemies are preferred over settlers and buildings", () => {
    const w = field();
    const u = spawnUnit(w, 0, "archer", 20.5, 15.5);
    addBuilding(w, 1, "barracks", 22, 15, true);
    const settler = spawnUnit(w, 1, "settler", 22.5, 14.5);
    const soldier = spawnUnit(w, 1, "infantry", 26.5, 15.5);
    for (const x of [settler, soldier]) x.order = { t: "idle" };
    w.seenUnits[0]!.add(settler.id); w.seenUnits[0]!.add(soldier.id);
    run(w, 4);
    expect(u.order.t === "attack" && u.order.target.id).toBe(soldier.id);
  });

  it("units hit back at whoever attacks them, even while standing still", () => {
    const w = field();
    const victim = spawnUnit(w, 0, "infantry", 20.5, 15.5);
    const archer = spawnUnit(w, 1, "archer", 20.5, 15.5 + 6);
    archer.hp = 1e6;
    run(w, 1, [{ t: "attack", owner: 1, ids: [archer.id], target: { k: "u", id: victim.id } }]);
    run(w, 30);
    expect(victim.order.t).toBe("attack");
  });

  it("settlers do not pick fights", () => {
    const w = field();
    const s = spawnUnit(w, 0, "settler", 20.5, 15.5);
    const e = spawnUnit(w, 1, "infantry", 22.5, 15.5);
    e.order = { t: "idle" };
    run(w, 10);
    expect(s.order.t).toBe("idle");
  });

  it("attack-move fights what it meets and then carries on to the destination", () => {
    const w = field();
    const u = spawnUnit(w, 0, "infantry", 5.5, 15.5);
    u.hp = 1e6;
    const e = spawnUnit(w, 1, "infantry", 25.5, 15.5);
    e.order = { t: "idle" };
    e.hp = 30;
    run(w, 1, [{ t: "move", owner: 0, ids: [u.id], x: 50.5, y: 15.5, formation: "line", attackMove: true }]);
    run(w, 250);
    expect(e.dead).toBe(true);
    run(w, 400);
    expect(u.x).toBeGreaterThan(45);
    // a plain move ignores enemies
    const w2 = field();
    const v = spawnUnit(w2, 0, "infantry", 5.5, 15.5);
    const e2 = spawnUnit(w2, 1, "infantry", 25.5, 17.5);
    e2.order = { t: "idle" };
    run(w2, 1, [{ t: "move", owner: 0, ids: [v.id], x: 50.5, y: 15.5, formation: "line" }]);
    run(w2, 150);
    expect(v.order.t).toBe("move");
  });

  it("commanders auto-attack too", () => {
    const w = field();
    w.ps[0]!.commander = "salahuddin";
    const h = spawnHero(w, 0)!;
    h.x = 30.5; h.y = 15.5;
    const e = spawnUnit(w, 1, "infantry", 36.5, 15.5);
    e.order = { t: "idle" };
    run(w, 6);
    expect(h.order.t).toBe("attack");
  });
});

describe("units and economy rules", () => {
  it("cavalry is much faster than infantry", () => {
    expect(UNITS.cavalry.speed / UNITS.infantry.speed).toBeGreaterThanOrEqual(3);
  });
  it("spearmen beat cavalry, knights beat archers, mangonels outrange and wreck buildings", () => {
    expect(UNITS.spearman.bonusVs.cavalry).toBeGreaterThan(2);
    expect(UNITS.knight.bonusVs.archer).toBeGreaterThan(1);
    expect(UNITS.mangonel.range).toBeGreaterThan(UNITS.archer.range);
    // a mangonel out-ranges and out-sees an archer tower, so it can spot and hit it before the tower answers
    expect(UNITS.mangonel.range).toBeGreaterThan(BUILDINGS.archerTower.arrow!.range);
    expect(VISION.unit.mangonel).toBeGreaterThan(BUILDINGS.archerTower.vision);
    const w = field();
    const b = addBuilding(w, 1, "barracks", 30, 15, true);
    const m = spawnUnit(w, 0, "mangonel", 22.5, 16);
    const inf = spawnUnit(w, 0, "infantry", 22.5, 14);
    run(w, 1, [{ t: "attack", owner: 0, ids: [m.id, inf.id], target: { k: "b", id: b.id } }]);
    run(w, 60);
    expect(b.maxHp - b.hp).toBeGreaterThan(0);
    expect(w.units.find((u) => u.id === m.id)!.order.t).toBe("attack");
  });
  it("there is a unit cap that counts queued units", () => {
    const w = field();
    const c = w.buildings.find((b) => b.owner === 0 && b.kind === "citadel")!;
    w.ps[0]!.gold = 1e6;
    for (let i = 0; i < TERRITORY.baseCap - 1; i++) spawnUnit(w, 0, "settler", 5 + (i % 40), 5 + Math.floor(i / 40));
    run(w, 1, [{ t: "train", owner: 0, building: c.id, unit: "settler" }]);
    expect(unitCount(w, 0)).toBe(TERRITORY.baseCap);
    run(w, 1, [{ t: "train", owner: 0, building: c.id, unit: "settler" }]);
    expect(unitCount(w, 0)).toBe(TERRITORY.baseCap);
  });
  it("more builders build nearly in proportion", () => {
    const time = (n: number): number => {
      const w = field();
      const ids = Array.from({ length: n }, (_, i) => spawnUnit(w, 0, "settler", 20 + i * 0.2, 12).id);
      w.ps[0]!.wood = 1000;
      run(w, 1, [{ t: "build", owner: 0, ids, kind: "barracks", x: 21, y: 14 }]);
      let t = 0;
      while (!w.buildings.find((b) => b.kind === "barracks" && b.owner === 0)?.built && t < 5000) { step(w); t++; }
      return t;
    };
    expect(time(1) / time(4)).toBeGreaterThan(3);
  });
  it("paths follow a road instead of cutting across slower ground", () => {
    const w = testWorld(rows(40, 20, "f")); // fords are slow, a road runs round a corner
    for (let x = 4; x <= 20; x++) w.map.road[4 * 40 + x] = 1;
    for (let y = 4; y <= 14; y++) w.map.road[y * 40 + 20] = 1;
    for (let x = 20; x <= 36; x++) w.map.road[14 * 40 + x] = 1;
    const path = findPath(w.map, "infantry", 4, 4, 36, 14);
    // the route must bend through the road's corners rather than cut diagonally across the ford
    const nearCorner = path.some((_, i) => i % 2 === 0 && (Math.hypot(path[i]! - 20.5, path[i + 1]! - 4.5) < 2.5 || Math.hypot(path[i]! - 20.5, path[i + 1]! - 14.5) < 2.5));
    expect(nearCorner).toBe(true);
  });
  it("Ibn Taymiyyah heals the wounded automatically, visibly", () => {
    const w = field();
    w.ps[0]!.commander = "ibnTaymiyyah";
    const h = spawnHero(w, 0)!;
    h.x = 20.5; h.y = 15.5;
    const a = spawnUnit(w, 0, "infantry", 26.5, 15.5);
    a.hp = 40;
    run(w, 10);
    expect(a.hp).toBeGreaterThan(40);
    const s = snapshotFor(w, 0);
    let healing = false;
    for (let i = 0; i < s.units.length; i += UNIT_FLOATS) if (s.units[i]! === h.id && (s.units[i + 7]! & FLAG.healing)) healing = true;
    expect(healing).toBe(true);
  });
});

describe("escorting a commander", () => {
  const setup = (): { w: World; hero: ReturnType<typeof spawnHero> & object; escorts: ReturnType<typeof spawnUnit>[] } => {
    const w = field();
    w.ps[0]!.commander = "salahuddin";
    const hero = spawnHero(w, 0)!;
    hero.x = 10.5; hero.y = 15.5;
    const escorts = [0, 1, 2].map((i) => spawnUnit(w, 0, "infantry", 9 + i * 0.5, 17));
    return { w, hero, escorts };
  };
  it("assigned units move with the leader", () => {
    const { w, hero, escorts } = setup();
    run(w, 1, [{ t: "follow", owner: 0, ids: escorts.map((u) => u.id), leader: hero.id }]);
    run(w, 1, [{ t: "move", owner: 0, ids: [hero.id], x: 45.5, y: 15.5, formation: "line" }]);
    run(w, 700);
    for (const u of escorts) expect(Math.hypot(u.x - hero.x, u.y - hero.y)).toBeLessThan(8);
    expect(hero.x).toBeGreaterThan(40);
    expect(escorts[0]!.x).toBeGreaterThan(35);
  });
  it("escorts still fight on their own, then rejoin the leader", () => {
    const { w, hero, escorts } = setup();
    const e = spawnUnit(w, 1, "infantry", 15.5, 17.5);
    e.order = { t: "idle" };
    e.hp = 20;
    run(w, 1, [{ t: "follow", owner: 0, ids: escorts.map((u) => u.id), leader: hero.id }]);
    run(w, 200);
    expect(e.dead).toBe(true);
    expect(w.ps[1]!.stats.lost).toBe(1);
    run(w, 1, [{ t: "move", owner: 0, ids: [hero.id], x: 40.5, y: 15.5, formation: "line" }]);
    run(w, 500);
    expect(Math.hypot(escorts[0]!.x - hero.x, escorts[0]!.y - hero.y)).toBeLessThan(8);
  });
  it("a direct order frees an escort, and only your own commander can be followed", () => {
    const { w, hero, escorts } = setup();
    const foe = spawnUnit(w, 1, "infantry", 30, 5);
    run(w, 1, [{ t: "follow", owner: 0, ids: [escorts[0]!.id], leader: foe.id }]);
    expect(escorts[0]!.follow).toBe(0);
    run(w, 1, [{ t: "follow", owner: 0, ids: [escorts[0]!.id], leader: hero.id }]);
    expect(escorts[0]!.follow).toBe(hero.id);
    run(w, 1, [{ t: "move", owner: 0, ids: [escorts[0]!.id], x: 5.5, y: 5.5, formation: "line" }]);
    expect(escorts[0]!.follow).toBe(0);
  });
});

describe("army march speed", () => {
  const move = (ids: number[], x: number, formation: "line" | "square" = "line"): Command => ({ t: "move", owner: 0, ids, x, y: 15.5, formation });
  it("each speed class marches at its own pace, so a mangonel does not drag cavalry down", () => {
    const w = field();
    const cav = spawnUnit(w, 0, "cavalry", 5, 10);
    const inf = spawnUnit(w, 0, "infantry", 5, 12);
    const man = spawnUnit(w, 0, "mangonel", 5, 14);
    run(w, 1, [move([cav.id, inf.id, man.id], 50.5)]);
    expect(cav.speedCap).toBe(UNITS.cavalry.speed);
    expect(inf.speedCap).toBe(UNITS.infantry.speed);
    expect(man.speedCap).toBe(UNITS.mangonel.speed);
    run(w, 40);
    // after 4 s the cavalry has gone far further than the siege engine
    expect(cav.x - 5).toBeGreaterThan((man.x - 5) * 4);
  });
  it("a class marches together at its slowest member (infantry holds back archers; cavalry and knights too)", () => {
    const w = field();
    const inf = spawnUnit(w, 0, "infantry", 5, 10);
    const arc = spawnUnit(w, 0, "archer", 5, 12);
    run(w, 1, [move([inf.id, arc.id], 50.5)]);
    const cls = Math.min(UNITS.infantry.speed, UNITS.archer.speed);
    expect(arc.speedCap).toBeLessThanOrEqual(cls);
    expect(arc.speedCap).toBeGreaterThan(cls * 0.9); // paced a touch so the group arrives together
  });
  it("the march cap is dropped as soon as a unit engages, so chases run at the unit's own speed", () => {
    const w = field();
    const cav = spawnUnit(w, 0, "cavalry", 5, 10.5);
    const inf = spawnUnit(w, 0, "infantry", 5, 12);
    const foe = spawnUnit(w, 1, "archer", 30, 10.5);
    foe.order = { t: "idle" };
    foe.hp = BIGHP;
    run(w, 1, [{ t: "move", owner: 0, ids: [cav.id, inf.id], x: 45.5, y: 10.5, formation: "line", attackMove: true }]);
    expect(cav.speedCap).toBe(UNITS.cavalry.speed);
    run(w, 80);
    expect(cav.order.t).toBe("attack");
    expect(cav.speedCap).toBe(Infinity);
  });
  it("Square's speed penalty only applies while marching, not while fighting", () => {
    const w = field();
    const u = spawnUnit(w, 0, "infantry", 5, 15.5);
    run(w, 1, [move([u.id], 50.5, "square")]);
    const x0 = u.x;
    run(w, 10);
    const marched = u.x - x0;
    const w2 = field();
    const v = spawnUnit(w2, 0, "infantry", 5, 15.5);
    run(w2, 1, [move([v.id], 50.5, "line")]);
    const y0 = v.x;
    run(w2, 10);
    expect((u.x - x0) / (v.x - y0)).toBeCloseTo(0.6, 1);
    expect(marched).toBeGreaterThan(0);
    // same square unit ordered to chase: full speed
    const w3 = field();
    const s = spawnUnit(w3, 0, "infantry", 5, 15.5);
    s.formation = "square";
    const e = spawnUnit(w3, 1, "archer", 40, 15.5);
    e.hp = BIGHP;
    e.order = { t: "idle" };
    run(w3, 1, [{ t: "attack", owner: 0, ids: [s.id], target: { k: "u", id: e.id } }]);
    const z0 = s.x;
    run(w3, 10);
    expect((s.x - z0) / (v.x - y0)).toBeGreaterThan(0.95);
  });
});

const BIGHP = 1e6;
