import type { Graphics } from "pixi.js";

const hash = (a: number, b: number): number => { let h = Math.imul(a + 1, 374761393) ^ Math.imul(b + 7, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

type RippleKind = "move" | "attack" | "gather" | "rally";
const RIPPLE_COLOR: Record<RippleKind, number> = { move: 0xcdfcc4, attack: 0xff6b5a, gather: 0xf2c230, rally: 0x8fd0ff };

/** Short-lived combat and feedback effects (world pixels). Pure drawing: owns timers, draws into the Graphics it is given. */
export class Effects {
  private sparks: Array<{ x: number; y: number; t0: number }> = [];
  private dust: Array<{ x: number; y: number; t0: number; big: boolean }> = [];
  private ripples: Array<{ x: number; y: number; t0: number; kind: RippleKind }> = [];

  hitSpark(x: number, y: number): void { if (this.sparks.length < 80) this.sparks.push({ x, y, t0: performance.now() }); }
  dustPuff(x: number, y: number, big = false): void { if (this.dust.length < 60) this.dust.push({ x, y, t0: performance.now(), big }); }
  ripple(x: number, y: number, kind: RippleKind): void { this.ripples.push({ x, y, t0: performance.now(), kind }); if (this.ripples.length > 12) this.ripples.shift(); }

  /** sparks, dust and order ripples */
  draw(g: Graphics, now: number): void {
    this.sparks = this.sparks.filter((s) => now - s.t0 < 260);
    for (const s of this.sparks) {
      const k = (now - s.t0) / 260;
      const seed = Math.floor(s.t0);
      for (let i = 0; i < 5; i++) {
        const a = hash(seed, i) * Math.PI * 2, d = (6 + hash(seed, i + 9) * 9) * k;
        g.circle(s.x + Math.cos(a) * d, s.y + Math.sin(a) * d - k * 4, 1.8 * (1 - k) + 0.4).fill({ color: i % 2 ? 0xffe9a8 : 0xffffff, alpha: 1 - k });
      }
      g.circle(s.x, s.y, 5 * (1 - k)).fill({ color: 0xffffff, alpha: 0.6 * (1 - k) });
    }
    this.dust = this.dust.filter((d) => now - d.t0 < 700);
    for (const d of this.dust) {
      const k = (now - d.t0) / 700;
      const n = d.big ? 5 : 3, spread = d.big ? 16 : 9;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + hash(Math.floor(d.t0), i);
        g.circle(d.x + Math.cos(a) * spread * k, d.y + Math.sin(a) * spread * 0.5 * k - k * 8, (d.big ? 6 : 4) + k * (d.big ? 9 : 6)).fill({ color: 0xb9ab94, alpha: 0.5 * (1 - k) });
      }
    }
    this.ripples = this.ripples.filter((r) => now - r.t0 < 700);
    for (const r of this.ripples) {
      const k = (now - r.t0) / 700, c = RIPPLE_COLOR[r.kind];
      g.ellipse(r.x, r.y, 6 + k * 20, (6 + k * 20) * 0.5).stroke({ width: 2, color: c, alpha: 1 - k });
      g.ellipse(r.x, r.y, 3 + k * 9, (3 + k * 9) * 0.5).stroke({ width: 1.5, color: c, alpha: (1 - k) * 0.8 });
      if (r.kind === "attack") { g.moveTo(r.x - 6, r.y - 6).lineTo(r.x + 6, r.y + 6).moveTo(r.x + 6, r.y - 6).lineTo(r.x - 6, r.y + 6).stroke({ width: 2.5, color: c, alpha: 1 - k }); }
      else if (r.kind === "rally") g.moveTo(r.x, r.y).lineTo(r.x, r.y - 14 - k * 4).stroke({ width: 2, color: c, alpha: 1 - k });
    }
  }

  /** An arrow with an arc in flight, or a melee swing, depending on the attacker. */
  attack(g: Graphics, ranged: boolean, x: number, y: number, tx: number, ty: number, now: number, id: number): void {
    if (ranged) {
      const dur = 420 + Math.hypot(tx - x, ty - y) * 1.2;
      const k = ((now + id * 137) % dur) / dur;
      const at = (kk: number): [number, number] => [x + (tx - x) * kk, y + (ty - y) * kk - Math.sin(kk * Math.PI) * Math.min(26, 8 + Math.hypot(tx - x, ty - y) * 0.12)];
      const [px, py] = at(k), [bx, by] = at(Math.max(0, k - 0.07));
      g.moveTo(bx, by).lineTo(px, py).stroke({ width: 1.6, color: 0xe8dcc0, alpha: 0.95 });
      g.circle(px, py, 1.6).fill(0xffffff);
    } else if (((now / 130 + id) | 0) % 2 === 0) {
      const a = hash(id, (now / 130) | 0) * Math.PI * 2;
      g.moveTo(tx + Math.cos(a) * 8, ty - 10 + Math.sin(a) * 8).arc(tx, ty - 10, 8, a, a + 1.9).stroke({ width: 2.2, color: 0xffffff, alpha: 0.85 });
      g.circle(tx + Math.cos(a + 1) * 6, ty - 10 + Math.sin(a + 1) * 6, 1.8).fill({ color: 0xfff2b0, alpha: 0.9 });
    }
  }

  /** Layered flame: dark red base, orange body, yellow core, additive glow and drifting embers; `wind` leans the tongues. */
  flame(g: Graphics, add: Graphics, x: number, y: number, now: number, seed: number, s: number, wind: [number, number]): void {
    const a = Math.sin(now / 110 + seed * 1.7), b = Math.sin(now / 80 + seed * 2.3), c = Math.sin(now / 55 + seed * 0.9);
    const h = (12 + a * 3.5) * s, w = (6 + b * 1.2) * s, lean = wind[0] * 2.2 * s;
    g.poly([x - w, y, x - w * 0.7, y - h * 0.4, x - w * 0.2 + lean * 0.5, y - h * 0.8, x + lean, y - h * 1.08, x + w * 0.35 + lean * 0.6, y - h * 0.62, x + w, y - h * 0.3, x + w * 0.9, y]).fill({ color: 0xb8300f, alpha: 0.95 });
    g.poly([x - w * 0.75, y, x - w * 0.35, y - h * 0.5, x + lean * 0.7, y - h * 0.92, x + w * 0.4, y - h * 0.45, x + w * 0.75, y]).fill({ color: 0xee6a1c, alpha: 0.97 });
    g.poly([x - w * 0.42, y, x + lean * 0.3, y - h * (0.55 + c * 0.05), x + w * 0.42, y]).fill({ color: 0xffd04a, alpha: 0.97 });
    add.circle(x, y - h * 0.3, h * 1.1).fill({ color: 0xff8a2a, alpha: 0.16 + 0.04 * c });
    add.circle(x, y - h * 0.2, h * 0.55).fill({ color: 0xffc860, alpha: 0.18 });
    for (let i = 0; i < 2; i++) {
      const ph = ((now / 900 + hash(seed, i)) % 1);
      add.circle(x + (hash(seed, i + 3) - 0.5) * 8 + wind[0] * ph * 14, y - h * 0.5 - ph * 22 * s, 1.1 * (1 - ph) + 0.3).fill({ color: 0xffb040, alpha: 1 - ph });
    }
  }

  /** A column of smoke leaning with the wind. */
  smoke(g: Graphics, x: number, y: number, now: number, seed: number, wind: [number, number], strength = 1): void {
    for (let i = 0; i < 3; i++) {
      const ph = ((now / 1900 + hash(seed, i + 20) + i / 3) % 1);
      g.circle(x + wind[0] * ph * 34 + (hash(seed, i + 40) - 0.5) * 6, y - ph * 46 + wind[1] * ph * 10, (4 + ph * 11) * strength).fill({ color: 0x4a4541, alpha: 0.34 * (1 - ph) });
    }
  }

  /** A rally flag with a dashed line to it, for a selected building. */
  rally(g: Graphics, bx: number, by: number, rx: number, ry: number, now: number): void {
    const len = Math.hypot(rx - bx, ry - by);
    for (let d = 0; d < len; d += 12) { const k0 = d / len, k1 = Math.min(1, (d + 6) / len); g.moveTo(bx + (rx - bx) * k0, by + (ry - by) * k0).lineTo(bx + (rx - bx) * k1, by + (ry - by) * k1); }
    g.stroke({ width: 1.5, color: 0x8fd0ff, alpha: 0.6 });
    const sway = Math.sin(now / 240) * 2;
    g.moveTo(rx, ry).lineTo(rx, ry - 22).stroke({ width: 2, color: 0xe8dcc0 });
    g.poly([rx, ry - 22, rx + 14 + sway, ry - 18, rx, ry - 12]).fill({ color: 0x3fa8a0 }).stroke({ width: 1, color: 0x0f4a46 });
  }
}
