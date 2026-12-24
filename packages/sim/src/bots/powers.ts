import { BOT_POWERS } from "../data/bots";
import { FIRE_ESCAPE } from "../data/combat";
import { leaderOf, POWERS } from "../data/leaders";
import { isCivilian, isMounted } from "../data/units";
import { statsFor } from "../stats";
import { areEnemies } from "../systems/common";
import type { Command, Unit, World } from "../types";

type P = { x: number; y: number };
const dist = (a: P, b: P): number => Math.hypot(a.x - b.x, a.y - b.y);

/**
 * When a bot casts its leader's two powers. Simple, readable triggers on what its team can see; no peeking through fog.
 * Powers that are not built yet are simply refused by the sim, so the bot asks and moves on.
 */
export function botPowers(w: World, owner: number, home: P, hints: { cacheAt?: P | null; migrateFrom?: number | null } = {}): Command[] {
  const cacheAt = hints.cacheAt ?? null;
  const p = w.ps[owner]!;
  const l = leaderOf(p.commander);
  if (!l) return [];
  const seen = w.seenUnits[p.team]!;
  const mine = w.units.filter((u) => u.owner === owner && !u.dead && !u.inside);
  const army = mine.filter((u) => !isCivilian(u.kind));
  const foes = w.units.filter((e) => !e.dead && !e.inside && seen.has(e.id) && areEnemies(w, owner, e.owner));
  const hurt = (u: Unit): number => u.hp / statsFor(w, u).hp;
  const near = (u: P, r: number): Unit[] => foes.filter((e) => dist(e, u) <= r);
  const cmds: Command[] = [];
  l.powers.forEach((id, slot) => {
    if ((p.powerCd[slot] ?? 0) > 0) return;
    const go = (extra: Partial<Extract<Command, { t: "power" }>> = {}): void => { cmds.push({ t: "power", owner, slot, ...extra }); };
    switch (id) {
      case "rally":
        if (army.filter((u) => hurt(u) < BOT_POWERS.hurtShare).length >= BOT_POWERS.rallyHurt) go();
        break;
      case "mamlukCharge": {
        const riders = army.filter((u) => isMounted(u.kind));
        if (riders.length >= BOT_POWERS.ridersMin && riders.some((r) => near(r, BOT_POWERS.engageRange).length > 0)) go();
        break;
      }
      case "remount": {
        const riders = army.filter((u) => isMounted(u.kind) && !u.hero);
        if (riders.length >= BOT_POWERS.ridersMin && riders.filter((r) => hurt(r) < BOT_POWERS.hurtShare).length * 2 >= riders.length) go();
        break;
      }
      case "kanuniOrder": {
        const mineB = w.buildings.filter((b) => b.owner === owner && !b.dead && b.built);
        if (mineB.some((b) => b.hp < b.maxHp * BOT_POWERS.hurtShare) || mineB.filter((b) => b.queue.length > 0).length >= 2) go();
        break;
      }
      case "janissaryLevy": {
        // raise Janissaries when a fight is on near home or near the army, at the barracks nearest it
        const bars = w.buildings.filter((b) => b.owner === owner && !b.dead && b.built && b.kind === "barracks");
        const hot = near(home, BOT_POWERS.homeRadius).length >= BOT_POWERS.levyThreat ? home : army.find((u) => near(u, BOT_POWERS.engageRange).length >= BOT_POWERS.levyThreat);
        if (bars.length && hot) {
          const b = bars.sort((a, c) => dist(a, hot) - dist(c, hot) || a.id - c.id)[0]!;
          go({ target: b.id });
        }
        break;
      }
      case "vanish":
        // slip away when outnumbered where the fighting is
        if (army.some((u) => { const n = near(u, BOT_POWERS.engageRange).length; return n >= BOT_POWERS.outnumbered && n > army.filter((a) => dist(a, u) <= BOT_POWERS.engageRange).length; })) go();
        break;
      case "firestorm": {
        // burn the thickest knot of seen enemies near our army (or home) where few of our own stand
        const r = POWERS.firestorm.radius;
        let best: { x: number; y: number; n: number } | null = null;
        for (const e of foes) {
          if (!army.some((a) => dist(a, e) <= BOT_POWERS.engageRange) && dist(e, home) > BOT_POWERS.homeRadius) continue;
          const n = foes.filter((f) => dist(f, e) <= r).length;
          const own = army.filter((a) => dist(a, e) <= r).length;
          if (n >= BOT_POWERS.firestormMin && own <= n * BOT_POWERS.firestormOwnShare && (!best || n > best.n)) best = { x: e.x, y: e.y, n };
        }
        if (best) go({ x: best.x, y: best.y });
        break;
      }
      case "caravanserai":
        // double the caravans' pace and pay while at least three are on the road
        if (mine.filter((u) => u.kind === "trader").length >= 3) go();
        break;
      case "embassy": {
        // calm an attack on the home base: aim at the middle of the seen attackers
        const raiders = near(home, BOT_POWERS.homeRadius);
        if (raiders.length >= BOT_POWERS.embassyMin) {
          const c = { x: raiders.reduce((s, e) => s + e.x, 0) / raiders.length, y: raiders.reduce((s, e) => s + e.y, 0) / raiders.length };
          if (raiders.filter((e) => dist(e, c) <= POWERS.embassy.radius).length >= BOT_POWERS.embassyMin) go({ x: c.x, y: c.y });
        }
        break;
      }
      case "greatMigration":
        // move a Citadel whose gold is dug out to fresh gold, safe on the road
        if (hints.migrateFrom !== undefined && hints.migrateFrom !== null) go({ target: hints.migrateFrom });
        break;
      case "steppeRiders": {
        // horse archers out of the Citadel nearest a fight at home or around the army
        const cits = w.buildings.filter((b) => b.owner === owner && !b.dead && b.built && b.kind === "citadel");
        const hot = near(home, BOT_POWERS.homeRadius).length >= BOT_POWERS.levyThreat ? home : army.find((u) => near(u, BOT_POWERS.engageRange).length >= BOT_POWERS.levyThreat);
        if (cits.length && hot) go({ target: cits.sort((a, c) => dist(a, hot) - dist(c, hot) || a.id - c.id)[0]!.id });
        break;
      }
      case "supplyCache":
        // a finished camp onto gold it wants but does not hold yet (the bot's own expansion goal)
        if (cacheAt) go({ x: cacheAt.x + 0.5, y: cacheAt.y + 0.5 });
        break;
      default:
        break; // the leader-specific powers get their bot rules with their leader (B3)
    }
  });
  return cmds;
}

/** Bots walk their men out of a burning Firestorm (a human would), heading past the blaze's edge directly away from its centre. */
export function dodgeBlazes(w: World, owner: number): Command[] {
  if (w.blazes.length === 0) return [];
  const team = w.ps[owner]!.team;
  const fog = w.fog[team]!;
  const cmds: Command[] = [];
  for (const z of w.blazes) {
    if (!fog[Math.floor(z.y) * w.map.w + Math.floor(z.x)]) continue;
    for (const u of w.units) {
      if (u.owner !== owner || u.dead || u.inside || u.kind === "boat" || dist(u, z) > z.r) continue;
      const d = Math.max(0.05, dist(u, z));
      const k = (z.r + FIRE_ESCAPE) / d;
      const x = Math.min(w.map.w - 0.5, Math.max(0.5, z.x + (u.x - z.x) * k)), y = Math.min(w.map.h - 0.5, Math.max(0.5, z.y + (u.y - z.y) * k));
      cmds.push({ t: "move", owner, ids: [u.id], x, y, formation: u.formation });
    }
  }
  return cmds;
}
