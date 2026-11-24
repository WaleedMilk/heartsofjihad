/**
 * Sound engine: ZzFX-style synthesised effects (sfxData.ts, audio/synth.ts), looping ambient beds
 * (audio/ambient.ts) and layered procedural Hijaz music (audio/music.ts). No audio files.
 *
 * API (all safe to call before unlock(); they are no-ops or are applied once the context exists):
 *   audio.unlock()                          call from the first click/key (unchanged)
 *   audio.prefs / audio.save() / audio.apply()   unchanged ({master, sfx, music, musicOn})
 *   audio.play(name, vol = 1, pan = 0)      NEW pan -1..1 (left..right; ignored where StereoPannerNode is missing).
 *                                           Picks randomly among SFX_VARIANTS, +/-8% pitch, per-effect rate limit,
 *                                           voice cap (28), master limiter. Win/lose/floodWarn/etc. are multi-note sequences.
 *   audio.playRole(kind, action, vol = 1, pan = 0)   NEW non-verbal ack stingers. kind: "settler" | "infantry" | "archer" |
 *                                           "cavalry" | "boat" | "spearman" | "knight" | "mangonel" (unknown kinds act as
 *                                           infantry; commanders pass their body kind). action: "select" | "order".
 *   audio.setAmbient({ wind, water, fire }) NEW levels 0..1 (partial ok); fades ~1 s, graph is stopped at 0.
 *   audio.setIntensity(0..1)                NEW music crossfade: 0 peace, ~0.5 tension, 1 battle (eased ~4 s). Call about
 *                                           once a second from fighting-on-screen. Music respects prefs.musicOn / music.
 * New SfxName values: spearTap, shieldTap, toolClink, bowCreak, hoofClop, boatCreak, splash, timberGroan (used by playRole,
 * also playable directly). Changed sounds: win, lose (stings), floodWarn (horn blast), stormWarn (rumble), flood, blast (heavier).
 */
import { SFX_SEQUENCES, type SfxName } from "./sfxData";
import { buildSfx, variantCount, build, SR } from "./audio/synth";
import { cuesFor, type RoleAction } from "./audio/roles";
import { Ambient, type AmbientLevels } from "./audio/ambient";
import { Music } from "./audio/music";

export { build };
export type { SfxName, RoleAction, AmbientLevels };

interface Prefs { master: number; sfx: number; music: number; musicOn: boolean }
const DEFAULTS: Prefs = { master: 0.7, sfx: 0.8, music: 0.4, musicOn: true };
const KEY = "hoj-audio";
const MAX_VOICES = 28;
/** key moments are never dropped by the voice cap */
const PRIORITY = new Set<SfxName>(["win", "lose", "alert", "floodWarn", "stormWarn", "flood", "blast", "collapse", "citadelHit"]);
/** minimum ms between two plays of the same effect, so a big fight doesn't become a wall of noise */
const GAP: Partial<Record<SfxName, number>> = {
  death: 70, sword: 90, arrow: 90, click: 40, select: 60, order: 80, coin: 300, alert: 3000, collapse: 200,
  spearTap: 60, shieldTap: 60, toolClink: 60, bowCreak: 80, hoofClop: 120, boatCreak: 150, splash: 100, timberGroan: 200,
  floodWarn: 2000, stormWarn: 2000, citadelHit: 450,
};

class AudioEngine {
  prefs: Prefs = { ...DEFAULTS };
  private ctx: AudioContext | null = null;
  private out: GainNode | null = null;
  private sfxBus: GainNode | null = null;
  private musicBus: GainNode | null = null;
  private cache = new Map<string, AudioBuffer>();
  private last = new Map<SfxName, number>();
  private voices = 0;
  private ambient: Ambient | null = null;
  private music: Music | null = null;
  private pendingAmbient: Partial<AmbientLevels> = {};
  private pendingIntensity = 0;

  constructor() {
    try { Object.assign(this.prefs, JSON.parse(localStorage.getItem(KEY) ?? "{}") as Partial<Prefs>); } catch { /* storage unavailable */ }
  }

  /** Browsers only allow audio after a gesture: call this from the first click or key press. */
  unlock(): void {
    if (!this.ctx) {
      try { this.ctx = new AudioContext(); } catch { return; }
      const ctx = this.ctx;
      this.out = ctx.createGain();
      this.sfxBus = ctx.createGain();
      this.musicBus = ctx.createGain();
      // master limiter: compressor then a fixed trim so peaks stay well under full scale
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -14; comp.knee.value = 8; comp.ratio.value = 14; comp.attack.value = 0.003; comp.release.value = 0.2;
      const trim = ctx.createGain();
      trim.gain.value = 0.7;
      this.sfxBus.connect(this.out);
      this.musicBus.connect(this.out);
      this.out.connect(comp); comp.connect(trim); trim.connect(ctx.destination);
      this.apply(true);
      this.ambient = new Ambient(ctx, this.sfxBus);
      this.ambient.set(this.pendingAmbient);
      this.music = new Music(ctx, this.musicBus);
      this.music.setIntensity(this.pendingIntensity);
      this.music.setEnabled(this.musicAudible());
      if (AudioEngine.MUSIC_ENABLED) this.music.start();
    }
    void this.ctx.resume();
  }

  save(): void { try { localStorage.setItem(KEY, JSON.stringify(this.prefs)); } catch { /* ignore */ } }

  /** Music is switched off for now; flip to true to bring it back. */
  private static readonly MUSIC_ENABLED = false;
  private musicAudible(): boolean { return AudioEngine.MUSIC_ENABLED && this.prefs.musicOn && this.prefs.music > 0; }

  apply(immediate = false): void {
    if (!this.ctx || !this.out || !this.sfxBus || !this.musicBus) return;
    const now = this.ctx.currentTime;
    const set = (p: AudioParam, v: number): void => {
      if (immediate) p.value = v; else { p.cancelScheduledValues(now); p.setTargetAtTime(v, now, 0.03); }
    };
    set(this.out.gain, this.prefs.master);
    set(this.sfxBus.gain, this.prefs.sfx);
    set(this.musicBus.gain, this.prefs.musicOn ? this.prefs.music : 0);
    this.music?.setEnabled(this.musicAudible());
  }

  private buffer(name: SfxName): AudioBuffer {
    const n = variantCount(name);
    const v = n > 1 ? Math.floor(Math.random() * n) : 0;
    const key = `${name}#${v}`;
    let buf = this.cache.get(key);
    if (!buf) {
      const data = buildSfx(name, v);
      buf = this.ctx!.createBuffer(1, Math.max(1, data.length), SR);
      buf.getChannelData(0).set(data);
      this.cache.set(key, buf);
    }
    return buf;
  }

  /** Play an effect; `vol` (0..1) lets distant events be quieter, `pan` (-1..1) places it in the stereo field. */
  play(name: SfxName, vol = 1, pan = 0, delay = 0): void {
    const ctx = this.ctx;
    if (!ctx || !this.sfxBus || ctx.state !== "running" || !(vol > 0.02)) return;
    if (this.voices >= MAX_VOICES && !PRIORITY.has(name)) return;
    const now = performance.now();
    if (now - (this.last.get(name) ?? -1e9) < (GAP[name] ?? 0)) return;
    this.last.set(name, now);
    const src = ctx.createBufferSource();
    src.buffer = this.buffer(name);
    // sequences keep their musical pitch; one-shots get +/-8% variation
    src.playbackRate.value = SFX_SEQUENCES[name] && PRIORITY.has(name) ? 1 : 0.92 + Math.random() * 0.16;
    const g = ctx.createGain();
    g.gain.value = Math.max(0, Math.min(1, vol));
    src.connect(g);
    let tail: AudioNode = g;
    if (pan !== 0 && typeof ctx.createStereoPanner === "function") {
      const p = ctx.createStereoPanner();
      p.pan.value = Math.max(-1, Math.min(1, pan));
      g.connect(p);
      tail = p;
    }
    tail.connect(this.sfxBus);
    this.voices++;
    src.onended = () => { this.voices = Math.max(0, this.voices - 1); try { tail.disconnect(); g.disconnect(); } catch { /* ignore */ } };
    src.start(ctx.currentTime + Math.max(0, delay));
  }

  /** Non-verbal acknowledgement for a unit class (tool clink, spear tap, bow creak, hoof clop, boat creak, timber groan). */
  playRole(kind: string, action: RoleAction, vol = 1, pan = 0): void {
    for (const [name, delay, rel] of cuesFor(kind, action)) this.play(name, vol * rel, pan, delay);
  }

  /** Ambient bed levels 0..1 (partial ok); fades smoothly and costs nothing at 0. */
  setAmbient(levels: Partial<AmbientLevels>): void {
    Object.assign(this.pendingAmbient, levels);
    this.ambient?.set(levels);
  }

  /** Music intensity 0 (peace) .. 1 (battle), crossfaded smoothly. */
  setIntensity(v: number): void {
    this.pendingIntensity = v;
    this.music?.setIntensity(v);
  }
}

export const audio = new AudioEngine();
