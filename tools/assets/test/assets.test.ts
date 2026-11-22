import { describe, expect, it } from "vitest";
import { coverage, render } from "../src/render";
import { infantry } from "../src/legacy/infantry";

describe("asset pipeline", () => {
  it("renders infantry with sane silhouette coverage", () => {
    const r = render(infantry.svg(), 2);
    expect(r.width).toBe(64);
    const c = coverage(r.rgba);
    expect(c).toBeGreaterThan(0.12);
    expect(c).toBeLessThan(0.85);
  });
});
