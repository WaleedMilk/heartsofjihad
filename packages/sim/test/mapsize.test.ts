import { describe, expect, it } from "vitest";
import { EVENTS } from "../src/data/world";
import { walkCost } from "../src/mapgen/fairness";
import { MAPS } from "../src/maps";
import { stormSpeed } from "../src/systems/events";

/** infantry walks about this many tiles per second on open ground (walkCost is in tile-steps at base speed) */
const TILES_PER_SEC = 2.34;

describe("map size", () => {
  it("every map keeps opponents a real march apart (prints walk seconds per map)", () => {
    const rows: string[] = [];
    for (const def of MAPS) {
      for (const players of [...new Set([def.minPlayers === 1 ? 2 : def.minPlayers, def.maxPlayers])]) {
        const m = def.build(5, players);
        if (def.naval) continue; // the strait is crossed by boat
        const s0 = m.starts[0]!;
        const secs = Math.min(...m.starts.slice(1).map((s) => walkCost(m, s0, s))) / TILES_PER_SEC;
        rows.push(`${def.id} ${players}p ${m.w}x${m.h}: nearest opponent ${secs.toFixed(0)} s`);
        expect(secs, `${def.id} ${players}p`).toBeGreaterThan(30);
      }
    }
    console.log(rows.join("\n"));
  });

  it("the sandstorm moves faster on bigger maps so a crossing takes about as long", () => {
    expect(stormSpeed({ w: 96, h: 96 })).toBe(EVENTS.storm.speed);
    const wide = stormSpeed({ w: 192, h: 120 });
    expect(wide).toBeGreaterThan(EVENTS.storm.speed);
    expect(Math.hypot(192, 120) / wide).toBeCloseTo(EVENTS.storm.refDiagonal / EVENTS.storm.speed, 0);
  });
});
