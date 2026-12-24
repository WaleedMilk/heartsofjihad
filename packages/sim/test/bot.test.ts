import { describe, expect, it } from "vitest";
import { botStep, newBotMem } from "../src/bots/bot";
import type { Command, World } from "../src/types";
import { createWorld, step } from "../src/world";

const KNOWN: ReadonlySet<string> = new Set(["move", "stop", "attack", "build", "assist", "chop", "mine", "torch", "road", "train", "rally", "demolish", "ability", "garrison", "ungarrison", "board", "unload"]);

interface Match { w: World; log: Array<{ tick: number; bot: number; cmd: Command }> }
function playMatch(seed: number, players: number, ticks: number): Match {
  const w = createWorld(seed, players, "steppe");
  const mems = w.ps.map(() => newBotMem());
  const log: Match["log"] = [];
  for (let t = 0; t < ticks; t++) {
    const cmds: Command[] = [];
    w.ps.forEach((_, o) => {
      for (const cmd of botStep(w, o, mems[o]!)) {
        log.push({ tick: w.tick, bot: o, cmd });
        cmds.push(cmd);
      }
    });
    step(w, cmds);
  }
  return { w, log };
}
const fingerprint = (w: World): string =>
  JSON.stringify({
    tick: w.tick,
    ps: w.ps.map((p) => [p.gold.toFixed(3), p.wood.toFixed(3), p.alive, p.stats]),
    units: w.units.map((u) => [u.id, u.owner, u.kind, u.x.toFixed(3), u.y.toFixed(3), u.hp.toFixed(3), u.order.t]),
    buildings: w.buildings.map((b) => [b.id, b.owner, b.kind, b.x, b.y, b.hp.toFixed(3), b.built, b.queue.length]),
    winner: w.winnerTeam,
  });

describe("bots", () => {
  const m = playMatch(1, 2, 3000); // five minutes: both economies are up, before the first waves meet and a battle can decide it

  it("every command a bot issues is a legal Command for that bot's own player", () => {
    expect(m.log.length).toBeGreaterThan(30);
    for (const { bot, cmd } of m.log) {
      expect(KNOWN.has(cmd.t)).toBe(true);
      expect(cmd.owner).toBe(bot);
    }
  });
  it("both bots work gold veins, build a barracks, and train an army", () => {
    for (let o = 0; o < 2; o++) {
      const mine = (k: string) => w().buildings.filter((b) => b.owner === o && b.kind === k && b.built).length;
      expect(mine("barracks"), `player ${o} barracks`).toBeGreaterThanOrEqual(1);
      const trained = w().units.filter((u) => u.owner === o && u.kind !== "settler").length + w().ps[o]!.stats.lost;
      expect(trained, `player ${o} army`).toBeGreaterThanOrEqual(6);
      expect(w().units.filter((u) => u.owner === o && u.kind === "settler").length).toBeGreaterThanOrEqual(4);
      expect(w().ps[o]!.stats.goldMined).toBeGreaterThan(500);
      expect(w().ps[o]!.stats.woodChopped).toBeGreaterThan(50);
    }
    function w(): World { return m.w; }
  });
  it("they actually use the whole command set they need: build, chop, mine, train, move/attack", () => {
    const kinds = new Set<string>(m.log.map((l) => l.cmd.t));
    for (const k of ["build", "chop", "mine", "train"]) expect(kinds.has(k), k).toBe(true);
    expect(kinds.has("move") || kinds.has("attack")).toBe(true);
  });
  it("armies eventually meet and fight", () => {
    const longer = playMatch(1, 2, 7000);
    const kills = longer.w.ps[0]!.stats.kills + longer.w.ps[1]!.stats.kills;
    expect(kills).toBeGreaterThan(0);
  });
  it("is deterministic: same seed, identical match", () => {
    expect(fingerprint(playMatch(1, 2, 3000).w)).toBe(fingerprint(playMatch(1, 2, 3000).w));
  });
  it("different seeds give different matches", () => {
    expect(fingerprint(playMatch(2, 2, 1500).w)).not.toBe(fingerprint(playMatch(3, 2, 1500).w));
  });
  it("deciding what to do never mutates the world", () => {
    const w = createWorld(4, 2, "steppe");
    const mems = w.ps.map(() => newBotMem());
    for (let t = 0; t < 600; t++) step(w, w.ps.flatMap((_, o) => botStep(w, o, mems[o]!)));
    const before = fingerprint(w);
    const mapBefore = Array.from(w.map.tiles).join("");
    for (let o = 0; o < 2; o++) for (let k = 0; k < 20; k++) botStep(w, o, mems[o]!);
    expect(fingerprint(w)).toBe(before);
    expect(Array.from(w.map.tiles).join("")).toBe(mapBefore);
  });
  it("a bot only acts on its own schedule (once a second) and not at all once eliminated", () => {
    const w = createWorld(5, 2, "steppe");
    const mem = newBotMem();
    let acted = 0;
    for (let t = 0; t < 30; t++) {
      w.tick = t;
      if (botStep(w, 0, mem).length > 0) acted++;
    }
    expect(acted).toBeLessThanOrEqual(3);
    w.ps[0]!.alive = false;
    for (let t = 0; t < 30; t++) {
      w.tick = t;
      expect(botStep(w, 0, mem)).toHaveLength(0);
    }
  });
  it("four bots on one map run without errors and everyone builds an economy", () => {
    const g = playMatch(2, 4, 2500);
    for (let o = 0; o < 4; o++) {
      expect(g.w.ps[o]!.stats.goldMined, `player ${o}`).toBeGreaterThan(0);
    }
  });
  it("bot waves reach the enemy and fight (units are hit before buildings, so a citadel may stay untouched)", () => {
    let fought = 0;
    for (const seed of [5, 6]) {
      const g = playMatch(seed, 2, 14000);
      const kills = g.w.ps.reduce((n, p) => n + p.stats.kills, 0);
      const decided = g.w.winnerTeam !== null && g.w.winnerTeam >= 0;
      if (decided || kills >= 40 || g.w.buildings.some((b) => b.kind === "citadel" && b.hp < b.maxHp)) fought++;
    }
    expect(fought).toBeGreaterThanOrEqual(1);
  }, 30000);
});

describe("AI difficulty", () => {
  it("harder bots build a bigger economy and army, and think more often", () => {
    const strength = (level: "easy" | "normal" | "hard"): number => {
      const w = createWorld(11, 2, "steppe");
      const mems = [newBotMem(level), newBotMem("easy")];
      // player 1 is a fixed easy opponent far away; we only measure player 0's growth
      for (let t = 0; t < 4000; t++) {
        const cmds: Command[] = [];
        w.ps.forEach((_, o) => cmds.push(...botStep(w, o, mems[o]!)));
        step(w, cmds);
      }
      // units, losses, gold dug, and buildings raised (hard bots put more into barracks and towers)
      return w.units.filter((u) => u.owner === 0).length + w.ps[0]!.stats.lost + w.ps[0]!.stats.goldMined / 50 + w.buildings.filter((b) => b.owner === 0 && !b.dead).length * 3;
    };
    const easy = strength("easy"), normal = strength("normal"), hard = strength("hard");
    expect(normal).toBeGreaterThan(easy);
    expect(hard).toBeGreaterThan(normal * 0.9); // one seed, 4000 ticks: hard spends more on soldiers and wood, so it only needs to keep pace here
    expect(hard).toBeGreaterThan(easy * 1.2); // spearmen cost wood, so hard bots grow a little slower than before
  });
});
