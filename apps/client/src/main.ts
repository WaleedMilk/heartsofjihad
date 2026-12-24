import { Application, Graphics } from "pixi.js";
import { fromWireMap } from "@hoj/protocol";
import type { ClientMsg, MapData, ServerMsg, SimIn, SimOut, SnapMsg } from "@hoj/protocol";
import { ALL_COMMANDER_IDS, COMMANDER_IDS, MAPS, type BotLevel } from "@hoj/sim";
import { renderLobby } from "./lobby";
import { OnlineNet } from "./net";
// fonts are bundled (no Google Fonts request): Cinzel for titles, Inter for the UI, Amiri for Arabic names
import "@fontsource/cinzel/latin-600.css";
import "@fontsource/cinzel/latin-700.css";
import "@fontsource/inter/latin-400.css";
import "@fontsource/inter/latin-600.css";
import "@fontsource/inter/latin-700.css";
import "@fontsource/amiri/arabic-400.css";
import "@fontsource/amiri/arabic-700.css";
import "@fontsource/amiri/latin-700.css";
import "./style/base.css";
import "./style/hud.css";
import "./style/menus.css";
import { audio } from "./audio";
import { initTutorial } from "./tutorial";
import { runSetup } from "./setup";
import { Game } from "./game";
import type { MapTheme } from "./terrainRender";
import { UI } from "./ui";
import { initSettings } from "./settings";

const params = new URLSearchParams(location.search);
// browsers only start audio after a gesture
for (const ev of ["pointerdown", "keydown"]) window.addEventListener(ev, () => audio.unlock());
let PLAYERS = Math.min(6, Math.max(1, Number(params.get("players") ?? 2)));
const SEED = Number(params.get("seed") ?? 1234);
let MAP_ID = params.get("map") ?? "steppe";
const SANDBOX = params.get("sandbox") === "1";
const SPEED = Number(params.get("speed") ?? 1);

initSettings();
const app = new Application();
await app.init({ resizeTo: window, background: "#17120d", antialias: true, resolution: window.devicePixelRatio || 1, autoDensity: true });
document.getElementById("app")!.replaceChildren(app.canvas);

const game = new Game(app);

// `?room=CODE` joins an online room straight away; otherwise the setup menu offers offline play or an online room
let online: { room: string; name: string } | null = null;
let tutorial = params.get("tutorial") === "1";
let offline: { commanders: Array<string | null>; levels: BotLevel[]; flood: boolean; storm: boolean; fire?: boolean; regicide?: boolean; koth?: boolean; handicaps?: number[]; teams?: number[] } | null = null;
/** `?flood=0` / `?storm=0` switch the map events off for quick-start games */
const URL_FLOOD = params.get("flood") !== "0", URL_STORM = params.get("storm") !== "0", URL_FIRE = params.get("fire") !== "0";
const pre = params.get("hero");
const roomParam = params.get("room");
if (roomParam) {
  let name = "";
  try { name = localStorage.getItem("hoj-name") ?? ""; } catch { /* ignore */ }
  online = { room: roomParam.toUpperCase().replace(/[^A-Z0-9]/g, ""), name: name || params.get("name") || "Player" };
} else if (tutorial) {
  MAP_ID = "steppe"; PLAYERS = 2;
  offline = { commanders: [null, null], levels: ["easy", "easy"], flood: false, storm: false };
} else if (pre !== null || SANDBOX) {
  const mapDef = MAPS.find((m) => m.id === MAP_ID) ?? MAPS[0]!;
  PLAYERS = Math.min(mapDef.maxPlayers, Math.max(mapDef.minPlayers, PLAYERS));
  const mine = pre && (ALL_COMMANDER_IDS as readonly string[]).includes(pre) ? pre : null;
  const pool = COMMANDER_IDS.filter((c) => c !== mine) as string[];
  offline = {
    commanders: Array.from({ length: PLAYERS }, (_, i) => (i === 0 ? mine : SANDBOX || pre === "none" ? null : pool.splice(Math.floor(Math.random() * pool.length), 1)[0] ?? null)),
    levels: Array.from({ length: PLAYERS }, () => (params.get("ai") as BotLevel | null) ?? "normal"),
    flood: URL_FLOOD, storm: URL_STORM, fire: URL_FIRE,
  };
} else {
  const setup = await runSetup({ map: MAP_ID, players: PLAYERS });
  if (setup.online) online = setup.online;
  else { MAP_ID = setup.map; PLAYERS = setup.players; tutorial = setup.tutorial === true; offline = { commanders: setup.commanders, levels: setup.levels, flood: setup.flood, storm: setup.storm, fire: setup.fire, regicide: setup.regicide, koth: setup.koth, handicaps: setup.handicaps, teams: setup.teams }; }
}

if (offline) await game.loadAssets(PLAYERS, offline.commanders);
let ready = false;
const isOnline = online !== null;
let send: (m: SimIn) => void = () => {};
const ui = new UI(game, (m) => send(m), app, { sandbox: SANDBOX, online: isOnline });
const screenLayer = new Graphics();
app.stage.addChild(screenLayer);
ui.attachScreenLayer(screenLayer);
for (const id of ["panel", "selbar"]) document.getElementById(id)!.addEventListener("pointerdown", () => { ui.hud.pressing = true; });
addEventListener("pointerup", () => { setTimeout(() => { ui.hud.pressing = false; }, 0); });
addEventListener("pointercancel", () => { ui.hud.pressing = false; });
for (const id of ["panel", "selbar", "players", "hero"]) document.getElementById(id)!.addEventListener("click", (e) => { const el = (e.target as HTMLElement).closest("button"); if (el) ui.hud.onClick(el as HTMLElement, e as MouseEvent); });
let themeMap = MAP_ID;
const startView = (map: MapData, players: number, teams: number[], seat: number, roads: number[] = [], explored?: string, sources: number[] = []): void => {
  game.rememberSources(sources);
  if (ready) { game.resync(map.tiles, roads); if (explored) game.mergeExplored(seat, explored); return; } // reconnect: just catch up on terrain
  document.body.classList.remove("menu");
  game.init(map, players, teams, MAPS.some((m) => m.id === themeMap) ? (themeMap as MapTheme) : "steppe");
  if (seat !== 0) game.setViewer(seat);
  game.resync(map.tiles, roads);
  if (explored) game.mergeExplored(seat, explored);
  ready = true;
  document.getElementById("selbar")!.style.display = "flex";
};

if (online) {
  // ---- online: the server owns the simulation; we send commands and render snapshots ----
  const picker = document.getElementById("picker")!;
  const status = document.getElementById("netstatus")!;
  let mySeat = 0;
  let netSend: (m: ClientMsg) => void = () => {};
  // the host can end a running match for everyone
  const endBtn = document.createElement("button");
  endBtn.id = "endgame";
  endBtn.type = "button";
  endBtn.textContent = "End game";
  endBtn.title = "End the match for everyone (no winner)";
  endBtn.style.display = "none";
  endBtn.onclick = () => { if (window.confirm("End the game for everyone? There will be no winner.")) netSend({ t: "end" }); };
  document.body.appendChild(endBtn);
  let amHost = false, matchPhase = "";
  const showEnd = (): void => { endBtn.style.display = amHost && matchPhase === "playing" && ready ? "block" : "none"; };
  const net = new OnlineNet(online.room, online.name, {
    onMsg: (m: ServerMsg) => {
      if (m.t === "welcome") { mySeat = m.spectator ? -1 : m.seat; ui.ownSeat = m.seat; // a spectator owns no seat (the welcome seat is the view they follow)
        ui.spectator = m.spectator === true; badge.style.display = ui.spectator ? "block" : "none"; }
      else if (m.t === "lobby") {
        themeMap = m.lobby.map;
        amHost = m.lobby.hostSeat === mySeat; matchPhase = m.lobby.phase; showEnd();
        game.spectators = m.lobby.spectators ?? 0;
        let ai = 0;
        game.names = m.lobby.seats.map((st) => (st.kind === "human" ? st.name : st.kind === "ai" ? `AI ${++ai}` : ""));
        if (m.lobby.phase === "lobby") { if (ready) location.reload(); else renderLobby(picker, m.lobby, mySeat, netSend); } // a rematch: reload into the fresh lobby
        else if (m.lobby.phase === "ended" && !ready) { picker.style.display = "flex"; picker.innerHTML = `<h2>The match just ended</h2><p>Waiting for a rematch…</p>`; }
      }
      else if (m.t === "ready") { game.fireOn = m.fire !== false; picker.style.display = "none"; setTimeout(showEnd, 0); if (ready) startView(fromWireMap(m.map), m.players, m.teams, m.seat, m.roads, m.explored, m.sources); else void game.loadAssets(m.players, "all").then(() => startView(fromWireMap(m.map), m.players, m.teams, m.seat, m.roads, m.explored, m.sources)); }
      else if (m.t === "explored") { if (ready) game.mergeExplored(m.seat, m.bits); }
      else if (m.t === "error") { picker.style.display = "flex"; picker.innerHTML = `<h2>${m.message}</h2><a href="${location.pathname}" class="card start">Back to menu</a>`; net.close(); }
    },
    onSnap: (s: SnapMsg) => { if (!ready) return; try { game.applySnap(s); } catch (err) { console.error("snapshot failed", err); } },
    onState: (s) => { status.textContent = s === "reconnecting" ? "Connection lost: reconnecting…" : ""; status.style.display = s === "reconnecting" ? "block" : "none"; },
  });
  netSend = (m) => net.send(m);
  window.addEventListener("hoj-rematch", (e) => { if (ui.spectator) location.reload(); else net.send({ t: "rematch", ...((e as CustomEvent).detail ?? {}) }); });
  const badge = document.getElementById("specbadge")!;
  send = (m) => {
    if (m.t === "cmd") { if (!ui.spectator) net.send({ t: "cmd", cmd: m.cmd }); }
    else if (m.t === "viewer" && ui.watching()) net.send({ t: "watch", seat: m.player });
  };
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
    if (m.t === "ready") { game.fireOn = m.fire !== false; game.names = Array.from({ length: m.players }, (_, i) => (i === 0 ? "You" : `AI ${i}`)); startView(m.map, m.players, m.teams, 0); }
    else if (ready) game.applySnap(m);
  };
  const bots = params.get("bots") === "0" || SANDBOX ? [] : Array.from({ length: PLAYERS - 1 }, (_, i) => i + 1);
  send({ t: "init", seed: SEED, players: PLAYERS, map: MAP_ID, sandbox: SANDBOX, bots, speed: SPEED, commanders: offline.commanders, levels: offline.levels, flood: offline.flood, storm: offline.storm, fire: offline.fire, regicide: offline.regicide, koth: offline.koth, handicaps: offline.handicaps, teams: offline.teams });
}

const tut = tutorial ? initTutorial(game) : null;
app.ticker.add((tk) => {
  if (!ready) return;
  // one bad frame (say a snapshot that raced a reconnect) must not freeze the game: log it and draw the next one
  try {
    if (isOnline) { const w = ui.watching(); const bd = document.getElementById("specbadge")!; if ((bd.style.display === "block") !== w) bd.style.display = w ? "block" : "none"; }
    ui.frame(tk.deltaMS);
    tut?.frame();
    game.frame();
  } catch (err) { console.error("frame failed", err); }
});

// dev/test hook (used by automated browser checks)
Object.assign(window, {
  __hoj: {
    game, ui, send,
    units: () => [...game.units.values()].map((v) => ({ id: v.id, owner: v.owner, kind: v.kind, x: v.cx, y: v.cy, hp: v.hp })),
    buildings: () => [...game.buildings.values()].map((b) => ({ id: b.id, owner: b.owner, kind: b.kind, x: b.x, y: b.y, hp: b.hp, flags: b.flags })),
  },
});
