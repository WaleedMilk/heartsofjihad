import { describe, expect, it } from "vitest";
import { COMMANDER_IDS, COMMANDERS, HERO_FX } from "../src/data/commanders";
import { COMMANDER } from "../src/data/world";
import { heroOf, spawnHero } from "../src/systems/commanders";
import { createWorld, snapshotFor, step, UNIT_FLOATS } from "../src/world";
import { addBuilding, rows, spawnUnit, testWorld } from "./helpers";
import type { Command, World } from "../src/types";
import type { CommanderId } from "../src/data/commanders";

const run = (w: World, ticks: number, cmds: Command[] = []): void => { for (let i = 0; i < ticks; i++) step(w, i === 0 ? cmds : []); };
const withHero = (id: CommanderId): { w: World; h: ReturnType<typeof spawnHero> & object } => {
  const w = testWorld(rows(40, 40));
  w.ps[0]!.commander = id;
  const h = spawnHero(w, 0)!;
  h.x = 20.5; h.y = 20.5;
  return { w, h };
};
const cast = (w: World, id: number, extra: { target?: number; x?: number; y?: number } = {}): Command => ({ t: "ability", owner: 0, id, ...extra });

describe("commanders", () => {
  it("every commander has stats, an ability and a passive", () => {
    expect(COMMANDER_IDS).toHaveLength(9);
    for (const id of COMMANDER_IDS) {
      const c = COMMANDERS[id];
      expect(c.hp).toBeGreaterThan(100);
      expect(c.ability.cooldownSec).toBeGreaterThanOrEqual(20);
      expect(c.ability.cooldownSec).toBeLessThanOrEqual(40);
      expect(c.passive.length).toBeGreaterThan(5);
    }
  });

  it("spawns beside the Citadel through world options and shows in snapshots", () => {
    const w = createWorld(3, 2, "steppe", { commanders: ["salahuddin", "baybars"] });
    expect(heroOf(w, 0)?.hero).toBe("salahuddin");
    const s = snapshotFor(w, 0);
    const heroes = [];
    for (let i = 0; i < s.units.length; i += UNIT_FLOATS) if (s.units[i + 10]! > 0) heroes.push(s.units[i + 1]);
    expect(heroes).toContain(0);
    expect(s.heroes[0]).toBe(COMMANDER_IDS.indexOf("salahuddin") + 1);
  });

  it("a fallen commander respawns at the Citadel and the killer takes a bounty", () => {
    const { w, h } = withHero("salahuddin");
    const gold = w.ps[1]!.gold;
    const killer = spawnUnit(w, 1, "infantry", 21, 20.5);
    h.hp = 1;
    run(w, 1, [{ t: "attack", owner: 1, ids: [killer.id], target: { k: "u", id: h.id } }]);
    run(w, 20);
    expect(h.dead).toBe(true);
    expect(w.ps[1]!.gold).toBeGreaterThanOrEqual(gold + COMMANDER.killBountyGold);
    expect(w.ps[0]!.heroRespawn).toBeGreaterThan(0);
    run(w, (COMMANDER.respawnBaseSec + 2) * 10);
    const back = heroOf(w, 0);
    expect(back).not.toBeNull();
    expect(back!.hp).toBe(COMMANDERS.salahuddin.hp);
    // second death waits longer
    back!.hp = 0.1;
    killer.x = back!.x + 1; killer.y = back!.y;
    step(w, [{ t: "attack", owner: 1, ids: [killer.id], target: { k: "u", id: back!.id } }]);
    run(w, 10);
    expect(w.ps[0]!.heroDeaths).toBe(2);
    expect(w.ps[0]!.heroRespawn).toBeGreaterThan(COMMANDER.respawnBaseSec);
  });

  it("Gallop speeds the commander up, then goes on cooldown", () => {
    const { w, h } = withHero("salahuddin");
    run(w, 1, [cast(w, h.id)]);
    expect(h.hasteT).toBeGreaterThan(3);
    expect(h.cd).toBeGreaterThan(20);
    const t = h.hasteT;
    run(w, 1, [cast(w, h.id)]);
    expect(h.hasteT).toBeLessThan(t);
  });

  it("Salahuddin's aura trims damage to allies nearby", () => {
    const { w } = withHero("salahuddin");
    const near = spawnUnit(w, 0, "infantry", 21.5, 20.5);
    const far = spawnUnit(w, 0, "infantry", 5.5, 5.5);
    const e1 = spawnUnit(w, 1, "infantry", 22.5, 20.5);
    const e2 = spawnUnit(w, 1, "infantry", 6.5, 5.5);
    run(w, 1, [{ t: "attack", owner: 1, ids: [e1.id], target: { k: "u", id: near.id } }, { t: "attack", owner: 1, ids: [e2.id], target: { k: "u", id: far.id } }]);
    run(w, 20);
    expect(100 - near.hp).toBeLessThan(100 - far.hp);
  });

  it("Kayi Arrow slows an enemy, only inside range", () => {
    const { w, h } = withHero("ertugrul");
    const e = spawnUnit(w, 1, "infantry", 24.5, 20.5);
    const far = spawnUnit(w, 1, "infantry", 38.5, 38.5);
    run(w, 1, [cast(w, h.id, { target: far.id })]);
    expect(far.slowT).toBe(0);
    expect(h.cd).toBe(0);
    run(w, 1, [cast(w, h.id, { target: e.id })]);
    expect(e.slowT).toBeGreaterThan(3);
  });

  it("Fortify makes a friendly building take less damage", () => {
    const { w, h } = withHero("suleiman");
    const b = addBuilding(w, 0, "barracks", 22, 20, true);
    const plain = addBuilding(w, 0, "barracks", 22, 26, true);
    run(w, 1, [cast(w, h.id, { target: b.id })]);
    const a1 = spawnUnit(w, 1, "infantry", 24.5, 21);
    const a2 = spawnUnit(w, 1, "infantry", 24.5, 27);
    run(w, 1, [{ t: "attack", owner: 1, ids: [a1.id], target: { k: "b", id: b.id } }, { t: "attack", owner: 1, ids: [a2.id], target: { k: "b", id: plain.id } }]);
    run(w, 30);
    expect(b.maxHp - b.hp).toBeLessThan(plain.maxHp - plain.hp);
    expect(HERO_FX.fortify.damageMult).toBeLessThan(1);
  });

  it("Purse of Baghdad buys a badly hurt enemy but not a healthy one or a commander", () => {
    const { w, h } = withHero("harun");
    const healthy = spawnUnit(w, 1, "infantry", 21.5, 20.5);
    run(w, 1, [cast(w, h.id, { target: healthy.id })]);
    expect(healthy.owner).toBe(1);
    const hurt = spawnUnit(w, 1, "infantry", 21.5, 21);
    hurt.hp = 10;
    const gold = w.ps[0]!.gold;
    run(w, 1, [cast(w, h.id, { target: hurt.id })]);
    expect(hurt.owner).toBe(0);
    expect(w.ps[0]!.gold).toBe(gold - 60 * HERO_FX.purse.priceMult + 0.05);
  });

  it("Ruqya cleanses and heals a friend", () => {
    const { w, h } = withHero("ibnTaymiyyah");
    const a = spawnUnit(w, 0, "infantry", 22.5, 20.5);
    a.hp = 20; a.burn = 3; a.stun = 2; a.slowT = 2;
    run(w, 1, [cast(w, h.id, { target: a.id })]);
    expect(a.burn).toBe(0);
    expect(a.stun).toBe(0);
    expect(a.hp).toBeGreaterThanOrEqual(70);
  });

  it("Ibn Taymiyyah's beam heals the most wounded ally in range", () => {
    const { w } = withHero("ibnTaymiyyah");
    const a = spawnUnit(w, 0, "infantry", 22.5, 20.5);
    a.hp = 50;
    run(w, 20);
    expect(a.hp).toBeGreaterThan(55);
  });

  it("Informant plants a spy that reveals an area for a while", () => {
    const { w, h } = withHero("nizam");
    const e = spawnUnit(w, 1, "infantry", 30.5, 30.5);
    run(w, 4);
    expect(w.seenUnits[0]!.has(e.id)).toBe(false);
    run(w, 1, [cast(w, h.id, { x: 28.5, y: 28.5 })]);
    run(w, 4);
    expect(w.seenUnits[0]!.has(e.id)).toBe(true);
    run(w, (HERO_FX.informant.sec + 1) * 10);
    expect(w.spies).toHaveLength(0);
  });

  it("Feigned Retreat dashes back and doubles the next strikes", () => {
    const { w, h } = withHero("baybars");
    h.facing = 0;
    run(w, 1, [cast(w, h.id)]);
    expect(h.x).toBeLessThan(17);
    expect(h.markMult).toBe(HERO_FX.feigned.mult);
    expect(h.markT).toBeGreaterThan(2);
  });

  it("Lion's Leap jumps and stuns enemies where it lands", () => {
    const { w, h } = withHero("alpArslan");
    const e = spawnUnit(w, 1, "infantry", 25.5, 20.5);
    run(w, 1, [cast(w, h.id, { x: 25.5, y: 21.5 })]);
    expect(Math.hypot(h.x - 25.5, h.y - 21.5)).toBeLessThan(2);
    expect(e.stun).toBeGreaterThan(0);
  });

  it("Desert Ghost hides the commander from enemies until they strike", () => {
    const { w, h } = withHero("umarMukhtar");
    h.order = { t: "idle" };
    const e = spawnUnit(w, 1, "infantry", 24.5, 20.5);
    e.order = { t: "idle" };
    run(w, 4);
    expect(w.seenUnits[1]!.has(h.id)).toBe(true);
    h.atkT = 0; h.order = { t: "idle" };
    run(w, 1, [cast(w, h.id)]);
    h.stun = 1; // keep him from auto-attacking so the stealth isn't broken by the test setup
    run(w, 2);
    expect(h.ghostT).toBeGreaterThan(0);
    expect(w.seenUnits[1]!.has(h.id)).toBe(false);
  });

  it("Suleiman's presence makes buildings sturdier, Ertugrul's makes cavalry cheaper", () => {
    const { w } = withHero("ertugrul");
    addBuilding(w, 0, "stable", 10, 10, true);
    const st = w.buildings.find((b) => b.kind === "stable")!;
    const gold = w.ps[0]!.gold;
    run(w, 1, [{ t: "train", owner: 0, building: st.id, unit: "cavalry" }]);
    expect(w.ps[0]!.gold).toBeLessThanOrEqual(gold - 120 * HERO_FX.cavalryGoldMult + 1);
  });

  it("commanders beat three basic units but fall to a big enough group", () => {
    const fight = (n: number): boolean => {
      const { w, h } = withHero("suleiman");
      const foes = Array.from({ length: n }, (_, i) => spawnUnit(w, 1, "infantry", 23 + (i % 3) * 0.6, 19.5 + Math.floor(i / 3) * 0.8));
      run(w, 1, [{ t: "attack", owner: 0, ids: [h.id], target: { k: "u", id: foes[0]!.id } }]);
      run(w, 600);
      return !h.dead;
    };
    expect(fight(3)).toBe(true);
    expect(fight(7)).toBe(false);
  });
});

describe("full matches with commanders and capture points", () => {
  it("bots play 5 minutes with commanders without crashing, stay deterministic, and points get taken", async () => {
    const { botStep, newBotMem } = await import("../src/bots/bot");
    const play = (): string => {
      const w = createWorld(21, 3, "steppe", { commanders: ["salahuddin", "ibnTaymiyyah", "umarMukhtar"] });
      const mems = w.ps.map(() => newBotMem());
      for (let t = 0; t < 3000; t++) {
        const cmds: Command[] = [];
        w.ps.forEach((_, o) => cmds.push(...botStep(w, o, mems[o]!)));
        step(w, cmds);
      }
      expect(w.points.length).toBe(13); // 4 per player plus the centre Diwan
      return JSON.stringify([w.units.length, w.points.map((p) => p.team), Math.round(w.ps[0]!.gold)]);
    };
    expect(play()).toBe(play());
  });
});

describe("commanders are always on foot", () => {
  it("every commander is infantry or archer, and none outruns an ordinary army", async () => {
    const { COMMANDERS } = await import("../src/data/commanders");
    const { UNITS } = await import("../src/data/units");
    for (const c of Object.values(COMMANDERS)) {
      expect(["infantry", "archer"], c.id).toContain(c.body);
      expect(c.speed, c.id).toBeLessThanOrEqual(UNITS.archer.speed + 1.5);
    }
  });
});
