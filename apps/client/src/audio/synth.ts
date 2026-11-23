import { SFX, SFX_VARIANTS, SFX_SEQUENCES, type SfxName } from "../sfxData";

/** Pure sample generation (no WebAudio, runs in node): ZzFX-style synthesis plus sequence mixing. */
export const SR = 44100;
const TAU = Math.PI * 2;
/** hard cap on any generated effect, in seconds */
export const MAX_SFX_SECONDS = 2.95;

/** One ZzFX parameter array -> samples. */
export function build(p: number[]): Float32Array {
  const [volume = 1, randomness = 0.05, frequency = 220, attack = 0, sustain = 0, release = 0.1, shape = 0, shapeCurve = 1, slide = 0, deltaSlide = 0, pitchJump = 0, pitchJumpTime = 0, repeatTime = 0, noise = 0, modulation = 0, bitCrush = 0, delay = 0, sustainVolume = 1, decay = 0, tremolo = 0] = p;
  const f0 = frequency * (1 + randomness * 2 * Math.random() - randomness) * TAU / SR;
  const sl0 = slide * 500 * TAU / (SR * SR);
  const dsl = deltaSlide * 500 * TAU / (SR * SR * SR);
  const mod = modulation * TAU / SR, pj = pitchJump * TAU / SR, pjt = pitchJumpTime * SR, rep = Math.floor(repeatTime * SR);
  const a = attack * SR + 9, d = decay * SR, su = sustain * SR, r = release * SR, de = delay * SR;
  const length = Math.min(Math.floor(a + d + su + r + de), Math.floor(MAX_SFX_SECONDS * SR));
  const out = new Float32Array(length);
  let f = f0, sl = sl0, t = 0, tm = 0, jumped = false, crush = 0, s = 0;
  for (let i = 0; i < length; i++) {
    if (rep && i % rep === 0) { f = f0; sl = sl0; jumped = false; }
    if (!bitCrush || ++crush % Math.max(1, Math.floor(bitCrush * 100)) === 0) {
      const ph = mod ? t + Math.sin(tm) * 3 : t;
      let w: number;
      switch (shape) {
        case 1: w = 1 - 4 * Math.abs(Math.round(ph / TAU) - ph / TAU); break;
        case 2: w = 1 - (((2 * ph) / TAU) % 2 + 2) % 2; break;
        case 3: w = Math.max(-1, Math.min(1, Math.tan(ph))); break;
        case 4: w = Math.sin((ph % TAU) ** 3); break;
        default: w = Math.sin(ph);
      }
      w = Math.sign(w) * Math.abs(w) ** shapeCurve;
      if (noise) w *= 1 - noise + noise * Math.sin(i ** 5);
      if (tremolo && rep) w *= 1 - tremolo + tremolo * Math.sin((TAU * i) / rep);
      const env = i < a ? i / a : i < a + d ? 1 - ((i - a) / d) * (1 - sustainVolume) : i < a + d + su ? sustainVolume : i < length - de ? ((length - i - de) / r) * sustainVolume : 0;
      s = w * env;
    }
    out[i] = delay && i > de ? s * 0.5 + out[Math.floor(i - de)]! * 0.5 : s;
    f += sl; sl += dsl;
    t += f;
    tm += mod;
    if (pj && !jumped && i > pjt) { f += pj; jumped = true; }
    out[i] = out[i]! * volume;
  }
  return out;
}

function sanitize(x: number): number {
  if (!Number.isFinite(x)) return 0;
  return x > 1 ? 1 : x < -1 ? -1 : x;
}

/** Number of selectable variations for an effect (sequences have exactly one). */
export function variantCount(name: SfxName): number {
  if (SFX_SEQUENCES[name]) return 1;
  return 1 + (SFX_VARIANTS[name]?.length ?? 0);
}

/** Sample data for effect `name`, variation index `variant` (0 = the base SFX entry). */
export function buildSfx(name: SfxName, variant = 0): Float32Array {
  const seq = SFX_SEQUENCES[name];
  if (seq && seq.length) {
    const cap = Math.floor(MAX_SFX_SECONDS * SR);
    const parts = seq.map((n) => ({ off: Math.floor(n.at * SR), data: build(n.p), gain: n.gain ?? 1 }));
    const len = Math.min(cap, Math.max(1, ...parts.map((p) => p.off + p.data.length)));
    const out = new Float32Array(len);
    for (const p of parts) {
      for (let i = 0; i < p.data.length && p.off + i < len; i++) out[p.off + i]! += p.data[i]! * p.gain;
    }
    for (let i = 0; i < len; i++) out[i] = sanitize(out[i]!);
    return out;
  }
  const params = variant <= 0 ? SFX[name] : (SFX_VARIANTS[name]?.[variant - 1] ?? SFX[name]);
  const out = build(params);
  for (let i = 0; i < out.length; i++) out[i] = sanitize(out[i]!);
  return out;
}
