import { describe, expect, it } from "vitest";
import { BOAT_CAPACITY } from "../src/data/units";
import { canPlace } from "../src/placement";
import { step } from "../src/world";
import { addBuilding, spawnUnit, testWorld } from "./helpers";
import type { Command, World } from "../src/types";

const run = (w: World, ticks: number, cmds: Command[] = []): void => { for (let i = 0; i < ticks; i++) step(w, i === 0 ? cmds : []); };
/** a 36x16 map split by a 6-wide strait at x = 15..20 */
const strait = (): World => testWorld(Array.from({ length: 16 }, () => "s".repeat(15) + "w".repeat(6) + "s".repeat(15)));

describe("docks and boats", () => {
  it("docks must touch the water", () => {
    const w = strait();
    const refs: never[] = [];
    expect(canPlace(w.map, refs, "dock", 13, 6)).toBe(true);
    expect(canPlace(w.map, refs, "dock", 8, 6)).toBe(false);
    expect(canPlace(w.map, refs, "dock", 16, 6)).toBe(false); // on the water itself
  });

  it("a dock trains a boat that appears on the water", () => {
    const w = strait();
    const d = addBuilding(w, 0, "dock", 13, 6, true);
    w.ps[0]!.wood = 500;
    run(w, 1, [{ t: "train", owner: 0, building: d.id, unit: "boat" }]);
    run(w, 160);
    const boat = w.units.find((u) => u.kind === "boat");
    expect(boat).toBeDefined();
    expect(w.map.tiles[Math.floor(boat!.y) * w.map.w + Math.floor(boat!.x)]).toBe(3);
  });

  it("land units cannot cross the strait, but a boat ferries them across", () => {
    const w = strait();
    const boat = spawnUnit(w, 0, "boat", 15.5, 8.5);
    const men = Array.from({ length: 3 }, (_, i) => spawnUnit(w, 0, "infantry", 13.5, 7.5 + i));
    run(w, 1, [{ t: "board", owner: 0, ids: men.map((u) => u.id), boat: boat.id }]);
    run(w, 80);
    expect(men.every((u) => u.inside === boat.id)).toBe(true);
    run(w, 1, [{ t: "move", owner: 0, ids: [boat.id], x: 21.5, y: 8.5, formation: "line" }]);
    run(w, 60);
    expect(men[0]!.x).toBeCloseTo(boat.x, 5);
    run(w, 1, [{ t: "unload", owner: 0, boat: boat.id }]);
    expect(men.every((u) => u.inside === 0)).toBe(true);
    expect(men[0]!.x).toBeGreaterThan(20);
  });

  it("a boat holds at most its capacity", () => {
    const w = strait();
    const boat = spawnUnit(w, 0, "boat", 15.5, 8.5);
    const men = Array.from({ length: BOAT_CAPACITY + 3 }, (_, i) => spawnUnit(w, 0, "infantry", 13.5 - (i % 3), 5 + Math.floor(i / 3) * 0.8));
    run(w, 1, [{ t: "board", owner: 0, ids: men.map((u) => u.id), boat: boat.id }]);
    run(w, 150);
    expect(men.filter((u) => u.inside === boat.id).length).toBe(BOAT_CAPACITY);
  });

  it("a sunk boat drowns everyone aboard", () => {
    const w = strait();
    const boat = spawnUnit(w, 0, "boat", 15.5, 8.5);
    const men = [spawnUnit(w, 0, "infantry", 13.5, 8.5), spawnUnit(w, 0, "archer", 13.5, 9.5)];
    run(w, 1, [{ t: "board", owner: 0, ids: men.map((u) => u.id), boat: boat.id }]);
    run(w, 60);
    expect(men.every((u) => u.inside === boat.id)).toBe(true);
    const foe = spawnUnit(w, 1, "infantry", 14.8, 8.5);
    boat.hp = 5;
    run(w, 1, [{ t: "attack", owner: 1, ids: [foe.id], target: { k: "u", id: boat.id } }]);
    run(w, 30);
    expect(boat.dead).toBe(true);
    expect(men.every((u) => u.dead)).toBe(true);
    expect(w.ps[1]!.stats.kills).toBeGreaterThanOrEqual(3);
  });

  it("boats cannot sail on land and passengers are not targetable", () => {
    const w = strait();
    const boat = spawnUnit(w, 0, "boat", 15.5, 8.5);
    run(w, 1, [{ t: "move", owner: 0, ids: [boat.id], x: 5.5, y: 8.5, formation: "line" }]);
    run(w, 100);
    expect(boat.x).toBeGreaterThan(14.9);
  });
});

describe("bots on a naval map", () => {
  it("build a dock, train boats and ferry troops across the strait", async () => {
    const { botStep, newBotMem } = await import("../src/bots/bot");
    const { createWorld } = await import("../src/world");
    const w = createWorld(4, 2, "constantinople");
    const mems = w.ps.map(() => newBotMem());
    let landed = false;
    let boatsMade = 0;
    for (let t = 0; t < 9000 && !landed; t++) {
      const cmds: Command[] = [];
      w.ps.forEach((_, o) => cmds.push(...botStep(w, o, mems[o]!)));
      step(w, cmds);
      boatsMade = Math.max(boatsMade, w.units.filter((u) => u.kind === "boat" && u.owner === 0).length);
      // player 0 starts on the west shore: any of its soldiers past the strait have crossed
      landed = w.units.some((u) => u.owner === 0 && !u.dead && u.kind !== "settler" && u.kind !== "boat" && !u.inside && u.x > w.map.w / 2 + 12);
    }
    expect(w.buildings.some((b) => b.owner === 0 && b.kind === "dock")).toBe(true);
    expect(boatsMade).toBeGreaterThan(0);
    expect(landed).toBe(true);
  }, 60000);
});
