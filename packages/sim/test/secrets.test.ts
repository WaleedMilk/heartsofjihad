import { describe, expect, it } from "vitest";
import { ALL_COMMANDER_IDS, COMMANDER_IDS, COMMANDERS, HERO_FX } from "../src/data/commanders";
import { AGENT_NAME, SECRETS, unlockFor } from "../src/data/secrets";
import { spawnHero } from "../src/systems/commanders";
import { FLAG, snapshotFor, step, UNIT_FLOATS } from "../src/world";
import { addBuilding, addVein, rows, spawnUnit, testWorld } from "./helpers";
import type { Command, World } from "../src/types";
import type { CommanderId } from "../src/data/commanders";

const run = (w: World, ticks: number, cmds: Command[] = []): void => { for (let i = 0; i < ticks; i++) step(w, i === 0 ? cmds : []); };
const field = (c0: CommanderId): { w: World; hero: ReturnType<typeof spawnHero> & object } => {
  const w = testWorld(rows(80, 40));
  w.ps[0]!.commander = c0;
  const hero = spawnHero(w, 0)!;
  hero.x = 20.5; hero.y = 20.5;
  return { w, hero };
};

describe("secret commanders and cheat codes", () => {
  it("are not in the public pickers or random pools but are in the snapshot index", () => {
    expect(COMMANDER_IDS).not.toContain("agent");
    expect(ALL_COMMANDER_IDS).toContain("agent");
    expect(ALL_COMMANDER_IDS).toContain("ahmadRaza");
    const { w } = field("agent");
    const s = snapshotFor(w, 0);
    expect(s.heroes[0]).toBe(ALL_COMMANDER_IDS.indexOf("agent") + 1);
  });
  it("codes are case and space insensitive and unlock the right commander", () => {
    expect(unlockFor("The Matrix")?.commander).toBe("agent");
    expect(unlockFor("  YOU SHALL NOT PASS ")?.commander).toBe("ahmadRaza");
    expect(unlockFor("open sesame")).toBeNull();
    expect(SECRETS.length).toBe(2);
    expect(COMMANDERS.agent.name).toBe(AGENT_NAME);
  });
});

describe("the Agent", () => {
  it("is fragile: one tower or two archers kill him fast", () => {
    const { w, hero } = field("agent");
    expect(hero.hp).toBeLessThan(15);
    const e = spawnUnit(w, 1, "archer", 20.5, 26);
    hero.stun = 10; // pinned down, so the test measures damage rather than his running away
    run(w, 1, [{ t: "attack", owner: 1, ids: [e.id], target: { k: "u", id: hero.id } }]);
    run(w, 40);
    expect(hero.dead).toBe(true);
  });
  it("his units run from any enemy they see and never fight", () => {
    const { w } = field("agent");
    const inf = spawnUnit(w, 0, "infantry", 30.5, 20.5);
    const settler = spawnUnit(w, 0, "settler", 30.5, 22.5);
    const e = spawnUnit(w, 1, "infantry", 36.5, 20.5);
    e.order = { t: "idle" };
    e.hp = 1e6;
    run(w, 30);
    expect(inf.x).toBeLessThan(30);
    expect(settler.x).toBeLessThan(30);
    expect(inf.atkT).toBe(0);
    run(w, 1, [{ t: "attack", owner: 0, ids: [inf.id], target: { k: "u", id: e.id } }]);
    expect(inf.order.t).not.toBe("attack");
    expect(e.hp).toBe(1e6);
  });
  it("other commanders' armies still fight", () => {
    const { w } = field("salahuddin");
    const inf = spawnUnit(w, 0, "infantry", 30.5, 20.5);
    const e = spawnUnit(w, 1, "infantry", 36.5, 20.5);
    e.order = { t: "idle" };
    run(w, 12);
    expect(inf.order.t).toBe("attack");
  });
  it("his settlers mine double gold", () => {
    const dig = (c: CommanderId): number => {
      const w = testWorld(rows(30, 30));
      w.ps[0]!.commander = c;
      addVein(w, 10, 10);
      const s = spawnUnit(w, 0, "settler", 10.5, 12.5);
      run(w, 1, [{ t: "mine", owner: 0, ids: [s.id], vein: 0 }]);
      run(w, 40);
      return s.carry;
    };
    expect(dig("agent") / dig("salahuddin")).toBeGreaterThan(1.8);
  });
  it("Missile Strike lands after a delay and flattens everything within 5 tiles", () => {
    const { w, hero } = field("agent");
    hero.x = 30.5; hero.y = 20.5;
    const near = [spawnUnit(w, 1, "infantry", 40.5, 20.5), spawnUnit(w, 1, "cavalry", 43, 22), spawnUnit(w, 1, "infantry", 38, 18)];
    const far = spawnUnit(w, 1, "infantry", 47.5, 20.5);
    const b = addBuilding(w, 1, "barracks", 41, 19, true);
    for (const u of [...near, far]) { u.order = { t: "idle" }; u.hp = 400; }
    run(w, 1, [{ t: "ability", owner: 0, id: hero.id, x: 40.5, y: 20.5 }]);
    expect(w.strikes).toHaveLength(1);
    expect(w.events.some((e) => e.k === "missile")).toBe(true);
    run(w, Math.floor(HERO_FX.missile.delaySec * 10) - 3);
    expect(near.every((u) => !u.dead)).toBe(true); // still in the air
    run(w, 8);
    expect(near.every((u) => u.dead)).toBe(true);
    expect(far.dead).toBe(false);
    expect(b.dead).toBe(true);
    expect(hero.cd).toBeGreaterThan(30);
  });
  it("Missile Strike cannot reach a faraway base: the target must be within the Agent's leash", () => {
    const { w, hero } = field("agent");
    hero.x = 5.5; hero.y = 5.5;
    run(w, 1, [{ t: "ability", owner: 0, id: hero.id, x: 40.5, y: 20.5 }]); // about 38 tiles away
    expect(w.strikes).toHaveLength(0);
    expect(hero.cd).toBe(0);
    run(w, 1, [{ t: "ability", owner: 0, id: hero.id, x: 5.5 + 17, y: 5.5 }]);
    expect(w.strikes).toHaveLength(1);
  });
  it("the missile sets nearby forest alight", () => {
    const w = testWorld(Array.from({ length: 30 }, () => "t".repeat(30)));
    w.ps[0]!.commander = "agent";
    const hero = spawnHero(w, 0)!;
    hero.x = 12.5; hero.y = 15.5;
    run(w, 1, [{ t: "ability", owner: 0, id: hero.id, x: 15.5, y: 15.5 }]);
    run(w, 25);
    expect(w.ps[0]!.stats.treesBurned).toBeGreaterThan(10);
  });
});

describe("Ahmad Raza Khan", () => {
  it("his force field blocks arrows for him and nearby allies but not melee or far allies", () => {
    const { w, hero } = field("ahmadRaza");
    const ally = spawnUnit(w, 0, "infantry", 22, 20.5);
    const far = spawnUnit(w, 0, "infantry", 40, 20.5);
    const arch = spawnUnit(w, 1, "archer", 22, 26);
    const arch2 = spawnUnit(w, 1, "archer", 40, 26);
    for (const a of [arch, arch2]) a.hp = 1e6;
    run(w, 1, [{ t: "attack", owner: 1, ids: [arch.id], target: { k: "u", id: ally.id } }, { t: "attack", owner: 1, ids: [arch2.id], target: { k: "u", id: far.id } }]);
    run(w, 40);
    expect(ally.hp).toBe(100);
    expect(hero.hp).toBe(280);
    expect(far.hp).toBeLessThan(100);
    // melee still hurts
    const m = spawnUnit(w, 1, "infantry", 21, 21);
    m.hp = 1e6;
    run(w, 1, [{ t: "attack", owner: 1, ids: [m.id], target: { k: "u", id: ally.id } }]);
    run(w, 20);
    expect(ally.hp).toBeLessThan(100);
  });
  it("his laser burns a line of enemies and buildings but spares the sides and friends", () => {
    const { w, hero } = field("ahmadRaza");
    const inLine = [spawnUnit(w, 1, "infantry", 26.5, 20.5), spawnUnit(w, 1, "infantry", 32.5, 20.6)];
    const aside = spawnUnit(w, 1, "infantry", 28.5, 24.5);
    const friend = spawnUnit(w, 0, "infantry", 29.5, 20.5);
    const tooFar = spawnUnit(w, 1, "infantry", 44.5, 20.5);
    const b = addBuilding(w, 1, "barracks", 34, 19, true);
    for (const u of [...inLine, aside, friend, tooFar]) { u.order = { t: "idle" }; u.hp = 150; }
    run(w, 1, [{ t: "ability", owner: 0, id: hero.id, x: 50.5, y: 20.5 }]);
    expect(w.events.some((e) => e.k === "laser" && e.x2 !== undefined)).toBe(true);
    expect(inLine.every((u) => u.dead)).toBe(true);
    expect(aside.hp).toBe(150);
    expect(friend.hp).toBe(150);
    expect(tooFar.hp).toBe(150);
    expect(b.hp).toBeLessThan(b.maxHp);
    expect(hero.cd).toBeGreaterThan(20);
  });
  it("the snapshot flags him healing/attacking for the client and keeps normal rules for random picks", () => {
    const { w } = field("ahmadRaza");
    const s = snapshotFor(w, 0);
    let seen = false;
    for (let i = 0; i < s.units.length; i += UNIT_FLOATS) if (s.units[i + 10]! > 0) seen = true;
    expect(seen).toBe(true);
    void FLAG;
  });
});
