import { MATCH, SIM_HZ } from "../data/world";
import type { World } from "../types";
import { addEvent, destroyBuilding } from "./common";

export function eliminate(w: World, owner: number): void {
  const p = w.ps[owner]!;
  if (!p.alive) return;
  p.alive = false;
  for (const u of w.units) if (u.owner === owner && !u.dead) { u.dead = true; addEvent(w, "death", u.x, u.y); }
  for (const b of w.buildings) if (b.owner === owner && !b.dead) destroyBuilding(w, b, null);
}

export function stepVictory(w: World): void {
  if (w.winnerTeam !== null) return;
  for (let o = 0; o < w.ps.length; o++) {
    if (!w.ps[o]!.alive) continue;
    if (!w.buildings.some((b) => b.owner === o && b.kind === "citadel" && !b.dead)) eliminate(w, o);
  }
  const teamsAlive = new Set<number>();
  for (const p of w.ps) if (p.alive) teamsAlive.add(p.team);
  const totalTeams = new Set(w.ps.map((p) => p.team)).size;
  if (totalTeams > 1 && teamsAlive.size <= 1) {
    w.winnerTeam = teamsAlive.size === 1 ? [...teamsAlive][0]! : -1;
    addEvent(w, "win", 0, 0);
    return;
  }
  if (totalTeams > 1 && w.tick >= MATCH.hardCapSec * SIM_HZ) {
    // time's up: citadel health + army value decides
    const score = new Map<number, number>();
    for (const b of w.buildings) if (!b.dead && b.kind === "citadel") score.set(w.ps[b.owner]!.team, (score.get(w.ps[b.owner]!.team) ?? 0) + b.hp);
    for (const u of w.units) if (!u.dead) score.set(w.ps[u.owner]!.team, (score.get(w.ps[u.owner]!.team) ?? 0) + 5);
    let best = -1;
    let bs = -1;
    for (const [t, s] of score) if (s > bs) { bs = s; best = t; }
    w.winnerTeam = best;
    addEvent(w, "win", 0, 0);
  }
}
