import { COMMANDERS, unitDef } from "../data/commanders";
import { areEnemies } from "../systems/common";
import type { Command, Unit, World } from "../types";

/** Sensible ability use for a bot commander: cast when a fight is on, aim at the nearest foe or the most hurt friend. */
export function botHero(w: World, owner: number): Command[] {
  const hero = w.units.find((u) => !u.dead && u.owner === owner && u.hero && !u.inside);
  if (!hero || hero.cd > 0 || hero.stun > 0) return [];
  const def = COMMANDERS[hero.hero as keyof typeof COMMANDERS].ability;
  const foes = w.units.filter((e) => !e.dead && !e.inside && areEnemies(w, owner, e.owner) && Math.hypot(e.x - hero.x, e.y - hero.y) <= 10);
  if (foes.length === 0) return [];
  const nearest = (list: Unit[]): Unit => list.reduce((b, e) => (Math.hypot(e.x - hero.x, e.y - hero.y) < Math.hypot(b.x - hero.x, b.y - hero.y) ? e : b));
  const base = { t: "ability" as const, owner, id: hero.id };
  switch (def.id) {
    case "gallop": case "feignedRetreat": case "desertGhost":
      return foes.length >= 2 ? [base] : [];
    case "kayiArrow": {
      const e = nearest(foes);
      return Math.hypot(e.x - hero.x, e.y - hero.y) <= def.range ? [{ ...base, target: e.id }] : [];
    }
    case "purse": {
      const e = foes.find((x) => !x.hero && Math.hypot(x.x - hero.x, x.y - hero.y) <= def.range && x.hp <= unitDef(x).hp * 0.6);
      return e ? [{ ...base, target: e.id }] : [];
    }
    case "ruqya": {
      const hurt = w.units.filter((a) => !a.dead && !a.inside && a.owner === owner && a.hp < unitDef(a).hp * 0.5 && Math.hypot(a.x - hero.x, a.y - hero.y) <= def.range);
      return hurt.length ? [{ ...base, target: hurt[0]!.id }] : [];
    }
    case "lionsLeap": {
      const cx = foes.reduce((s, e) => s + e.x, 0) / foes.length;
      const cy = foes.reduce((s, e) => s + e.y, 0) / foes.length;
      return foes.length >= 3 && Math.hypot(cx - hero.x, cy - hero.y) <= def.range ? [{ ...base, x: cx, y: cy }] : [];
    }
    default:
      return []; // Fortify and Informant need strategic judgement the bots do not have
  }
}
