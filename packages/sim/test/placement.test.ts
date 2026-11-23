import { describe, expect, it } from "vitest";
import { anchorFor, canPlace } from "../src/placement";
import { mapFrom } from "./helpers";

const base = () => mapFrom(["ssssssssss", "ssssssssss", "ssssssssss", "ssssssssss", "ssssssssss", "ssssssssss"]);

describe("canPlace", () => {
  it("land buildings go on steppe/dunes but not on forest, water, ford, rock or mountain", () => {
    const m = mapFrom(["sdtwfrmh"]);
    const ok = (x: number) => canPlace(m, [], "palisade", x, 0);
    expect(ok(0)).toBe(true); // steppe
    expect(ok(1)).toBe(true); // dunes
    expect(ok(2)).toBe(false); // forest
    expect(ok(3)).toBe(false); // water
    expect(ok(4)).toBe(false); // ford
    expect(ok(5)).toBe(false); // rock
    expect(ok(6)).toBe(false); // mountain
    expect(ok(7)).toBe(true); // plateau counts as buildable land
  });
  it("rejects out-of-bounds footprints, including partial overlap with the edge", () => {
    const m = base();
    expect(canPlace(m, [], "barracks", -1, 0)).toBe(false);
    expect(canPlace(m, [], "barracks", 9, 0)).toBe(false); // 2 wide, would reach x=10
    expect(canPlace(m, [], "barracks", 8, 4)).toBe(true);
    expect(canPlace(m, [], "barracks", 8, 5)).toBe(false); // 2 tall, would reach y=6
    expect(canPlace(m, [], "citadel", 8, 0)).toBe(false);
  });
  it("rejects overlap with existing buildings and with blocked tiles", () => {
    const m = base();
    expect(canPlace(m, [{ kind: "barracks", x: 2, y: 2 }], "palisade", 3, 3)).toBe(false);
    expect(canPlace(m, [{ kind: "barracks", x: 2, y: 2 }], "palisade", 4, 3)).toBe(true);
    m.blocked[1 * m.w + 5] = 1;
    expect(canPlace(m, [], "palisade", 5, 1)).toBe(false);
    expect(canPlace(m, [], "barracks", 4, 0)).toBe(false); // footprint covers (5,1)
  });
  it("watchtowers only on plateau tiles", () => {
    const m = mapFrom(["hhs", "hhs"]);
    expect(canPlace(m, [], "watchtower", 0, 0)).toBe(true);
    expect(canPlace(m, [], "watchtower", 2, 0)).toBe(false);
  });
  it("bridges go on water next to land, or next to an existing bridge, never on land or ford", () => {
    const m = mapFrom(["ssswwwwss", "ssswwwwss"]);
    expect(canPlace(m, [], "bridge", 3, 0)).toBe(true); // touches land at x=2
    expect(canPlace(m, [], "bridge", 4, 0)).toBe(false); // only water neighbours
    expect(canPlace(m, [], "bridge", 0, 0)).toBe(false); // land tile
    // after the first bridge tile exists the next water tile along it becomes legal
    m.tiles[0 * m.w + 3] = 12; // BRIDGE
    expect(canPlace(m, [], "bridge", 4, 0)).toBe(true);
    const f = mapFrom(["ssfs"]);
    expect(canPlace(f, [], "bridge", 2, 0)).toBe(false); // ford is not water
  });
  it("a bridge site can't be duplicated on the same tile", () => {
    const m = mapFrom(["ssswwss"]);
    expect(canPlace(m, [{ kind: "bridge", x: 3, y: 0 }], "bridge", 3, 0)).toBe(false);
  });
  it("anchorFor centres the footprint on the clicked tile", () => {
    expect(anchorFor("citadel", 10, 10)).toEqual({ x: 9, y: 9 });
    // a 2x2 centred on the tile edge at 10.0 spans 9..11; centred on the middle of tile 10 it spans 10..12
    expect(anchorFor("barracks", 10, 10)).toEqual({ x: 9, y: 9 });
    expect(anchorFor("barracks", 10.5, 10.5)).toEqual({ x: 10, y: 10 });
    expect(anchorFor("palisade", 10, 10)).toEqual({ x: 10, y: 10 });
  });
});

describe("watchtower", () => {
  it("is a lookout only: long sight, no arrows (unlike the archer tower)", async () => {
    const { BUILDINGS } = await import("../src/data/buildings");
    expect(BUILDINGS.watchtower.arrow).toBeUndefined();
    expect(BUILDINGS.archerTower.arrow).toBeDefined();
    expect(BUILDINGS.watchtower.vision).toBeGreaterThan(BUILDINGS.archerTower.vision);
  });
});
