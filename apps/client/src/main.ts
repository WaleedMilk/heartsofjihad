import { Application, Graphics } from "pixi.js";
import type { ClientMsg, MapData, ServerMsg, SimIn, SimOut, SnapMsg } from "@hoj/protocol";
import { ALL_COMMANDER_IDS, COMMANDER_IDS, MAPS, type BotLevel } from "@hoj/sim";
import { renderLobby } from "./lobby";
import { OnlineNet } from "./net";
import { runSetup } from "./setup";
import { Game } from "./game";
import { UI } from "./ui";
import { initSettings } from "./settings";

const params = new URLSearchParams(location.search);
let PLAYERS = Math.min(6, Math.max(1, Number(params.get("players") ?? 2)));
const SEED = Number(params.get("seed") ?? 1234);
let MAP_ID = params.get("map") ?? "steppe";
const SANDBOX = params.get("sandbox") === "1";
const SPEED = Number(params.get("speed") ?? 1);

initSettings();
const app = new Application();
await app.init({ resizeTo: window, background: "#1b1712", antialias: true, resolution: window.devicePixelRatio || 1, autoDensity: true });
document.getElementById("app")!.replaceChildren(app.canvas);

const game = new Game(app);
await game.loadAssets(6);

// `?room=CODE` joins an online room straight away; otherwise the setup menu offers offline play or an online room
let online: { room: string; name: string } | null = null;
let offline: { commanders: Array<string | null>; levels: BotLevel[] } | null = null;
const pre = params.get("hero");
const roomParam = params.get("room");
if (roomParam) {
  let name = "";
  try { name = localStorage.getItem("hoj-name") ?? ""; } catch { /* ignore */ }
  online = { room: roomParam.toUpperCase().replace(/[^A-Z0-9]/g, ""), name: name || params.get("name") || "Player" };
} else if (pre !== null || SANDBOX) {
  const mapDef = MAPS.find((m) => m.id === MAP_ID) ?? MAPS[0]!;
  PLAYERS = Math.min(mapDef.maxPlayers, Math.max(mapDef.minPlayers, PLAYERS));
  const mine = pre && (ALL_COMMANDER_IDS as readonly string[]).includes(pre) ? pre : null;
  const pool = COMMANDER_IDS.filter((c) => c !== mine) as string[];
  offline = {
    commanders: Array.from({ length: PLAYERS }, (_, i) => (i === 0 ? mine : SANDBOX || pre === "none" ? null : pool.splice(Math.floor(Math.random() * pool.length), 1)[0] ?? null)),
    levels: Array.from({ length: PLAYERS }, () => (params.get("ai") as BotLevel | null) ?? "normal"),
  };
} else {
  const setup = await runSetup({ map: MAP_ID, players: PLAYERS });
  if (setup.online) online = setup.online;
  else { MAP_ID = setup.map; PLAYERS = setup.players; offline = { commanders: setup.commanders, levels: setup.levels }; }
}

let ready = false;
const isOnline = online !== null;
let send: (m: SimIn) => void = () => {};
const ui = new UI(game, (m) => send(m), app, { sandbox: SANDBOX, online: isOnline });
const screenLayer = new Graphics();
app.stage.addChild(screenLayer);
ui.attachScreenLayer(screenLayer);
for (const id of ["panel", "selbar"]) document.getElementById(id)!.addEventListener("click", (e) => { const el = (e.target as HTMLElement).closest("button"); if (el) ui.onPanelClick(el as HTMLElement); });
const startView = (map: MapData, players: number, teams: number[], seat: number): void => {
  if (ready) { game.resync(map.tiles); return; } // reconnect: just catch up on terrain
  game.init(map, players, teams);
  if (seat !== 0) game.setViewer(seat);
  ready = true;
  document.getElementById("selbar")!.style.display = "flex";
};

if (online) {
  // ---- online: the server owns the simulation; we send commands and render snapshots ----
  const picker = document.getElementById("picker")!;
  const status = document.getElementById("netstatus")!;
  let mySeat = 0;
  let netSend: (m: ClientMsg) => void = () => {};
  const net = new OnlineNet(online.room, online.name, {
    onMsg: (m: ServerMsg) => {
      if (m.t === "welcome") mySeat = m.seat;
      else if (m.t === "lobby") { if (m.lobby.phase === "lobby") renderLobby(picker, m.lobby, mySeat, netSend); }
      else if (m.t === "ready") { picker.style.display = "none"; startView(m.map, m.players, m.teams, m.seat); }
      else if (m.t === "error") { picker.style.display = "flex"; picker.innerHTML = `<h2>${m.message}</h2><a href="${location.pathname}" class="card start">Back to menu</a>`; net.close(); }
    },
    onSnap: (s: SnapMsg) => { if (ready) game.applySnap(s); },
    onState: (s) => { status.textContent = s === "reconnecting" ? "Connection lost: reconnecting…" : ""; status.style.display = s === "reconnecting" ? "block" : "none"; },
  });
  netSend = (m) => net.send(m);
  send = (m) => { if (m.t === "cmd") net.send({ t: "cmd", cmd: m.cmd }); };
  picker.style.display = "flex";
  picker.innerHTML = `<h2>Connecting to room ${online.room}…</h2>`;
  net.connect();
  history.replaceState(null, "", `?room=${online.room}`);
  Object.assign(window, { __net: net });
} else if (offline) {
  // ---- offline: the same sim runs in a Web Worker, with scripted bots for the other seats ----
  const worker = new Worker(new URL("./sim.worker.ts", import.meta.url), { type: "module" });
  send = (m) => worker.postMessage(m);
  worker.onmessage = (ev: MessageEvent<SimOut>) => {
    const m = ev.data;
    if (m.t === "ready") startView(m.map, m.players, m.teams, 0);
    else if (ready) game.applySnap(m);
  };
  const bots = params.get("bots") === "0" || SANDBOX ? [] : Array.from({ length: PLAYERS - 1 }, (_, i) => i + 1);
  send({ t: "init", seed: SEED, players: PLAYERS, map: MAP_ID, sandbox: SANDBOX, bots, speed: SPEED, commanders: offline.commanders, levels: offline.levels });
}

app.ticker.add((tk) => {
  if (!ready) return;
  ui.frame(tk.deltaMS);
  game.frame();
});

// dev/test hook (used by automated browser checks)
Object.assign(window, {
  __hoj: {
    game, ui, send,
    units: () => [...game.units.values()].map((v) => ({ id: v.id, owner: v.owner, kind: v.kind, x: v.cx, y: v.cy, hp: v.hp })),
    buildings: () => [...game.buildings.values()].map((b) => ({ id: b.id, owner: b.owner, kind: b.kind, x: b.x, y: b.y, hp: b.hp, flags: b.flags })),
  },
});
