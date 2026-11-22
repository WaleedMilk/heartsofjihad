import { describe, expect, it } from "vitest";
import { Rng } from "../src/rng";
import { UNITS, TREES } from "../src";

describe("Rng", () => {
  it("is deterministic for a given seed", () => {
    const a = new Rng(42);
    const b = new Rng(42);
    for (let i = 0; i < 100; i++) expect(a.next()).toBe(b.next());
  });
  it("differs across seeds", () => {
    expect(new Rng(1).next()).not.toBe(new Rng(2).next());
  });
  it("int stays in range", () => {
    const r = new Rng(7);
    for (let i = 0; i < 1000; i++) {
      const v = r.int(3, 6);
      expect(v).toBeGreaterThanOrEqual(3);
      expect(v).toBeLessThanOrEqual(6);
    }
  });
  it("state round-trips", () => {
    const r = new Rng(9);
    r.next();
    const s = r.state;
    const x = r.next();
    r.state = s;
    expect(r.next()).toBe(x);
  });
});

describe("data", () => {
  it("cavalry beats archers, archers beat infantry, infantry beat cavalry", () => {
    expect(UNITS.cavalry.bonusVs.archer).toBeGreaterThan(1);
    expect(UNITS.archer.bonusVs.infantry).toBeGreaterThan(1);
    expect(UNITS.infantry.bonusVs.cavalry).toBeGreaterThan(1);
  });
  it("only burnt forest regrows, after 5 minutes", () => {
    expect(TREES.burntRegrowSec).toBe(300);
  });
});
