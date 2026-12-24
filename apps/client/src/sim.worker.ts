/// <reference lib="webworker" />
import { BOT_LEVELS, botStep, COMMANDERS, type BotLevel, type CommanderId, createWorld, newBotMem, SIM_HZ, snapshotFor, step, type Command, type World, type BotMem } from "@hoj/sim";
import type { SimIn, SimOut } from "@hoj/protocol";

let world: World | null = null;
let pending: Command[] = [];
let timer: ReturnType<typeof setInterval> | undefined;
let viewer = 0;
let speed = 1;
let paused = false;
let bots: number[] = [];
let levels: string[] = [];
const mems = new Map<number, BotMem>();

const post = (m: SimOut, transfer?: Transferable[]): void => self.postMessage(m, transfer ?? []);

function tick(): void {
  if (!world || paused) return;
  for (let s = 0; s < speed; s++) {
    const cmds = pending;
    pending = [];
    for (const o of bots) {
      let mem = mems.get(o);
      if (!mem) mems.set(o, (mem = newBotMem(BOT_LEVELS.includes(levels[o] as BotLevel) ? (levels[o] as BotLevel) : "normal")));
      cmds.push(...botStep(world, o, mem));
    }
    step(world, cmds);
  }
  const s = snapshotFor(world, viewer);
  post({ t: "snap", ...s }, [s.units.buffer, s.buildings.buffer, s.tiles.buffer, s.roads.buffer, s.res.buffer, s.pop.buffer, s.points.buffer, s.veins.buffer, s.heroes.buffer, s.vis.buffer]);
}

self.onmessage = (ev: MessageEvent<SimIn>) => {
  const m = ev.data;
  if (m.t === "init") {
    if (timer) clearInterval(timer);
    world = createWorld(m.seed, m.players, m.map, { sandbox: m.sandbox, ...(m.regicide ? { regicide: true } : {}), ...(m.koth ? { koth: true } : {}), ...(m.handicaps ? { handicaps: m.handicaps } : {}), ...(m.flood === false ? { flood: false } : {}), ...(m.fire === false ? { fire: false } : {}), ...(m.storm === false ? { storm: false } : {}), ...(m.teams ? { teams: m.teams } : {}), ...(m.commanders ? { commanders: m.commanders.map((c) => (c && c in COMMANDERS ? (c as CommanderId) : null)) } : {}) });
    bots = m.bots ?? [];
    levels = m.levels ?? [];
    mems.clear();
    speed = m.speed ?? 1;
    pending = [];
    paused = false;
    viewer = 0;
    const map = world.map;
    post({ t: "ready", map: { w: map.w, h: map.h, tiles: map.tiles.slice(), starts: map.starts, gold: map.gold, seed: map.seed }, players: m.players, teams: world.ps.map((p) => p.team), ...(world.fire ? {} : { fire: false }) });
    timer = setInterval(tick, 1000 / SIM_HZ);
  } else if (m.t === "cmd") pending.push(m.cmd);
  else if (m.t === "viewer") viewer = m.player;
  else if (m.t === "pause") paused = m.paused;
  else if (m.t === "speed") speed = Math.max(1, Math.min(16, m.speed));
};
