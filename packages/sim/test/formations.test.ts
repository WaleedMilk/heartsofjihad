import { describe, expect, it } from "vitest";
import { assignSlots, FORMATIONS, formationSlots } from "../src/formations";

describe("formations", () => {
  for (const f of FORMATIONS) {
    it(`${f}: right slot count, distinct, centred on target`, () => {
      for (const n of [1, 5, 12, 30]) {
        const s = formationSlots(f, n, 50, 50, 0, 1);
        expect(s).toHaveLength(n);
        expect(new Set(s.map((p) => `${p.x.toFixed(2)},${p.y.toFixed(2)}`)).size).toBe(n);
        const cx = s.reduce((a, p) => a + p.x, 0) / n;
        const cy = s.reduce((a, p) => a + p.y, 0) / n;
        expect(Math.hypot(cx - 50, cy - 50)).toBeLessThan(0.7);
      }
    });
  }
  it("line is wide and shallow; square is compact", () => {
    const span = (f: Parameters<typeof formationSlots>[0]) => {
      const s = formationSlots(f, 16, 0, 0, 0, 1);
      const xs = s.map((p) => p.x);
      const ys = s.map((p) => p.y);
      return { w: Math.max(...xs) - Math.min(...xs), d: Math.max(...ys) - Math.min(...ys) };
    };
    expect(span("line").w).toBeGreaterThan(span("line").d);
    const sq = span("square");
    expect(sq.w).toBeLessThan(span("line").w);
    expect(sq.d).toBeGreaterThan(span("line").d);
  });
  it("formation rotates with facing", () => {
    const a = formationSlots("line", 5, 0, 0, 0, 1);
    const b = formationSlots("line", 5, 0, 0, 1, 0);
    expect(Math.max(...a.map((p) => p.x)) - Math.min(...a.map((p) => p.x))).toBeGreaterThan(3);
    expect(Math.max(...b.map((p) => p.y)) - Math.min(...b.map((p) => p.y))).toBeGreaterThan(3);
  });
  it("assignSlots is a bijection", () => {
    const units = Array.from({ length: 7 }, (_, i) => ({ x: i * 1.3, y: (i % 3) * 0.7 }));
    const slots = formationSlots("line", 7, 20, 20, 1, 0);
    const pairs = assignSlots(units, slots, 1, 0);
    expect(new Set(pairs.map((p) => p.slot)).size).toBe(7);
    expect(new Set(pairs.map((p) => p.unit)).size).toBe(7);
  });
});
