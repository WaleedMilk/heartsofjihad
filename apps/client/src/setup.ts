import { BOT_LEVELS, COMMANDER_IDS, COMMANDERS, MAPS, type BotLevel } from "@hoj/sim";
import { pickable } from "./unlocks";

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
}

const LEVEL_LABEL: Record<BotLevel, string> = { easy: "Easy", normal: "Normal", hard: "Hard" };
const LEVEL_BLURB: Record<BotLevel, string> = {
  easy: "Slow to react, small army, rarely attacks",
  normal: "A steady builder with regular waves",
  hard: "Fast, big economy, early pressure, uses abilities",
};

/** The pre-game menu: map, number of players, AI difficulty and commander for every seat. Resolves when Start is pressed. */
export function runSetup(initial: { map: string; players: number }): Promise<GameSetup> {
  const savedName = (() => { try { return localStorage.getItem("hoj-name") ?? ""; } catch { return ""; } })();
  const el = document.getElementById("picker")!;
  const st = { map: initial.map, players: initial.players, levels: ["normal", "normal", "normal", "normal", "normal", "normal"] as BotLevel[], hero: ["random", "random", "random", "random", "random", "random"] as string[] };
  const clamp = (): void => {
    const m = MAPS.find((x) => x.id === st.map) ?? MAPS[0]!;
    st.players = Math.min(m.maxPlayers, Math.max(m.minPlayers, st.players));
  };
  const heroOptions = (sel: string, first: Array<[string, string]>): string =>
    [...first.map(([v, l]) => `<option value="${v}" ${sel === v ? "selected" : ""}>${l}</option>`), ...pickable().map((id) => `<option value="${id}" ${sel === id ? "selected" : ""}>${COMMANDERS[id].name}</option>`)].join("");

  const render = (): void => {
    clamp();
    const m = MAPS.find((x) => x.id === st.map) ?? MAPS[0]!;
    const counts = Array.from({ length: m.maxPlayers - m.minPlayers + 1 }, (_, i) => m.minPlayers + i);
    const seats = Array.from({ length: st.players }, (_, i) => {
      if (i === 0) return `<div class="seat"><b>You</b><label>Commander <select data-hero="0">${heroOptions(st.hero[0]!, [["random", "Random"], ["", "None"]])}</select></label></div>`;
      return `<div class="seat"><b>AI ${i}</b><label>Difficulty <select data-level="${i}">${BOT_LEVELS.map((l) => `<option value="${l}" ${st.levels[i] === l ? "selected" : ""}>${LEVEL_LABEL[l]}</option>`).join("")}</select></label><label>Commander <select data-hero="${i}">${heroOptions(st.hero[i]!, [["random", "Random"], ["", "None"]])}</select></label><small>${LEVEL_BLURB[st.levels[i]!]}</small></div>`;
    }).join("");
    el.style.display = "flex";
    el.innerHTML = `<h2>Hearts of Jihad</h2>
      <h3>Map</h3><div class="maps">${MAPS.map((x) => `<button class="card mapcard${x.id === st.map ? " on" : ""}" data-map="${x.id}"><span><b>${x.name}</b><small>${x.blurb}</small><small>${x.minPlayers === x.maxPlayers ? `${x.minPlayers} players` : `${x.minPlayers}-${x.maxPlayers} players`}</small></span></button>`).join("")}</div>
      <h3>Players</h3><div class="counts">${counts.map((n) => `<button class="card cnt${n === st.players ? " on" : ""}" data-count="${n}">${n}</button>`).join("")}</div>
      <div class="seats">${seats}</div>
      <button class="card start" data-start="1">Start game</button>
      <h3>Or play online with friends</h3>
      <div class="online"><input id="oname" placeholder="Your name" maxlength="16" value="${savedName}"><input id="oroom" placeholder="Room code (blank = new room)" maxlength="8"><button class="card" data-online="1">Host / join room</button></div>`;
  };

  return new Promise((resolve) => {
    el.onclick = (e) => {
      const t = e.target as HTMLElement;
      const mp = t.closest<HTMLElement>("[data-map]")?.dataset["map"];
      const cnt = t.closest<HTMLElement>("[data-count]")?.dataset["count"];
      if (mp) { st.map = mp; render(); }
      else if (cnt) { st.players = Number(cnt); render(); }
      else if (t.closest("[data-online]")) {
        const name = (document.getElementById("oname") as HTMLInputElement).value.trim() || "Player";
        let room = (document.getElementById("oroom") as HTMLInputElement).value.trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
        if (room.length < 4) room = Array.from({ length: 5 }, () => "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"[Math.floor(Math.random() * 32)]).join("");
        try { localStorage.setItem("hoj-name", name); } catch { /* ignore */ }
        el.style.display = "none";
        el.onclick = null;
        resolve({ online: { room, name }, map: st.map, players: st.players, levels: [], commanders: [] });
      }
      else if (t.closest("[data-start]")) {
        el.style.display = "none";
        el.onclick = null;
        // random seats draw distinct commanders from those nobody picked
        const taken = new Set(st.hero.slice(0, st.players).filter((h) => h && h !== "random"));
        const pool = COMMANDER_IDS.filter((c) => !taken.has(c)) as string[]; // easter eggs are never drawn at random
        const commanders = Array.from({ length: st.players }, (_, i) => {
          const h = st.hero[i]!;
          if (h === "random") return pool.length ? pool.splice(Math.floor(Math.random() * pool.length), 1)[0]! : null;
          return h === "" ? null : h;
        });
        resolve({ map: st.map, players: st.players, levels: st.levels.slice(0, st.players), commanders });
      }
    };
    el.onchange = (e) => {
      const s = e.target as HTMLSelectElement;
      if (s.dataset["level"]) { st.levels[Number(s.dataset["level"])] = s.value as BotLevel; render(); }
      else if (s.dataset["hero"]) st.hero[Number(s.dataset["hero"])] = s.value;
    };
    render();
  });
}
