import type { PointKind } from "../data/points";
import { T, type Terrain } from "../data/terrain";
import { fbm } from "../mapgen/noise";
import type { GameMap, MapPoint } from "../mapgen/types";

/**
 * Authoring kit for hand-made maps. Maps are small scripts that stamp shapes onto a grid. With `sym` of 2 or 4
 * every stamp is repeated by 180° / 90° rotations around the centre, so all players get identical surroundings.
 * Order of calls matters for starts: each `start()` adds one start per rotation (player 0 first).
 */
export class MapBuilder {
  readonly tiles: Uint8Array;
  readonly starts: Array<{ x: number; y: number }> = [];
  readonly gold: Array<{ x: number; y: number }> = [];
  readonly points: MapPoint[] = [];
  /** extra neutral features a map may declare (e.g. the Great Pyramid) */
  readonly features: Array<{ kind: string; x: number; y: number }> = [];

  constructor(readonly size: number, base: Terrain, readonly seed: number, readonly sym: 1 | 2 | 4 = 1) {
    this.tiles = new Uint8Array(size * size).fill(base);
  }

  private rot(x: number, y: number, k: number): [number, number] {
    const S = this.size - 1;
    let px = x, py = y;
    for (let i = 0; i < k; i++) [px, py] = [S - py, px];
    return [px, py];
  }
  private copies(x: number, y: number): Array<[number, number]> {
    const ks = this.sym === 1 ? [0] : this.sym === 2 ? [0, 2] : [0, 1, 2, 3];
    return ks.map((k) => this.rot(x, y, k));
  }
  private in(x: number, y: number): boolean { return x >= 0 && y >= 0 && x < this.size && y < this.size; }

  at(x: number, y: number): number { return this.tiles[y * this.size + x]!; }
  set(x: number, y: number, t: Terrain): void {
    for (const [cx, cy] of this.copies(x, y)) if (this.in(cx, cy)) this.tiles[cy * this.size + cx] = t;
  }
  rect(x0: number, y0: number, x1: number, y1: number, t: Terrain): void {
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) this.set(x, y, t);
  }
  disc(cx: number, cy: number, r: number, t: Terrain, rough = 0): void {
    const R = r * (1 + rough);
    for (let y = Math.floor(cy - R); y <= cy + R; y++) for (let x = Math.floor(cx - R); x <= cx + R; x++) if (Math.hypot(x + 0.5 - cx, y + 0.5 - cy) <= this.edge(r, rough, x, y)) this.set(x, y, t);
  }
  /** radius of a patch at a tile: wobbles around `r` so cleared areas have organic, not octagonal, outlines */
  private edge(r: number, rough: number, x: number, y: number): number {
    return rough ? r * (1 - rough + 2 * rough * fbm(x * 0.3, y * 0.3, this.seed + 99, 2)) : r;
  }
  /** noisy ellipse (organic blobs: plateaus, lakes, groves) */
  blob(cx: number, cy: number, rx: number, ry: number, t: Terrain, rough = 0.25, salt = 0): void {
    for (let y = Math.floor(cy - ry * 1.4); y <= cy + ry * 1.4; y++) {
      for (let x = Math.floor(cx - rx * 1.4); x <= cx + rx * 1.4; x++) {
        const d = Math.hypot((x + 0.5 - cx) / rx, (y + 0.5 - cy) / ry);
        const n = fbm(x * 0.12, y * 0.12, this.seed + salt, 2) - 0.5;
        if (d + n * rough * 2 <= 1) this.set(x, y, t);
      }
    }
  }
  /** annulus with optional gaps (gates), given as angles in radians and a gap half-width in tiles */
  ring(cx: number, cy: number, r0: number, r1: number, t: Terrain, gaps: number[] = [], gapHalf = 2): void {
    for (let y = Math.floor(cy - r1); y <= cy + r1; y++) {
      for (let x = Math.floor(cx - r1); x <= cx + r1; x++) {
        const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
        if (d < r0 || d > r1) continue;
        const a = Math.atan2(y + 0.5 - cy, x + 0.5 - cx);
        if (gaps.some((g) => Math.abs(Math.hypot(Math.cos(a) - Math.cos(g), Math.sin(a) - Math.sin(g)) * d) < gapHalf)) continue;
        this.set(x, y, t);
      }
    }
  }
  /** thick polyline */
  path(pts: Array<[number, number]>, width: number, t: Terrain): void {
    for (let i = 1; i < pts.length; i++) {
      const [x0, y0] = pts[i - 1]!, [x1, y1] = pts[i]!;
      const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 2);
      for (let s = 0; s <= n; s++) this.disc(x0 + ((x1 - x0) * s) / n, y0 + ((y1 - y0) * s) / n, width / 2, t);
    }
  }
  /**
   * Noise scatter into tiles matching `where`. The field is made rotationally symmetric by summing the noise at the
   * rotated copies of each tile (variance preserved), so every sector is identical and there are no seams where
   * the mirrored quadrants meet.
   */
  scatter(t: Terrain, where: (cur: number, x: number, y: number) => boolean, threshold: number, freq = 0.15, salt = 0): void {
    const k = this.sym;
    const hits: number[] = [];
    for (let y = 0; y < this.size; y++) {
      for (let x = 0; x < this.size; x++) {
        if (!where(this.at(x, y), x, y)) continue;
        let sum = 0;
        for (const [cx, cy] of this.copies(x, y)) sum += fbm(cx * freq, cy * freq, this.seed + 17 + salt, 2) - 0.5;
        if (0.5 + sum / Math.sqrt(k) > threshold) hits.push(y * this.size + x);
      }
    }
    for (const i of hits) this.tiles[i] = t;
  }
  /**
   * A raised plateau: cliff ring around a HILL top. Each ramp angle cuts a lane through the cliff
   * (a HILL tile touching low ground is a ramp).
   */
  plateau(cx: number, cy: number, rx: number, ry: number, ramps: number[] = [], salt = 0): void {
    this.blob(cx, cy, rx + 2, ry + 2, T.ROCK, 0.2, salt);
    this.blob(cx, cy, rx, ry, T.HILL, 0.2, salt);
    for (const a of ramps) {
      const pts: Array<[number, number]> = [[cx + Math.cos(a) * rx * 0.4, cy + Math.sin(a) * ry * 0.4], [cx + Math.cos(a) * (rx + 3.5), cy + Math.sin(a) * (ry + 3.5)]];
      this.path(pts, 3, T.HILL);
      this.disc(cx + Math.cos(a) * (rx + 4.5), cy + Math.sin(a) * (ry + 4.5), 2.2, T.STEPPE);
    }
  }
  /** make a circle of steppe so a base or point is never buried in forest or water */
  clear(cx: number, cy: number, r: number, t: Terrain = T.STEPPE): void { this.disc(cx, cy, r, t, 0.15); }

  start(x: number, y: number): void { for (const [cx, cy] of this.copies(x, y)) this.starts.push({ x: cx, y: cy }); }
  /**
   * Level a patch for a deposit or point without breaking the terrain around it: on a plateau the patch stays plateau
   * (never a pit with cliff walls), on low ground it never cuts into a neighbouring plateau or its cliff ring.
   */
  private level(cx: number, cy: number, r: number): void {
    // decided on the first copy and stamped through set(), so every rotated copy gets the identical shape
    const onHill = this.in(cx, cy) && this.at(cx, cy) === T.HILL;
    for (let y = Math.floor(cy - r * 1.2); y <= cy + r * 1.2; y++) {
      for (let x = Math.floor(cx - r * 1.2); x <= cx + r * 1.2; x++) {
        if (!this.in(x, y) || Math.hypot(x - cx, y - cy) > this.edge(r, 0.2, x, y)) continue;
        const cur = this.at(x, y);
        if (onHill) { if (cur !== T.ROCK) this.set(x, y, T.HILL); }
        else if (cur !== T.HILL && cur !== T.ROCK) this.set(x, y, T.STEPPE);
      }
    }
  }
  goldAt(x: number, y: number): void {
    for (const [cx, cy] of this.copies(x, y)) this.gold.push({ x: cx, y: cy });
    this.level(x, y, 2);
  }
  point(kind: PointKind, x: number, y: number, clear = true): void {
    for (const [cx, cy] of this.copies(x, y)) this.points.push({ kind, x: cx, y: cy });
    if (clear) this.level(x, y, 2.5);
  }
  /** a single (non-mirrored) point, for things that sit on the map centre */
  pointOnce(kind: PointKind, x: number, y: number, clear = false): void { this.points.push({ kind, x, y }); if (clear) this.level(x, y, 2.5); }
  feature(kind: string, x: number, y: number): void { for (const [cx, cy] of this.copies(x, y)) this.features.push({ kind, x: cx, y: cy }); }

  build(): GameMap {
    const n = this.size * this.size;
    return {
      w: this.size, h: this.size, tiles: this.tiles.slice(), blocked: new Uint8Array(n), road: new Uint8Array(n),
      starts: this.starts.map((s) => ({ ...s })), gold: this.gold.map((g) => ({ ...g })), points: this.points.map((p) => ({ ...p })),
      features: this.features.map((f) => ({ ...f })), seed: this.seed,
    };
  }
}

/** Which start slots a map uses for `players`: opposite corners for 2 on a 4-start map, otherwise the first n. */
export function pickStarts(map: GameMap, players: number): GameMap {
  const idx = map.starts.length === 4 && players === 2 ? [0, 2] : Array.from({ length: players }, (_, i) => i);
  return { ...map, starts: idx.map((i) => map.starts[i]!) };
}
