import type { PointKind } from "../data/points";
import type { VeinKind } from "../data/combat";
import { T, type Terrain } from "../data/terrain";
import { fbm } from "../mapgen/noise";
import type { GameMap, MapPoint } from "../mapgen/types";

/**
 * Hand-authored maps for exactly three players. Terrain is a pure function of a folded position: every tile is rotated
 * and mirrored into one 60-degree wedge (start axis to the line halfway to the next start) and looked up there, so the
 * three starts see identical surroundings and the noise is continuous across the folds. The only imperfection is that
 * a 120-degree turn of a square grid cannot land on tile centres exactly, so rim tiles can differ by a tile.
 */
const SIZE = 150;
const C = SIZE / 2;
/** layouts are authored on a 96-tile design grid and scaled up to the map size */
const K = SIZE / 96;
const START_R = 30;
const RIM_R = 47;
const AXES = [-Math.PI / 2, Math.PI / 6, (5 * Math.PI) / 6];
const DEG = Math.PI / 180;

/** a position in the canonical wedge: u along the start's axis from the centre, w sideways (always >= 0), d the angle off the axis */
interface Fold { u: number; w: number; r: number; d: number }

function fold(x: number, y: number): Fold {
  const px = (x + 0.5 - C) / K, py = (y + 0.5 - C) / K;
  const r = Math.hypot(px, py), a = Math.atan2(py, px);
  let d = Math.PI;
  for (const ax of AXES) {
    let dl = a - ax;
    while (dl > Math.PI) dl -= 2 * Math.PI;
    while (dl < -Math.PI) dl += 2 * Math.PI;
    d = Math.min(d, Math.abs(dl));
  }
  return { u: r * Math.cos(d), w: r * Math.sin(d), r, d };
}

/** a canonical spot (u, w) as world tiles: once per start, mirrored across the axis when off it; shared midline spots deduplicate */
function place(u: number, w: number): Array<{ x: number; y: number }> {
  const out = new Map<string, { x: number; y: number }>();
  for (const ax of AXES) {
    for (const s of w < 0.5 ? [1] : [1, -1]) {
      const x = C + K * (u * Math.cos(ax) - s * w * Math.sin(ax)), y = C + K * (u * Math.sin(ax) + s * w * Math.cos(ax));
      const t = { x: Math.floor(x), y: Math.floor(y) };
      let dup = false;
      for (const o of out.values()) if (Math.hypot(o.x - t.x, o.y - t.y) < 3 * K) dup = true;
      if (!dup) out.set(`${t.x},${t.y}`, t);
    }
  }
  return [...out.values()];
}
const polar = (r: number, deg: number): [number, number] => [r * Math.cos(deg * DEG), r * Math.sin(deg * DEG)];

interface Spot { u: number; w: number; r: number }
interface Layout {
  /** veins (design units): the home vein, the natural just outside the border, the rich third out on the plain */
  gold: Array<[number, number, VeinKind]>;
  points: Array<{ kind: PointKind; u: number; w: number }>;
  clears: Spot[];
  terrain: (f: Fold, seed: number, hand: (u: number, w: number, rx: number, ry?: number) => number) => Terrain;
}

/** wobbly blob membership: <= 1 inside, noise bends the edge so groves do not look drawn with a compass */
const blobD = (f: Fold, cu: number, cw: number, rx: number, ry: number, seed: number, salt: number): number =>
  Math.hypot((f.u - cu) / rx, (f.w - cw) / ry) + (0.5 - fbm(f.u * 0.25, f.w * 0.25, seed + salt, 2)) * 0.9;

function assemble(seed: number, lay: Layout): GameMap {
  const tiles = new Uint8Array(SIZE * SIZE);
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const f = fold(x, y);
      let t = lay.terrain(f, seed, () => 0);
      if (t !== T.ROCK || f.r < RIM_R) {
        for (const c of lay.clears) {
          if (Math.hypot(f.u - c.u, f.w - c.w) <= c.r && t !== T.HILL) t = T.STEPPE;
        }
      }
      if (f.r > RIM_R) t = T.ROCK;
      tiles[y * SIZE + x] = t;
    }
  }
  const starts = place(START_R, 0);
  const gold = lay.gold.flatMap(([u, w, kind]) => place(u, w).map((t) => ({ ...t, kind })));
  const points: MapPoint[] = lay.points.flatMap((p) => place(p.u, p.w).map((t) => ({ kind: p.kind, x: t.x, y: t.y })));
  return { w: SIZE, h: SIZE, tiles, blocked: new Uint8Array(SIZE * SIZE), road: new Uint8Array(SIZE * SIZE), starts, gold: gold.map((g) => ({ ...g })), points, features: [], seed };
}

/** the same start discs, forest-free zone and gold bays in every layout */
const startClears = (): Spot[] => [{ u: START_R, w: 0, r: 7.5 }];

/**
 * Merv: an oasis city of the Silk Road, three caravan camps on open grass. Low ridges loop between the camps, groves and
 * dune patches break up the plain, and a shared Diwan stands on the empty centre. Wide open ground favours cavalry.
 */
export function merv(seed: number, _players: number): GameMap {
  const plain = polar(33, 60); // the contested vein out on the plain, one on each midline
  const mosque = polar(21, 60), ruins = polar(41, 60);
  const lay: Layout = {
    gold: [[START_R + 6.5, 0, "main"], [24, 14, "natural"], [plain[0], plain[1], "rich"]],
    points: [
      { kind: "oasis", u: 20, w: 0 },
      { kind: "mosque", u: mosque[0], w: mosque[1] },
      { kind: "ruins", u: ruins[0], w: ruins[1] },
    ],
    clears: [
      ...startClears(),
      { u: 36.5, w: 0, r: 2.6 }, { u: 24, w: 14, r: 2.6 }, { u: plain[0], w: plain[1], r: 2.8 },
      { u: 20, w: 0, r: 3 }, { u: mosque[0], w: mosque[1], r: 3 }, { u: ruins[0], w: ruins[1], r: 3 },
      { u: 0, w: 0, r: 6 },
    ],
    terrain: (f, s) => {
      if (f.r < 9) return T.STEPPE;
      // two ridges loop between the camps (centred on the midlines, so each is shared by two neighbours), with gaps to ride through
      const ridge1 = f.r > 25 && f.r < 28 && f.d > 47 * DEG && Math.sin(f.u * 0.55 + f.w * 0.3 + s) > -0.55;
      const ridge2 = f.r > 12.5 && f.r < 15.5 && f.d > 20 * DEG && f.d < 40 * DEG;
      if (ridge1 || ridge2) return T.ROCK;
      // designed groves: wood is always close to home
      if (blobD(f, 24, 9, 4.2, 3.2, s, 5) <= 1 || blobD(f, 36, 8, 3.6, 3, s, 6) <= 1 || blobD(f, 20, 22, 4, 3.4, s, 7) <= 1 || blobD(f, 12, 8, 3, 2.6, s, 8) <= 1) return T.FOREST;
      if (fbm(f.u * 0.19, f.w * 0.19, s + 31, 2) > 0.7 && f.r > 14) return T.FOREST;
      if (fbm(f.u * 0.08, f.w * 0.08, s + 17, 2) > 0.6) return T.DUNES;
      return T.STEPPE;
    },
  };
  const m = assemble(seed, lay);
  m.points.push({ kind: "diwan", x: C - 1, y: C - 1 });
  return m;
}

/**
 * Raqqa: three rivers meet at a shared plaza in the middle and run to the rim, so every camp lies in its own wedge of green land.
 * Each wedge has a stronghold hill facing the start and one ford over each neighbouring river; the fords are the chokepoints.
 */
export function raqqa(seed: number, _players: number): GameMap {
  const fordBank = polar(27, 50);
  const lay: Layout = {
    gold: [[START_R + 6.5, 0, "main"], [26, 14, "natural"], [fordBank[0], fordBank[1], "rich"]],
    points: [
      { kind: "ruinTower", u: 15, w: 0 },
      { kind: "oasis", u: 22, w: 10 },
      { kind: "ruins", u: polar(40, 52)[0], w: polar(40, 52)[1] },
    ],
    clears: [
      ...startClears(),
      { u: 36.5, w: 0, r: 2.6 }, { u: 26, w: 14, r: 2.6 }, { u: fordBank[0], w: fordBank[1], r: 2.6 },
      { u: 22, w: 10, r: 3 }, { u: polar(40, 52)[0], w: polar(40, 52)[1], r: 3 },
    ],
    terrain: (f, s) => {
      const lateral = f.r * Math.sin(Math.abs(60 * DEG - f.d)); // distance from the nearest river line
      const wob = (fbm(f.u * 0.1, f.w * 0.1, s + 41, 2) - 0.5) * 3;
      // the three rivers, which meet at an open plaza; a ford crosses each river at the same radius
      if (f.r > 7 && f.d > 40 * DEG && lateral < 2.4 + wob * 0.4) {
        if (f.r > 24 && f.r < 29.5) return T.FORD;
        // rocky outcrops flank each ford so it is a real chokepoint
        return T.WATER;
      }
      if (f.d > 40 * DEG && lateral < 5 && ((f.r > 21 && f.r < 24) || (f.r > 29.5 && f.r < 32.5))) return T.ROCK;
      // the stronghold hill: a cliff ring with a single ramp facing the start
      const hu = f.u - 15, hw = f.w;
      const hd = Math.hypot(hu, hw);
      if (hd <= 5.5) return T.HILL;
      if (hd <= 7.6) {
        const toward = Math.atan2(hw, hu); // 0 = facing the start along +u
        if (Math.abs(toward) < 0.42) return T.HILL;
        return T.ROCK;
      }
      if (blobD(f, 26, 6, 4.4, 3.2, s, 5) <= 1 || blobD(f, 38, 9, 3.4, 3, s, 6) <= 1 || blobD(f, 18, 24, 4, 3.4, s, 7) <= 1 || blobD(f, 40, 0, 3, 2.6, s, 8) <= 1) return T.FOREST;
      if (lateral < 8 && fbm(f.u * 0.2, f.w * 0.2, s + 31, 2) > 0.55) return T.FOREST; // riverside thickets
      if (fbm(f.u * 0.07, f.w * 0.07, s + 17, 2) > 0.66) return T.DUNES;
      return T.STEPPE;
    },
  };
  const m = assemble(seed, lay);
  m.points.push({ kind: "diwan", x: C - 1, y: C - 1 });
  return m;
}
