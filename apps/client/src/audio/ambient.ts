/** Looping noise-based ambient beds (wind, water, fire). Each bed only exists in the graph while its level is above 0. */
export interface AmbientLevels { wind: number; water: number; fire: number }
type Kind = keyof AmbientLevels;
const MAX: AmbientLevels = { wind: 0.2, water: 0.26, fire: 0.28 };
const FADE_TC = 0.3; // seconds; ~1 s to settle

class Bed {
  private gain: GainNode;
  private nodes: AudioScheduledSourceNode[] = [];
  private running = false;
  private level = 0;
  private timer: ReturnType<typeof setTimeout> | undefined;
  constructor(private ctx: AudioContext, private kind: Kind, dest: AudioNode, private white: AudioBuffer, private crackle: AudioBuffer) {
    this.gain = ctx.createGain();
    this.gain.gain.value = 0;
    this.gain.connect(dest);
  }

  private src(buf: AudioBuffer): AudioBufferSourceNode {
    const s = this.ctx.createBufferSource();
    s.buffer = buf; s.loop = true;
    s.loopStart = 0;
    this.nodes.push(s);
    return s;
  }
  private lfo(freq: number, depth: number, target: AudioParam): void {
    const o = this.ctx.createOscillator();
    o.frequency.value = freq;
    const g = this.ctx.createGain();
    g.gain.value = depth;
    o.connect(g); g.connect(target);
    this.nodes.push(o);
  }
  private filt(type: BiquadFilterType, freq: number, q = 0.7): BiquadFilterNode {
    const f = this.ctx.createBiquadFilter();
    f.type = type; f.frequency.value = freq; f.Q.value = q;
    return f;
  }
  private amp(v: number): GainNode { const g = this.ctx.createGain(); g.gain.value = v; return g; }

  private start(): void {
    const ctx = this.ctx;
    if (this.kind === "wind") {
      const bp = this.filt("bandpass", 520, 0.8), mod = this.amp(0.6);
      this.src(this.white).connect(bp); bp.connect(mod); mod.connect(this.gain);
      this.lfo(0.11, 260, bp.frequency);
      this.lfo(0.07, 0.3, mod.gain);
    } else if (this.kind === "water") {
      const lp = this.filt("lowpass", 1200), hp = this.filt("highpass", 180), mod = this.amp(0.5);
      this.src(this.white).connect(lp); lp.connect(hp); hp.connect(mod); mod.connect(this.gain);
      this.lfo(0.4, 0.22, mod.gain);
      const bp = this.filt("bandpass", 2200, 3), g2 = this.amp(0.1);
      this.src(this.white).connect(bp); bp.connect(g2); g2.connect(this.gain);
      this.lfo(1.7, 0.08, g2.gain);
    } else {
      const hp = this.filt("highpass", 900), g1 = this.amp(1);
      this.src(this.crackle).connect(hp); hp.connect(g1); g1.connect(this.gain);
      const lp = this.filt("lowpass", 250), g2 = this.amp(0.3);
      this.src(this.white).connect(lp); lp.connect(g2); g2.connect(this.gain);
      this.lfo(0.9, 0.12, g2.gain);
    }
    // stagger loop offsets so beds don't phase together
    for (const n of this.nodes) n.start(ctx.currentTime);
    this.running = true;
  }

  private stop(): void {
    for (const n of this.nodes) { try { n.stop(); n.disconnect(); } catch { /* already stopped */ } }
    this.nodes = [];
    this.running = false;
  }

  set(level: number): void {
    this.level = Math.max(0, Math.min(1, level));
    if (this.timer !== undefined) { clearTimeout(this.timer); this.timer = undefined; }
    const now = this.ctx.currentTime;
    if (this.level > 0.001) {
      if (!this.running) this.start();
      this.gain.gain.cancelScheduledValues(now);
      this.gain.gain.setTargetAtTime(this.level * MAX[this.kind], now, FADE_TC);
    } else if (this.running) {
      this.gain.gain.cancelScheduledValues(now);
      this.gain.gain.setTargetAtTime(0, now, FADE_TC);
      this.timer = setTimeout(() => { if (this.level <= 0.001) this.stop(); }, 1800);
    }
  }
}

export class Ambient {
  private beds: Record<Kind, Bed>;
  private target: AmbientLevels = { wind: 0, water: 0, fire: 0 };
  constructor(ctx: AudioContext, dest: AudioNode) {
    const white = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const w = white.getChannelData(0);
    for (let i = 0; i < w.length; i++) w[i] = (Math.random() * 2 - 1) * 0.5;
    const crackle = ctx.createBuffer(1, ctx.sampleRate * 4, ctx.sampleRate);
    const c = crackle.getChannelData(0);
    let env = 0;
    for (let i = 0; i < c.length; i++) {
      if (Math.random() < 0.0006) env = 0.4 + Math.random() * 0.6; // sparse pops
      c[i] = (Math.random() * 2 - 1) * env * 0.6 + (Math.random() * 2 - 1) * 0.02;
      env *= 0.9965;
    }
    this.beds = {
      wind: new Bed(ctx, "wind", dest, white, crackle),
      water: new Bed(ctx, "water", dest, white, crackle),
      fire: new Bed(ctx, "fire", dest, white, crackle),
    };
  }
  set(levels: Partial<AmbientLevels>): void {
    for (const k of ["wind", "water", "fire"] as const) {
      const v = levels[k];
      if (v === undefined) continue;
      const q = Math.round(Math.max(0, Math.min(1, v)) * 50) / 50; // ignore tiny changes
      if (q === this.target[k]) continue;
      this.target[k] = q;
      this.beds[k].set(q);
    }
  }
}
