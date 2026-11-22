import { describe, expect, it } from "vitest";
import { decodeSnap, encodeSnap, type SnapMsg } from "../src";

const snap = (): SnapMsg => ({
  t: "snap", tick: 1234, viewer: 2, winner: -2, wind: [0.5, -1],
  units: new Float32Array([1, 0, 2.5, 3.5, 4, 5, 6, 7, 8, 9, 10, 11]), buildings: new Float32Array([9, 8, 7]),
  tiles: new Int32Array([5, 2, 9, 7, 11, 3]), roads: new Int32Array([4]), res: new Float32Array([300, 200, 10, 20]),
  pop: new Int32Array([3, 4, 5, 6]), points: new Float32Array(9), veins: new Float32Array([3500, 2, 120, 0]), heroes: new Float32Array([1, 0, 0]),
  vis: new Uint8Array([255, 0, 7, 1, 2]), events: [{ k: "death", x: 1, y: 2 }],
});

describe("snapshot codec", () => {
  it("round-trips every field exactly, including odd-sized byte arrays", () => {
    const a = snap();
    const b = decodeSnap(encodeSnap(a));
    expect(b.tick).toBe(1234);
    expect(b.viewer).toBe(2);
    expect(b.wind).toEqual([0.5, -1]);
    expect(b.events).toEqual(a.events);
    for (const k of ["units", "buildings", "tiles", "roads", "res", "pop", "points", "veins", "heroes", "vis"] as const) {
      expect([...b[k]]).toEqual([...a[k]]);
      expect(b[k].constructor).toBe(a[k].constructor);
    }
  });
  it("handles empty arrays and decoding from a shifted buffer", () => {
    const a = { ...snap(), units: new Float32Array(0), tiles: new Int32Array(0), vis: new Uint8Array(0) };
    const enc = encodeSnap(a);
    const shifted = new Uint8Array(enc.byteLength + 3);
    shifted.set(new Uint8Array(enc), 3);
    const b = decodeSnap(shifted.buffer.slice(3));
    expect(b.units).toHaveLength(0);
    expect([...b.res]).toEqual([300, 200, 10, 20]);
  });
  it("is much smaller than JSON for a big map update", () => {
    const a = { ...snap(), vis: new Uint8Array(1200), units: new Float32Array(12 * 300).map((_, i) => i * 0.37) };
    const json = JSON.stringify({ ...a, units: [...a.units], vis: [...a.vis], tiles: [...a.tiles], buildings: [...a.buildings] }).length;
    expect(encodeSnap(a).byteLength).toBeLessThan(json * 0.6);
  });
});
