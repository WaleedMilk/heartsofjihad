import { Container, Graphics, Texture, TilingSprite } from "pixi.js";
import { T } from "@hoj/sim";
import { hash01 } from "./art";
import { TILE } from "./config";

const KEY = "hoj-ambient";
/** Ambient effects default on, except on touch screens (battery); Settings > Graphics toggles them. */
export function ambientOn(): boolean {
  try {
    const v = localStorage.getItem(KEY);
    if (v !== null) return v === "1";
  } catch { /* storage unavailable */ }
  return !window.matchMedia?.("(pointer: coarse)").matches;
}

/** Soft cloud-shadow blobs on a seamless tile (blobs wrap around the edges). */
function cloudTexture(): Texture {
  const S = 256;
  const c = document.createElement("canvas");
  c.width = c.height = S;
  const g = c.getContext("2d")!;
  for (let i = 0; i < 9; i++) {
    const x = hash01(i, 11) * S, y = hash01(i, 12) * S, r = 34 + hash01(i, 13) * 46;
    for (const ox of [-S, 0, S]) {
      for (const oy of [-S, 0, S]) {
        const gr = g.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, r);
        gr.addColorStop(0, "rgba(18,26,38,0.55)");
        gr.addColorStop(1, "rgba(18,26,38,0)");
        g.fillStyle = gr;
        g.fillRect(x + ox - r, y + oy - r, r * 2, r * 2);
      }
    }
  }
  const t = Texture.from(c);
  t.source.scaleMode = "linear";
  t.source.addressMode = "repeat";
  return t;
}

/**
 * Cheap atmosphere: cloud shadows drifting with the wind, and sparkles on open water. No gameplay effect, capped work per frame.
 */
export class Ambient {
  private clouds: TilingSprite;
  private glints = new Graphics();
  private water: number[] = [];
  private last = 0;
  enabled = ambientOn();

  /** add this to the world, between the units and the fire effects */
  readonly layer = new Container();

  constructor(private mapW: number, private mapH: number, tiles: Uint8Array) {
    this.clouds = new TilingSprite({ texture: cloudTexture(), width: mapW * TILE, height: mapH * TILE });
    this.clouds.tileScale.set(3.2);
    this.clouds.alpha = 0.2;
    this.clouds.eventMode = "none";
    this.glints.eventMode = "none";
    this.layer.addChild(this.clouds, this.glints);
    for (let i = 0; i < tiles.length; i++) if (tiles[i] === T.WATER) this.water.push(i);
    window.addEventListener("hoj-prefs", () => { this.enabled = ambientOn(); });
  }

  frame(now: number, wind: [number, number], view: { x0: number; y0: number; x1: number; y1: number }): void {
    const on = this.enabled;
    this.clouds.visible = on;
    this.glints.clear();
    if (!on) return;
    const dt = Math.min(0.1, (now - (this.last || now)) / 1000);
    this.last = now;
    this.clouds.tilePosition.x += (wind[0] * 9 + 3) * dt;
    this.clouds.tilePosition.y += wind[1] * 9 * dt;
    if (!this.water.length) return;
    const SLOTS = 70;
    for (let s = 0; s < SLOTS; s++) {
      const period = 1700 + hash01(s, 3) * 1400;
      const cycle = Math.floor((now + s * 211) / period);
      const ph = ((now + s * 211) % period) / period;
      const idx = this.water[Math.floor(hash01(s * 7 + cycle, 5) * this.water.length)]!;
      const x = (idx % this.mapW) * TILE + hash01(cycle, s) * TILE, y = Math.floor(idx / this.mapW) * TILE + hash01(s, cycle + 9) * TILE;
      if (x < view.x0 || x > view.x1 || y < view.y0 || y > view.y1) continue;
      const a = Math.sin(ph * Math.PI) * 0.55;
      const w = 3 + hash01(s, cycle) * 4;
      this.glints.moveTo(x - w, y).lineTo(x + w, y).stroke({ width: 1.3, color: 0xf4fbff, alpha: a });
    }
  }
}
