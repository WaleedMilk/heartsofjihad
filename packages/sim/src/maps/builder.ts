import type { VeinKind } from "../data/combat";
import type { PointKind } from "../data/points";
import { BASE, T, type Terrain } from "../data/terrain";
import { fbm } from "../mapgen/noise";
import type { GameMap, MapPoint } from "../mapgen/types";
import { symCount, tileCopies, type Sym } from "./frame";

type XY = [number, number];

/** One player's set of bases, authored in player 0's part of the map (the builder copies it to every slot). */
export interface BaseSpec {
  /** the starting Citadel's tile */
  main: XY;
  /** the natural expansion's centre: just outside the main's single exit */
  natural: XY;
  /** a contested third base further out, with a rich vein and ruins beside it */
  third?: XY;
  /** main base on a plateau (its exit becomes a ramp) instead of behind a rock rim */
  high?: boolean;
  /** which side of the exit the home vein sits on (+1 or -1), so maps can keep it away from the map edge */
  veinSide?: 1 | -1;
}

/**
 * Authoring kit for hand-made maps. Maps are small scripts that stamp shapes onto a grid, drawn for player 0 and copied by
 * the map's symmetry (see `frame.ts`), so every player gets identical surroundings. Order of calls matters for starts:
 * each `start()` (or `base()`) adds one start per copy, in slot order.
 */
export class MapBuilder {
  readonly tiles: Uint8Array;
  readonly starts: Array<{ x: number; y: number }> = [];
  readonly gold: Array<{ x: number; y: number; kind?: VeinKind }> = [];
  readonly points: MapPoint[] = [];
  /** extra neutral features a map may declare (e.g. the Great Pyramid) */
  readonly features: Array<{ kind: string; x: number; y: number }> = [];

  constructor(readonly w: number, readonly h: number, base: Terrain, readonly seed: number, readonly sym: Sym = "none") {
    if (sym === "rot90" && w !== h) throw new Error("quarter-turn symmetry needs a square map");
    this.tiles = new Uint8Array(w * h).fill(base);
  }

  private copies(x: number, y: number): XY[] {
    return this.in(x, y) ? tileCopies(this.sym, this.w, this.h, x, y) : [];
  }
  private in(x: number, y: number): boolean { return x >= 0 && y >= 0 && x < this.w && y < this.h; }

  at(x: number, y: number): number { return this.tiles[y * this.w + x]!; }
  set(x: number, y: number, t: Terrain): void {
    for (const [cx, cy] of this.copies(x, y)) this.tiles[cy * this.w + cx] = t;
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
  path(pts: XY[], width: number, t: Terrain): void {
    for (let i = 1; i < pts.length; i++) {
      const [x0, y0] = pts[i - 1]!, [x1, y1] = pts[i]!;
      const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 2);
      for (let s = 0; s <= n; s++) this.disc(x0 + ((x1 - x0) * s) / n, y0 + ((y1 - y0) * s) / n, width / 2, t);
    }
  }
  /**
   * Noise scatter into tiles matching `where`. The field is made symmetric by summing the noise at every copy of each tile
   * (variance preserved), so every player's part is identical and there are no seams where the copies meet.
   */
  scatter(t: Terrain, where: (cur: number, x: number, y: number) => boolean, threshold: number, freq = 0.15, salt = 0): void {
    const k = symCount(this.sym);
    const hits: number[] = [];
    for (let y = 0; y < this.h; y++) {
      for (let x = 0; x < this.w; x++) {
        if (!where(this.at(x, y), x, y)) continue;
        let sum = 0;
        for (const [cx, cy] of this.copies(x, y)) sum += fbm(cx * freq, cy * freq, this.seed + 17 + salt, 2) - 0.5;
        if (0.5 + sum / Math.sqrt(k) > threshold) hits.push(y * this.w + x);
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
      const pts: XY[] = [[cx + Math.cos(a) * rx * 0.4, cy + Math.sin(a) * ry * 0.4], [cx + Math.cos(a) * (rx + 3.5), cy + Math.sin(a) * (ry + 3.5)]];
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
    // decided on the first copy and stamped through set(), so every copy gets the identical shape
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
  goldAt(x: number, y: number, kind?: VeinKind): void {
    x = Math.floor(x); y = Math.floor(y);
    for (const [cx, cy] of this.copies(x, y)) this.gold.push(kind ? { x: cx, y: cy, kind } : { x: cx, y: cy });
    this.level(x, y, 2);
  }
  point(kind: PointKind, x: number, y: number, clear = true): void {
    x = Math.floor(x); y = Math.floor(y);
    for (const [cx, cy] of this.copies(x, y)) this.points.push({ kind, x: cx, y: cy });
    if (clear) this.level(x, y, 2.5);
  }
  /** a single (non-copied) point, for things that sit on the map centre */
  pointOnce(kind: PointKind, x: number, y: number, clear = false): void { this.points.push({ kind, x, y }); if (clear) this.level(x, y, 2.5); }
  feature(kind: string, x: number, y: number): void { for (const [cx, cy] of this.copies(x, y)) this.features.push({ kind, x: cx, y: cy }); }

  /**
   * Stamp one player's bases (StarCraft style), copied to every slot:
   *  - the main: a pocket behind a rock rim (or a cliff-ringed plateau) with a single exit, a forest belt inside the rim
   *    and one small home vein, the only gold inside the starting border;
   *  - the natural: an open site just outside the exit with a natural vein and a grove;
   *  - the third (optional): out toward the middle, a rich vein that takes a big crew, and ruins beside it.
   * Returns the exit angle. Call it after the broad terrain (scatter, rivers) and before small details near the bases.
   */
  base(spec: BaseSpec): number {
    const [sx, sy] = spec.main;
    const [nx, ny] = spec.natural;
    const exit = Math.atan2(ny - sy, nx - sx);
    const B = BASE;
    const cs = this.seed + 311;
    // the pocket: clear it, wall it, plant the belt
    for (let y = Math.floor(sy - B.rimOuter - 2); y <= sy + B.rimOuter + 2; y++) {
      for (let x = Math.floor(sx - B.rimOuter - 2); x <= sx + B.rimOuter + 2; x++) {
        if (!this.in(x, y)) continue;
        const dx = x + 0.5 - (sx + 0.5), dy = y + 0.5 - (sy + 0.5);
        const d = Math.hypot(dx, dy);
        const wob = (fbm(x * 0.22, y * 0.22, cs, 2) - 0.5) * 2.4;
        if (d > B.rimOuter + wob) continue;
        const off = Math.abs(Math.atan2(Math.sin(Math.atan2(dy, dx) - exit), Math.cos(Math.atan2(dy, dx) - exit)));
        const inGap = off * d < B.exitHalf;
        let t: Terrain = spec.high ? T.HILL : T.STEPPE;
        if (d > B.rimInner + wob && !inGap) t = T.ROCK;
        // a belt of trees inside the rim (also on a plateau main: wood must be inside the starting border)
        else if (d > B.beltInner && !inGap && fbm(x * 0.25, y * 0.25, cs + 7, 2) > 0.42) t = T.FOREST;
        else if (spec.high && d > B.rimInner + wob - 1.2 && inGap) t = T.HILL; // the ramp down
        this.set(x, y, t);
      }
    }
    if (spec.high) {
      // a plateau main: a belt of trees just below the ramp, since forest cannot grow on the plateau itself
      const bx = sx + Math.cos(exit) * (B.rimOuter + 4), by = sy + Math.sin(exit) * (B.rimOuter + 4);
      this.blob(bx + Math.cos(exit + Math.PI / 2) * 6, by + Math.sin(exit + Math.PI / 2) * 6, 3.5, 3, T.FOREST, 0.2, 21);
      this.blob(bx - Math.cos(exit + Math.PI / 2) * 6, by - Math.sin(exit + Math.PI / 2) * 6, 3.5, 3, T.FOREST, 0.2, 22);
    }
    this.disc(sx + 0.5, sy + 0.5, B.mainClear, spec.high ? T.HILL : T.STEPPE, 0.1);
    this.start(sx, sy);
    const side = spec.veinSide ?? 1;
    const va = exit + Math.PI + side * B.homeVeinAngle;
    this.goldAt(sx + 0.5 + Math.cos(va) * B.homeVeinDist, sy + 0.5 + Math.sin(va) * B.homeVeinDist, "main");
    // the natural
    this.clear(nx + 0.5, ny + 0.5, B.naturalClear);
    const na = exit - side * B.naturalVeinAngle;
    this.goldAt(nx + 0.5 + Math.cos(na) * B.naturalVeinDist, ny + 0.5 + Math.sin(na) * B.naturalVeinDist, "natural");
    const ga = exit + side * 1.6;
    this.blob(nx + Math.cos(ga) * 7, ny + Math.sin(ga) * 7, 3.6, 3, T.FOREST, 0.2, 23);
    // the third
    if (spec.third) {
      const [tx, ty] = spec.third;
      this.clear(tx + 0.5, ty + 0.5, B.thirdClear);
      this.goldAt(tx, ty, "rich");
      const ta = Math.atan2(ty - sy, tx - sx) + Math.PI / 2;
      const rx = tx + 0.5 + Math.cos(ta) * B.thirdRuins, ry = ty + 0.5 + Math.sin(ta) * B.thirdRuins;
      this.clear(rx, ry, 2.5); // ruins always stand on open ground, even where the spot fell on a cliff
      this.point("ruins", rx, ry);
      this.blob(tx - Math.cos(ta) * 7, ty - Math.sin(ta) * 7, 3.4, 2.8, T.FOREST, 0.2, 24);
    }
    return exit;
  }

  build(): GameMap {
    const n = this.w * this.h;
    return {
      w: this.w, h: this.h, tiles: this.tiles.slice(), blocked: new Uint8Array(n), road: new Uint8Array(n),
      starts: this.starts.map((s) => ({ ...s })), gold: this.gold.map((g) => ({ ...g })), points: this.points.map((p) => ({ ...p })),
      features: this.features.map((f) => ({ ...f })), seed: this.seed,
    };
  }
}

/** Which start slots a map uses for `players`: slots 0 and 2 (exact half-turn pair) for 2 on a 4-slot map, otherwise the first n. */
export function pickStarts(map: GameMap, players: number): GameMap {
  const idx = map.starts.length === 4 && players === 2 ? [0, 2] : Array.from({ length: players }, (_, i) => i);
  return { ...map, starts: idx.map((i) => map.starts[i]!) };
}
