import { describe, expect, it } from "vitest";
import { barracksPick, botStep, newBotMem } from "../src/bots/bot";
import { knownCitadels, newIntel, updateIntel } from "../src/bots/memory";
import { BOT_INTEL, BOT_PROFILES } from "../src/data/bots";
import { COMBAT } from "../src/data/combat";
import { SIM_HZ } from "../src/data/world";
import { updateVision } from "../src/systems/vision";
import type { Command, Unit, World } from "../src/types";
import { step } from "../src/world";
import { addBuilding, rows, spawnUnit, testWorld } from "./helpers";

const think = (w: World, owner = 0): void => { while ((w.tick + owner * 3) % BOT_PROFILES.normal.thinkEvery !== 0) w.tick++; };
const moves = (cmds: Command[]): Array<Extract<Command, { t: "move" }>> => cmds.filter((c): c is Extract<Command, { t: "move" }> => c.t === "move");

describe("bots only know what they have seen", () => {
  it("an enemy Citadel nobody has seen is unknown; once seen it is remembered after our eyes leave", () => {
    const w = testWorld(rows(60, 30));
    const intel = newIntel();
    updateVision(w);
    updateIntel(w, 0, intel);
    expect(knownCitadels(intel, { x: 0, y: 0 })).toHaveLength(0);
    const scout = spawnUnit(w, 0, "cavalry", 54, 25);
    updateVision(w);
    updateIntel(w, 0, intel);
    expect(knownCitadels(intel, { x: 0, y: 0 })).toHaveLength(1);
    scout.x = 5; scout.y = 5;
    updateVision(w);
    updateIntel(w, 0, intel);
    expect(knownCitadels(intel, { x: 0, y: 0 })).toHaveLength(1);
  });

  it("forgets enemy units after a while, and at once when it looks where they stood and they are gone", () => {
    const w = testWorld(rows(60, 30));
    const eye = spawnUnit(w, 0, "infantry", 20, 15);
    const foe = spawnUnit(w, 1, "infantry", 24, 15);
    const intel = newIntel();
    updateVision(w);
    updateIntel(w, 0, intel);
    expect(intel.units.map((s) => s.id)).toEqual([foe.id]);
    // the foe walks off while we watch the spot: dropped
    foe.x = 50; foe.y = 15;
    w.tick++;
    updateVision(w);
    updateIntel(w, 0, intel);
    expect(intel.units).toHaveLength(0);
    // seen again, then we look away: kept until the memory runs out
    foe.x = 24;
    w.tick++;
    updateVision(w);
    updateIntel(w, 0, intel);
    eye.x = 3; eye.y = 25;
    updateVision(w);
    w.tick += 10;
    updateIntel(w, 0, intel);
    expect(intel.units).toHaveLength(1);
    w.tick += BOT_INTEL.memorySec * SIM_HZ;
    updateIntel(w, 0, intel);
    expect(intel.units).toHaveLength(0);
  });

  it("a bot that has seen no enemy never sends its army at the hidden Citadel (only a scout searching)", () => {
    const w = testWorld(rows(80, 40));
    for (let i = 0; i < 12; i++) spawnUnit(w, 0, "infantry", 6 + (i % 4), 6 + Math.floor(i / 4));
    const mem = newBotMem("normal");
    const hidden = { x: w.map.w - 1.5, y: w.map.h - 1.5 };
    for (let t = 0; t < 40; t++) {
      think(w);
      updateVision(w);
      for (const m of moves(botStep(w, 0, mem)).filter((c) => c.ids.length > 1)) expect(Math.hypot(m.x - hidden.x, m.y - hidden.y)).toBeGreaterThan(6);
      w.tick++;
    }
  });

  it("searches for the enemy instead of heading to a start slot it has not seen", () => {
    const w = testWorld(rows(80, 40));
    w.map.starts.push({ x: 1, y: 1 }, { x: 70, y: 30 });
    const cav = spawnUnit(w, 0, "cavalry", 6, 6);
    spawnUnit(w, 0, "infantry", 7, 6);
    const mem = newBotMem("normal");
    think(w);
    updateVision(w);
    const m = moves(botStep(w, 0, mem)).find((c) => c.ids.length === 1);
    expect(m?.ids).toEqual([cav.id]);
    expect(mem.scout).toBe(cav.id);
    // the nearest unexplored search point, not the far start slot
    expect(Math.hypot(m!.x - 70, m!.y - 30)).toBeGreaterThan(20);
    expect(w.explored[0]![Math.floor(m!.y) * 80 + Math.floor(m!.x)]).toBe(0);
    expect(Math.hypot(m!.x - 1.5, m!.y - 1.5)).toBeGreaterThanOrEqual(BOT_INTEL.searchSkipHome - 1); // rings round to tiles
  });

  it("keeps its army home until the scout finds an enemy Citadel", () => {
    const w = testWorld(rows(80, 40));
    for (let i = 0; i < 20; i++) spawnUnit(w, 0, "infantry", 4 + (i % 5), 8 + Math.floor(i / 5));
    const mem = newBotMem("normal");
    think(w);
    updateVision(w);
    const out = moves(botStep(w, 0, mem)).filter((c) => c.ids.length > 1);
    expect(out).toEqual([]);
  });

  it("gives up on a search spot its scout could not reach and tries another", () => {
    const w = testWorld(rows(80, 40));
    const cav = spawnUnit(w, 0, "cavalry", 6, 6);
    const mem = newBotMem("normal");
    think(w);
    updateVision(w);
    const first = moves(botStep(w, 0, mem)).find((c) => c.ids.length === 1)!;
    // the scout stops short (blocked): its goal is still unexplored
    cav.order = { t: "idle" };
    w.tick++; think(w);
    const second = moves(botStep(w, 0, mem)).find((c) => c.ids.length === 1)!;
    expect(mem.scoutSkip).toHaveLength(1);
    expect(Math.hypot(second.x - first.x, second.y - first.y)).toBeGreaterThan(1);
  });

  it("answers seen attackers near home with a force sized to them, not the whole army", () => {
    const w = testWorld(rows(80, 40));
    const army: Unit[] = [];
    for (let i = 0; i < 20; i++) army.push(spawnUnit(w, 0, "infantry", 4 + (i % 5), 8 + Math.floor(i / 5)));
    spawnUnit(w, 1, "cavalry", 10, 3);
    const mem = newBotMem("normal");
    think(w);
    updateVision(w);
    const cmds = botStep(w, 0, mem);
    const defend = moves(cmds).filter((m) => m.attackMove && Math.hypot(m.x - 10, m.y - 3) < 2);
    expect(defend).toHaveLength(1);
    expect(defend[0]!.ids.length).toBe(Math.ceil(BOT_INTEL.defendPerThreat) + BOT_INTEL.defendExtra);
  });

  it("leans on spearmen after seeing cavalry, and on archers after seeing a wall of foot", () => {
    const prof = BOT_PROFILES.normal;
    const none = (): number => 0;
    const intel = newIntel();
    const sight = (kind: Unit["kind"], n: number): void => { for (let i = 0; i < n; i++) intel.units.push({ id: 100 + intel.units.length, owner: 1, kind, x: 0, y: 0, tick: 0 }); };
    const army = [{ kind: "infantry" }, { kind: "infantry" }] as Unit[];
    sight("cavalry", 6);
    expect(barracksPick(prof, army, none, intel)).toBe("spearman");
    intel.units = [];
    sight("infantry", 8);
    expect(barracksPick(prof, army, none, intel)).toBe("archer");
    // easy bots do not read the enemy
    expect(barracksPick(BOT_PROFILES.easy, [], none, intel)).toBe("infantry");
  });
});

describe("orders need sight", () => {
  it("an attack order on an enemy unit nobody on the team can see is refused", () => {
    const w = testWorld(rows(60, 20));
    const me = spawnUnit(w, 0, "infantry", 5, 10);
    const far = spawnUnit(w, 1, "infantry", 50, 10);
    step(w, [{ t: "attack", owner: 0, ids: [me.id], target: { k: "u", id: far.id } }]);
    expect(me.order.t).not.toBe("attack");
    const near = spawnUnit(w, 1, "infantry", 9, 10);
    step(w, [{ t: "attack", owner: 0, ids: [me.id], target: { k: "u", id: near.id } }]);
    expect(me.order.t).toBe("attack");
  });

  it("a target that slips out of sight is chased to where it was last seen, then the spot is swept", () => {
    const w = testWorld(rows(60, 20));
    const me = spawnUnit(w, 0, "infantry", 5, 10);
    const foe = spawnUnit(w, 1, "infantry", 9, 10);
    foe.stun = 1e9;
    step(w, [{ t: "attack", owner: 0, ids: [me.id], target: { k: "u", id: foe.id } }]);
    // the foe is whisked far away, out of every eye
    foe.x = 55; foe.y = 18;
    updateVision(w);
    for (let i = 0; i < COMBAT.lostSightSec * SIM_HZ + 20; i++) step(w);
    expect(me.order.t).not.toBe("attack");
    expect(Math.hypot(me.x - 9, me.y - 10)).toBeLessThan(2.5);
    void addBuilding;
  });
});

describe("fair scouting on symmetric maps", () => {
  it("seats on a half-turn map search mirrored spots, so no seat finds the enemy sooner", async () => {
    const { createWorld } = await import("../src/world");
    const { searchSpot } = await import("../src/bots/memory");
    const { reach } = await import("../src/maps/validate");
    const w = createWorld(3, 2, "steppe");
    const homes = w.map.starts.map((s) => ({ x: s.x + 0.5, y: s.y + 0.5 }));
    const spots = homes.map((h, o) => searchSpot(w, o, h, h, reach(w.map, "infantry", { x: Math.floor(h.x), y: Math.floor(h.y) }))!);
    // seat 1's spot is seat 0's turned half way round the map centre
    expect(Math.abs(spots[1]!.x - (w.map.w - spots[0]!.x))).toBeLessThanOrEqual(1.01);
    expect(Math.abs(spots[1]!.y - (w.map.h - spots[0]!.y))).toBeLessThanOrEqual(1.01);
  });

  it("seats on a half-turn map lay out their bases the same way round (no seat builds toward the enemy and the other away)", async () => {
    const { createWorld } = await import("../src/world");
    const { findSpot } = await import("../src/bots/bot");
    const { BUILDINGS } = await import("../src/data/buildings");
    for (const map of ["steppe", "alamut"]) {
      const w = createWorld(3, 2, map);
      step(w); // borders
      const homes = w.map.starts.map((s) => ({ x: s.x + 0.5, y: s.y + 0.5 }));
      for (const kind of ["barracks", "archerTower"] as const) {
        const d = BUILDINGS[kind];
        const [a, b] = homes.map((h, o) => findSpot(w, o, kind, h)!).map((p) => ({ x: p.x + d.w / 2, y: p.y + d.h / 2 }));
        expect(Math.abs(b!.x - (w.map.w - a!.x)), `${map} ${kind}`).toBeLessThanOrEqual(1.01);
        expect(Math.abs(b!.y - (w.map.h - a!.y)), `${map} ${kind}`).toBeLessThanOrEqual(1.01);
      }
    }
  });

  it("two bots on a half-turn map play mirror-image openings: same spawns, builders, paths, trees and exits", async () => {
    const { createWorld } = await import("../src/world");
    const { BUILDINGS } = await import("../src/data/buildings");
    for (const map of ["hattin", "steppe"]) {
      const w = createWorld(13, 2, map);
      const { w: W, h: H } = w.map;
      const mems = [newBotMem("normal"), newBotMem("normal")];
      const r = (v: number): string => v.toFixed(2);
      // everything a seat owns, in player 0's frame (seat 1 turned half way round the map centre)
      const view = (o: number): string[] => [
        ...w.units.filter((u) => u.owner === o && !u.dead).map((u) => `${u.kind} ${r(o ? W - u.x : u.x)},${r(o ? H - u.y : u.y)} ${u.order.t}`),
        ...w.buildings.filter((b) => b.owner === o && !b.dead).map((b) => { const d = BUILDINGS[b.kind]; return `${b.kind} ${o ? W - b.x - d.w : b.x},${o ? H - b.y - d.h : b.y} ${r(b.hp)}`; }),
      ].sort();
      // a trained settler walks out at about 8 s; miners crowding a vein jostle in list order after about 20 s
      for (let t = 0; t < 15 * SIM_HZ; t++) {
        step(w, [...botStep(w, 0, mems[0]!), ...botStep(w, 1, mems[1]!)]);
        expect(view(1), `${map} tick ${w.tick}`).toEqual(view(0));
      }
    }
  });
});

describe("naval bots", () => {
  it("look for the enemy on the far bank, not in a pocket of their own shore", async () => {
    const { createWorld } = await import("../src/world");
    const { farLand } = await import("../src/bots/memory");
    const { reach } = await import("../src/maps/validate");
    const { passable } = await import("../src/pathfinding");
    const w = createWorld(3, 2, "constantinople");
    const [a, b] = w.map.starts as [{ x: number; y: number }, { x: number; y: number }];
    const far = farLand(w, reach(w.map, "infantry", a), (x, y) => passable(w.map, "infantry", x, y));
    // the tile beside each Citadel (the Citadel itself blocks its own tile)
    expect(far[(b.y + 3) * w.map.w + b.x]).toBe(1);
    expect(far[(a.y + 3) * w.map.w + a.x]).toBe(0);
  });
});
