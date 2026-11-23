import { describe, expect, it } from "vitest";
import { acquire, stepBuildingArrows } from "../src/systems/combat";
import { startBuilding } from "../src/systems/economy";
import { updateVision } from "../src/systems/vision";
import { step } from "../src/world";
import { addBuilding, rows, spawnUnit, testWorld } from "./helpers";

describe("archer tower limit", () => {
  it("a player may have at most 10 archer towers, standing or under construction", () => {
    const w = testWorld(rows(60, 30));
    w.ps[0]!.wood = 99999;
    let built = 0;
    for (let i = 0; i < 14; i++) if (startBuilding(w, 0, "archerTower", 8 + i * 3, 10)) built++;
    expect(built).toBe(10);
    expect(startBuilding(w, 1, "archerTower", 8, 20)).not.toBeNull(); // the limit is per player
    expect(startBuilding(w, 0, "barracks", 8, 14)).not.toBeNull(); // other buildings are unlimited
  });
});

describe("targets", () => {
  it("soldiers pick an enemy unit before a building, even a far one beside a near building", () => {
    const w = testWorld(rows(60, 30));
    const me = spawnUnit(w, 0, "archer", 20.5, 15.5);
    addBuilding(w, 1, "barracks", 22, 15, true);
    const foe = spawnUnit(w, 1, "infantry", 27.5, 15.5);
    updateVision(w);
    expect(acquire(w, me)).toEqual({ k: "u", id: foe.id });
  });
  it("a soldier hitting a building switches to an enemy unit that walks up", () => {
    const w = testWorld(rows(60, 30));
    const me = spawnUnit(w, 0, "archer", 20.5, 15.5);
    const b = addBuilding(w, 1, "barracks", 22, 15, true);
    me.order = { t: "attack", target: { k: "b", id: b.id }, auto: true };
    const foe = spawnUnit(w, 1, "infantry", 25.5, 15.5);
    foe.order = { t: "idle" };
    for (let i = 0; i < 6; i++) step(w, []);
    expect(me.order.t === "attack" && me.order.target.k === "u" ? me.order.target.id : -1).toBe(foe.id);
  });
});

describe("tower arrows", () => {
  it("archer towers shoot enemy buildings in range when no unit is around", () => {
    const w = testWorld(rows(60, 30));
    addBuilding(w, 0, "archerTower", 20, 15, true);
    const b = addBuilding(w, 1, "barracks", 24, 15, true);
    updateVision(w);
    const before = b.hp;
    for (let i = 0; i < 20; i++) stepBuildingArrows(w);
    expect(b.hp).toBeLessThan(before);
  });
  it("but they still shoot units first", () => {
    const w = testWorld(rows(60, 30));
    addBuilding(w, 0, "archerTower", 20, 15, true);
    const b = addBuilding(w, 1, "barracks", 24, 15, true);
    const foe = spawnUnit(w, 1, "infantry", 22.5, 17.5);
    foe.order = { t: "idle" };
    updateVision(w);
    const before = b.hp, hp = foe.hp;
    for (let i = 0; i < 20; i++) stepBuildingArrows(w);
    expect(foe.hp).toBeLessThan(hp);
    expect(b.hp).toBe(before);
  });
});

describe("explored memory", () => {
  it("the world remembers every tile a team has seen, after it can no longer see it", () => {
    const w = testWorld(rows(60, 30));
    const u = spawnUnit(w, 0, "infantry", 30.5, 15.5);
    updateVision(w);
    const ex = w.explored[0]!;
    expect(ex[15 * 60 + 33]).toBe(1);
    u.x = 55.5; u.y = 25.5;
    updateVision(w);
    expect(w.fog[0]![15 * 60 + 33]).toBe(0);
    expect(ex[15 * 60 + 33]).toBe(1);
  });
});
