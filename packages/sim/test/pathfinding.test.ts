import { describe, expect, it } from "vitest";
import { findPath, nearestPassable } from "../src/pathfinding";
import { mapFrom } from "./helpers";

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
