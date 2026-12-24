import { COMMANDER, GHOST, MATCH, RENOWN, SIM_HZ } from "../data/world";
import type { World } from "../types";
import { addEvent, destroyBuilding } from "./common";

export function eliminate(w: World, owner: number): void {
  const p = w.ps[owner]!;
  if (!p.alive) return;
  p.alive = false;
  for (const u of w.units) if (u.owner === owner && !u.dead) { u.dead = true; addEvent(w, "death", u.x, u.y); }
  for (const b of w.buildings) if (b.owner === owner && !b.dead) destroyBuilding(w, b, null);
  if (p.commander && !w.regicide) {
    // the commander lives on as a ghost, back at the map centre after the usual respawn wait
    p.ghost = true;
    if (p.heroRespawn <= 0) { p.heroRespawn = GHOST.respawnSec; p.heroDeaths++; }
  }
}

export function stepVictory(w: World): void {
  if (w.winnerTeam !== null) return;
  for (let o = 0; o < w.ps.length; o++) {
    const q = w.ps[o]!;
    if (!q.alive) continue;
    if (w.regicide && q.commander && q.heroDeaths > 0) { eliminate(w, o); continue; } // the commander fell
    // a Citadel still being built does not count; Alp Arslan's Citadel on the road (a yurt train) does
    if (!w.buildings.some((b) => b.owner === o && b.kind === "citadel" && !b.dead && b.built) && !w.units.some((u) => u.owner === o && u.kind === "yurt" && !u.dead)) eliminate(w, o);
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
    // time's up: renown (kills, razed buildings, commander kills, held points) decides; Citadel HP breaks ties
    const score = new Map<number, number>();
    const add = (t: number, v: number): void => { score.set(t, (score.get(t) ?? 0) + v); };
    for (const p of w.ps) add(p.team, p.stats.kills * RENOWN.kill + p.stats.commanderKills * RENOWN.commanderKill + p.stats.razed * RENOWN.razed);
    for (const pt of w.points) if (pt.team >= 0) add(pt.team, RENOWN.point);
    const hp = new Map<number, number>();
    for (const b of w.buildings) if (!b.dead && b.kind === "citadel") hp.set(w.ps[b.owner]!.team, (hp.get(w.ps[b.owner]!.team) ?? 0) + b.hp);
    for (const p of w.ps) if (p.alive && !score.has(p.team)) score.set(p.team, 0);
    let best = -1, bs = -1, bh = -1;
    for (const [t, sc] of score) {
      const h = hp.get(t) ?? 0; // Citadel health only breaks a renown tie
      if (sc > bs || (sc === bs && h > bh)) { best = t; bs = sc; bh = h; }
    }
    w.winnerTeam = best;
    addEvent(w, "win", 0, 0);
  }
}
