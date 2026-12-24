import { describe, expect, it } from "vitest";
import { botStep, newBotMem } from "../src/bots/bot";
import { COMMANDER_IDS } from "../src/data/commanders";
import { LEADERS, POWERS, mayUseBuilding, trainsAt } from "../src/data/leaders";
import { queueTrain, startBuilding } from "../src/systems/economy";
import type { Command } from "../src/types";
import { createWorld, step } from "../src/world";
import { T } from "../src/data/terrain";
import { addBuilding, rows, spawnUnit, testWorld } from "./helpers";

describe("leader doctrines", () => {
  it("every public leader has a doctrine and two distinct powers; easter eggs and no leader have none", () => {
    for (const id of COMMANDER_IDS) {
      const l = LEADERS[id]!;
      expect(l.doctrine.length, id).toBeGreaterThan(20);
      expect(l.powers[0]).not.toBe(l.powers[1]);
      for (const p of l.powers) expect(POWERS[p].cooldownSec, p).toBeGreaterThanOrEqual(120);
    }
    expect(LEADERS.agent).toBeUndefined();
    expect(LEADERS.ahmadRaza).toBeUndefined();
  });

  it("what a leader gives up is refused by the sim; everyone else keeps the shared roster", () => {
    // Alp Arslan raises no palisades or archer towers
    expect(mayUseBuilding("alpArslan", "archerTower")).toBe(false);
    expect(mayUseBuilding("alpArslan", "palisade")).toBe(false);
    expect(mayUseBuilding(null, "archerTower")).toBe(true);
    expect(mayUseBuilding("baybars", "archerTower")).toBe(true);
    // Salahuddin's workshop trains naphtha throwers instead of mangonels; Baybars has no shield soldiers
    expect(trainsAt("salahuddin", "workshop")).toEqual(["naphtha"]);
    expect(trainsAt(null, "workshop")).toEqual(["mangonel"]);
    expect(trainsAt("baybars", "barracks")).not.toContain("shieldman");
    expect(trainsAt("suleiman", "barracks")).toContain("shieldman");

    const w = testWorld(rows(60, 30));
    for (const p of w.ps) { p.gold = 5000; p.wood = 5000; }
    w.ps[0]!.commander = "alpArslan";
    w.ps[1]!.commander = "baybars";
    w.noBorders = true;
    expect(startBuilding(w, 0, "archerTower", 10, 10)).toBeNull();
    expect(startBuilding(w, 1, "archerTower", 40, 10)).not.toBeNull();
    const bar = addBuilding(w, 1, "barracks", 40, 20, true);
    expect(queueTrain(w, 1, bar.id, "shieldman")).toBe(false);
    expect(queueTrain(w, 1, bar.id, "infantry")).toBe(true);
  });

  it("bots follow their leader's doctrine: no archer towers for Alp Arslan, no mangonels for Salahuddin", () => {
    const w = createWorld(4, 2, "steppe", { commanders: ["alpArslan", "salahuddin"] });
    const mems = [newBotMem("hard"), newBotMem("hard")];
    const asked: Command[] = [];
    for (let t = 0; t < 9000 && w.winnerTeam === null; t++) {
      const cmds = [...botStep(w, 0, mems[0]!), ...botStep(w, 1, mems[1]!)];
      asked.push(...cmds);
      step(w, cmds);
    }
    const built = (o: number, k: string): boolean => asked.some((c) => c.t === "build" && c.owner === o && c.kind === k);
    expect(built(0, "archerTower")).toBe(false);
    expect(built(0, "palisade")).toBe(false);
    expect(asked.some((c) => c.t === "train" && c.owner === 1 && c.unit === "mangonel")).toBe(false);
    // and they still build an army
    expect(w.ps[0]!.stats.kills + w.ps[1]!.stats.kills).toBeGreaterThan(0);
  }, 60_000);
});

describe("Baybars", () => {
  const baybars = () => {
    const w = testWorld(rows(60, 30));
    for (const p of w.ps) { p.gold = 5000; p.wood = 5000; }
    w.ps[0]!.commander = "baybars";
    w.noBorders = true;
    return w;
  };

  it("trains riders and mounted archers at the Citadel, and Mamluk knights without the Armoury", () => {
    const w = baybars();
    const cit = addBuilding(w, 0, "citadel", 10, 10, true);
    const other = addBuilding(w, 1, "citadel", 40, 10, true);
    for (const k of ["cavalry", "knight", "horseArcher"] as const) expect(queueTrain(w, 0, cit.id, k), k).toBe(true);
    expect(queueTrain(w, 1, other.id, "cavalry")).toBe(false); // everyone else trains settlers there
    const st = addBuilding(w, 1, "stable", 40, 20, true);
    expect(queueTrain(w, 1, st.id, "knight")).toBe(false); // others still need Knight's Stables
    expect(queueTrain(w, 1, st.id, "horseArcher")).toBe(false); // and have no mounted archers
  });

  it("mounted archers shoot from range, count as riders, and never build up a melee charge", async () => {
    const { UNITS, charges, isMounted } = await import("../src/data/units");
    expect(UNITS.horseArcher.range).toBeGreaterThan(1);
    expect(isMounted("horseArcher")).toBe(true);
    expect(charges("horseArcher")).toBe(false);
    expect(charges("cavalry")).toBe(true);
    const w = baybars();
    const ha = spawnUnit(w, 0, "horseArcher", 5.5, 5.5);
    step(w, [{ t: "move", owner: 0, ids: [ha.id], x: 40.5, y: 5.5, formation: "line" }]);
    for (let i = 0; i < 20; i++) step(w);
    expect(ha.runDist).toBe(0);
    expect(ha.x).toBeGreaterThan(15); // fast, like cavalry
  });

  it("lays roads at half cost from farther away; his archer towers are weaker", async () => {
    const { ECONOMY } = await import("../src/data/combat");
    const { BUILDINGS } = await import("../src/data/buildings");
    const road = (c: "baybars" | null): { spent: number; walked: number } => {
      const w = testWorld(rows(60, 30));
      w.ps[0]!.commander = c; w.ps[0]!.wood = 1000; w.noBorders = true;
      const s = spawnUnit(w, 0, "settler", 5.5, 5.5);
      step(w, [{ t: "road", owner: 0, ids: [s.id], tiles: [8, 5, 9, 5, 10, 5, 11, 5] }]);
      for (let i = 0; i < 80; i++) step(w);
      return { spent: 1000 - w.ps[0]!.wood, walked: s.x - 5.5 };
    };
    const mine = road("baybars"), plain = road(null);
    expect(plain.spent).toBeCloseTo(4 * ECONOMY.roadCostWood);
    expect(mine.spent).toBeCloseTo(2 * ECONOMY.roadCostWood);
    expect(mine.walked).toBeLessThan(plain.walked);
    const w = baybars();
    const t0 = addBuilding(w, 0, "archerTower", 10, 10, true);
    const t1 = addBuilding(w, 1, "archerTower", 40, 10, true);
    expect(t0.maxHp).toBeCloseTo(BUILDINGS.archerTower.hp * 0.75);
    expect(t1.maxHp).toBe(BUILDINGS.archerTower.hp);
  });
});

describe("every unit kind is in every per-kind table", () => {
  it("has finite stats, building damage, vision, train time and terrain speeds", async () => {
    const { UNIT_KINDS, UNITS } = await import("../src/data/units");
    const { COMBAT, VISION } = await import("../src/data/combat");
    const { TRAIN_SEC } = await import("../src/data/buildings");
    const { MOVE_MULT } = await import("../src/data/terrain");
    for (const k of UNIT_KINDS) {
      for (const v of [UNITS[k].hp, UNITS[k].dps, COMBAT.vsBuildings[k], VISION.unit[k], TRAIN_SEC[k]]) expect(Number.isFinite(v), k).toBe(true);
      for (const row of Object.values(MOVE_MULT)) expect(Number.isFinite(row[k]), k).toBe(true);
    }
  });
});

describe("Salahuddin", () => {
  const salah = (fire = true) => {
    const w = testWorld(rows(60, 30));
    for (const p of w.ps) { p.gold = 5000; p.wood = 5000; }
    w.ps[0]!.commander = "salahuddin";
    w.noBorders = true;
    w.fire = fire;
    return w;
  };

  it("trains naphtha throwers at the workshop instead of mangonels, and only he raises wells", () => {
    const w = salah();
    const ws = addBuilding(w, 0, "workshop", 10, 10, true);
    const other = addBuilding(w, 1, "workshop", 40, 10, true);
    expect(queueTrain(w, 0, ws.id, "naphtha")).toBe(true);
    expect(queueTrain(w, 0, ws.id, "mangonel")).toBe(false);
    expect(queueTrain(w, 1, other.id, "naphtha")).toBe(false);
    expect(startBuilding(w, 0, "well", 20, 20)).not.toBeNull();
    expect(startBuilding(w, 1, "well", 45, 20)).toBeNull();
    expect(mayUseBuilding(null, "well")).toBe(false);
  });

  it("his troops take less damage from fire", () => {
    const w = salah();
    const mine = spawnUnit(w, 0, "infantry", 10.5, 10.5);
    const theirs = spawnUnit(w, 1, "infantry", 30.5, 10.5);
    // both stand on burning ground, too far apart to fight
    for (const u of [mine, theirs]) { u.order = { t: "idle" }; u.stun = 100; w.map.tiles[10 * w.map.w + Math.floor(u.x)] = T.BURNING; }
    for (let i = 0; i < 20; i++) step(w);
    const lostMine = 100 - mine.hp, lostTheirs = 100 - theirs.hp;
    expect(lostTheirs).toBeGreaterThan(0);
    expect(lostMine).toBeCloseTo(lostTheirs * LEADERS.salahuddin!.rules!.fireTakenMult!, 1);
  });

  it("naphtha pots splash nearby enemies and set them alight; with Fire off they only hurt", () => {
    for (const fire of [true, false]) {
      const w = salah(fire);
      const n = spawnUnit(w, 0, "naphtha", 10.5, 10.5);
      const a = spawnUnit(w, 1, "infantry", 14.5, 10.5);
      const b = spawnUnit(w, 1, "infantry", 15.3, 10.5);
      for (const u of [a, b]) { u.stun = 100; u.order = { t: "idle" }; }
      step(w, [{ t: "attack", owner: 0, ids: [n.id], target: { k: "u", id: a.id } }]);
      for (let i = 0; i < 20; i++) step(w);
      expect(a.hp, String(fire)).toBeLessThan(100);
      expect(b.hp, String(fire)).toBeLessThan(100); // splash
      expect(a.burn > 0, String(fire)).toBe(fire);
    }
  });

  it("wells put out burning forest and burning men nearby; with Fire off they heal his units instead", async () => {
    const { T: TER } = await import("../src/data/terrain");
    const { WELL } = await import("../src/data/combat");
    const w = salah(true);
    addBuilding(w, 0, "well", 20, 10, true);
    const i = 10 * w.map.w + 22;
    w.map.tiles[i] = TER.BURNING; w.active.add(i); w.tileTimer[i] = 20;
    const far = 10 * w.map.w + 40;
    w.map.tiles[far] = TER.BURNING; w.active.add(far); w.tileTimer[far] = 20;
    const u = spawnUnit(w, 0, "infantry", 21.5, 11.5);
    u.burn = 3; u.order = { t: "idle" };
    step(w);
    expect(w.map.tiles[i]).toBe(TER.FOREST);
    expect(w.map.tiles[far]).not.toBe(TER.FOREST);
    expect(u.burn).toBe(0);

    const off = salah(false);
    addBuilding(off, 0, "well", 20, 10, true);
    const hurt = spawnUnit(off, 0, "infantry", 21.5, 11.5);
    const foe = spawnUnit(off, 1, "infantry", 22.5, 12.5);
    hurt.hp = 40; foe.hp = 40; hurt.stun = 100; foe.stun = 100;
    for (let k = 0; k < 20; k++) step(off);
    expect(hurt.hp).toBeCloseTo(40 + WELL.healPerSec * 2, 0);
    expect(foe.hp).toBe(40);
  });
});

describe("Suleiman", () => {
  const sul = () => {
    const w = testWorld(rows(60, 30));
    for (const p of w.ps) { p.gold = 5000; p.wood = 5000; }
    w.ps[0]!.commander = "suleiman";
    w.noBorders = true;
    return w;
  };

  it("trains Janissaries at the barracks and bombards at the workshop; only he raises gun batteries", () => {
    const w = sul();
    const bar = addBuilding(w, 0, "barracks", 10, 10, true);
    const ws = addBuilding(w, 0, "workshop", 10, 14, true);
    const otherBar = addBuilding(w, 1, "barracks", 40, 10, true);
    expect(queueTrain(w, 0, bar.id, "janissary")).toBe(true);
    expect(queueTrain(w, 0, ws.id, "bombard")).toBe(true);
    expect(queueTrain(w, 0, ws.id, "mangonel")).toBe(true);
    expect(queueTrain(w, 1, otherBar.id, "janissary")).toBe(false);
    expect(startBuilding(w, 0, "battery", 20, 20)).not.toBeNull();
    expect(startBuilding(w, 1, "battery", 45, 20)).toBeNull();
  });

  it("pays 15% more gold for soldiers (not settlers), and his soldiers march 10% slower", async () => {
    const { UNITS } = await import("../src/data/units");
    const { statsFor } = await import("../src/stats");
    const w = sul();
    const bar = addBuilding(w, 0, "barracks", 10, 10, true);
    const cit = w.buildings.find((b) => b.owner === 0 && b.kind === "citadel")!;
    const g0 = w.ps[0]!.gold;
    queueTrain(w, 0, bar.id, "infantry");
    expect(g0 - w.ps[0]!.gold).toBe(Math.round(UNITS.infantry.costGold * 1.15));
    const g1 = w.ps[0]!.gold;
    queueTrain(w, 0, cit.id, "settler");
    expect(g1 - w.ps[0]!.gold).toBe(UNITS.settler.costGold);
    const inf = spawnUnit(w, 0, "infantry", 5.5, 5.5), set = spawnUnit(w, 0, "settler", 6.5, 5.5), theirs = spawnUnit(w, 1, "infantry", 30.5, 20.5);
    expect(statsFor(w, inf).speed).toBeCloseTo(statsFor(w, theirs).speed * 0.9);
    expect(statsFor(w, set).speed).toBe(UNITS.settler.speed);
  });

  it("his riders build up no charge; musket balls are not arrows", async () => {
    const { notArrow } = await import("../src/data/units");
    expect(notArrow("janissary")).toBe(true);
    expect(notArrow("archer")).toBe(false);
    const w = sul();
    const mine = spawnUnit(w, 0, "cavalry", 5.5, 5.5);
    const theirs = spawnUnit(w, 1, "cavalry", 5.5, 15.5);
    step(w, [{ t: "move", owner: 0, ids: [mine.id], x: 40.5, y: 5.5, formation: "line" }, { t: "move", owner: 1, ids: [theirs.id], x: 40.5, y: 15.5, formation: "line" }]);
    for (let i = 0; i < 15; i++) step(w);
    expect(mine.runDist).toBe(0);
    expect(theirs.runDist).toBeGreaterThan(3);
  });

  it("gun batteries shell seen enemy buildings in range, paying gold per shell, and fall silent when broke", async () => {
    const { BATTERY } = await import("../src/data/combat");
    const w = sul();
    const bat = addBuilding(w, 0, "battery", 20, 10, true);
    const target = addBuilding(w, 1, "barracks", 30, 10, true);
    const foe = spawnUnit(w, 1, "infantry", 23.5, 13.5); foe.stun = 1000; foe.order = { t: "idle" };
    for (let x = 18; x < 34; x++) for (let y = 6; y < 16; y++) w.explored[0]![y * w.map.w + x] = 1;
    spawnUnit(w, 0, "infantry", 28.5, 8.5).stun = 1000; // a spotter so the barracks is in sight
    const hp = target.hp;
    let shells = 0, paid = 0;
    for (let i = 0; i < BATTERY.reloadSec * 10 * 2 + 5; i++) {
      const g = w.ps[0]!.gold;
      w.events = [];
      step(w);
      const n = w.events.filter((e) => e.k === "shell").length;
      shells += n;
      if (n) paid += g - w.ps[0]!.gold;
    }
    expect(shells).toBeGreaterThanOrEqual(2);
    expect(paid).toBeGreaterThanOrEqual(shells * BATTERY.shellGold - 1);
    expect(target.hp).toBeLessThan(hp - BATTERY.damage);
    expect(foe.hp).toBe(100); // never at men
    w.ps[0]!.gold = 0;
    const h2 = target.hp;
    for (let i = 0; i < 40; i++) step(w);
    expect(target.hp).toBe(h2);
    void bat;
  });
});

describe("Umar Mukhtar", () => {
  const umar = (borders = false) => {
    const w = testWorld(rows(60, 30));
    for (const p of w.ps) { p.gold = 5000; p.wood = 5000; }
    w.ps[0]!.commander = "umarMukhtar";
    w.noBorders = !borders;
    return w;
  };

  it("camps in place of flags, riflemen at the barracks, no workshop; a rifle bullet is no arrow", async () => {
    const { notArrow } = await import("../src/data/units");
    expect(mayUseBuilding("umarMukhtar", "flag")).toBe(false);
    expect(mayUseBuilding("umarMukhtar", "workshop")).toBe(false);
    expect(mayUseBuilding("umarMukhtar", "camp")).toBe(true);
    expect(mayUseBuilding(null, "camp")).toBe(false);
    expect(trainsAt("umarMukhtar", "barracks")).toContain("rifleman");
    expect(trainsAt(null, "barracks")).not.toContain("rifleman");
    expect(notArrow("rifleman")).toBe(true);
    const w = umar();
    const bar = addBuilding(w, 0, "barracks", 10, 10, true);
    expect(queueTrain(w, 0, bar.id, "rifleman")).toBe(true);
    expect(startBuilding(w, 0, "flag", 20, 20)).toBeNull();
    expect(startBuilding(w, 1, "camp", 40, 20)).toBeNull();
  });

  it("a camp goes anywhere no other player holds, needs no link home, and claims ground once built", async () => {
    const { TERRITORY } = await import("../src/data/territory");
    const { ensureTerritory } = await import("../src/systems/territory");
    const w = umar(true);
    // far outside his borders and nowhere near a flag of his: fine for a camp, refused for anyone's flag
    expect(startBuilding(w, 1, "flag", 30, 15)).toBeNull();
    const camp = startBuilding(w, 0, "camp", 30, 15);
    expect(camp).not.toBeNull();
    expect(startBuilding(w, 0, "camp", 58, 28)).toBeNull(); // on the enemy's Citadel ground
    camp!.built = true;
    ensureTerritory(w);
    expect(startBuilding(w, 0, "camp", 32, 15)).toBeNull(); // too close to his other camp
    expect(w.territory[15 * 60 + 30 + TERRITORY.campRadius - 1]).toBe(0);
    expect(w.territory[15 * 60 + 30 + TERRITORY.campRadius + 2]).toBe(-1);
  });

  it("enemies see his camps only from close by", () => {
    const w = umar();
    const camp = addBuilding(w, 0, "camp", 30, 15, true);
    const scout = spawnUnit(w, 1, "infantry", 36.5, 15.5);
    scout.stun = 1000;
    step(w); step(w); step(w);
    expect(w.fog[1]![15 * 60 + 30]).toBe(1); // the tile is in plain sight
    expect(w.seenBuildings[1]!.has(camp.id)).toBe(false);
    scout.x = 32.5;
    step(w); step(w); step(w);
    expect(w.seenBuildings[1]!.has(camp.id)).toBe(true);
  });

  it("his units hide on dunes as everyone hides in forest, and lie in ambush there", () => {
    const map = rows(60, 30);
    map[10] = "s".repeat(20) + "d".repeat(10) + "s".repeat(30);
    const w = testWorld(map);
    w.ps[0]!.commander = "umarMukhtar";
    const mine = spawnUnit(w, 0, "rifleman", 22.5, 10.5);
    const plain = spawnUnit(w, 1, "infantry", 25.5, 10.5); // not his: dunes do not hide it
    const watcher = spawnUnit(w, 1, "archer", 27.5, 10.5);
    const watcher0 = spawnUnit(w, 0, "archer", 28.5, 12.5);
    for (const u of [mine, plain, watcher, watcher0]) { u.stun = 1000; u.order = { t: "idle" }; }
    step(w); step(w); step(w);
    expect(w.seenUnits[1]!.has(mine.id)).toBe(false);
    expect(w.seenUnits[0]!.has(plain.id)).toBe(true);
    watcher.x = 23.5;
    step(w); step(w); step(w);
    expect(w.seenUnits[1]!.has(mine.id)).toBe(true);
  });

  it("his Citadels have reduced health", async () => {
    const { BUILDINGS } = await import("../src/data/buildings");
    const w = umar();
    const c = addBuilding(w, 0, "citadel", 20, 10, true);
    const o = addBuilding(w, 1, "citadel", 40, 10, true);
    expect(c.maxHp).toBe(BUILDINGS.citadel.hp * LEADERS.umarMukhtar!.rules!.citadelHpMult!);
    expect(o.maxHp).toBe(BUILDINGS.citadel.hp);
    // the starting Citadel too, though it stands before the leaders are handed out
    const m = createWorld(2, 2, "steppe", { commanders: ["umarMukhtar", "baybars"] });
    const start = m.buildings.find((b) => b.owner === 0 && b.kind === "citadel")!;
    expect(start.maxHp).toBe(BUILDINGS.citadel.hp * LEADERS.umarMukhtar!.rules!.citadelHpMult!);
    expect(start.hp).toBe(start.maxHp);
  });

  it("a torched camp burns down in seconds; with Fire off it cannot be torched", () => {
    const w = umar();
    const camp = addBuilding(w, 0, "camp", 30, 15, true);
    const torch = spawnUnit(w, 1, "infantry", 31.5, 15.5);
    step(w, [{ t: "torch", owner: 1, ids: [torch.id], tx: 30, ty: 15 }]);
    for (let i = 0; i < 100 && !camp.dead; i++) step(w);
    expect(camp.dead).toBe(true);
    const off = umar();
    off.fire = false;
    const c2 = addBuilding(off, 0, "camp", 30, 15, true);
    const t2 = spawnUnit(off, 1, "infantry", 31.5, 15.5);
    step(off, [{ t: "torch", owner: 1, ids: [t2.id], tx: 30, ty: 15 }]);
    for (let i = 0; i < 60; i++) step(off);
    expect(c2.burning).toBe(0);
  });

  it("the bot plants camps (never flags or a workshop) and trains riflemen", () => {
    const w = createWorld(2, 2, "steppe", { commanders: ["umarMukhtar", "salahuddin"] });
    const mems = [newBotMem("normal"), newBotMem("normal")];
    let rifles = 0;
    for (let t = 0; t < 10 * 60 * 10; t++) {
      const cmds: Command[] = [];
      for (let o = 0; o < 2; o++) cmds.push(...botStep(w, o, mems[o]!));
      step(w, cmds);
      if (t % 50 === 0) rifles = Math.max(rifles, w.units.filter((u) => u.owner === 0 && !u.dead && u.kind === "rifleman").length);
      if (w.winnerTeam !== null) break;
    }
    const his = w.buildings.filter((b) => b.owner === 0);
    expect(his.some((b) => b.kind === "camp")).toBe(true);
    expect(his.some((b) => b.kind === "flag" || b.kind === "workshop")).toBe(false);
    expect(rifles).toBeGreaterThan(0);
  });
});

describe("Alp Arslan", () => {
  const alp = (borders = true) => {
    const w = testWorld(rows(80, 40));
    for (const p of w.ps) { p.gold = 5000; p.wood = 5000; }
    w.ps[0]!.commander = "alpArslan";
    w.noBorders = !borders;
    return w;
  };
  const run = (w: ReturnType<typeof alp>, sec: number): void => { for (let i = 0; i < sec * 10; i++) step(w); };

  it("packs a Citadel into a yurt train that keeps its health share, is busy while packing, and keeps him in the game", async () => {
    const { NOMAD } = await import("../src/data/territory");
    const { UNITS } = await import("../src/data/units");
    const w = alp();
    const cit = w.buildings.find((b) => b.owner === 0 && b.kind === "citadel")!;
    cit.hp = cit.maxHp / 2;
    const theirs = w.buildings.find((b) => b.owner === 1 && b.kind === "citadel")!;
    step(w, [{ t: "pack", owner: 1, building: theirs.id }]);
    expect(theirs.dead).toBe(false); // only his doctrine packs
    const g0 = w.ps[0]!.gold;
    step(w, [{ t: "train", owner: 0, building: cit.id, unit: "settler" }]);
    step(w, [{ t: "pack", owner: 0, building: cit.id }]);
    expect(cit.dead).toBe(true);
    expect(w.ps[0]!.gold).toBeGreaterThan(g0 - 1); // the queued settler was refunded
    const yurt = w.units.find((u) => u.owner === 0 && u.kind === "yurt")!;
    expect(yurt.hp).toBeCloseTo(UNITS.yurt.hp / 2);
    expect(yurt.order.t).toBe("pack");
    const x0 = yurt.x;
    step(w, [{ t: "move", owner: 0, ids: [yurt.id], x: 30.5, y: 20.5, formation: "line" }]);
    run(w, 2);
    expect(yurt.x).toBe(x0); // still packing: orders are ignored
    expect(w.ps[0]!.alive).toBe(true);
    run(w, NOMAD.packSec);
    expect(yurt.order.t).toBe("idle");
  });

  it("settles on free ground far from his borders, unpacking for a while; never on another player's ground", async () => {
    const { NOMAD } = await import("../src/data/territory");
    const w = alp();
    const cit = w.buildings.find((b) => b.owner === 0 && b.kind === "citadel")!;
    step(w, [{ t: "pack", owner: 0, building: cit.id }]);
    const yurt = w.units.find((u) => u.owner === 0 && u.kind === "yurt")!;
    run(w, NOMAD.packSec + 1);
    step(w, [{ t: "settle", owner: 0, ids: [yurt.id], x: 76, y: 36 }]);
    expect(yurt.order.t).toBe("idle"); // the enemy's Citadel ground
    step(w, [{ t: "settle", owner: 0, ids: [yurt.id], x: 30, y: 18 }]);
    expect(yurt.order.t).toBe("settle");
    let t = 0;
    while (!yurt.dead && t++ < 1200) step(w);
    expect(yurt.dead).toBe(true);
    expect(t / 10).toBeGreaterThan(NOMAD.unpackSec);
    const home = w.buildings.find((b) => b.owner === 0 && b.kind === "citadel" && !b.dead)!;
    expect([home.x, home.y, home.built]).toEqual([30, 18, true]);
    expect(w.ps[0]!.alive).toBe(true);
  });

  it("losing the yurt train with no other Citadel standing loses the game", () => {
    const w = alp();
    const cit = w.buildings.find((b) => b.owner === 0 && b.kind === "citadel")!;
    step(w, [{ t: "pack", owner: 0, building: cit.id }]);
    const yurt = w.units.find((u) => u.owner === 0 && u.kind === "yurt")!;
    yurt.hp = 1;
    const foe = spawnUnit(w, 1, "infantry", yurt.x + 0.8, yurt.y);
    step(w, [{ t: "attack", owner: 1, ids: [foe.id], target: { k: "u", id: yurt.id } }]);
    run(w, 3);
    expect(w.ps[0]!.alive).toBe(false);
  });

  it("Great Migration packs at once, shields the train, and unpacks at once; Steppe Riders brings four horse archers", () => {
    const w = alp();
    w.ps[0]!.powerCd = [0, 0];
    const cit = w.buildings.find((b) => b.owner === 0 && b.kind === "citadel")!;
    step(w, [{ t: "power", owner: 0, slot: 1, target: cit.id }]);
    expect(w.units.filter((u) => u.owner === 0 && u.kind === "horseArcher").length).toBe(4);
    step(w, [{ t: "power", owner: 0, slot: 0, target: cit.id }]);
    const yurt = w.units.find((u) => u.owner === 0 && u.kind === "yurt")!;
    expect(yurt.safeT).toBeGreaterThan(50);
    const hp = yurt.hp;
    const foe = spawnUnit(w, 1, "infantry", yurt.x + 0.8, yurt.y);
    step(w, [{ t: "attack", owner: 1, ids: [foe.id], target: { k: "u", id: yurt.id } }]);
    run(w, 2);
    expect(yurt.hp).toBe(hp);
    step(w, [{ t: "settle", owner: 0, ids: [yurt.id], x: 10, y: 6 }]);
    let t = 0;
    while (!yurt.dead && t++ < 600) step(w);
    expect(t).toBeLessThan(100); // just the walk: no unpacking wait
    expect(w.buildings.some((b) => b.owner === 0 && b.kind === "citadel" && !b.dead && b.x === 10 && b.y === 6)).toBe(true);
  });

  it("the bot rolls an idle yurt train to fresh gold and unpacks it", () => {
    const w = createWorld(2, 2, "steppe", { commanders: ["alpArslan", "baybars"] });
    const mems = [newBotMem("normal"), newBotMem("normal")];
    const cit = w.buildings.find((b) => b.owner === 0 && b.kind === "citadel")!;
    step(w, [{ t: "pack", owner: 0, building: cit.id }]);
    let settled = false;
    for (let t = 0; t < 120 * 10 && !settled; t++) {
      const cmds: Command[] = [];
      for (let o = 0; o < 2; o++) cmds.push(...botStep(w, o, mems[o]!));
      step(w, cmds);
      settled = w.buildings.some((b) => b.owner === 0 && b.kind === "citadel" && !b.dead && b.built);
    }
    expect(settled).toBe(true);
    expect(w.ps[0]!.alive).toBe(true);
  });
});

describe("Harun al-Rashid", () => {
  const harun = () => {
    const w = testWorld(rows(100, 40));
    for (const p of w.ps) { p.gold = 5000; p.wood = 5000; }
    w.ps[0]!.commander = "harun";
    w.noBorders = true;
    return w;
  };
  const run = (w: ReturnType<typeof harun>, sec: number): void => { for (let i = 0; i < sec * 10; i++) step(w); };

  it("only he raises markets and trains caravans there; his miners dig at their own rate and normal training is slower", async () => {
    const { TRAIN_SEC } = await import("../src/data/buildings");
    const w = harun();
    expect(startBuilding(w, 1, "market", 60, 20)).toBeNull();
    const m = addBuilding(w, 0, "market", 20, 10, true);
    expect(queueTrain(w, 0, m.id, "trader")).toBe(true);
    const bar = addBuilding(w, 0, "barracks", 10, 10, true);
    queueTrain(w, 0, bar.id, "infantry");
    expect(bar.queue[0]!.left).toBeCloseTo(TRAIN_SEC.infantry * LEADERS.harun!.rules!.trainTimeMult!);
    const other = testWorld(rows(100, 40));
    other.ps[0]!.gold = 5000;
    const b2 = addBuilding(other, 0, "barracks", 10, 10, true);
    queueTrain(other, 0, b2.id, "infantry");
    expect(b2.queue[0]!.left).toBe(TRAIN_SEC.infantry);
  });

  it("caps caravans at the doctrine limit", async () => {
    const { TRADE } = await import("../src/data/leaders");
    const w = harun();
    w.ps[0]!.gold = 99999;
    const m = addBuilding(w, 0, "market", 20, 10, true);
    for (let i = 0; i < TRADE.maxTraders + 2; i++) { queueTrain(w, 0, m.id, "trader"); m.queue.splice(0, 0); }
    expect(m.queue.length).toBeLessThanOrEqual(TRADE.maxTraders);
  });

  it("a caravan walks to the farthest of his stops and is paid by the distance; Caravanserai doubles pace and pay", async () => {
    const { TRADE, POWER_FX } = await import("../src/data/leaders");
    const { statsFor } = await import("../src/stats");
    const w = harun();
    addBuilding(w, 0, "market", 40, 20, true);
    const t = spawnUnit(w, 0, "trader", 41, 21);
    run(w, 3);
    expect(t.order.t).toBe("trade"); // it picked the Citadel in the corner, the farthest stop
    const leg = t.order.t === "trade" ? Math.hypot(t.order.tx - t.order.fx, t.order.ty - t.order.fy) : 0;
    expect(leg).toBeGreaterThan(40);
    const g0 = w.ps[0]!.gold;
    let secs = 0;
    while (secs++ < 60 && t.order.t === "trade" && Math.hypot(t.order.fx - 41, t.order.fy - 21) < 5) run(w, 1);
    expect(w.ps[0]!.gold - g0).toBeGreaterThan(leg * TRADE.goldPerTile - 2);
    expect(w.ps[0]!.gold - g0).toBeLessThan(leg * TRADE.goldPerTile + 30); // plus the Citadel trickle
    // Caravanserai: faster and richer
    w.ps[0]!.powerCd = [0, 0];
    const base = statsFor(w, t).speed;
    step(w, [{ t: "power", owner: 0, slot: 0 }]);
    expect(statsFor(w, t).speed).toBeCloseTo(base * POWER_FX.caravanserai.speedMult);
    expect(w.ps[0]!.caravanT).toBeGreaterThan(25);
  });

  it("caravans are unarmed and can be killed; they take no orders", () => {
    const w = harun();
    const t = spawnUnit(w, 0, "trader", 50.5, 20.5);
    step(w, [{ t: "move", owner: 0, ids: [t.id], x: 10.5, y: 10.5, formation: "line" }]);
    expect(t.order.t).not.toBe("move");
    const foe = spawnUnit(w, 1, "infantry", 51.5, 20.5);
    t.stun = 1000; // pinned, as a caravan caught by a raider would be (it outruns a lone footman)
    step(w, [{ t: "attack", owner: 1, ids: [foe.id], target: { k: "u", id: t.id } }]);
    run(w, 14);
    expect(t.dead).toBe(true);
  });

  it("Hire brings a soldier out at once for a premium, and only he may", async () => {
    const { UNITS } = await import("../src/data/units");
    const w = harun();
    const bar = addBuilding(w, 0, "barracks", 10, 10, true);
    const g0 = w.ps[0]!.gold;
    step(w, [{ t: "hire", owner: 0, building: bar.id, unit: "infantry" }]);
    expect(w.units.filter((u) => u.owner === 0 && u.kind === "infantry").length).toBe(1);
    expect(g0 - w.ps[0]!.gold).toBeCloseTo(Math.round(UNITS.infantry.costGold * LEADERS.harun!.rules!.hireGoldMult!), 0);
    expect(bar.queue.length).toBe(0);
    const o = addBuilding(w, 1, "barracks", 60, 10, true);
    step(w, [{ t: "hire", owner: 1, building: o.id, unit: "infantry" }]);
    expect(w.units.some((u) => u.owner === 1 && u.kind === "infantry")).toBe(false);
    w.ps[0]!.gold = 10;
    step(w, [{ t: "hire", owner: 0, building: bar.id, unit: "infantry" }]);
    expect(w.units.filter((u) => u.owner === 0 && u.kind === "infantry").length).toBe(1);
  });

  it("the bot raises a market, runs caravans, and earns from them", () => {
    const w = createWorld(2, 2, "steppe", { commanders: ["harun", "baybars"] });
    const mems = [newBotMem("normal"), newBotMem("normal")];
    let traders = 0;
    for (let t = 0; t < 14 * 60 * 10; t++) {
      const cmds: Command[] = [];
      for (let o = 0; o < 2; o++) cmds.push(...botStep(w, o, mems[o]!));
      step(w, cmds);
      if (t % 50 === 0) traders = Math.max(traders, w.units.filter((u) => u.owner === 0 && !u.dead && u.kind === "trader").length);
      if (w.winnerTeam !== null) break;
    }
    expect(w.buildings.some((b) => b.owner === 0 && b.kind === "market")).toBe(true);
    expect(traders).toBeGreaterThan(0);
  });
});
