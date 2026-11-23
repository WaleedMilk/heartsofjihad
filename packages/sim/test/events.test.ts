import { describe, expect, it } from "vitest";
import { EVENTS } from "../src/data/world";
import { MOVE_MULT, T } from "../src/data/terrain";
import { unitDef } from "../src/data/commanders";
import { planEvents, stormCovers } from "../src/systems/events";
import { buildReport } from "../src/systems/report";
import { addEvent } from "../src/systems/common";
import { snapshotFor, step, worldFromMap } from "../src/world";
import type { World } from "../src/types";
import { mapFrom, rows, spawnUnit, testWorld } from "./helpers";

const run = (w: World, n: number): void => { for (let i = 0; i < n; i++) step(w); };
const riverRows = (): string[] => rows(40, 20).map((r, y) => (y >= 8 && y <= 11 ? r.slice(0, 18) + "fff" + r.slice(21) : r)).map((r, y) => (y === 5 ? r.slice(0, 18) + "www" + r.slice(21) : r));

describe("flood", () => {
  it("is scheduled only on maps that have fords, inside the configured window, from the seed alone", () => {
    const dry = planEvents(mapFrom(rows(30, 30)), 5);
    expect(dry.flood.phase).toBe(3);
    const wet = planEvents(mapFrom(riverRows()), 5);
    expect(wet.flood.at).toBeGreaterThanOrEqual(EVENTS.flood.earliestSec * 10 - 1);
    expect(wet.flood.at).toBeLessThanOrEqual(EVENTS.flood.latestSec * 10 + 1);
    expect(planEvents(mapFrom(riverRows()), 5)).toEqual(wet);
  });

  it("warns, sweeps units off the fords hurting them, closes the fords for a while, then reopens them", () => {
    const w = testWorld(riverRows());
    w.flood.at = 0;
    w.storm.phase = 3;
    const u = spawnUnit(w, 0, "infantry", 19.5, 9.5);
    const max = unitDef(u).hp;
    step(w);
    expect(w.flood.phase).toBe(1);
    run(w, EVENTS.flood.warnSec * 10 + 2);
    expect(w.flood.phase).toBe(2);
    expect(w.map.tiles[9 * 40 + 19]).toBe(T.FLOODED);
    expect(MOVE_MULT[T.FLOODED].infantry).toBe(0);
    expect(u.dead).toBe(false);
    expect(w.map.tiles[Math.floor(u.y) * 40 + Math.floor(u.x)]).not.toBe(T.FLOODED);
    expect(u.hp).toBeLessThan(max * 0.5);
    expect(u.stun).toBeGreaterThan(0);
    run(w, EVENTS.flood.fordClosedSec * 10 + 5);
    expect(w.flood.phase).toBe(3);
    expect(w.map.tiles[9 * 40 + 19]).toBe(T.FORD);
  });

  it("can be turned off", () => {
    const both = worldFromMap(mapFrom(riverRows()), 1, 2, { flood: false, storm: false });
    expect(both.flood.phase).toBe(3);
    expect(both.storm.phase).toBe(3);
    const stormOnly = worldFromMap(mapFrom(riverRows()), 1, 2, { flood: false });
    expect(stormOnly.flood.phase).toBe(3);
    expect(stormOnly.storm.phase).toBe(0);
    const floodOnly = worldFromMap(mapFrom(riverRows()), 1, 2, { storm: false });
    expect(floodOnly.flood.phase).toBe(0);
    expect(floodOnly.storm.phase).toBe(3);
  });
});

describe("sandstorm", () => {
  it("never covers tiles near a Citadel start, and covers open ground inside its radius", () => {
    const storm = { x: 20, y: 20, r: 13 };
    const starts = [{ x: 22, y: 22 }];
    expect(stormCovers(storm, starts, 20, 20)).toBe(false);
    expect(stormCovers(storm, [{ x: 0, y: 0 }], 20, 20)).toBe(true);
    expect(stormCovers(storm, [{ x: 0, y: 0 }], 40, 20)).toBe(false);
  });

  it("gives total fog inside: nobody there sees out, nobody outside sees in", () => {
    const w = testWorld(rows(60, 20));
    w.flood.phase = 3;
    const outside = spawnUnit(w, 0, "infantry", 5.5, 10.5);
    const inside = spawnUnit(w, 1, "infantry", 30.5, 10.5);
    const nearby = spawnUnit(w, 0, "infantry", 24.5, 10.5);
    run(w, 3);
    expect(w.seenUnits[0]!.has(inside.id)).toBe(true); // clear day: nearby sees him
    w.storm = { ...w.storm, phase: 2, x: 30, y: 10, r: 8, dx: 1, dy: 0, endX: 999, endY: 10 };
    run(w, 12);
    expect(w.seenUnits[0]!.has(inside.id)).toBe(false);
    expect(w.fog[0]![10 * 60 + 30]).toBe(0);
    // a unit inside the storm sees nothing around itself
    const friend = spawnUnit(w, 0, "infantry", 28.5, 10.5);
    run(w, 12);
    expect(w.seenUnits[0]!.has(inside.id)).toBe(false);
    expect(outside.dead || nearby.dead || friend.dead).toBe(false);
  });

  it("warns, rolls across the map, then ends", () => {
    const w = testWorld(rows(40, 40));
    w.flood.phase = 3;
    w.storm.at = 400;
    step(w);
    expect(w.storm.phase).toBe(0);
    run(w, 400 - EVENTS.storm.warnSec * 10);
    expect(w.storm.phase).toBe(1);
    run(w, EVENTS.storm.warnSec * 10 + 1);
    expect(w.storm.phase).toBe(2);
    const x0 = w.storm.x, y0 = w.storm.y;
    run(w, 20);
    expect(Math.hypot(w.storm.x - x0, w.storm.y - y0)).toBeGreaterThan(1);
    run(w, 3000);
    expect(w.storm.phase).toBe(3);
  });
});

describe("match report", () => {
  it("awards only strictly-best positive stats and tracks the biggest fight", () => {
    const w = testWorld(rows(40, 40), 3);
    w.ps[0]!.stats.kills = 9; w.ps[1]!.stats.kills = 3;
    w.ps[0]!.stats.treesBurned = 4; w.ps[1]!.stats.treesBurned = 4;
    w.ps[2]!.stats.bridgesBurned = 2;
    for (let i = 0; i < 5; i++) addEvent(w, "death", 10 + i * 0.1, 10);
    addEvent(w, "death", 35, 35);
    const r = buildReport(w);
    expect(r.awards.find((a) => a.id === "mvp")?.player).toBe(0);
    expect(r.awards.find((a) => a.id === "arsonist")).toBeUndefined(); // tie
    expect(r.awards.find((a) => a.id === "bridge")?.player).toBe(2);
    expect(r.awards.find((a) => a.id === "tycoon")).toBeUndefined(); // nothing mined
    expect(r.biggestFight?.deaths).toBe(5);
  });

  it("reaches the snapshot once a team has won, together with the event state", () => {
    const w = testWorld(rows(40, 40));
    expect(snapshotFor(w, 0).report).toBeUndefined();
    expect(snapshotFor(w, 0).env.flood).toHaveLength(2);
    w.winnerTeam = 1;
    expect(snapshotFor(w, 0).report?.players).toHaveLength(2);
  });
});
