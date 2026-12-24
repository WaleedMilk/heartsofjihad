import { describe, expect, it } from "vitest";
import { botStep, newBotMem } from "../src/bots/bot";
import { BOT_PROFILES } from "../src/data/bots";
import { BUILDINGS } from "../src/data/buildings";
import { TERRITORY } from "../src/data/territory";
import { SIM_HZ } from "../src/data/world";
import { destroyBuilding } from "../src/systems/common";
import { startBuilding } from "../src/systems/economy";
import { stepVictory } from "../src/systems/victory";
import { stormCovers } from "../src/systems/events";
import type { World } from "../src/types";
import { snapshotFor, step } from "../src/world";
import { addBuilding, addVein, rows, spawnUnit, testWorld } from "./helpers";

const rich = (w: World, o = 0): void => { w.ps[o]!.gold = 5000; w.ps[o]!.wood = 5000; };

describe("extra Citadels", () => {
  it("can be built, cost gold and wood, and keep their distance from your other Citadels", () => {
    const w = testWorld(rows(80, 40));
    rich(w);
    expect(startBuilding(w, 0, "citadel", 8, 2)).toBeNull(); // too close to the first (at 0,0)
    const b = startBuilding(w, 0, "citadel", 30, 10);
    expect(b).not.toBeNull();
    expect(w.ps[0]!.gold).toBe(5000 - BUILDINGS.citadel.costGold);
    expect(w.ps[0]!.wood).toBe(5000 - BUILDINGS.citadel.costWood);
    expect(startBuilding(w, 0, "citadel", 34, 10)).toBeNull(); // too close to the one under construction
  });

  it("are capped per player", () => {
    const w = testWorld(rows(120, 60));
    rich(w);
    const spots = [[30, 2], [60, 2], [90, 2], [30, 40]] as const;
    const built = spots.map(([x, y]) => startBuilding(w, 0, "citadel", x, y)).filter(Boolean).length;
    expect(built).toBe(BUILDINGS.citadel.maxPerPlayer! - 1); // the starting one counts
  });

  it("a player who loses the first Citadel but has another finished one stays in the game", () => {
    const w = testWorld(rows(80, 40));
    const first = w.buildings.find((b) => b.owner === 0 && b.kind === "citadel")!;
    addBuilding(w, 0, "citadel", 40, 20, true);
    destroyBuilding(w, first, 1);
    stepVictory(w);
    expect(w.ps[0]!.alive).toBe(true);
  });

  it("a Citadel still under construction does not keep its owner in the game", () => {
    const w = testWorld(rows(80, 40));
    const first = w.buildings.find((b) => b.owner === 0 && b.kind === "citadel")!;
    addBuilding(w, 0, "citadel", 40, 20, false);
    destroyBuilding(w, first, 1);
    stepVictory(w);
    expect(w.ps[0]!.alive).toBe(false);
    expect(snapshotFor(w, 1).out).toEqual([0]);
  });

  it("the sandstorm spares every Citadel, not just the starting spots", () => {
    const storm = { x: 40, y: 20, r: 13 };
    expect(stormCovers(storm, [], 41, 21)).toBe(true);
    expect(stormCovers(storm, [{ x: 40.5, y: 20.5 }], 41, 21)).toBe(false);
  });
});

describe("buildings outside your borders", () => {
  it("crumble once the ground is lost, and stand while it is held", () => {
    const w = testWorld(rows(80, 40));
    w.noBorders = false;
    const inside = addBuilding(w, 0, "barracks", 5, 5, true);
    const outside = addBuilding(w, 0, "barracks", 40, 20, true);
    for (let i = 0; i < TERRITORY.outsideDecaySec * SIM_HZ + 10; i++) step(w);
    expect(inside.dead).toBe(false);
    expect(outside.dead).toBe(true);
  });
});

describe("bots expand", () => {
  it("raise a new Citadel by fresh gold they own once the gold near home runs low", () => {
    const w = testWorld(rows(80, 40));
    rich(w);
    addVein(w, 30, 6);
    for (let i = 0; i < 4; i++) spawnUnit(w, 0, "settler", 4 + i, 5);
    const mem = newBotMem("normal");
    while (w.tick % BOT_PROFILES.normal.thinkEvery !== 0) w.tick++;
    const build = botStep(w, 0, mem).find((c) => c.t === "build" && c.kind === "citadel");
    expect(build).toBeDefined();
    if (build?.t === "build") expect(Math.hypot(build.x + 1.5 - 30.5, build.y + 1.5 - 6.5)).toBeLessThanOrEqual(8);
  });

  it("easy bots never expand", () => {
    const w = testWorld(rows(80, 40));
    rich(w);
    addVein(w, 30, 6);
    for (let i = 0; i < 4; i++) spawnUnit(w, 0, "settler", 4 + i, 5);
    const mem = newBotMem("easy");
    while (w.tick % BOT_PROFILES.easy.thinkEvery !== 0) w.tick++;
    expect(botStep(w, 0, mem).some((c) => c.t === "build" && c.kind === "citadel")).toBe(false);
  });
});
