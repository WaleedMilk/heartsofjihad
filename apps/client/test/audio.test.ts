import { describe, expect, it } from "vitest";
import { SFX, SFX_VARIANTS, SFX_SEQUENCES, type SfxName } from "../src/sfxData";
import { build, buildSfx, variantCount, SR } from "../src/audio/synth";
import { ROLE_CUES } from "../src/audio/roles";

function check(data: Float32Array, label: string): void {
  expect(data.length, label).toBeGreaterThan(0);
  expect(data.length / SR, label).toBeLessThan(3);
  let peak = 0;
  for (const x of data) { expect(Number.isFinite(x), label).toBe(true); peak = Math.max(peak, Math.abs(x)); }
  expect(peak, label).toBeLessThanOrEqual(1);
}

describe("audio synth", () => {
  const names = Object.keys(SFX) as SfxName[];
  it("every base effect, variant and sequence renders finite, bounded, short samples", () => {
    for (const n of names) {
      for (let v = 0; v < variantCount(n); v++) check(buildSfx(n, v), `${n}#${v}`);
    }
    for (const [n, vs] of Object.entries(SFX_VARIANTS)) for (const p of vs) check(build(p), `variant ${n}`);
    for (const [n, seq] of Object.entries(SFX_SEQUENCES)) for (const note of seq) check(build(note.p), `seq ${n}`);
  }, 30_000); // renders every sample; slow when the whole suite runs in parallel
  it("role cues reference real effects", () => {
    for (const roles of Object.values(ROLE_CUES)) for (const cues of Object.values(roles)) for (const [n] of cues) expect(SFX[n]).toBeDefined();
  });
});
