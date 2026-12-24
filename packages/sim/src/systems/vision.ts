import { VISION } from "../data/combat";
import { BUILDINGS } from "../data/buildings";
import { POINTS } from "../data/points";
import { HERO_FX } from "../data/commanders";
import { blocksSight, isForest, T, type Terrain } from "../data/terrain";
import { CAMP } from "../data/territory";
import { ruleOf } from "../data/leaders";
import type { Unit, World } from "../types";
import { citadelSpots, stormActive, stormCovers } from "./events";

function mark(w: World, fog: Uint8Array, vx: number, vy: number, r: number, onHill: boolean, inForest: boolean): void {
  const { map } = w;
  if (inForest) r = Math.min(r, VISION.forestViewer);
  const r2 = r * r;
  const x0 = Math.max(0, vx - r);
  const x1 = Math.min(map.w - 1, vx + r);
  const y0 = Math.max(0, vy - r);
  const y1 = Math.min(map.h - 1, vy + r);
  for (let ty = y0; ty <= y1; ty++) {
    for (let tx = x0; tx <= x1; tx++) {
      const dx = tx - vx;
      const dy = ty - vy;
      if (dx * dx + dy * dy > r2) continue;
      const idx = ty * map.w + tx;
      if (fog[idx]) continue;
      // line of sight: forest, mountains and palisades stop the ray; plateaus see over forest
      let x = vx;
      let y = vy;
      const adx = Math.abs(dx);
      const ady = Math.abs(dy);
      const sx = dx > 0 ? 1 : -1;
      const sy = dy > 0 ? 1 : -1;
      let err = adx - ady;
      let clear = true;
      while (x !== tx || y !== ty) {
        const e2 = err * 2;
        if (e2 > -ady) { err -= ady; x += sx; }
        if (e2 < adx) { err += adx; y += sy; }
        if (x === tx && y === ty) break;
        const i = y * map.w + x;
        const t = map.tiles[i]!;
        if (w.sightBlock[i] || (blocksSight(t) && !(onHill && isForest(t)))) { clear = false; break; }
      }
      if (clear) fog[idx] = 1;
    }
  }
}

/** Recompute each team's visible tiles and which enemy units/buildings they currently see. */
export function updateVision(w: World): void {
  const { map } = w;
  const teams = w.fog.length;
  for (let t = 0; t < teams; t++) {
    w.fog[t]!.fill(0);
    w.seenUnits[t]!.clear();
    w.seenBuildings[t]!.clear();
  }
  const viewers: Array<{ team: number; x: number; y: number; r: number; hill: boolean; forest: boolean }> = [];
  for (const u of w.units) {
    if (u.dead || u.inside) continue;
    const tile = map.tiles[Math.floor(u.y) * map.w + Math.floor(u.x)]!;
    const hill = tile === T.HILL;
    viewers.push({ team: w.ps[u.owner]!.team, x: Math.floor(u.x), y: Math.floor(u.y), r: VISION.unit[u.kind] + (hill ? VISION.hillBonus : 0), hill, forest: isForest(tile) });
  }
  for (const b of w.buildings) {
    if (b.dead || !b.built) continue;
    const d = BUILDINGS[b.kind];
    const cx = b.x + Math.floor(d.w / 2);
    const cy = b.y + Math.floor(d.h / 2);
    const hill = map.tiles[b.y * map.w + b.x] === T.HILL;
    viewers.push({ team: w.ps[b.owner]!.team, x: cx, y: cy, r: d.vision + (hill && b.kind !== "watchtower" ? VISION.hillBonus : 0), hill, forest: false });
  }
  for (const pt of w.points) {
    if (pt.kind === "diwan" && pt.team >= 0) viewers.push({ team: pt.team, x: pt.x, y: pt.y, r: POINTS.diwan.vision, hill: true, forest: false });
    if (pt.kind === "ruinTower" && pt.team >= 0) viewers.push({ team: pt.team, x: pt.x, y: pt.y, r: POINTS.ruinTower.vision, hill: true, forest: false });
  }
  for (const pt of w.points) {
    if (pt.kind === "pyramid" && pt.team >= 0) viewers.push({ team: pt.team, x: pt.x + 1, y: pt.y + 1, r: POINTS.pyramid.vision, hill: true, forest: false });
  }
  // inside a sandstorm nothing sees and nothing is seen
  const stormOn = stormActive(w);
  const safe = stormOn ? citadelSpots(w) : [];
  const inStorm = (_w: World, x: number, y: number): boolean => stormCovers(w.storm, safe, x, y);
  for (const v of viewers) if (!stormOn || !inStorm(w, v.x, v.y)) mark(w, w.fog[v.team]!, v.x, v.y, v.r, v.hill, v.forest);

  if (stormOn) {
    const s = w.storm;
    const x0 = Math.max(0, Math.floor(s.x - s.r)), x1 = Math.min(map.w - 1, Math.ceil(s.x + s.r));
    const y0 = Math.max(0, Math.floor(s.y - s.r)), y1 = Math.min(map.h - 1, Math.ceil(s.y + s.r));
    for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) {
      if (!inStorm(w, tx + 0.5, ty + 0.5)) continue;
      for (let t = 0; t < teams; t++) w.fog[t]![ty * map.w + tx] = 0;
    }
  }

  for (let t = 0; t < teams; t++) {
    const fog = w.fog[t]!, ex = w.explored[t]!;
    for (let i = 0; i < fog.length; i++) if (fog[i]) ex[i] = 1;
  }

  const byTeam: Unit[][] = Array.from({ length: teams }, () => []);
  for (const u of w.units) if (!u.dead) byTeam[w.ps[u.owner]!.team]!.push(u);
  for (let t = 0; t < teams; t++) {
    const fog = w.fog[t]!;
    for (const u of w.units) {
      if (u.dead || u.inside || w.ps[u.owner]!.team === t || u.ghostT > 0) continue;
      const tx = Math.floor(u.x);
      const ty = Math.floor(u.y);
      if (!fog[ty * map.w + tx]) continue;
      if (hiddenOn(w, u, map.tiles[ty * map.w + tx]!)) {
        const near = byTeam[t]!.some((f) => Math.hypot(f.x - u.x, f.y - u.y) <= VISION.forestRevealDist);
        if (!near) continue;
      }
      w.seenUnits[t]!.add(u.id);
    }
    for (const b of w.buildings) {
      if (b.dead || w.ps[b.owner]!.team === t) continue;
      const d = BUILDINGS[b.kind];
      let seen = false;
      for (let y = b.y; y < b.y + d.h && !seen; y++) for (let x = b.x; x < b.x + d.w; x++) if (fog[y * map.w + x]) { seen = true; break; }
      // Umar Mukhtar's camps are only spotted from close by
      if (seen && b.kind === "camp") seen = byTeam[t]!.some((f) => Math.hypot(f.x - (b.x + 0.5), f.y - (b.y + 0.5)) <= CAMP.revealDist) || nearOwnBuilding(w, t, b.x + 0.5, b.y + 0.5);
      if (seen) w.seenBuildings[t]!.add(b.id);
    }
  }
}

/** Forest hides anyone; a doctrine may add ground that hides its own units (Umar Mukhtar's dunes). */
export function hiddenOn(w: World, u: Unit, tile: number): boolean {
  if (isForest(tile)) return true;
  const hide = ruleOf(w.ps[u.owner]?.commander, "hiddenIn", NONE);
  return hide.includes(tile as Terrain);
}
const NONE: readonly Terrain[] = [];

function nearOwnBuilding(w: World, team: number, x: number, y: number): boolean {
  for (const o of w.buildings) {
    if (o.dead || !o.built || w.ps[o.owner]!.team !== team) continue;
    const d = BUILDINGS[o.kind];
    if (Math.hypot(o.x + d.w / 2 - x, o.y + d.h / 2 - y) <= CAMP.revealDist + Math.max(d.w, d.h) / 2) return true;
  }
  return false;
}

export const unitVisibleTo = (w: World, team: number, u: Unit): boolean => w.ps[u.owner]!.team === team || w.seenUnits[team]!.has(u.id);
export const buildingVisibleTo = (w: World, team: number, id: number, ownerTeam: number): boolean => ownerTeam === team || w.seenBuildings[team]!.has(id);
