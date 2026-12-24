import { describe, expect, it } from "vitest";
import type { CommanderId } from "../src/data/commanders";
import { POWER_FX, POWERS, powerStart } from "../src/data/leaders";
import { UNITS } from "../src/data/units";
import { SIM_HZ } from "../src/data/world";
import { statsFor } from "../src/stats";
import type { Command, World } from "../src/types";
import { createWorld, snapshotFor, step } from "../src/world";
import { addBuilding, rows, spawnUnit, testWorld } from "./helpers";

const runSec = (w: World, sec: number, cmds: Command[] = []): void => { step(w, cmds); for (let i = 1; i < sec * SIM_HZ; i++) step(w); };
/** a test world where player 0 leads with `c` and both powers are ready */
function led(c: CommanderId): World {
  const w = testWorld(rows(60, 30));
  w.ps[0]!.commander = c;
  w.ps[0]!.powerCd = [0, 0];
  return w;
}
const cast = (w: World, slot: number, extra: Partial<Extract<Command, { t: "power" }>> = {}): void => step(w, [{ t: "power", owner: 0, slot, ...extra }]);

describe("leader powers: cooldowns", () => {
  it("start half cooled down, refuse while cooling, then go on their full cooldown", () => {
    const w = createWorld(1, 2, "steppe", { commanders: ["baybars", null] });
    expect(w.ps[0]!.powerCd).toEqual(powerStart("baybars"));
    expect(w.ps[0]!.powerCd[0]).toBeCloseTo(POWERS.mamlukCharge.cooldownSec / 2);
    expect(w.ps[1]!.powerCd).toEqual([]); // no leader, no powers
    const before = w.ps[0]!.powerCd[0]!;
    step(w, [{ t: "power", owner: 0, slot: 0 }]);
    expect(w.ps[0]!.powerCd[0]!).toBeLessThan(before); // just ticking down: the cast was refused
    w.ps[0]!.powerCd[0] = 0;
    step(w, [{ t: "power", owner: 0, slot: 0 }]);
    expect(w.ps[0]!.powerCd[0]!).toBeCloseTo(POWERS.mamlukCharge.cooldownSec, 0);
    // the viewer sees their own cooldowns in the snapshot, nobody else's
    expect(snapshotFor(w, 0).pw[0]).toBeGreaterThan(100);
    expect(snapshotFor(w, 1).pw).toEqual([]);
  });

  it("a power whose units or buildings are not built yet is refused and keeps its charge", () => {
    const w = led("alpArslan");
    cast(w, 1); // Steppe Riders: horse archers arrive with Alp Arslan in B3
    expect(w.ps[0]!.powerCd[1]).toBe(0);
  });
});

describe("leader powers: effects", () => {
  it("Rally the Army heals every unit 30% over 10 s", () => {
    const w = led("salahuddin");
    const a = spawnUnit(w, 0, "infantry", 10, 10);
    a.hp = 20;
    cast(w, 1);
    runSec(w, POWER_FX.rally.sec + 1);
    expect(a.hp).toBeCloseTo(20 + UNITS.infantry.hp * POWER_FX.rally.healFraction, 0);
  });

  it("Firestorm burns everyone in the area, lights the forest there, and burns out", async () => {
    const { T } = await import("../src/data/terrain");
    for (const fire of [true, false]) {
      const w = led("salahuddin");
      w.fire = fire;
      w.explored[0]!.fill(1);
      for (let x = 22; x < 25; x++) w.map.tiles[10 * w.map.w + x] = T.FOREST;
      const foe = spawnUnit(w, 1, "infantry", 20.5, 10.5);
      const own = spawnUnit(w, 0, "infantry", 21, 11);
      const far = spawnUnit(w, 1, "infantry", 40.5, 10.5);
      for (const u of [foe, own, far]) { u.stun = 100; u.order = { t: "idle" }; }
      cast(w, 0, { x: 21, y: 10.5 });
      expect(w.ps[0]!.powerCd[0], String(fire)).toBeGreaterThan(100);
      runSec(w, 2);
      expect(foe.hp).toBeLessThan(100 - POWER_FX.firestorm.dps * 1.5);
      expect(own.hp).toBeGreaterThan(foe.hp); // his own men burn too, at his lower fire rate
      expect(far.hp).toBe(100);
      // forest inside catches only with the Fire option on; the blaze itself burns either way
      expect(w.map.tiles[10 * w.map.w + 22] !== T.FOREST, String(fire)).toBe(fire);
      runSec(w, POWER_FX.firestorm.sec);
      expect(w.blazes).toEqual([]);
      // and the snapshot carries it only while it burns
      expect(snapshotFor(w, 1).bz).toEqual([]);
    }
  });

  it("men left to themselves walk out of a blaze; a unit the player ordered to stand keeps its order; bots dodge", async () => {
    const { dodgeBlazes } = await import("../src/bots/powers");
    const w = led("salahuddin");
    w.explored[0]!.fill(1);
    const idle = spawnUnit(w, 1, "infantry", 30.5, 10.5);
    const held = spawnUnit(w, 1, "infantry", 31, 11.5);
    const target = spawnUnit(w, 0, "infantry", 31.8, 11.5);
    target.stun = 100;
    idle.order = { t: "idle" };
    step(w, [{ t: "attack", owner: 1, ids: [held.id], target: { k: "u", id: target.id } }]);
    cast(w, 0, { x: 30.5, y: 11 });
    runSec(w, 3);
    expect(Math.hypot(idle.x - 30.5, idle.y - 11)).toBeGreaterThan(POWERS.firestorm.radius);
    expect(Math.hypot(held.x - 30.5, held.y - 11)).toBeLessThan(POWERS.firestorm.radius);
    // a bot orders its men out, even ones on explicit orders
    const out = dodgeBlazes(w, 1);
    expect(out.some((c) => c.t === "move" && c.ids.includes(held.id))).toBe(true);
  });

  it("Firestorm needs ground the caster has explored", () => {
    const w = led("salahuddin");
    w.explored[0]!.fill(0);
    cast(w, 0, { x: 30, y: 10 });
    expect(w.ps[0]!.powerCd[0]).toBe(0);
    expect(w.blazes).toEqual([]);
  });

  it("Mamluk Charge speeds riders only, and their charges hit harder", () => {
    const w = led("baybars");
    const cav = spawnUnit(w, 0, "cavalry", 5, 5);
    const inf = spawnUnit(w, 0, "infantry", 5, 15);
    cast(w, 0);
    expect(cav.chargeT).toBeGreaterThan(7);
    expect(inf.chargeT).toBe(0);
    // a rider under the charge covers more ground in a second
    const fresh = led("baybars");
    const slow = spawnUnit(fresh, 0, "cavalry", 5, 5);
    for (const [world, u] of [[w, cav], [fresh, slow]] as const) step(world, [{ t: "move", owner: 0, ids: [u.id], x: 50.5, y: 5.5, formation: "line" }]);
    runSec(w, 1); runSec(fresh, 1);
    expect(cav.x - 5).toBeGreaterThan((slow.x - 5) * 1.3);
  });

  it("Remount heals riders 40% at once, not foot soldiers", () => {
    const w = led("baybars");
    const cav = spawnUnit(w, 0, "cavalry", 5, 5);
    const inf = spawnUnit(w, 0, "infantry", 5, 15);
    cav.hp = 10; inf.hp = 10;
    cast(w, 1);
    expect(cav.hp).toBeCloseTo(10 + UNITS.cavalry.hp * POWER_FX.remount.healFraction, 0);
    expect(inf.hp).toBe(10);
  });

  it("Kanuni Order repairs buildings and speeds training for 20 s", () => {
    const w = led("suleiman");
    w.ps[0]!.gold = 5000; w.ps[0]!.wood = 5000;
    const b = addBuilding(w, 0, "barracks", 20, 10, true);
    b.hp = b.maxHp / 2;
    cast(w, 0);
    expect(b.hp).toBeCloseTo(b.maxHp * (0.5 + POWER_FX.kanuniOrder.repairFraction), 0);
    const plain = led("suleiman");
    plain.ps[0]!.gold = 5000; plain.ps[0]!.wood = 5000;
    const b2 = addBuilding(plain, 0, "barracks", 20, 10, true);
    for (const [world, bb] of [[w, b], [plain, b2]] as const) { step(world, [{ t: "train", owner: 0, building: bb.id, unit: "infantry" }]); runSec(world, 5); }
    expect(b.queue[0]!.left).toBeLessThan(b2.queue[0]!.left);
  });

  it("Janissary Levy brings four Janissaries out of one of his barracks at once", () => {
    const w = led("suleiman");
    const bar = addBuilding(w, 0, "barracks", 20, 10, true);
    const theirs = addBuilding(w, 1, "barracks", 40, 10, true);
    cast(w, 1, { target: theirs.id });
    expect(w.ps[0]!.powerCd[1]).toBe(0); // not his
    cast(w, 1, { target: bar.id });
    const jan = w.units.filter((u) => u.owner === 0 && u.kind === "janissary");
    expect(jan.length).toBe(POWER_FX.janissaryLevy.count);
    for (const u of jan) expect(Math.hypot(u.x - 21, u.y - 11)).toBeLessThan(4);
    expect(w.ps[0]!.powerCd[1]).toBeGreaterThan(200);
  });

  it("Vanish hides the army from the enemy until a unit attacks, with no first-shot bonus", () => {
    const w = led("umarMukhtar");
    const a = spawnUnit(w, 0, "archer", 20, 10);
    spawnUnit(w, 1, "infantry", 24, 10).order = { t: "idle" };
    a.order = { t: "idle" };
    runSec(w, 1);
    expect(w.seenUnits[1]!.has(a.id)).toBe(true);
    a.atkT = 0; a.stun = 1; // hold fire for a moment (a shot just fired would break the stealth at once)
    cast(w, 0);
    runSec(w, 0.5);
    expect(a.ghostT).toBeGreaterThan(10);
    expect(w.seenUnits[1]!.has(a.id)).toBe(false);
    runSec(w, 3); // it shoots and is revealed, at normal strength
    expect(a.ghostT).toBe(0);
    expect(a.markMult).toBe(1);
  });

  it("Embassy stops enemies in the area from attacking for 10 s", () => {
    const w = led("harun");
    const mine = spawnUnit(w, 0, "infantry", 20, 10);
    const foe = spawnUnit(w, 1, "infantry", 21, 10);
    const far = spawnUnit(w, 1, "infantry", 50, 25);
    step(w, [{ t: "attack", owner: 1, ids: [foe.id], target: { k: "u", id: mine.id } }]);
    mine.stun = 100; // our own unit stands still and does not fight back
    cast(w, 1, { x: 21, y: 10 });
    expect(foe.truceT).toBeGreaterThan(9);
    expect(far.truceT).toBe(0);
    const hp = mine.hp;
    runSec(w, POWER_FX.embassy.sec - 1);
    expect(mine.hp).toBe(hp); // the envoy's truce holds
    runSec(w, 4);
    expect(mine.hp).toBeLessThan(statsFor(w, mine).hp); // and then it lapses: idle soldiers pick the fight back up
  });
});

describe("bots and leader powers", () => {
  it("normal bots cast their leaders' powers during a match, and only when ready", async () => {
    const { botStep, newBotMem } = await import("../src/bots/bot");
    const w = createWorld(2, 2, "steppe", { commanders: ["suleiman", "salahuddin"] });
    const mems = [newBotMem("normal"), newBotMem("normal")];
    const casts: Array<Extract<Command, { t: "power" }>> = [];
    for (let t = 0; t < 20 * 60 * SIM_HZ && w.winnerTeam === null; t++) {
      const cmds = [...botStep(w, 0, mems[0]!), ...botStep(w, 1, mems[1]!)];
      for (const c of cmds) if (c.t === "power") { expect(w.ps[c.owner]!.powerCd[c.slot]).toBe(0); casts.push(c); }
      step(w, cmds);
    }
    expect(casts.length).toBeGreaterThan(0);
  }, 60_000);
});

describe("Supply Cache", () => {
  it("drops a finished camp on explored ground no other player holds", () => {
    const w = led("umarMukhtar");
    w.noBorders = false;
    cast(w, 1, { x: 30.5, y: 15.5 });
    expect(w.ps[0]!.powerCd[1]).toBe(0); // unexplored: refused
    for (let x = 0; x < 60; x++) for (let y = 0; y < 30; y++) w.explored[0]![y * 60 + x] = 1;
    cast(w, 1, { x: 58.5, y: 28.5 });
    expect(w.ps[0]!.powerCd[1]).toBe(0); // the enemy's Citadel ground: refused
    cast(w, 1, { x: 30.5, y: 15.5 });
    const camp = w.buildings.find((b) => b.owner === 0 && b.kind === "camp");
    expect(camp?.built).toBe(true);
    expect(camp?.hp).toBe(camp?.maxHp);
    expect(w.ps[0]!.powerCd[1]).toBeGreaterThan(100);
  });
});
