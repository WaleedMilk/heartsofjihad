import { describe, expect, it } from "vitest";
import { botStep, newBotMem } from "../src/bots/bot";
import { BOT_PROFILES } from "../src/data/bots";
import { ECONOMY } from "../src/data/combat";
import { UNITS } from "../src/data/units";
import { UPGRADES, UPGRADE_IDS } from "../src/data/upgrades";
import { SIM_HZ } from "../src/data/world";
import { carryCapOf, statsFor } from "../src/stats";
import { damageUnit, destroyBuilding } from "../src/systems/common";
import { queueTrain } from "../src/systems/economy";
import type { World } from "../src/types";
import { snapshotFor, step } from "../src/world";
import { addBuilding, rows, spawnUnit, testWorld } from "./helpers";

const rich = (w: World, o = 0): void => { w.ps[o]!.gold = 5000; w.ps[o]!.wood = 5000; };
const research = (w: World, building: number, upgrade: string, owner = 0): void => step(w, [{ t: "research", owner, building, upgrade }]);
const runSec = (w: World, sec: number): void => { for (let i = 0; i < sec * SIM_HZ; i++) step(w); };

describe("Armoury upgrades", () => {
  it("cost gold and wood, take their research time, then belong to the player for good", () => {
    const w = testWorld(rows(60, 30));
    rich(w);
    const a = addBuilding(w, 0, "armoury", 20, 10, true);
    research(w, a.id, "fletching");
    const def = UPGRADES.fletching!;
    expect(w.ps[0]!.gold).toBeCloseTo(5000 - def.costGold, -1); // plus a tick of passive income
    expect(w.ps[0]!.wood).toBeCloseTo(5000 - def.costWood, -1);
    expect(a.research?.id).toBe("fletching");
    runSec(w, def.researchSec - 1);
    expect(w.ps[0]!.upgrades).toEqual([]);
    runSec(w, 2);
    expect(w.ps[0]!.upgrades).toEqual(["fletching"]);
    expect(a.research).toBeNull();
    // bought once only
    const gold = w.ps[0]!.gold;
    research(w, a.id, "fletching");
    expect(a.research).toBeNull();
    expect(w.ps[0]!.gold).toBeGreaterThanOrEqual(gold); // nothing was charged
  });

  it("one at a time per Armoury, never the same upgrade twice at once, and only at a finished Armoury you own", () => {
    const w = testWorld(rows(60, 30));
    rich(w); rich(w, 1);
    const a = addBuilding(w, 0, "armoury", 20, 10, true);
    const b = addBuilding(w, 0, "armoury", 30, 10, true);
    const unbuilt = addBuilding(w, 0, "armoury", 40, 10, false);
    research(w, a.id, "mail");
    research(w, a.id, "fletching"); // busy
    research(w, b.id, "mail"); // already under way next door
    research(w, unbuilt.id, "fletching");
    research(w, a.id, "fletching", 1); // not theirs
    expect(a.research?.id).toBe("mail");
    expect(b.research).toBeNull();
    expect(unbuilt.research).toBeNull();
    research(w, b.id, "fletching");
    expect(b.research?.id).toBe("fletching");
  });

  it("cancelling refunds; a fallen Armoury loses its research", () => {
    const w = testWorld(rows(60, 30));
    rich(w);
    const a = addBuilding(w, 0, "armoury", 20, 10, true);
    research(w, a.id, "mail");
    step(w, [{ t: "cancelResearch", owner: 0, building: a.id }]);
    expect(a.research).toBeNull();
    expect(w.ps[0]!.gold).toBeCloseTo(5000, -1);
    research(w, a.id, "mail");
    destroyBuilding(w, a, 1);
    runSec(w, UPGRADES.mail!.researchSec + 1);
    expect(w.ps[0]!.upgrades).toEqual([]);
  });

  it("Fletching: archers shoot one tile further; commanders and other units are unchanged", () => {
    const w = testWorld(rows(60, 30));
    const arch = spawnUnit(w, 0, "archer", 5, 5);
    const inf = spawnUnit(w, 0, "infantry", 6, 5);
    const foe = spawnUnit(w, 1, "archer", 50, 5);
    w.ps[0]!.upgrades.push("fletching");
    expect(statsFor(w, arch).range).toBe(UNITS.archer.range + 1);
    expect(statsFor(w, inf).range).toBe(UNITS.infantry.range);
    expect(statsFor(w, foe).range).toBe(UNITS.archer.range);
  });

  it("Forged Mail: foot soldiers take 10% less damage, riders and settlers do not", () => {
    const w = testWorld(rows(60, 30));
    w.ps[0]!.upgrades.push("mail");
    const inf = spawnUnit(w, 0, "infantry", 5, 5);
    const cav = spawnUnit(w, 0, "cavalry", 8, 5);
    const set = spawnUnit(w, 0, "settler", 11, 5);
    for (const u of [inf, cav, set]) damageUnit(w, u, 20, null);
    expect(UNITS.infantry.hp - inf.hp).toBeCloseTo(18);
    expect(UNITS.cavalry.hp - cav.hp).toBeCloseTo(20);
    expect(UNITS.settler.hp - set.hp).toBeCloseTo(20);
  });

  it("Wheelbarrows: settlers carry 5 more per trip", () => {
    const w = testWorld(rows(60, 30));
    const s = spawnUnit(w, 0, "settler", 5, 5);
    expect(carryCapOf(w, s, "gold")).toBe(ECONOMY.carryCapacity.gold);
    w.ps[0]!.upgrades.push("wheelbarrows");
    expect(carryCapOf(w, s, "gold")).toBe(ECONOMY.carryCapacity.gold + 5);
    expect(carryCapOf(w, s, "wood")).toBe(ECONOMY.carryCapacity.wood + 5);
  });

  it("Knight's Stables: the stable trains knights only after the research", () => {
    const w = testWorld(rows(60, 30));
    rich(w);
    const st = addBuilding(w, 0, "stable", 20, 10, true);
    expect(queueTrain(w, 0, st.id, "knight")).toBe(false);
    w.ps[0]!.upgrades.push("stables");
    expect(queueTrain(w, 0, st.id, "knight")).toBe(true);
  });

  it("snapshots show research progress and your team's upgrades, never a rival's", () => {
    const w = testWorld(rows(60, 30));
    rich(w);
    const a = addBuilding(w, 0, "armoury", 20, 10, true);
    research(w, a.id, "wheelbarrows");
    w.ps[0]!.upgrades.push("mail");
    w.ps[1]!.upgrades.push("fletching");
    const s = snapshotFor(w, 0);
    expect(s.upg[0]).toBe(1 << UPGRADE_IDS.indexOf("mail"));
    expect(s.upg[1]).toBe(0);
    expect(snapshotFor(w, 1).upg[1]).toBe(1 << UPGRADE_IDS.indexOf("fletching"));
  });
});

describe("bots and the Armoury", () => {
  it("normal bots research when they have gold and wood to spare; easy bots never do", () => {
    for (const [level, expectResearch] of [["normal", true], ["easy", false]] as const) {
      const w = testWorld(rows(60, 30));
      rich(w);
      const a = addBuilding(w, 0, "armoury", 20, 10, true);
      const mem = newBotMem(level);
      while (w.tick % BOT_PROFILES[level].thinkEvery !== 0) w.tick++;
      const cmds = botStep(w, 0, mem);
      expect(cmds.some((c) => c.t === "research" && c.building === a.id), level).toBe(expectResearch);
    }
  });
});
