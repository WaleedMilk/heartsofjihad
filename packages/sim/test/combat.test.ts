import { describe, expect, it } from "vitest";
import { BUILDINGS } from "../src/data/buildings";
import { COMBAT, FORMATION_MODS } from "../src/data/combat";
import { UNITS, type UnitKind } from "../src/data/units";
import { MATCH, SIM_HZ } from "../src/data/world";
import type { FormationKind } from "../src/formations";
import { mapFrom } from "./helpers";
import { damageBuilding } from "../src/systems/common";
import type { Command, Unit, World } from "../src/types";
import { step, worldFromMap } from "../src/world";
import { addBuilding, rows, spawnUnit, testWorld } from "./helpers";

const BIG = 1e6;
const DT = 1 / SIM_HZ;
const run = (w: World, n: number, cmds: Command[] = []): void => {
  step(w, cmds);
  for (let i = 1; i < n; i++) step(w);
};

interface Duel { w: World; att: Unit; tgt: Unit; loss: number }
/** Attacker (player 0) hits target (player 1) at close range for `ticks`; both have huge hp so damage is just measured. */
function duel(a: UnitKind, t: UnitKind, ticks: number, opts: { rows?: string[]; ax?: number; tx?: number; setup?: (att: Unit, tgt: Unit, w: World) => void } = {}): Duel {
  const w = testWorld(opts.rows ?? rows(40, 20));
  const att = spawnUnit(w, 0, a, opts.ax ?? 20, 10.5);
  const tgt = spawnUnit(w, 1, t, opts.tx ?? 20.8, 10.5);
  att.hp = BIG;
  tgt.hp = BIG;
  opts.setup?.(att, tgt, w);
  run(w, ticks, [{ t: "attack", owner: 0, ids: [att.id], target: { k: "u", id: tgt.id } }]);
  return { w, att, tgt, loss: BIG - tgt.hp };
}
const secs = 2;
const T20 = secs / DT;

describe("damage multipliers", () => {
  const cases: Array<[UnitKind, UnitKind, number]> = [
    ["infantry", "cavalry", UNITS.infantry.dps * 1.3 * COMBAT.unitDamageMult],
    ["cavalry", "archer", UNITS.cavalry.dps * 1.5 * COMBAT.unitDamageMult],
    ["archer", "infantry", UNITS.archer.dps * 1.4 * FORMATION_MODS.line.archerDealt * COMBAT.unitDamageMult],
    ["infantry", "infantry", UNITS.infantry.dps * COMBAT.unitDamageMult],
    ["archer", "archer", UNITS.archer.dps * FORMATION_MODS.line.archerDealt * COMBAT.unitDamageMult],
  ];
  for (const [a, t, dps] of cases) {
    it(`${a} vs ${t} deals ${dps.toFixed(2)} dps`, () => {
      const d = duel(a, t, T20);
      expect(d.loss).toBeCloseTo(dps * secs, 3);
    });
  }
  it("the counter triangle holds: infantry > cavalry > archers > infantry in damage dealt", () => {
    const inf = duel("infantry", "cavalry", T20).loss / UNITS.infantry.dps / COMBAT.unitDamageMult;
    const cav = duel("cavalry", "archer", T20).loss / UNITS.cavalry.dps / COMBAT.unitDamageMult;
    const arc = duel("archer", "infantry", T20).loss / UNITS.archer.dps / COMBAT.unitDamageMult;
    for (const m of [inf, cav, arc]) expect(m).toBeGreaterThan(1.3 * secs - 0.01);
  });
  it("damage to units is cut by unitDamageMult, but damage to buildings is not", () => {
    expect(COMBAT.unitDamageMult).toBeLessThan(1);
    const vsUnit = duel("infantry", "infantry", T20).loss / secs;
    expect(vsUnit).toBeCloseTo(UNITS.infantry.dps * COMBAT.unitDamageMult, 3);
    const w = testWorld(rows(40, 20));
    const att = spawnUnit(w, 0, "infantry", 20, 10.5);
    const b = addBuilding(w, 1, "barracks", 21, 10, true);
    b.hp = BIG;
    run(w, T20, [{ t: "attack", owner: 0, ids: [att.id], target: { k: "b", id: b.id } }]);
    expect(BIG - b.hp).toBeCloseTo(UNITS.infantry.dps * COMBAT.vsBuildings.infantry * secs, 1);
  });
  it("citadel and tower arrows against units are cut too", () => {
    const w = testWorld(rows(40, 20));
    addBuilding(w, 0, "archerTower", 20, 10, true);
    const e = spawnUnit(w, 1, "infantry", 23, 10.5);
    e.hp = BIG;
    e.order = { t: "idle" };
    run(w, T20);
    const arrow = BUILDINGS.archerTower.arrow!.dps;
    expect(BIG - e.hp).toBeLessThanOrEqual(arrow * COMBAT.unitDamageMult * secs + 0.01);
    expect(BIG - e.hp).toBeGreaterThan(0);
  });
  it("settlers can be ordered to attack but hit weakly, and never pick fights on their own", () => {
    const w = testWorld(rows(40, 20));
    const s = spawnUnit(w, 0, "settler", 20, 10.5);
    const e = spawnUnit(w, 1, "infantry", 20.8, 10.5);
    e.order = { t: "idle" };
    e.hp = BIG;
    run(w, 30);
    expect(s.order.t).toBe("idle"); // no auto-engage
    e.hp = 100;
    run(w, 1, [{ t: "attack", owner: 0, ids: [s.id], target: { k: "u", id: e.id } }]);
    expect(s.order.t).toBe("attack");
    const hp = e.hp;
    run(w, 20);
    expect(hp - e.hp).toBeGreaterThan(0);
    expect(hp - e.hp).toBeLessThan(UNITS.infantry.dps * 2 * 0.5);
  });
  it("kills are credited to the attacker's owner", () => {
    const w = testWorld(rows(40, 20));
    const att = spawnUnit(w, 0, "infantry", 20, 10.5);
    att.hp = BIG;
    const tgt = spawnUnit(w, 1, "archer", 20.8, 10.5);
    tgt.hp = 5;
    run(w, 20, [{ t: "attack", owner: 0, ids: [att.id], target: { k: "u", id: tgt.id } }]);
    expect(w.units.some((u) => u.id === tgt.id)).toBe(false);
    expect(w.ps[0]!.stats.kills).toBe(1);
    expect(w.ps[1]!.stats.lost).toBe(1);
    expect(att.order.t === "attack" || att.order.t === "idle").toBe(true);
  });
});

describe("formations in combat", () => {
  const setForm = (f: FormationKind) => (_a: Unit, t: Unit) => { t.formation = f; };
  it("square takes 25% less melee damage", () => {
    const base = duel("infantry", "infantry", T20).loss;
    const sq = duel("infantry", "infantry", T20, { setup: setForm("square") }).loss;
    expect(sq / base).toBeCloseTo(FORMATION_MODS.square.takenMelee, 3);
  });
  it("square reduces ranged damage", () => {
    const line = duel("archer", "infantry", T20).loss;
    expect(duel("archer", "infantry", T20, { setup: setForm("square") }).loss / line).toBeCloseTo(FORMATION_MODS.square.takenRanged, 3);
  });
  it("only archers in line formation get the volley bonus", () => {
    const line = duel("archer", "infantry", T20).loss;
    const sq = duel("archer", "infantry", T20, { setup: (a) => { a.formation = "square"; } }).loss;
    expect(line / sq).toBeCloseTo(FORMATION_MODS.line.archerDealt, 3);
  });
});

describe("cavalry charge", () => {
  /** per-tick damage dealt to the target by a cavalry unit that has already run `run` tiles */
  const perTick = (runDist: number, ticks: number, tgtForm: FormationKind = "line", attForm: FormationKind = "line"): number[] => {
    const w = testWorld(rows(40, 20));
    const att = spawnUnit(w, 0, "cavalry", 20, 10.5);
    const tgt = spawnUnit(w, 1, "archer", 20.8, 10.5);
    att.hp = tgt.hp = BIG;
    att.runDist = runDist;
    att.formation = attForm;
    tgt.formation = tgtForm;
    const out: number[] = [];
    let prev = tgt.hp;
    step(w, [{ t: "attack", owner: 0, ids: [att.id], target: { k: "u", id: tgt.id } }]);
    out.push(prev - tgt.hp);
    prev = tgt.hp;
    for (let i = 1; i < ticks; i++) { step(w); out.push(prev - tgt.hp); prev = tgt.hp; }
    return out;
  };
  const base = UNITS.cavalry.dps * 1.5 * COMBAT.unitDamageMult * DT;
  const impact = COMBAT.charge.impactDmg * COMBAT.unitDamageMult;
  it("hitting after a long run deals one impact blow, then a bonus that decays to nothing", () => {
    const d = perTick(COMBAT.charge.minRunTiles + 1, 120);
    expect(d[0]).toBeCloseTo(impact + base, 3);
    expect(d[1]).toBeGreaterThan(base * 1.4); // bonus ~ +50% right after impact
    expect(d[1]).toBeLessThan(base * 1.51);
    expect(d[40]).toBeGreaterThan(base * 1.2);
    expect(d[40]).toBeLessThan(d[1]!);
    expect(d[110]).toBeCloseTo(base, 4); // fully decayed after decaySec
    expect(d.slice(1).every((x) => x < impact)).toBe(true); // impact happens once
  });
  it("a short run gives no charge at all", () => {
    const d = perTick(COMBAT.charge.minRunTiles - 1, 10);
    for (const x of d) expect(x).toBeCloseTo(base, 4);
  });
  it("a square target takes less charge-bonus damage than a line", () => {
    const line = perTick(5, 3, "line")[1]!;
    const sq = perTick(5, 3, "square")[1]!;
    expect(sq / line).toBeCloseTo(FORMATION_MODS.square.takenCharge, 2);
  });
  it("a real charge across open ground triggers the impact exactly once", () => {
    const w = testWorld(rows(40, 20));
    const att = spawnUnit(w, 0, "cavalry", 10, 10.5);
    const tgt = spawnUnit(w, 1, "archer", 22, 10.5);
    att.hp = tgt.hp = BIG;
    tgt.stun = 1e9; // stands still
    addBuilding(w, 0, "watchtower", 22, 8, true); // so the target can be seen (orders need sight)
    let prev = tgt.hp;
    const hits: number[] = [];
    step(w, [{ t: "attack", owner: 0, ids: [att.id], target: { k: "u", id: tgt.id } }]);
    for (let i = 1; i < 150; i++) {
      step(w);
      if (prev - tgt.hp >= COMBAT.charge.impactDmg * COMBAT.unitDamageMult) hits.push(i);
      prev = tgt.hp;
    }
    expect(hits).toHaveLength(1);
  });
});

describe("terrain in combat", () => {
  const hillRows = (): string[] => rows(40, 20).map((r) => r.slice(0, 21) + "h".repeat(19));
  it("attacking up onto a plateau costs 20% damage; fighting on the plateau or on the flat does not", () => {
    const uphill = duel("infantry", "infantry", T20, { rows: hillRows(), ax: 20.7, tx: 21.5 }).loss;
    const onHill = duel("infantry", "infantry", T20, { rows: hillRows(), ax: 22.2, tx: 23 }).loss;
    const flat = duel("infantry", "infantry", T20).loss;
    expect(uphill / flat).toBeCloseTo(COMBAT.uphillDamageMult, 3);
    expect(onHill).toBeCloseTo(flat, 3);
  });
  it("downhill attackers aren't penalised", () => {
    const down = duel("infantry", "infantry", T20, { rows: hillRows(), ax: 21.5, tx: 20.7 }).loss;
    expect(down).toBeCloseTo(UNITS.infantry.dps * COMBAT.unitDamageMult * secs, 3);
  });
  it("archers on a plateau out-range archers on the flat", () => {
    const high = duel("archer", "infantry", 1, { rows: hillRows(), ax: 24.5, tx: 18 });
    const flat = duel("archer", "infantry", 1, { ax: 24.5, tx: 18 });
    expect(UNITS.archer.range).toBeLessThan(6.5);
    expect(UNITS.archer.range * COMBAT.hillRangeMult).toBeGreaterThan(6.5);
    expect(high.loss).toBeGreaterThan(0);
    expect(high.att.x).toBeCloseTo(24.5, 5); // stood and shot
    expect(flat.loss).toBe(0); // had to walk closer first
    expect(flat.att.x).toBeLessThan(24.5);
  });
  const forestRows = (): string[] => rows(40, 20).map((r, y) => (y === 10 ? r.slice(0, 18) + "tttttt" + r.slice(24) : r));
  it("a unit that stood still in forest gets an ambush bonus for its first fight, which then wears off", () => {
    const hidden = (still: number, ticks: number) => duel("infantry", "infantry", ticks, { rows: forestRows(), setup: (a) => { a.still = still; } }).loss;
    const open = UNITS.infantry.dps * COMBAT.unitDamageMult;
    expect(hidden(5, T20)).toBeCloseTo(open * COMBAT.ambushMult * secs, 3);
    expect(hidden(0, T20)).toBeCloseTo(open * secs, 3); // no time to hide, no bonus
    // bonus lasts ~3 s: 30 ticks boosted + 20 ticks normal
    expect(hidden(5, 50)).toBeCloseTo(open * (COMBAT.ambushMult * 3 + 2), 0);
  });
  it("standing still in the open gives no ambush bonus", () => {
    const d = duel("infantry", "infantry", T20, { setup: (a) => { a.still = 10; } });
    expect(d.loss).toBeCloseTo(UNITS.infantry.dps * COMBAT.unitDamageMult * secs, 3);
  });
});

describe("arrows", () => {
  it("a citadel shoots a visible enemy in range, and the shot is flagged for the client", () => {
    const w = testWorld(rows(40, 20));
    const own = w.buildings.find((b) => b.owner === 0 && b.kind === "citadel")!;
    const e = spawnUnit(w, 1, "infantry", 6, 1.5);
    e.hp = BIG;
    e.order = { t: "idle" };
    run(w, 30);
    const arrow = BUILDINGS.citadel.arrow!;
    expect(arrow.range).toBeGreaterThan(4);
    expect(BIG - e.hp).toBeGreaterThan(arrow.dps * 1.5); // roughly 2+ s of fire
    expect(own.aimX).toBeGreaterThan(0);
  });
  it("it ignores enemies out of range", () => {
    const w = testWorld(rows(40, 20));
    const e = spawnUnit(w, 1, "infantry", 18, 1.5);
    e.hp = BIG;
    run(w, 30, [{ t: "stop", owner: 1, ids: [e.id] }]);
    expect(e.hp).toBe(BIG);
  });
  it("it can't shoot an enemy hiding in forest beyond reveal distance", () => {
    const r = rows(40, 20).map((row, y) => (y === 1 ? row.slice(0, 5) + "ttt" + row.slice(8) : row));
    const w = testWorld(r);
    const e = spawnUnit(w, 1, "infantry", 6.5, 1.5);
    e.hp = BIG;
    run(w, 30, [{ t: "stop", owner: 1, ids: [e.id] }]);
    expect(e.hp).toBe(BIG);
  });
  it("an archer tower shoots at its own dps, reduced by a square formation", () => {
    const dmg = (form: FormationKind): number => {
      const w = testWorld(rows(40, 20));
      addBuilding(w, 0, "archerTower", 15, 10, true);
      const e = spawnUnit(w, 1, "infantry", 19, 10.5);
      e.hp = BIG;
      e.formation = form;
      run(w, 40, [{ t: "stop", owner: 1, ids: [e.id] }]);
      return BIG - e.hp;
    };
    const line = dmg("line");
    expect(line).toBeGreaterThan(BUILDINGS.archerTower.arrow!.dps * 2);
    expect(dmg("square") / line).toBeCloseTo(FORMATION_MODS.square.takenRanged, 1);
  });
  it("towers under construction don't shoot", () => {
    const w = testWorld(rows(40, 20));
    addBuilding(w, 0, "archerTower", 15, 10, false);
    const e = spawnUnit(w, 1, "infantry", 19, 10.5);
    e.hp = BIG;
    run(w, 30, [{ t: "stop", owner: 1, ids: [e.id] }]);
    expect(e.hp).toBe(BIG);
  });
});

describe("attacking buildings", () => {
  const dpsVs = (kind: UnitKind): number => {
    const w = testWorld(rows(40, 20));
    const b = addBuilding(w, 1, "barracks", 20, 10, true);
    b.hp = BIG;
    const u = spawnUnit(w, 0, kind, 19.2, 10.5);
    u.hp = BIG;
    run(w, T20, [{ t: "attack", owner: 0, ids: [u.id], target: { k: "b", id: b.id } }]);
    return (BIG - b.hp) / secs;
  };
  it("uses the vsBuildings multipliers", () => {
    expect(dpsVs("infantry")).toBeCloseTo(UNITS.infantry.dps * COMBAT.vsBuildings.infantry, 3);
    expect(dpsVs("cavalry")).toBeCloseTo(UNITS.cavalry.dps * COMBAT.vsBuildings.cavalry, 3);
    expect(dpsVs("archer")).toBeCloseTo(UNITS.archer.dps * COMBAT.vsBuildings.archer * FORMATION_MODS.line.archerDealt, 3);
  });
  it("units walk up to a building to attack it", () => {
    const w = testWorld(rows(40, 20));
    const b = addBuilding(w, 1, "barracks", 24, 10, true);
    const u = spawnUnit(w, 0, "infantry", 14, 10.5);
    for (let x = 20; x < 30; x++) w.explored[0]![10 * w.map.w + x] = 1; // seen once: buildings can be attacked from memory
    u.hp = BIG;
    const hp0 = b.hp;
    run(w, 200, [{ t: "attack", owner: 0, ids: [u.id], target: { k: "b", id: b.id } }]);
    expect(b.hp).toBeLessThan(hp0);
  });
  it("idle soldiers auto-attack enemy buildings and units they can see, but never allies' stuff", () => {
    const w = testWorld(rows(40, 20));
    const enemy = addBuilding(w, 1, "barracks", 20, 10, true);
    const u = spawnUnit(w, 0, "infantry", 17, 10.5);
    u.hp = BIG;
    run(w, 120);
    expect(enemy.hp).toBeLessThan(BUILDINGS.barracks.hp);
  });
  it("destroying a building releases its tiles", () => {
    const w = testWorld(rows(40, 20));
    const b = addBuilding(w, 1, "palisade", 20, 10, true);
    expect(w.map.blocked[10 * w.map.w + 20]).toBe(1);
    damageBuilding(w, b, 10000, 0);
    expect(b.dead).toBe(true);
    expect(w.map.blocked[10 * w.map.w + 20]).toBe(0);
    expect(w.occ[10 * w.map.w + 20]).toBe(0);
    expect(w.ps[0]!.stats.kills).toBe(1);
  });
  it("attack commands against your own or allied targets are ignored", () => {
    const w = testWorld(rows(40, 20));
    const mine = addBuilding(w, 0, "barracks", 20, 10, true);
    const u = spawnUnit(w, 0, "infantry", 18, 10.5);
    run(w, 5, [{ t: "attack", owner: 0, ids: [u.id], target: { k: "b", id: mine.id } }]);
    expect(u.order.t).toBe("idle");
  });
});

describe("victory", () => {
  const enemyCitadel = (w: World) => w.buildings.find((b) => b.owner === 1 && b.kind === "citadel")!;
  it("sudden siege ramps Citadel damage up from 1x to the full multiplier", () => {
    const dmg = (tick: number): number => {
      const w = testWorld(rows(40, 20));
      w.tick = tick;
      const c = enemyCitadel(w);
      const u = spawnUnit(w, 0, "infantry", 36.2, 18.5);
      u.hp = BIG;
      run(w, 20, [{ t: "attack", owner: 0, ids: [u.id], target: { k: "b", id: c.id } }]);
      return BUILDINGS.citadel.hp - c.hp;
    };
    const normal = dmg(0);
    const start = dmg(MATCH.suddenSiegeAtSec * SIM_HZ);
    const half = dmg(((MATCH.suddenSiegeAtSec + MATCH.suddenSiegeFullSec) / 2) * SIM_HZ);
    const full = dmg(MATCH.suddenSiegeFullSec * SIM_HZ);
    expect(normal).toBeGreaterThan(0);
    expect(start / normal).toBeCloseTo(1, 1);
    expect(half / normal).toBeCloseTo(1 + (MATCH.suddenSiegeCitadelDamageMult - 1) / 2, 1);
    expect(full / normal).toBeCloseTo(MATCH.suddenSiegeCitadelDamageMult, 2);
    expect(MATCH.hardCapSec).toBe(40 * 60);
  });
  it("destroying the last citadel eliminates the owner, removes their stuff and ends the match", () => {
    const w = testWorld(rows(40, 20));
    spawnUnit(w, 1, "infantry", 30, 10.5);
    addBuilding(w, 1, "barracks", 30, 14, true);
    damageBuilding(w, enemyCitadel(w), 1e5, 0);
    run(w, 12);
    expect(w.ps[1]!.alive).toBe(false);
    expect(w.winnerTeam).toBe(0);
    expect(w.units.filter((u) => u.owner === 1)).toHaveLength(0);
    expect(w.buildings.filter((b) => b.owner === 1)).toHaveLength(0);
    expect(w.ps[0]!.alive).toBe(true);
    expect(w.events.some((e) => e.k === "win")).toBe(true);
  });
  it("after the match ends commands are ignored", () => {
    const w = testWorld(rows(40, 20));
    damageBuilding(w, enemyCitadel(w), 1e5, 0);
    run(w, 12);
    expect(w.winnerTeam).toBe(0);
    const s = spawnUnit(w, 0, "settler", 10, 10);
    run(w, 3, [{ t: "move", owner: 0, ids: [s.id], x: 20, y: 10, formation: "line" }]);
    expect(s.path).toHaveLength(0);
  });
  it("a lone player (no opponents) is never declared the winner", () => {
    const w = worldFromMap(mapFrom(rows(30, 20)), 1, 1);
    addBuilding(w, 0, "citadel", 1, 1, true);
    run(w, 50);
    expect(w.winnerTeam).toBeNull();
  });
  describe("teams", () => {
    const teamWorld = (): World => {
      const w = worldFromMap(mapFrom(rows(40, 20)), 1, 3, { teams: [0, 0, 1] });
      addBuilding(w, 0, "citadel", 0, 0, true);
      addBuilding(w, 1, "citadel", 0, 17, true);
      addBuilding(w, 2, "citadel", 37, 17, true);
      return w;
    };
    const cit = (w: World, o: number) => w.buildings.find((b) => b.owner === o && b.kind === "citadel")!;
    it("allies don't fight each other", () => {
      const w = teamWorld();
      const a = spawnUnit(w, 0, "infantry", 20, 10.5);
      const b = spawnUnit(w, 1, "infantry", 20.8, 10.5);
      run(w, 100);
      expect(a.hp).toBe(UNITS.infantry.hp);
      expect(b.hp).toBe(UNITS.infantry.hp);
    });
    it("a torch order on an ally's building is refused, on an enemy's it is accepted", () => {
      const w = teamWorld();
      const ally = addBuilding(w, 1, "palisade", 20, 10, true);
      const foe = addBuilding(w, 2, "palisade", 25, 10, true);
      const s = spawnUnit(w, 0, "infantry", 22, 12);
      step(w, [{ t: "torch", owner: 0, ids: [s.id], tx: ally.x, ty: ally.y }]);
      expect(s.order.t).not.toBe("torch");
      step(w, [{ t: "torch", owner: 0, ids: [s.id], tx: foe.x, ty: foe.y }]);
      expect(s.order.t).toBe("torch");
    });
    it("one ally falling does not end the match", () => {
      const w = teamWorld();
      damageBuilding(w, cit(w, 0), 1e5, 2);
      run(w, 12);
      expect(w.ps[0]!.alive).toBe(false);
      expect(w.ps[1]!.alive).toBe(true);
      expect(w.winnerTeam).toBeNull();
    });
    it("the team wins when every enemy citadel is gone, even if one ally was already eliminated", () => {
      const w = teamWorld();
      damageBuilding(w, cit(w, 0), 1e5, 2);
      run(w, 12);
      damageBuilding(w, cit(w, 2), 1e5, 1);
      run(w, 12);
      expect(w.winnerTeam).toBe(0);
    });
    it("the lone team wins if the allies are both eliminated", () => {
      const w = teamWorld();
      damageBuilding(w, cit(w, 0), 1e5, 2);
      damageBuilding(w, cit(w, 1), 1e5, 2);
      run(w, 12);
      expect(w.winnerTeam).toBe(1);
    });
  });
  it("at the hard time cap a renown tie is broken by Citadel health", () => {
    const w = testWorld(rows(40, 20));
    w.tick = MATCH.hardCapSec * SIM_HZ - 1;
    enemyCitadel(w).hp = 300;
    for (let i = 0; i < 5; i++) spawnUnit(w, 0, "settler", 10 + i, 12);
    run(w, 12);
    expect(w.winnerTeam).toBe(0);
  });
});
