import { ALL_COMMANDER_IDS, COMMANDERS } from "@hoj/sim";
import { audio } from "./audio";
import { TEAM_COLORS, TEAM_NAMES, TILE } from "./config";
import type { Game } from "./game";
import { emblem, esc, teamHex } from "./menus/parts";

/**
 * The match-over screen (also shown, with "Keep watching", when your own Citadel falls but the match goes on).
 * Contract: `frame()` is called every render frame; it must render a given state ONCE (so its buttons stay
 * clickable), never re-create the DOM every frame. Menus owner: restyle freely (endscreen.ts + style/menus.css).
 */
export interface EndScreen { frame(): void }

const $ = (id: string): HTMLElement => document.getElementById(id)!;

export function createEndScreen(game: Game): EndScreen {
  let dismissed = false;
  let key = "";

  const record = (): { wins: number; losses: number; draws: number } => {
    try { return { wins: 0, losses: 0, draws: 0, ...(JSON.parse(localStorage.getItem("hoj-record") ?? "{}") as object) }; } catch { return { wins: 0, losses: 0, draws: 0 }; }
  };
  const recordResult = (k: "wins" | "losses" | "draws"): void => {
    const r = record();
    r[k]++;
    try { localStorage.setItem("hoj-record", JSON.stringify(r)); } catch { /* storage unavailable */ }
  };

  $("banner").addEventListener("click", (e) => {
    const a = (e.target as HTMLElement).closest("button")?.dataset["a"];
    if (a === "again") window.dispatchEvent(new Event("hoj-rematch"));
    else if (a === "menu") { if (new URLSearchParams(location.search).has("room")) location.href = location.pathname; else location.reload(); }
    else if (a === "view" || a === "fight") {
      if (a === "fight") { const f = game.report?.biggestFight; if (f) { game.camera.x = f.x * TILE; game.camera.y = f.y * TILE; } }
      dismissed = true;
      $("banner").style.display = "none";
    }
  });

  return {
    frame() {
      const g = game;
      const banner = $("banner");
      const over = g.winner !== -2;
      const out = !over && g.fallen.has(g.viewer);
      if (!over && !out) return;
      const k = `${g.winner}|${g.report ? 1 : 0}|${out ? 1 : 0}`;
      if (dismissed && !over) return;
      if (k === key) return;
      key = k;
      dismissed = false;
      const mine = g.teamOf(g.viewer);
      const title = out ? "Defeated" : g.winner === -1 ? "Draw" : g.winner === mine ? "Victory" : "Defeat";
      const tone = out || (g.winner !== -1 && g.winner !== mine) ? "lose" : g.winner === -1 ? "draw" : "win";
      if (over) audio.play(g.winner === mine ? "win" : "lose", 0.9);
      if (over && !g.report) { key = ""; } // wait for the report so the table is not missing
      if (over) { if (g.report && !banner.dataset["counted"]) { banner.dataset["counted"] = "1"; recordResult(g.winner === -1 ? "draws" : g.winner === mine ? "wins" : "losses"); } }
      const rec = over ? record() : null;
      const r = g.report;
      let step = 0;
      const st = (): string => `class="mn-st" style="--i:${step++}"`;
      let sub = out ? "Your Citadel has fallen. Keep watching, and press Tab to follow other players." : "";
      let body = "";
      if (over && r) {
        const mm = Math.floor(r.ticks / 600), ss = Math.floor((r.ticks / 10) % 60);
        sub = `Match length ${mm}:${String(ss).padStart(2, "0")}${rec ? ` &middot; Your record: ${rec.wins}W ${rec.losses}L ${rec.draws}D` : ""}`;
        const rows = r.players.map((p, i) => {
          const cid = ALL_COMMANDER_IDS[(g.heroes[i * 3] ?? 0) - 1];
          const won = g.teamOf(i) === g.winner;
          return `<tr class="${won ? "win" : ""}" style="--c:${teamHex(TEAM_COLORS[i % 6]!)}"><td class="who"><b>${TEAM_NAMES[i % 6]}</b>${i === g.viewer ? ` <span class="mn-tag">You</span>` : ""}${won ? ` <span class="mn-tag gold">Winner</span>` : ""}${cid ? `<span class="cmd">${emblem(cid, 24)}<span class="dim">${esc(COMMANDERS[cid].name)}</span></span>` : ""}</td><td>${p.kills}</td><td>${p.lost}</td><td>${Math.round(p.goldMined)}</td><td>${Math.round(p.woodChopped)}</td><td>${p.treesBurned}</td><td>${p.commanderKills}</td></tr>`;
        }).join("");
        const awards = r.awards.map((a) => `<li class="mn-chipaward" style="--c:${teamHex(TEAM_COLORS[a.player % 6]!)}"><i></i><b>${esc(a.title)}</b><span>${TEAM_NAMES[a.player % 6]} (${a.value})</span></li>`).join("");
        const f = r.biggestFight;
        body = `<div ${st()}><table class="stats"><thead><tr><th></th><th>Kills</th><th>Lost</th><th>Gold</th><th>Wood</th><th title="Forest burned">Burned</th><th title="Commanders felled">Cmdr kills</th></tr></thead><tbody>${rows}</tbody></table></div>
          ${awards ? `<ul ${st().replace('class="mn-st"', 'class="awards mn-st"')}>${awards}</ul>` : ""}
          ${f && f.deaths >= 3 ? `<p ${st().replace('class="mn-st"', 'class="fight mn-st"')}>Biggest fight: <b>${f.deaths} fell</b> in a few seconds near (${Math.round(f.x)}, ${Math.round(f.y)}) <button type="button" data-a="fight" class="mn-btn mini">Show me</button></p>` : ""}`;
      }
      const buttons = over
        ? `<button type="button" class="mn-btn primary big" data-a="again">Rematch</button><button type="button" class="mn-btn big" data-a="menu">Menu</button><button type="button" class="mn-btn ghost" data-a="view">View battlefield</button>`
        : `<button type="button" class="mn-btn primary big" data-a="view">Keep watching</button><button type="button" class="mn-btn big" data-a="menu">Leave match</button>`;
      banner.style.display = "flex";
      banner.innerHTML = `<div class="mn-end ${tone}" role="dialog" aria-label="${title}"><div class="mn-endhead"><h1>${title}</h1>${sub ? `<p class="sub">${sub}</p>` : ""}</div>${body}<div ${st().replace('class="mn-st"', 'class="btns mn-st"')}>${buttons}</div></div>`;
    },
  };
}
