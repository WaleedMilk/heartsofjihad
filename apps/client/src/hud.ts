import { unitCost, TRIBUTE, UPGRADES, UPGRADE_IDS, leaderOf, mayUseBuilding, POWERS, ruleOf, trainsAt, upgradeNeededFor } from "@hoj/sim";
import { ALL_COMMANDER_IDS, BUILDINGS, NOMAD, TERRITORY, VEINS, FLAG, COMMANDERS, ECONOMY, FORMATIONS, KOTH, MAX_QUEUE, POINTS, UNITS, type BuildingKind, type UnitKind } from "@hoj/sim";
import { audio } from "./audio";
import { keyLabel } from "./keys";
import { BUILDING_LABEL, hexColor, KIND_LABEL, TEAM_COLORS, TILE } from "./config";
import { isBraced, type Game, type UView } from "./game";
import { icon } from "./icons";
import type { UI } from "./ui";
import { VERSION } from "./version";

const $ = (id: string): HTMLElement => document.getElementById(id)!;
const HELP = `<h4>Controls</h4>
<b>Drag</b> select &middot; <b>double-click</b> all of a kind &middot; <b>Ctrl/Cmd+click</b> add<br>
<b>Right-click</b> or <b>Shift+click</b> move / attack / gather (drag sets facing)<br>
<b>Touch:</b> tap selects, or orders your selection; drag a box to select; two fingers pan; pinch zooms<br>
<b>E</b> soldiers &middot; <b>V</b> settlers &middot; <b>I</b> idle settlers &middot; <b>Ctrl+A</b> all<br>
<b>Ctrl+1..9</b> set group &middot; <b>1..9</b> recall (twice: look at it)<br>
<b>C</b> attack-move &middot; <b>X</b> stop &middot; <b>F</b> torch &middot; <b>Q</b> ability &middot; <b>R</b> <b>T</b> leader powers &middot; <b>Z</b> formation<br>
<b>U</b> unload / leave pyramid &middot; <b>P</b> pause &middot; <b>Space</b> last alert &middot; <b>.</b> centre on selection<br>
<b>WASD</b>, screen edge or middle mouse pan &middot; <b>wheel</b> zoom &middot; <b>H</b> home &middot; <b>Tab</b> switch view<br><span class="dim">Age of Sultanate ${VERSION}</span>`;

interface Tile { a: string; v?: string; ic: string; label: string; hk?: string; cost?: string; dis?: boolean; lack?: boolean; on?: boolean; title: string; grp?: BuildGroup; first?: boolean }

/** Buildings are shown in three colour-coded groups (one grid, no extra click) so a newcomer can tell them apart. */
type BuildGroup = "production" | "defense" | "extra";
const BUILD_GROUPS: ReadonlyArray<{ id: BuildGroup; kinds: readonly BuildingKind[] }> = [
  { id: "production", kinds: ["citadel", "barracks", "stable", "workshop", "dock", "armoury", "market"] },
  { id: "defense", kinds: ["archerTower", "watchtower", "palisade", "well", "battery"] },
  { id: "extra", kinds: ["flag", "camp", "bridge"] },
];
/** shorter names on the small tiles; tooltips keep the full name */
const TILE_LABEL: Partial<Record<BuildingKind, string>> = { workshop: "Siege", archerTower: "Tower", watchtower: "Lookout" };
/** which icon stands for each upgrade on its research tile */
const UPGRADE_ICON: Record<string, string> = { fletching: "archer", mail: "shieldman", wheelbarrows: "settler", stables: "knight" };
const GROUP_LABEL: Record<BuildGroup, string> = { production: "Production", defense: "Defense", extra: "Extra" };
/** Up to this many selected units get an individual card; more collapse into one chip per kind. */
const MAX_UNIT_CARDS = 8;
interface Alert { id: number; kind: string; text: string; tone: "bad" | "good" | "info"; x?: number; y?: number; at: number }

const maxHp = (u: UView): number => (u.hero ? COMMANDERS[ALL_COMMANDER_IDS[u.hero - 1]!]?.hp ?? UNITS[u.kind].hp : UNITS[u.kind].hp);
const stats = (k: UnitKind): string => { const d = UNITS[k]; return `HP ${d.hp}, damage ${d.dps}/s, ${d.range > 1 ? `range ${d.range}` : "melee"}, speed ${d.speed}${Object.keys(d.bonusVs).length ? `. Strong vs ${Object.entries(d.bonusVs).map(([t, m]) => `${t} x${m}`).join(", ")}` : ""}`; };

/** Name and effect of each neutral capture point, from the numbers in data/points.ts. */
function pointInfo(kind: string): { name: string; text: string } {
  const P = POINTS;
  switch (kind) {
    case "mosque": return { name: "Ruined mosque", text: `Heals your units within ${P.mosque.healRadius} tiles (${P.mosque.healPerSec} HP/s). Strike it and the Ababil swarm pelts your troops nearby.` };
    case "diwan": return { name: "Sultan's Diwan", text: `The centre prize. Hold it to heal your units within ${P.diwan.healRadius} tiles (${P.diwan.healPerSec} HP/s), see ${P.diwan.vision} tiles around it, and raise your unit limit by ${P.diwan.capBonus}.` };
    case "ruinTower": return { name: "Ruined watchtower", text: `Gives you vision ${P.ruinTower.vision} tiles around it.` };
    case "oasis": return { name: "Oasis", text: `Gold mines within ${P.oasis.mineRadius} tiles produce x${P.oasis.mineMult}.` };
    case "ruins": return { name: "Ancient ruins", text: `Pays its holder ${P.ruins.goldPerSec} gold every second (${P.ruins.goldPerSec * 60} a minute) for as long as they hold it. The first to take it also finds ${P.ruins.firstGold} gold.` };
    default: return { name: "Great Pyramid", text: `Garrison up to ${P.pyramid.capacity} units inside; they shoot from the top and soak damage.` };
  }
}

/** Everything in the in-game HUD except the minimap, event banner and toast: resource bar, controls, scoreboard, selection and command card, queue, groups, alerts, hover card, pause, help. */
export class Hud {
  private sig = "";
  private slowAt = 0;
  private resSig = "";
  private lastRes = { t: 0, gold: -1, rate: 0 };
  private alerts: Alert[] = [];
  private alertSig = "";
  private nextAlert = 1;
  private lastKind = new Map<string, number>();
  private building = new Set<number>();
  private idleSince = 0;
  private heroWas = true;
  private fellShown = false;
  private groups: number[][] = Array.from({ length: 10 }, () => []);
  private lastGroup = { n: -1, t: 0 };
  paused = false;
  private helpOpen = false;
  private t0 = performance.now();
  private helpAuto = true;

  constructor(private game: Game, private ui: UI, private online: boolean) {
    $("pausebtn").innerHTML = icon("pause");
    $("resign").innerHTML = icon("flag");
    $("helpbtn").innerHTML = icon("help");
    $("help").innerHTML = HELP;
    try { if (localStorage.getItem("hoj-help") === "0") this.helpAuto = false; } catch { /* ignore */ }
    // on a phone the controls card would cover the battlefield: open it only from the ? button
    if (window.matchMedia("(pointer: coarse)").matches) this.helpAuto = false;
    if (online) $("speed").style.display = "none";
    $("ctl").addEventListener("click", (e) => {
      const t = (e.target as HTMLElement).closest("button");
      if (!t) return;
      audio.play("click", 0.6);
      if (t.id === "pausebtn") this.togglePause();
      else if (t.id === "helpbtn") this.toggleHelp();
      else if (t.id === "resign") this.resign();
      else if (t.dataset["s"]) this.ui.send({ t: "speed", speed: Number(t.dataset["s"]) });
    });
    $("alerts").addEventListener("click", (e) => {
      const el = (e.target as HTMLElement).closest<HTMLElement>(".al");
      const a = el && this.alerts.find((x) => x.id === Number(el.dataset["id"]));
      if (a?.x !== undefined && a.y !== undefined) { this.game.camera.x = a.x * TILE; this.game.camera.y = a.y * TILE; }
    });
    $("hovercard").style.display = "none";
  }

  // ---------- controls ----------
  togglePause(): void {
    if (this.online) { this.ui.toast("An online match can't be paused"); return; }
    this.paused = !this.paused;
    this.ui.send({ t: "pause", paused: this.paused });
    $("pause").style.display = this.paused ? "flex" : "none";
    $("pausebtn").innerHTML = icon(this.paused ? "play" : "pause");
  }
  toggleHelp(): void { this.helpOpen = !this.helpOpen; this.helpAuto = false; $("help").style.display = this.helpOpen ? "block" : "none"; }
  private resign(): void {
    if (this.game.winner !== -2) return;
    if (window.confirm("Resign this match? Your Citadel and army are lost at once.")) this.ui.cmd({ t: "surrender", owner: this.ui.me() });
  }

  // ---------- control groups ----------
  setGroup(n: number): void {
    this.groups[n] = [...this.game.selected];
    this.ui.toast(`Group ${n} set (${this.groups[n]!.length})`);
    this.sig = "";
  }
  recallGroup(n: number): void {
    const g = this.game;
    const ids = (this.groups[n] ?? []).filter((id) => g.units.has(id));
    if (!ids.length) return;
    const now = performance.now();
    g.selected.clear();
    g.selectedBuilding = null;
    for (const id of ids) g.selected.add(id);
    if (this.lastGroup.n === n && now - this.lastGroup.t < 450) this.centreOn(ids);
    this.lastGroup = { n, t: now };
    this.sig = "";
  }
  centreOn(ids: number[]): void {
    const us = ids.map((id) => this.game.units.get(id)).filter((u): u is UView => !!u);
    if (!us.length) return;
    this.game.camera.x = (us.reduce((s, u) => s + u.cx, 0) / us.length) * TILE;
    this.game.camera.y = (us.reduce((s, u) => s + u.cy, 0) / us.length) * TILE;
  }

  // ---------- alerts ----------
  push(kind: string, text: string, tone: Alert["tone"] = "info", x?: number, y?: number, gapMs = 8000): void {
    const now = performance.now();
    if (now - (this.lastKind.get(kind) ?? -1e9) < gapMs) return;
    this.lastKind.set(kind, now);
    const a: Alert = { id: this.nextAlert++, kind, text, tone, at: now };
    if (x !== undefined && y !== undefined) { a.x = x; a.y = y; }
    this.alerts.push(a);
    if (this.alerts.length > 4) this.alerts.shift();
  }

  private scan(now: number): void {
    const g = this.game;
    // finished buildings
    const mine = [...g.buildings.values()].filter((b) => g.isMine(b.owner));
    for (const b of mine) {
      if (b.progress < 1) this.building.add(b.id); // only something we watched being built counts as "finished"
      else if (this.building.delete(b.id) && b.kind !== "bridge") this.push(`built${b.id}`, `${BUILDING_LABEL[b.kind] ?? b.kind} finished`, "good", b.x + b.w / 2, b.y + b.h / 2, 0);
    }
    // idle settlers
    const idle = g.mineUnits().filter((u) => u.kind === "settler" && !(u.flags & 64) && !(u.flags & 1) && !(u.flags & 4096)).length;
    if (idle === 0) this.idleSince = 0;
    else if (!this.idleSince) this.idleSince = now;
    else if (now - this.idleSince > 25000) this.push("idle", `${idle} idle settler${idle > 1 ? "s" : ""}. Press I to select them`, "info", undefined, undefined, 60000);
    // population cap
    const pop = (g.pop[g.viewer * 2] ?? 0) + (g.pop[g.viewer * 2 + 1] ?? 0);
    if (pop > g.unitCap()) this.push("pop", "Over the unit limit: training paused, units slowed. Hold more ground with flags", "info", undefined, undefined, 60000);
    // enemy soldiers near our buildings
    for (const u of g.units.values()) {
      if (g.isMine(u.owner) || g.fallen.has(u.owner) || u.ghostUntil || u.kind === "settler" || u.kind === "boat") continue;
      const near = mine.find((b) => Math.hypot(b.x - u.cx, b.y - u.cy) < 16);
      if (near) {
        // which way they come from and roughly when they arrive
        const dx = u.cx - near.x, dy = u.cy - near.y, dist = Math.hypot(dx, dy);
        const dirs = ["east", "south-east", "south", "south-west", "west", "north-west", "north", "north-east"];
        const way = dirs[(Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) + 8) % 8]!;
        const eta = Math.max(1, Math.round(dist / UNITS[u.kind].speed));
        this.push("enemy", `Enemy soldiers ${way} of your base, about ${eta}s away`, "bad", u.cx, u.cy, 45000);
        break;
      }
    }
    // commander
    const hv = g.myHero();
    const hasHero = (g.heroes[g.viewer * 3] ?? 0) > 0;
    if (hasHero && !hv && this.heroWas) this.push("hero", "Your commander has fallen", "bad", undefined, undefined, 5000);
    if (hasHero && hv && !this.heroWas) this.push("hero2", "Your commander has returned", "good", hv.cx, hv.cy, 5000);
    this.heroWas = !hasHero || !!hv;
    const fell = g.fallen.has(g.viewer);
    if (fell && !this.fellShown) this.push("ghost", hasHero ? "Your Citadel has fallen. Your commander returns as a ghost: neutral, sees the whole map, fights only if it strikes first" : "Your Citadel has fallen", "bad", undefined, undefined, 9000);
    this.fellShown = fell;
    const html = this.alerts.filter((a) => now - a.at < 9000).map((a) => `<div class="al ${a.tone}${now - a.at > 8200 ? " fade" : ""}" data-id="${a.id}">${a.tone === "bad" ? icon("sword") : a.tone === "good" ? icon("star") : icon("flag")}<span>${a.text}</span></div>`).join("");
    if (html !== this.alertSig) { this.alertSig = html; $("alerts").innerHTML = html; }
    this.alerts = this.alerts.filter((a) => now - a.at < 9500);
  }

  // ---------- per frame ----------
  frame(now: number): void {
    if (this.helpAuto && !this.helpOpen && now - this.t0 > 1500 && now - this.t0 < 22000) { this.helpOpen = true; $("help").style.display = "block"; }
    else if (this.helpAuto && this.helpOpen && now - this.t0 >= 22000) { this.helpOpen = false; $("help").style.display = "none"; }
    if (now - this.slowAt > 200) {
      this.slowAt = now;
      this.slow(now);
      this.scan(now);
    }
    this.panel();
    this.hover(now);
  }

  private slow(now: number): void {
    const g = this.game;
    const gold = g.res[g.viewer * 2] ?? 0, wood = g.res[g.viewer * 2 + 1] ?? 0;
    // the income rate waits for the opening seconds to pass so the start-up jump isn't shown as +136/s
    if (g.tick > 80) {
      if (this.lastRes.gold < 0) this.lastRes = { t: now, gold, rate: 0 };
      else if (now - this.lastRes.t > 2500) this.lastRes = { t: now, gold, rate: Math.max(0, (gold - this.lastRes.gold) / ((now - this.lastRes.t) / 1000)) };
    }
    const secs = Math.floor(g.tick / 10);
    const cap = g.unitCap();
    const pop = (g.pop[g.viewer * 2] ?? 0) + (g.pop[g.viewer * 2 + 1] ?? 0);
    const ang = Math.round((Math.atan2(g.wind[1], g.wind[0]) * 180) / Math.PI);
    const rate = this.lastRes.gold >= 0 && g.tick > 80 ? `<small>+${this.lastRes.rate.toFixed(1)}/s</small>` : "";
    const html = `<span class="team" style="color:${hexColor(TEAM_COLORS[g.viewer % 6]!)}">${g.nameOf(g.viewer)}</span>
      <span class="res" title="Gold">${icon("coin")}<b>${Math.floor(gold)}</b>${rate}</span>
      <span class="res" title="Wood">${icon("wood")}<b>${Math.floor(wood)}</b></span>
      <span class="res${pop >= cap - 4 ? " warn" : ""}" title="Units (limit ${cap}, grows with the ground you hold)">${icon("people")}<b>${pop}</b><small>/${cap}</small></span>
      <span class="res" title="Match time">${icon("clock")}<b>${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, "0")}</b></span>
      <span class="res" title="Wind (fire spreads this way)"><span style="display:inline-block;transform:rotate(${ang}deg)">${icon("wind")}</span></span>`;
    if (html !== this.resSig) { this.resSig = html; $("res").innerHTML = html; }
    // scoreboard
    const rows: string[] = [];
    for (let p = 0; p < g.players; p++) {
      const st = g.pop[p * 2] ?? 0, ml = g.pop[p * 2 + 1] ?? 0;
      const ally = g.teamOf(p) === g.teamOf(g.viewer);
      const ghost = g.fallen.has(p) && (g.heroes[p * 3] ?? 0) > 0;
      const out = ghost || (g.tick > 30 && st + ml === 0);
      const crown = g.leader === p ? `<i class="crown" title="Leading: the strongest army and base">${icon("crown")}</i>` : "";
      // allies get tribute buttons: the gold goes by caravan, which enemies can intercept
      const myGold = g.res[g.viewer * 2] ?? 0;
      const gift = ally && p !== g.viewer && !out && !g.fallen.has(g.viewer)
        ? TRIBUTE.amounts.map((a) => `<button class="tribute" data-a="tribute" data-v="${p}:${a}" ${myGold < a ? "disabled" : ""} title="Send ${a} gold to ${g.nameOf(p)} by caravan (enemies who kill it take the gold; once every ${TRIBUTE.cooldownSec}s)">+${a}</button>`).join("")
        : "";
      rows.push(`<div class="p${out ? " out" : ""}" style="--tc:${hexColor(TEAM_COLORS[p % 6]!)}"><b>${crown}${g.nameOf(p)}${p === g.viewer ? " (you)" : ally ? " ally" : ""}</b>${ghost ? `<span title="Defeated: their commander haunts the map">${icon("ghost")}</span>` : out ? icon("skull") : `<span title="Soldiers">${icon("sword")}${ml}</span><span title="Settlers">${icon("pick")}${st}</span>`}${gift}</div>`);
    }
    const pl = $("players");
    const clock = (sec: number): string => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, "0")}`;
    const holder = (t: number, sec: number): string => {
      const p = Array.from({ length: g.players }, (_, i) => i).find((i) => g.teamOf(i) === t) ?? t;
      return `<b style="color:${hexColor(TEAM_COLORS[p % 6]!)}">${g.nameOf(p)}</b> ${clock(sec)}`;
    };
    const top = g.hold.map((sec, t) => ({ sec, t })).filter((x) => x.sec > 0).sort((x, y) => y.sec - x.sec).slice(0, 2);
    const kothLine = g.hold.length ? `<div class="cnt" title="Hold the centre prize or the Great Pyramid for ${KOTH.holdSec / 60} minutes in total to win">King of the Hill: ${top.map((x) => holder(x.t, x.sec)).join(" &middot; ") || "nobody holds it yet"} / ${clock(KOTH.holdSec)}</div>` : "";
    const head = `<div class="cnt" title="Players in the match${this.ui.opts.online ? " and people watching" : ""}"><b>${g.players}</b> players${this.ui.opts.online ? ` &middot; <b>${g.spectators}</b> watching` : ""}</div>${kothLine}`;
    const ph = head + rows.join("");
    if (pl.dataset["h"] !== ph) { pl.dataset["h"] = ph; pl.innerHTML = ph; }
    pl.style.display = "block";
    // hero roundel with a cooldown sweep
    const hi = g.heroes[g.viewer * 3] ?? 0;
    const hv = g.myHero();
    const hc = $("hero");
    if (hi > 0) {
      const c = COMMANDERS[ALL_COMMANDER_IDS[hi - 1]!];
      const cd = hv ? Math.min(100, (hv.cd / Math.max(1, c.ability.cooldownSec)) * 100) : 100;
      const state = hv ? (hv.cd > 0.2 ? `${c.ability.name} in ${Math.ceil(hv.cd)}s` : `<b>Q</b> ${c.ability.name} ready`) : `fallen, returns in ${Math.ceil(g.heroes[g.viewer * 3 + 1] ?? 0)}s`;
      // the leader's two map-wide powers, each with its own cooldown sweep
      const powers = (leaderOf(ALL_COMMANDER_IDS[hi - 1]!)?.powers ?? []).map((id, slot) => {
        const pd = POWERS[id], left = g.powerCd[slot] ?? 0, key = keyLabel(slot ? "power2" : "power1");
        const sweep = Math.min(100, (left / pd.cooldownSec) * 100);
        return `<button class="power${left > 0.2 ? " cooling" : ""}" data-a="power" data-v="${slot}" style="--cd:${sweep.toFixed(0)}" title="${pd.name} (${key}): ${pd.blurb} Every ${Math.round(pd.cooldownSec / 60 * 10) / 10} min."><b>${key}</b> ${pd.name}<small>${left > 0.2 ? `${Math.ceil(left)}s` : "ready"}</small></button>`;
      }).join("");
      const hh = `<span class="emb" style="--cd:${cd.toFixed(0)}">${c.arabic}<i class="cdsweep"></i></span><div><b>${c.name}</b><div class="dim">${state}</div>${powers ? `<div class="powers">${powers}</div>` : ""}</div>`;
      if (hc.dataset["h"] !== hh) { hc.dataset["h"] = hh; hc.innerHTML = hh; }
      hc.style.display = "flex";
    } else hc.style.display = "none";
    // left badges: soldiers / settlers / idle settlers, control groups
    const mine = g.mineUnits().filter((u) => !(u.flags & 4096));
    const soldiers = mine.filter((u) => u.kind !== "settler" && u.kind !== "boat").length;
    const settlers = mine.filter((u) => u.kind === "settler");
    const idle = settlers.filter((u) => !(u.flags & 64) && !(u.flags & 1)).length;
    // brigades: each control group shows its main unit type, size and hotkey
    const grp = this.groups.map((ids, n) => {
      const alive = ids.map((id) => g.units.get(id)).filter((u): u is UView => !!u);
      const counts: Record<string, number> = {};
      for (const u of alive) counts[u.kind] = (counts[u.kind] ?? 0) + 1;
      const top = Object.entries(counts).sort((a, b) => b[1] - a[1])[0]?.[0] ?? "infantry";
      const mix = Object.entries(counts).map(([k, c]) => `${c} ${KIND_LABEL[k as UnitKind]}`).join(", ");
      return { n, c: alive.length, top, mix };
    }).filter((b) => b.c > 0);
    const sb = `<button data-a="sel" data-v="military" title="Select all soldiers (E)">${icon("sword")}Soldiers <b>${soldiers}</b></button><button data-a="sel" data-v="settlers" title="Select all settlers (V)">${icon("pick")}Settlers <b>${settlers.length}</b></button><button data-a="sel" data-v="idle" class="${idle ? "hot" : ""}" title="Select idle settlers (I)">${icon("zzz")}Idle <b>${idle}</b></button>${grp.length ? `<div class="groups">${grp.map((b) => `<button data-a="grp" data-v="${b.n}" title="Brigade ${b.n}: ${b.mix}. Press ${b.n} to select, twice to centre; Ctrl+${b.n} sets it">${icon(b.top)}<span>${b.n}</span><i>${b.c}</i></button>`).join("")}</div>` : ""}`;
    const sbe = $("selbar");
    if (sbe.dataset["h"] !== sb) { sbe.dataset["h"] = sb; sbe.innerHTML = sb; }
    sbe.style.display = "flex";
    $("bar").style.display = "flex";
  }

  // ---------- selection + command card ----------
  private tiles(sel: UView[], b: ReturnType<Game["buildings"]["get"]> | null | undefined, gold: number, wood: number): Tile[] {
    const ui = this.ui;
    const out: Tile[] = [];
    const hero = sel.find((u) => u.hero) ?? null;
    const yurts = sel.filter((u) => u.kind === "yurt");
    if (yurts.length) {
      const busy = yurts.every((u) => (u.flags & FLAG.working) !== 0);
      out.push({ a: "settle", ic: "citadel", label: busy ? "Busy" : "Settle", dis: busy, on: ui.mode.t === "build" && ui.mode.settle === true, title: busy ? `Packing or unpacking: it cannot move until it is done` : `Settle: roll to a spot on any ground no other player holds and unpack a Citadel there (${NOMAD.unpackSec}s, standing still)` });
    }
    if (sel.some((u) => u.kind !== "settler" && u.kind !== "yurt")) {
      out.push({ a: "attack", ic: "sword", label: "Attack", hk: keyLabel("attack"), on: ui.mode.t === "attack", title: `Attack-move: click an enemy, or the ground to fight whatever you meet (${keyLabel("attack")})` });
      out.push({ a: "stop", ic: "stop", label: "Stop", hk: keyLabel("stop"), title: `Stop (${keyLabel("stop")})` });
      const diggers = sel.filter((u) => (u.kind === "spearman" || u.kind === "shieldman") && !(u.flags & FLAG.inside));
      if (diggers.length) {
        const down = diggers.every(isBraced);
        const shields = diggers.every((u) => u.kind === "shieldman");
        out.push({ a: "stance", ic: "stance", label: down ? "Stand down" : shields ? "Shield" : diggers.every((u) => u.kind === "spearman") ? "Brace" : "Dig in", hk: keyLabel("stance"), on: down, title: down ? `Stand down: takes a couple of seconds (${keyLabel("stance")})` : `Spearmen brace: a charge into them hurts the charger and they hit back. Shieldmen raise shields: arrows do nothing, but they cannot move or fight until you stand them down. Takes a couple of seconds (${keyLabel("stance")})` });
      }
      out.push({ a: "formcycle", ic: "formation", label: ui.formation, hk: keyLabel("formation"), title: `Formation: ${ui.formation} (${keyLabel("formation")} cycles)` });
      if (this.game.fireOn && sel.some((u) => u.kind === "infantry")) out.push({ a: "torch", ic: "flame", label: "Torch", hk: keyLabel("torch"), on: ui.mode.t === "torch", title: `Brutes set trees, bridges and palisades alight (${keyLabel("torch")})` });
    }
    if (hero) {
      const c = COMMANDERS[ALL_COMMANDER_IDS[hero.hero - 1]!];
      out.push({ a: "ability", ic: "star", label: c.ability.name, hk: keyLabel("ability"), dis: hero.cd > 0.2, ...(hero.cd > 0.2 ? { cost: `${Math.ceil(hero.cd)}s` } : {}), on: ui.mode.t === "ability", title: `${c.ability.name}: ${c.ability.blurb}` });
    }
    if (sel.some((u) => u.kind === "settler")) {
      const owned = (k: BuildingKind): number => [...this.game.buildings.values()].filter((x) => x.kind === k && x.owner === this.game.viewer).length;
      const buildTile = (k: BuildingKind, grp: BuildGroup, first: boolean): Tile => {
        const d = BUILDINGS[k];
        const lack = wood < d.costWood || gold < d.costGold;
        const n = d.maxPerPlayer === undefined ? 0 : owned(k);
        const capped = d.maxPerPlayer !== undefined && n >= d.maxPerPlayer;
        const price = d.costGold > 0 ? `${d.costGold}g ${d.costWood}w` : `${d.costWood}w`;
        const priceLong = d.costGold > 0 ? `${d.costGold} gold, ${d.costWood} wood` : `${d.costWood} wood`;
        const note = k === "citadel" ? `. A new base: settlers drop gold and wood at the nearest Citadel, it trains settlers and claims ground. Must stand ${TERRITORY.citadelSpacing} tiles from your other Citadels. You are out only when every Citadel has fallen` : "";
        return { a: "build", v: k, ic: k, label: TILE_LABEL[k] ?? BUILDING_LABEL[k] ?? k, grp, first, cost: capped ? `${n}/${d.maxPerPlayer}` : price, lack: lack || capped, dis: lack || capped, on: ui.mode.t === "build" && ui.mode.kind === k, title: `${GROUP_LABEL[grp]}. ${BUILDING_LABEL[k] ?? k}: ${priceLong}, ${d.buildSec}s to build, ${d.hp} HP${d.maxPerPlayer ? `, max ${d.maxPerPlayer}` : ""}${d.arrow ? `, shoots arrows (range ${d.arrow.range})` : d.vision >= 12 ? `, sees ${d.vision} tiles, does not shoot` : ""}${note}` };
      };
      for (const g of BUILD_GROUPS) {
        g.kinds.filter((k) => mayUseBuilding(this.game.commanderOf(this.game.viewer), k)).forEach((k, i) => out.push(buildTile(k, g.id, i === 0)));
        if (g.id === "extra") {
          out.push({ a: "road", ic: "road", label: "Road", grp: "extra", cost: "1w/tile", on: ui.mode.t === "road", title: `${GROUP_LABEL.extra}. Drag to paint a road: units move faster on roads` });
          // a settlers-only selection has no army commands, so Stop sits at the end of the Extra row
          if (sel.every((u) => u.kind === "settler")) out.push({ a: "stop", ic: "stop", label: "Stop", hk: keyLabel("stop"), title: `Stop (${keyLabel("stop")})` });
        }
      }
    }
    if (b && this.game.isMine(b.owner) && b.flags & 2) {
      const lead = this.game.commanderOf(b.owner);
      const premium = ruleOf(lead, "hireGoldMult", 0);
      const hirable = premium > 0 && trainsAt(lead, b.kind).some((k) => k !== "settler" && k !== "trader");
      if (hirable) out.push({ a: "hiremode", ic: "star", label: "Hire", on: ui.hire, title: `Hire: soldiers step out at once for ${Math.round((premium - 1) * 100)}% more gold, with no queue. Click, then pick a soldier` });
      const hiring = hirable && ui.hire;
      for (const k of trainsAt(this.game.commanderOf(b.owner), b.kind)) {
        if (hiring && (k === "settler" || k === "trader")) continue;
        const base = unitCost(this.game.commanderOf(b.owner), k); // Suleiman pays more gold for soldiers
        const d = hiring ? { gold: Math.round(base.gold * premium), wood: base.wood } : base;
        const poor = gold < d.gold || wood < d.wood;
        // the sim refuses silently at the unit limit (units plus everything queued) or with a full queue: say so and grey the tile out
        let queued = 0;
        for (const q of this.game.buildings.values()) if (this.game.isMine(q.owner)) queued += q.qLen;
        const cap = this.game.unitCap(), pop = (this.game.pop[this.game.viewer * 2] ?? 0) + (this.game.pop[this.game.viewer * 2 + 1] ?? 0);
        const full = !hiring && b.qLen >= MAX_QUEUE, atCap = pop + queued >= cap;
        const needs = upgradeNeededFor(k);
        const locked = needs !== undefined && !this.game.hasUpgrade(needs) && !ruleOf(this.game.commanderOf(b.owner), "freeUnits", []).includes(k); // Baybars's knights need no research
        const lack = poor || full || atCap || locked;
        const why = locked ? `Needs ${UPGRADES[needs]!.name} (research it at an Armoury)` : full ? "Queue full" : atCap ? `Unit limit reached (${cap}): hold more ground with flags` : "";
        out.push({ a: "train", v: k, ic: k, label: KIND_LABEL[k], cost: locked ? "locked" : full ? "full" : atCap ? "limit" : `${d.gold}g${d.wood ? ` ${d.wood}w` : ""}`, lack, dis: lack, title: `${why ? why + ". " : ""}${KIND_LABEL[k]}: ${stats(k)}` });
      }
    }
    if (b && b.kind === "armoury" && this.game.isMine(b.owner) && b.flags & 2) {
      // one upgrade at a time per Armoury; each is bought once, and not twice at once in two Armouries
      const busyElsewhere = new Set([...this.game.buildings.values()].filter((o) => o.id !== b.id && this.game.isMine(o.owner) && o.research).map((o) => o.research!));
      for (const id of UPGRADE_IDS) {
        const u = UPGRADES[id]!;
        const done = this.game.hasUpgrade(id), here = b.research === id, busy = b.research !== null || busyElsewhere.has(id);
        const poor = gold < u.costGold || wood < u.costWood;
        const dis = done || busy || poor;
        out.push({ a: "research", v: id, ic: UPGRADE_ICON[id] ?? "armoury", label: u.name, cost: done ? "done" : here ? "working" : `${u.costGold}g ${u.costWood}w`, lack: !done && !busy && poor, dis, on: here, title: `${u.name}: ${u.blurb}. ${u.researchSec}s${done ? " (done)" : ""}` });
      }
    }
    if (b && this.game.isMine(b.owner) && b.kind === "citadel" && b.progress >= 1 && ruleOf(this.game.commanderOf(b.owner), "mobileCitadels", false)) {
      out.push({ a: "pack", ic: "yurt", label: "Pack up", title: `Pack up: this Citadel becomes a yurt train you can move and settle on any free ground. Packing takes ${NOMAD.packSec}s, standing still; meanwhile it cannot shoot, train or take deposits, and its borders are gone (queued units are refunded)` });
    }
    if (b && this.game.isMine(b.owner) && b.kind !== "citadel") out.push({ a: "demolish", ic: "trash", label: "Demolish", hk: "Del", title: "Demolish (refunds part of the cost)" });
    return out;
  }

  /** True while a pointer is held down on the command card (the panel is not rebuilt meanwhile). */
  pressing = false;

  private panel(): void {
    const g = this.game;
    const ui = this.ui;
    const sel = g.selectedUnits();
    const b = g.selectedBuilding !== null ? g.buildings.get(g.selectedBuilding) : null;
    const gold = g.res[g.viewer * 2] ?? 0, wood = g.res[g.viewer * 2 + 1] ?? 0;
    if (ui.panelSig === "") { this.sig = ""; ui.panelSig = "x"; }
    let sig = "";
    for (const u of sel) sig += `${u.id},${Math.ceil((u.hp / maxHp(u)) * 12)},${u.hero ? Math.ceil(u.cd) : 0};`;
    sig += `|${b?.id}|${b?.qLen}|${b?.research ?? ""}|${g.upgrades}|${b ? b.flags : 0}|${ui.mode.t}|${ui.mode.t === "build" ? ui.mode.kind : ""}|${ui.formation}|${Math.floor(gold / 10)}|${Math.floor(wood / 10)}|${Math.floor(g.unitCap())}|${(g.pop[g.viewer * 2] ?? 0) + (g.pop[g.viewer * 2 + 1] ?? 0)}`;
    const el = $("panel");
    if (sig !== this.sig && !this.pressing) { // never rebuild the buttons under a pressed pointer, or the click is lost
      this.sig = sig;
      const own = b && g.isMine(b.owner) ? b : null;
      let selcol = "";
      if (sel.length) {
        const counts: Record<string, number> = {};
        sel.forEach((u) => (counts[u.kind] = (counts[u.kind] ?? 0) + 1));
        const avg = sel.reduce((s, u) => s + u.hp / maxHp(u), 0) / sel.length;
        const sum = Object.entries(counts).map(([k, n]) => `${n} ${KIND_LABEL[k as UnitKind]}${n > 1 && k !== "infantry" ? "s" : ""}`).join(" &middot; ");
        let cards: string;
        const card = (u: UView): string => {
          const f = u.hp / maxHp(u);
          return `<button class="ucard" data-a="ucard" data-id="${u.id}" style="--tc:${hexColor(TEAM_COLORS[u.owner % 6]!)}" title="${u.hero ? COMMANDERS[ALL_COMMANDER_IDS[u.hero - 1]!].name : KIND_LABEL[u.kind]}: ${Math.ceil(u.hp)}/${maxHp(u)} HP. Click to select only this one, Shift+click to remove">${icon(u.kind)}<i class="hp"><b class="${f < 0.35 ? "low" : f < 0.65 ? "mid" : ""}" style="width:${Math.max(4, f * 100).toFixed(0)}%"></b></i></button>`;
        };
        if (sel.length <= MAX_UNIT_CARDS) cards = sel.map(card).join("");
        else cards = Object.entries(counts).map(([k, n]) => { const us = sel.filter((u) => u.kind === k); const f = us.reduce((s, u) => s + u.hp / maxHp(u), 0) / n; return `<button class="ucard stack" data-a="ustack" data-v="${k}" style="--tc:${hexColor(TEAM_COLORS[g.viewer % 6]!)}" title="Select only the ${KIND_LABEL[k as UnitKind]}s">${icon(k)}<span class="n">${n}</span><i class="hp"><b class="${f < 0.35 ? "low" : f < 0.65 ? "mid" : ""}" style="width:${Math.max(4, f * 100).toFixed(0)}%"></b></i></button>`; }).join("");
        selcol = `<div class="sum">${sum}<small>${Math.round(avg * 100)}% health</small></div><div class="cards">${cards}</div>`;
      }
      if (own) {
        const d = BUILDINGS[own.kind];
        const slots: string[] = [];
        if (own.flags & 2 && trainsAt(this.game.commanderOf(own.owner), own.kind).length) {
          const q = this.game.queueOf(own.id);
          for (let i = 0; i < MAX_QUEUE; i++) {
            const k = q[i];
            slots.push(k ? `<button class="qslot" data-a="qcancel" data-i="${i}" title="${KIND_LABEL[k]}: click to cancel and refund">${icon(k)}${i === 0 ? `<i class="fill" id="qfill"></i>` : ""}</button>` : `<button class="qslot empty">${icon("zzz")}</button>`);
          }
        }
        if (own.flags & 2 && own.research) {
          const u = UPGRADES[own.research]!;
          slots.push(`<button class="qslot" data-a="rcancel" title="${u.name}: click to cancel and refund">${icon(UPGRADE_ICON[own.research] ?? "armoury")}<i class="fill" id="qfill"></i></button>`);
        }
        selcol += `<div class="sum">${BUILDING_LABEL[own.kind] ?? own.kind}${own.flags & 2 ? "" : " (under construction)"}<small>${Math.ceil(own.hp)}/${own.maxHp} HP</small></div>${slots.length ? `<div class="queue">${slots.join("")}</div>${d.trains.length ? `<div class="hint">Right-click the ground to set the rally point (shown as a flag)</div>` : ""}` : ""}`;
      } else if (b) selcol += `<div class="sum">${BUILDING_LABEL[b.kind] ?? b.kind}<small>enemy</small></div>`;
      const tiles = this.tiles(sel, b, gold, wood);
      const cmd = tiles.map((t) => `<button class="cmd${t.grp ? ` g-${t.grp}` : ""}${t.first ? " gstart" : ""}${t.lack ? " lack" : ""}${t.on ? " on" : ""}${!t.lack && !t.dis ? " afford" : ""}" data-a="${t.a}"${t.v ? ` data-v="${t.v}"` : ""} ${t.dis ? "disabled" : ""} title="${t.title.replace(/"/g, "&quot;")}">${t.hk ? `<span class="hk">${t.hk}</span>` : ""}${icon(t.ic)}<span>${t.label}</span>${t.cost ? `<span class="cost">${t.cost}</span>` : ""}</button>`).join("");
      $("bar").classList.toggle("idle", !selcol && !tiles.length);
      el.innerHTML = selcol || tiles.length ? `<div class="selcol">${selcol}</div><div class="cmdcol">${cmd}</div>` : `<div class="selcol"><div class="hint">Select units or a building. Drag a box, or press E for all soldiers and V for all settlers.</div></div>`;
    }
    const fill = document.getElementById("qfill");
    if (fill && b) fill.style.height = `${Math.round(Math.min(1, b.qProg) * 100)}%`;
  }

  // ---------- clicks from the panel, the left badges ----------
  onClick(el: HTMLElement, e: MouseEvent): void {
    audio.play("click", 0.7);
    const g = this.game;
    const ui = this.ui;
    const a = el.dataset["a"];
    const v = el.dataset["v"];
    if (a === "ucard") {
      const id = Number(el.dataset["id"]);
      if (e.shiftKey) g.selected.delete(id); else { g.selected.clear(); g.selected.add(id); }
      ui.panelSig = "";
    } else if (a === "ustack") {
      for (const id of [...g.selected]) if (g.units.get(id)?.kind !== v) g.selected.delete(id);
      ui.panelSig = "";
    } else if (a === "power" && v) {
      ui.startPower(Number(v));
    } else if (a === "tribute" && v) {
      const [to, amount] = v.split(":").map(Number) as [number, number];
      ui.cmd({ t: "tribute", owner: ui.me(), to, amount });
      ui.toast(`Caravan sent: ${amount} gold to ${g.nameOf(to)}. Guard the road!`);
    } else if (a === "rcancel" && g.selectedBuilding !== null) ui.cmd({ t: "cancelResearch", owner: ui.me(), building: g.selectedBuilding });
    else if (a === "qcancel" && g.selectedBuilding !== null) ui.cmd({ t: "cancelTrain", owner: ui.me(), building: g.selectedBuilding, index: Number(el.dataset["i"]) });
    else if (a === "grp") this.recallGroup(Number(v));
    else if (a === "attack") ui.toggleAttack();
    else if (a === "formcycle") ui.setFormation(FORMATIONS[(FORMATIONS.indexOf(ui.formation) + 1) % FORMATIONS.length]!);
    else ui.onPanelClick(el);
  }

  // ---------- hover card ----------
  private hover(now: number): void {
    const g = this.game;
    const el = $("hovercard");
    const h = g.hover;
    if (!h || now - this.ui.lastMoveAt > 4000) { el.style.display = "none"; return; }
    const sel = g.selectedUnits();
    let html = "";
    if (h.k === "u") {
      const u = g.units.get(h.id);
      if (!u) { el.style.display = "none"; return; }
      const mine = g.isMine(u.owner);
      const f = u.hp / maxHp(u);
      const name = u.hero ? COMMANDERS[ALL_COMMANDER_IDS[u.hero - 1]!].name : KIND_LABEL[u.kind];
      html = `<b style="color:${hexColor(TEAM_COLORS[u.owner % 6]!)}">${name}</b> <span class="dim">${g.nameOf(u.owner)}</span><div class="hp"><i style="width:${(f * 100).toFixed(0)}%"></i></div>${Math.ceil(u.hp)}/${maxHp(u)} HP<br><span class="dim">${mine ? "Click to select" : sel.length ? "Right-click or Shift+click to attack" : "Enemy unit"}</span>`;
    } else if (h.k === "b") {
      const b = g.buildings.get(h.id);
      if (!b) { el.style.display = "none"; return; }
      const mine = g.isMine(b.owner);
      html = `<b style="color:${hexColor(TEAM_COLORS[b.owner % 6]!)}">${BUILDING_LABEL[b.kind] ?? b.kind}</b> <span class="dim">${g.nameOf(b.owner)}</span><div class="hp"><i style="width:${((b.hp / b.maxHp) * 100).toFixed(0)}%"></i></div>${Math.ceil(b.hp)}/${b.maxHp} HP<br><span class="dim">${mine ? "Click to select" : sel.length ? "Right-click to attack (soldiers), C for attack-move" : "Enemy building"}</span>`;
    } else if (h.k === "p") {
      const pt = g.pointById(h.id);
      if (!pt) { el.style.display = "none"; return; }
      const d = pointInfo(pt.kind);
      const holder = pt.team >= 0 ? `Held by <b style="color:${hexColor(TEAM_COLORS[pt.team % 6]!)}">${g.nameOf(pt.team)}</b>` : "Unclaimed";
      html = `<b>${d.name}</b> <span class="dim">${holder}</span><br>${d.text}<br><span class="dim">Stand a unit beside it, alone, for ${POINTS.captureSec}s to claim it</span>`;
    } else {
      const left = g.veins[h.id * 2] ?? 0, w = g.veins[h.id * 2 + 1] ?? 0;
      const kind = g.map.gold[h.id]?.kind;
      const crew = kind ? VEINS[kind].miners : ECONOMY.minersPerVein;
      const name = kind === "rich" ? "Rich gold vein" : kind === "main" ? "Home gold vein" : "Gold vein";
      html = `<b>${name}</b><br>${Math.round(left)} gold left, ${w}/${crew} diggers<br><span class="dim">${left <= 0 ? "Run dry" : sel.some((u) => u.kind === "settler") ? "Right-click to mine" : "Settlers dig gold here"}</span>`;
    }
    if (el.dataset["h"] !== html) { el.dataset["h"] = html; el.innerHTML = html; }
    el.style.display = "block";
    const c = this.ui.cursorPos;
    el.style.left = `${Math.min(window.innerWidth - 260, c.x + 18)}px`;
    el.style.top = `${Math.max(8, c.y - 8)}px`;
  }
}
