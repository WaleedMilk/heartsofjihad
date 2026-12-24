import { BOT_LEVELS, COMMANDER_IDS, EVENT_DEFAULTS, MAPS, type BotLevel, type CommanderId } from "@hoj/sim";
import { pickable } from "./unlocks";
import { VERSION } from "./version";
import { ICON, STAR } from "./menus/icons";
import { mapPanel } from "./menus/mapPanel";
import { paintThumbs } from "./menus/mapThumb";
import { closeCommanderPicker, commanderChip, hcLabel, hcNext, openCommanderPicker, seg, teamHex, toggle } from "./menus/parts";
import { TEAM_COLORS, TEAM_NAMES } from "./config";

export interface OnlineChoice { room: string; name: string }

export interface GameSetup {
  /** set when the player chose to host or join an online room instead of playing offline */
  online?: OnlineChoice;
  map: string;
  players: number;
  /** AI difficulty per player index (index 0 is the human, ignored) */
  levels: BotLevel[];
  /** commander per player index; null = none */
  commanders: Array<string | null>;
  /** map events */
  flood: boolean;
  storm: boolean;
  /** false = nothing can be set alight */
  fire?: boolean;
  /** Regicide mutator, and per-seat speed handicap in percent */
  regicide?: boolean;
  koth?: boolean;
  handicaps?: number[];
  /** team per player index (equal numbers are allies) */
  teams?: number[];
  /** the guided first match */
  tutorial?: boolean;
}

const LEVEL_LABEL: Record<BotLevel, string> = { easy: "Easy", normal: "Normal", hard: "Hard" };
const LEVEL_BLURB: Record<BotLevel, string> = {
  easy: "Slow to react, small army, rarely attacks",
  normal: "A steady builder with regular waves",
  hard: "Fast, big economy, early pressure, uses abilities",
};

const tutorialDone = (): boolean => { try { return localStorage.getItem("hoj-tutorial-done") === "1"; } catch { return true; } };
const markTutorialDone = (): void => { try { localStorage.setItem("hoj-tutorial-done", "1"); } catch { /* storage unavailable */ } };

type View = "title" | "setup" | "online";

/** The pre-game menus: title screen, then one-screen match setup (map, seats, rules) or the online join form. Resolves when a match is chosen. */
export function runSetup(initial: { map: string; players: number }): Promise<GameSetup> {
  const savedName = (() => { try { return localStorage.getItem("hoj-name") ?? ""; } catch { return ""; } })();
  const record = (() => { try { return { wins: 0, losses: 0, draws: 0, ...(JSON.parse(localStorage.getItem("hoj-record") ?? "{}") as object) }; } catch { return { wins: 0, losses: 0, draws: 0 }; } })();
  const el = document.getElementById("picker")!;
  const st = { view: "title" as View, map: initial.map, players: initial.players, ...EVENT_DEFAULTS, regicide: false, koth: false, handicap: [0, 0, 0, 0, 0, 0], team: [0, 1, 2, 3, 4, 5], levels: ["normal", "normal", "normal", "normal", "normal", "normal"] as BotLevel[], hero: ["random", "random", "random", "random", "random", "random"] as string[] };
  const clamp = (): void => {
    const m = MAPS.find((x) => x.id === st.map) ?? MAPS[0]!;
    st.players = Math.min(m.maxPlayers, Math.max(m.minPlayers, st.players));
  };

  const title = (): string => `<div class="mn-screen mn-title-screen"><div class="mn-hero">${STAR}<h1 class="mn-logo">Age of Sultanate</h1><p class="mn-tagline">Fire, terrain and the commanders of history</p><p class="mn-tagline" style="opacity:.55;font-size:12px;margin-top:4px">Version ${VERSION}</p></div>
    <nav class="mn-menu" aria-label="Main menu">
      <button type="button" class="mn-btn primary big" data-nav="setup">${ICON.play}<span>Play vs AI</span></button>
      <button type="button" class="mn-btn big" data-nav="online">${ICON.globe}<span>Online with friends</span></button>
      <button type="button" class="mn-btn big${tutorialDone() ? "" : " primary"}" data-tutorial="1">${ICON.book}<span>Tutorial${tutorialDone() ? "" : " (start here)"}</span></button>
      <button type="button" class="mn-btn big" data-settings="1">${ICON.gear}<span>Settings</span></button>
    </nav>
    ${tutorialDone() ? "" : `<p class="mn-foot-note"><button type="button" class="mn-btn mini" data-skip="1">I know RTS games, skip the tutorial</button></p>`}
    <p class="mn-foot-note">${record.wins + record.losses + record.draws > 0 ? `Your record: ${record.wins} won, ${record.losses} lost, ${record.draws} drawn` : "Destroy the enemy Citadel to win"}</p></div>`;

  const online = (): string => `<div class="mn-screen mn-narrow"><header class="mn-head"><button type="button" class="mn-btn ghost" data-nav="title">${ICON.back}<span>Back</span></button><h2 class="mn-h2">Online with friends</h2><span></span></header>
    <section class="mn-panel mn-form"><p class="mn-lead">Leave the room code blank to host a new room, or type a friend's code to join theirs.</p>
      <label class="mn-field"><span>Your name</span><input id="oname" placeholder="Your name" maxlength="16" value="${savedName.replace(/"/g, "&quot;")}" autocomplete="off"></label>
      <label class="mn-field"><span>Room code</span><input id="oroom" placeholder="Blank = new room" maxlength="8" autocomplete="off" spellcheck="false"></label>
      <button type="button" class="mn-btn primary big" data-online="1">${ICON.globe}<span id="onlabel">Host new room</span></button></section></div>`;

  const seatRow = (i: number): string => {
    const dot = `<i class="mn-dot" style="background:${teamHex(TEAM_COLORS[i % 6]!)}"></i>`;
    const chip = commanderChip(st.hero[i]!, `data-pick="${i}"`, true);
    const h = st.handicap[i]!;
    const tm = `<button type="button" class="mn-team" data-tm="${i}" title="Team: players on the same team are allies (click to change)"><i class="mn-dot" style="background:${teamHex(TEAM_COLORS[st.team[i]! % 6]!)}"></i>${TEAM_NAMES[st.team[i]! % 6]}</button>`;
    const hc = `<button type="button" class="mn-btn mini hc${h ? " on" : ""}" data-hc="${i}" title="Handicap: speed of gathering, building and training (click to change)">${hcLabel(h)}</button>`;
    if (i === 0) return `<div class="mn-seat">${dot}<div class="mn-sname"><b>You</b><small>Human</small></div><span class="mn-sgrow"></span>${tm}${hc}${chip}</div>`;
    return `<div class="mn-seat">${dot}<div class="mn-sname"><b>AI ${i}</b><small>Computer</small></div>${seg(BOT_LEVELS.map((l) => [l, LEVEL_LABEL[l]]), st.levels[i]!, `data-level="${i}" title="${LEVEL_BLURB[st.levels[i]!]}"`)}${tm}${hc}${chip}</div>`;
  };

  const setup = (): string => {
    const m = MAPS.find((x) => x.id === st.map) ?? MAPS[0]!;
    const counts = Array.from({ length: m.maxPlayers - m.minPlayers + 1 }, (_, i) => m.minPlayers + i);
    return `<div class="mn-screen mn-setup"><header class="mn-head"><button type="button" class="mn-btn ghost" data-nav="title">${ICON.back}<span>Back</span></button><h2 class="mn-h2">Match setup</h2><span></span></header>
      <div class="mn-body">${mapPanel(st.map, true)}
        <section class="mn-panel mn-side">
          <div class="mn-row"><span class="mn-lbl">Players</span>${counts.length > 1 ? seg(counts.map((n) => [String(n), String(n)]), String(st.players), 'data-count="1"') : `<span class="mn-fixed">${counts[0]} (fixed)</span>`}</div>
          <div class="mn-seats">${Array.from({ length: st.players }, (_, i) => seatRow(i)).join("")}</div>
          <div class="mn-rules"><span class="mn-lbl">Map events</span><div class="mn-togs">${toggle('data-ev="flood"', st.flood, "River flood", "Fords drown after minute 8")}${toggle('data-ev="storm"', st.storm, "Sandstorm", "A dust front blinds what it crosses")}${toggle('data-ev="fire"', st.fire, "Fire", "Torches, burning bridges and wildfire")}</div>
            <span class="mn-lbl">Mutator</span><div class="mn-togs">${toggle('data-ev="regicide"', st.regicide, "Regicide", "Lose your commander, lose the game (everyone gets one)")}${toggle('data-ev="koth"', st.koth, "King of the Hill", "Hold the centre prize or the Great Pyramid for 3 minutes in total to win (needs a map with one)")}</div></div>
        </section></div>
      <footer class="mn-foot"><span class="mn-hint">${st.players} player${st.players === 1 ? "" : "s"} on ${m.name}</span><button type="button" class="mn-btn primary big" data-start="1">${ICON.play}<span>Start game</span></button></footer></div>`;
  };

  const render = (): void => {
    clamp();
    el.style.display = "flex";
    el.scrollTop = 0;
    el.innerHTML = st.view === "title" ? title() : st.view === "online" ? online() : setup();
    if (st.view === "setup") paintThumbs(el, st.players, st.map);
    else if (st.view === "online") (document.getElementById("oname") as HTMLInputElement).focus();
  };

  return new Promise((resolve) => {
    const finish = (s: GameSetup): void => { closeCommanderPicker(); el.style.display = "none"; el.onclick = null; el.onchange = null; el.oninput = null; el.onkeydown = null; resolve(s); };
    el.onclick = (e) => {
      const t = e.target as HTMLElement;
      const btn = t.closest<HTMLElement>("button");
      if (!btn) return;
      const d = btn.dataset;
      if (d["nav"]) { st.view = d["nav"] as View; render(); }
      else if (d["settings"]) document.getElementById("gear")?.click();
      else if (d["map"]) { st.map = d["map"]; render(); }
      else if (d["count"]) { st.players = Number(d["v"]); render(); }
      else if (d["tm"] !== undefined) { const i = Number(d["tm"]); st.team[i] = (st.team[i]! + 1) % 6; render(); }
      else if (d["hc"] !== undefined) { const i = Number(d["hc"]); st.handicap[i] = hcNext(st.handicap[i]!); render(); }
      else if (d["skip"]) { markTutorialDone(); render(); }
      else if (d["level"]) { st.levels[Number(d["level"])] = d["v"] as BotLevel; render(); }
      else if (d["pick"] !== undefined) {
        const i = Number(d["pick"]);
        openCommanderPicker({ current: st.hero[i]!, ids: pickable() as CommanderId[], onPick: (v) => { st.hero[i] = v; render(); } });
      }
      else if (d["online"]) {
        const name = (document.getElementById("oname") as HTMLInputElement).value.trim() || "Player";
        let room = (document.getElementById("oroom") as HTMLInputElement).value.trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
        if (room.length < 4) room = Array.from({ length: 5 }, () => "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"[Math.floor(Math.random() * 32)]).join("");
        try { localStorage.setItem("hoj-name", name); } catch { /* ignore */ }
        finish({ online: { room, name }, map: st.map, players: st.players, levels: [], commanders: [], ...EVENT_DEFAULTS });
      }
      else if (d["tutorial"]) { markTutorialDone(); finish({ map: "steppe", players: 2, levels: ["easy", "easy"], commanders: [null, null], flood: false, storm: false, tutorial: true }); }
      else if (d["start"]) {
        // random seats draw distinct commanders from those nobody picked
        const taken = new Set(st.hero.slice(0, st.players).filter((h) => h && h !== "random"));
        const pool = COMMANDER_IDS.filter((c) => !taken.has(c)) as string[]; // easter eggs are never drawn at random
        const commanders = Array.from({ length: st.players }, (_, i) => {
          const h = st.hero[i]!;
          if (h === "random" || (st.regicide && h === "")) return pool.length ? pool.splice(Math.floor(Math.random() * pool.length), 1)[0]! : null;
          return h === "" ? null : h;
        });
        finish({ map: st.map, players: st.players, levels: st.levels.slice(0, st.players), commanders, flood: st.flood, storm: st.storm, fire: st.fire, regicide: st.regicide, koth: st.koth, handicaps: st.handicap.slice(0, st.players), teams: st.team.slice(0, st.players) });
      }
    };
    el.onchange = (e) => {
      const s = e.target as HTMLInputElement;
      if (s.dataset["ev"] === "flood" || s.dataset["ev"] === "storm" || s.dataset["ev"] === "fire" || s.dataset["ev"] === "regicide" || s.dataset["ev"] === "koth") st[s.dataset["ev"]] = s.checked;
    };
    el.oninput = (e) => {
      const s = e.target as HTMLInputElement;
      if (s.id === "oroom") { s.value = s.value.toUpperCase().replace(/[^A-Za-z0-9]/g, ""); const l = document.getElementById("onlabel"); if (l) l.textContent = s.value.length >= 4 ? "Join room" : "Host new room"; }
    };
    el.onkeydown = (e) => { if (e.key === "Enter" && (e.target as HTMLElement).id?.startsWith("o") && st.view === "online") el.querySelector<HTMLElement>("[data-online]")?.click(); };
    render();
  });
}
