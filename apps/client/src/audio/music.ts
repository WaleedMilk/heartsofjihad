/**
 * Layered procedural music: Hijaz on D. Three layers (peace, tension, battle) always scheduled by
 * priority and crossfaded by intensity 0..1. Oud-like plucks, frame drum, breathy ney. No vocals.
 */
const HIJAZ = [0, 1, 4, 5, 7, 8, 10, 12, 13, 16, 17, 19];
const BASE = 293.66; // D4
const STEP = 0.31; // seconds per grid step
const AHEAD = 1.8;

/** motifs as indices into HIJAZ; -1 = rest. 8 entries each. */
const MOTIFS: number[][] = [
  [0, -1, 2, 3, -1, 4, 3, 2],
  [4, 3, 2, -1, 1, 0, -1, 0],
  [0, 1, 0, -1, 3, 2, 1, 0],
  [2, -1, 3, 4, 5, -1, 4, 2],
  [5, 4, -1, 3, 2, 1, -1, 0],
  [0, -1, -1, 2, 1, -1, 0, -1],
];
const SHIFTS = [0, 0, 0, 7, 5];

const clamp01 = (x: number): number => Math.max(0, Math.min(1, x));
const rnd = (a: number, b: number): number => a + Math.random() * (b - a);

type Layer = "peace" | "tension" | "battle";

export class Music {
  private layers: Record<Layer, GainNode>;
  private target: Record<Layer, number> = { peace: 1, tension: 0, battle: 0 };
  private intensity = 0;
  private timer: ReturnType<typeof setInterval> | undefined;
  private nextTime = 0;
  private step = 0;
  private motif = MOTIFS[0]!;
  private motifIdx = 0;
  private shift = 0;
  private droneStarted = false;
  private noise: AudioBuffer;
  private enabled = true;

  constructor(private ctx: AudioContext, private bus: AudioNode) {
    const mk = (v: number): GainNode => { const g = ctx.createGain(); g.gain.value = v; g.connect(bus); return g; };
    this.layers = { peace: mk(1), tension: mk(0), battle: mk(0) };
    this.noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }

  /** whether notes should be scheduled at all (music pref on and level > 0) */
  setEnabled(on: boolean): void { this.enabled = on; }

  setIntensity(v: number): void {
    this.intensity = clamp01(Number.isFinite(v) ? v : 0);
    const i = this.intensity;
    this.target = {
      peace: clamp01(1 - (i - 0.15) / 0.4),
      tension: clamp01(1 - Math.abs(i - 0.5) / 0.4),
      battle: clamp01((i - 0.45) / 0.35),
    };
    const now = this.ctx.currentTime;
    for (const k of ["peace", "tension", "battle"] as const) {
      const p = this.layers[k].gain;
      p.cancelScheduledValues(now);
      p.setTargetAtTime(this.target[k], now, 1.4); // eased crossfade, ~4 s to settle
    }
  }

  start(): void {
    if (this.timer !== undefined) return;
    this.nextTime = this.ctx.currentTime + 0.5;
    this.timer = setInterval(() => this.tick(), 300);
  }

  private startDrone(): void {
    this.droneStarted = true;
    const ctx = this.ctx;
    for (const [fr, vol] of [[73.42, 0.16], [110, 0.1], [146.83, 0.05]] as const) {
      const o = ctx.createOscillator();
      o.type = "sine"; o.frequency.value = fr;
      const lfo = ctx.createOscillator(); lfo.frequency.value = 0.07 + fr / 4000;
      const lg = ctx.createGain(); lg.gain.value = vol * 0.4;
      const g = ctx.createGain(); g.gain.setValueAtTime(0, ctx.currentTime); g.gain.linearRampToValueAtTime(vol, ctx.currentTime + 4);
      lfo.connect(lg); lg.connect(g.gain); o.connect(g); g.connect(this.bus);
      o.start(); lfo.start();
    }
  }

  private pluck(layer: Layer, freq: number, when: number, dur: number, vel: number): void {
    const ctx = this.ctx;
    const o = ctx.createOscillator(); o.type = "triangle"; o.frequency.value = freq;
    const o2 = ctx.createOscillator(); o2.type = "sawtooth"; o2.frequency.value = freq * 2.003;
    const lp = ctx.createBiquadFilter(); lp.type = "lowpass";
    lp.frequency.setValueAtTime(2600, when);
    lp.frequency.exponentialRampToValueAtTime(500, when + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, when);
    g.gain.exponentialRampToValueAtTime(vel, when + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, when + dur);
    const g2 = ctx.createGain(); g2.gain.value = 0.18;
    o.connect(lp); o2.connect(g2); g2.connect(lp); lp.connect(g); g.connect(this.layers[layer]);
    o.start(when); o2.start(when); o.stop(when + dur + 0.05); o2.stop(when + dur + 0.05);
  }

  /** breathy reed: sine + octave partial with vibrato, plus band-passed noise */
  private ney(layer: Layer, freq: number, when: number, dur: number, vel: number): void {
    const ctx = this.ctx;
    const o = ctx.createOscillator(); o.type = "sine"; o.frequency.value = freq;
    const o2 = ctx.createOscillator(); o2.type = "sine"; o2.frequency.value = freq * 2;
    const g2 = ctx.createGain(); g2.gain.value = 0.18;
    const vib = ctx.createOscillator(); vib.frequency.value = 5 + Math.random();
    const vg = ctx.createGain(); vg.gain.value = freq * 0.006;
    vib.connect(vg); vg.connect(o.frequency); vg.connect(o2.frequency);
    const n = ctx.createBufferSource(); n.buffer = this.noise; n.loop = true;
    const bp = ctx.createBiquadFilter(); bp.type = "bandpass"; bp.frequency.value = freq * 2; bp.Q.value = 6;
    const ng = ctx.createGain(); ng.gain.value = 0.5;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, when);
    g.gain.linearRampToValueAtTime(vel, when + 0.3);
    g.gain.setValueAtTime(vel, when + Math.max(0.31, dur - 0.5));
    g.gain.linearRampToValueAtTime(0.0001, when + dur);
    o.connect(g); o2.connect(g2); g2.connect(g); n.connect(bp); bp.connect(ng); ng.connect(g); g.connect(this.layers[layer]);
    const end = when + dur + 0.05;
    o.start(when); o2.start(when); vib.start(when); n.start(when);
    o.stop(end); o2.stop(end); vib.stop(end); n.stop(end);
  }

  private drum(layer: Layer, when: number, kind: "dum" | "tek", vel: number): void {
    const ctx = this.ctx;
    const g = ctx.createGain();
    if (kind === "dum") {
      const o = ctx.createOscillator(); o.type = "sine";
      o.frequency.setValueAtTime(120, when);
      o.frequency.exponentialRampToValueAtTime(55, when + 0.2);
      g.gain.setValueAtTime(vel, when);
      g.gain.exponentialRampToValueAtTime(0.0001, when + 0.3);
      o.connect(g); g.connect(this.layers[layer]);
      o.start(when); o.stop(when + 0.35);
    } else {
      const n = ctx.createBufferSource(); n.buffer = this.noise;
      const bp = ctx.createBiquadFilter(); bp.type = "bandpass"; bp.frequency.value = 1800; bp.Q.value = 1.2;
      g.gain.setValueAtTime(vel * 0.5, when);
      g.gain.exponentialRampToValueAtTime(0.0001, when + 0.07);
      n.connect(bp); bp.connect(g); g.connect(this.layers[layer]);
      n.start(when, Math.random() * 0.5); n.stop(when + 0.1);
    }
  }

  private tick(): void {
    const ctx = this.ctx;
    if (ctx.state !== "running" || !this.enabled) { this.nextTime = Math.max(this.nextTime, ctx.currentTime); return; }
    if (!this.droneStarted) this.startDrone();
    if (this.nextTime < ctx.currentTime - 1) this.nextTime = ctx.currentTime + 0.1;
    const t = this.target;
    while (this.nextTime < ctx.currentTime + AHEAD) {
      this.scheduleStep(this.step, this.nextTime, t);
      this.nextTime += STEP;
      this.step++;
    }
  }

  private note(idx: number, octave = 1): number {
    return BASE * 2 ** ((HIJAZ[idx]! + this.shift) / 12) * octave;
  }

  private scheduleStep(step: number, when: number, t: Record<Layer, number>): void {
    const pos = step % 16;
    if (pos === 0) {
      let i = this.motifIdx;
      while (i === this.motifIdx) i = Math.floor(Math.random() * MOTIFS.length);
      this.motifIdx = i; this.motif = MOTIFS[i]!;
      this.shift = SHIFTS[Math.floor(Math.random() * SHIFTS.length)]!;
    }
    const m = this.motif[(pos >> 1) % 8]!;
    const resolve = pos === 0 ? 0 : m; // each bar opens on the tonic

    if (t.peace > 0.03 && pos % 2 === 0 && (pos === 0 || (m >= 0 && Math.random() > 0.35))) {
      this.pluck("peace", this.note(resolve), when, rnd(1.8, 2.6), rnd(0.1, 0.15));
    }
    if (t.tension > 0.03) {
      if (pos % 2 === 0 && m >= 0 && Math.random() > 0.2) this.pluck("tension", this.note(m), when, rnd(0.7, 1.1), rnd(0.07, 0.11));
      if (pos % 8 === 0 && Math.random() > 0.3) this.ney("tension", this.note(m >= 0 ? m : 0), when, rnd(2.2, 3), 0.045);
      if (pos % 4 === 0) this.drum("tension", when, "dum", pos === 0 ? 0.28 : 0.18); // slow heartbeat
    }
    if (t.battle > 0.03) {
      const mb = this.motif[pos % 8]!;
      if (mb >= 0 || pos % 4 === 0) this.pluck("battle", this.note(mb >= 0 ? mb : 0, Math.random() > 0.75 ? 2 : 1), when, rnd(0.35, 0.55), rnd(0.08, 0.12));
      if (pos % 4 === 0 && Math.random() > 0.3) this.ney("battle", this.note(mb >= 0 ? mb : 0, 2), when, rnd(1, 1.6), 0.04);
      // maqsum-like pattern over 8 steps: dum tek _ tek dum _ tek _
      const p8 = pos % 8;
      if (p8 === 0 || p8 === 4) this.drum("battle", when, "dum", p8 === 0 ? 0.4 : 0.32);
      if (p8 === 1 || p8 === 3 || p8 === 6) this.drum("battle", when, "tek", 0.3);
      if (Math.random() < 0.2) this.drum("battle", when + STEP * 0.5, "tek", 0.2);
    }
  }
}
