import { describe, expect, it } from "vitest";
import { findPath, nearestPassable, passable, walkClear } from "../src/pathfinding";
import { step } from "../src/world";
import { mapFrom, spawnUnit, testWorld } from "./helpers";

const tilesOf = (p: number[]): Array<[number, number]> => {
  const out: Array<[number, number]> = [];
  for (let i = 0; i < p.length; i += 2) out.push([Math.floor(p[i]!), Math.floor(p[i + 1]!)]);
  return out;
};

describe("pathfinding", () => {
  it("goes straight on open ground", () => {
    const m = mapFrom(["ssssss", "ssssss", "ssssss"]);
    const p = findPath(m, "infantry", 0, 1, 5, 1);
    expect(tilesOf(p).at(-1)).toEqual([5, 1]);
  });
  it("routes around water through the gap", () => {
    const m = mapFrom(["ssws", "ssws", "ssss", "ssws"]);
    const p = tilesOf(findPath(m, "infantry", 0, 0, 3, 0));
    expect(p.at(-1)).toEqual([3, 0]);
    expect(p.some(([, y]) => y === 2)).toBe(true); // must detour through the gap row
    expect(p.every(([x, y]) => !(x === 2 && y !== 2))).toBe(true);
  });
  it("cavalry avoids rock but infantry may cross it", () => {
    const m = mapFrom(["sssss", "srrrs", "sssss"]);
    const cav = tilesOf(findPath(m, "cavalry", 0, 0, 4, 2));
    expect(cav.every(([x, y]) => m.tiles[y * m.w + x] !== 5)).toBe(true);
    expect(findPath(m, "infantry", 2, 0, 2, 2).length).toBeGreaterThan(0);
  });
  it("cavalry cannot reach a goal enclosed by rock, ends adjacent", () => {
    const m = mapFrom(["rrrrr", "rsssr", "rrrrr", "sssss"]);
    const p = tilesOf(findPath(m, "cavalry", 0, 3, 2, 1));
    const end = p.at(-1)!;
    expect(m.tiles[end[1] * m.w + end[0]]).not.toBe(5);
  });
  it("unreachable goal yields a partial path toward it", () => {
    const m = mapFrom(["ssswss", "ssswss", "ssswss"]);
    const p = tilesOf(findPath(m, "infantry", 0, 1, 5, 1));
    expect(p.at(-1)![0]).toBe(2);
  });
  it("same tile is an empty path; nearestPassable finds land", () => {
    const m = mapFrom(["sws"]);
    expect(findPath(m, "infantry", 0, 0, 0, 0)).toEqual([]);
    expect(nearestPassable(m, "infantry", 1, 0)).not.toBeNull();
  });
  it("no diagonal squeeze between two blocked corners", () => {
    const m = mapFrom(["sw", "ws"]);
    expect(tilesOf(findPath(m, "infantry", 0, 0, 1, 1)).length).toBe(0);
  });
});

describe("walls are given room", () => {
  // a rock block with a corridor to its west: the smoothed route must not clip the block's corner
  const wallMap = () => mapFrom(mapRows());
  it("every leg of a smoothed path is clear of blocked tiles, with room either side", () => {
    const map = wallMap();
    const p = findPath(map, "infantry", 12, 5, 4, 1);
    expect(p.length).toBeGreaterThan(0);
    let ax = 12.5, ay = 5.5;
    for (let i = 0; i < p.length; i += 2) {
      expect(walkClear(map, "infantry", ax, ay, p[i]!, p[i + 1]!)).toBe(true);
      ax = p[i]!; ay = p[i + 1]!;
    }
  });
  it("a unit marching past the corner never steps onto rock", () => {
    const w = testWorld(mapRows());
    const u = spawnUnit(w, 0, "infantry", 11.1, 5.9);
    step(w, [{ t: "move", owner: 0, ids: [u.id], x: 3.5, y: 1.5, formation: "line" }]);
    for (let i = 0; i < 400; i++) {
      step(w, []);
      expect(passable(w.map, "infantry", Math.floor(u.x), Math.floor(u.y))).toBe(true);
    }
    expect(Math.hypot(u.x - 3.5, u.y - 1.5)).toBeLessThan(1.5);
  });
});

function mapRows(): string[] {
  return [
    "ssssssssssssssss",
    "ssssssssssssssss",
    "ssssssssssssssss",
    "ssssssssrrssssss",
    "ssssssssrrssssss",
    "ssssssssrrssssss",
    "ssssssssssssssss",
    "ssssssssssssssss",
  ];
}

describe("roads", () => {
  const dunes = () => mapFrom(Array.from({ length: 30 }, () => "d".repeat(70)));
  it("a road cancels the ground's slowdown and adds the road bonus", async () => {
    const { tileMult } = await import("../src/pathfinding");
    const { ECONOMY } = await import("../src/data/combat");
    const m = dunes();
    const plain = tileMult(m, "infantry", 5, 5);
    m.road[5 * 70 + 5] = 1;
    expect(plain).toBeLessThan(1);
    expect(tileMult(m, "infantry", 5, 5)).toBeCloseTo(ECONOMY.roadSpeedMult);
  });
  it("armies detour onto a road that is well worth it", () => {
    const m = dunes();
    for (let x = 4; x <= 60; x++) m.road[4 * 70 + x] = 1;
    for (let y = 4; y <= 24; y++) m.road[y * 70 + 60] = 1;
    const p = findPath(m, "infantry", 4, 4, 60, 24);
    let onRoad = 0;
    for (let i = 0; i < p.length; i += 2) if (m.road[Math.floor(p[i + 1]!) * 70 + Math.floor(p[i]!)]) onRoad++;
    expect(onRoad).toBeGreaterThanOrEqual(2); // it keeps to the road corner instead of cutting over the dunes
    expect(Math.floor(p[0]! )).toBeGreaterThan(40); // first leg runs a long way along the road
  });
});
