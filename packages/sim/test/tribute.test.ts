import { describe, expect, it } from "vitest";
import { TRIBUTE, SIM_HZ } from "../src/data/world";
import { damageUnit } from "../src/systems/common";
import type { World } from "../src/types";
import { step } from "../src/world";
import { rows, spawnUnit, testWorld } from "./helpers";

/** two allies (players 0 and 1, team 0) and an enemy (player 2) */
function allies(): World {
  const w = testWorld(rows(80, 40), 3);
  w.ps[1]!.team = w.ps[0]!.team;
  w.ps[0]!.gold = 1000;
  return w;
}
const send = (w: World, amount: number, to = 1, owner = 0): void => step(w, [{ t: "tribute", owner, to, amount }]);
const caravan = (w: World) => w.units.find((u) => !u.dead && u.order.t === "tribute");

describe("team tribute", () => {
  it("the gold leaves at once and a caravan carries it to the ally's Citadel", () => {
    const w = allies();
    const before = w.ps[1]!.gold;
    send(w, 200);
    expect(w.ps[0]!.gold).toBeLessThan(1000 - 199);
    const c = caravan(w)!;
    expect(c.carry).toBe(200);
    for (let i = 0; i < 120 * SIM_HZ && !c.dead; i++) step(w);
    expect(c.dead).toBe(true);
    expect(w.ps[1]!.gold - before).toBeGreaterThanOrEqual(200);
    expect(w.ps[0]!.stats.lost).toBe(0); // it unpacked, it did not die
  });

  it("an enemy who kills the caravan takes the gold", () => {
    const w = allies();
    send(w, 300);
    const c = caravan(w)!;
    const foe = spawnUnit(w, 2, "infantry", c.x + 1, c.y);
    const before = w.ps[2]!.gold;
    damageUnit(w, c, 1e6, 2, foe);
    expect(w.ps[2]!.gold - before).toBeGreaterThanOrEqual(300);
  });

  it("is refused for enemies, yourself, too little, too much, more than you have, and too soon after the last", () => {
    const w = allies();
    for (const [amount, to] of [[200, 2], [200, 0], [TRIBUTE.minGold - 1, 1], [TRIBUTE.maxGold + 1, 1], [12.5, 1]] as const) send(w, amount, to);
    expect(caravan(w)).toBeUndefined();
    w.ps[0]!.gold = 40;
    send(w, 60);
    expect(caravan(w)).toBeUndefined();
    w.ps[0]!.gold = 1000;
    send(w, 100);
    send(w, 100);
    expect(w.units.filter((u) => !u.dead && u.order.t === "tribute")).toHaveLength(1);
  });

  it("the caravan takes no orders from its owner", () => {
    const w = allies();
    send(w, 100);
    const c = caravan(w)!;
    step(w, [{ t: "move", owner: 0, ids: [c.id], x: 5, y: 5, formation: "line" }]);
    expect(c.order.t).toBe("tribute");
  });
});
