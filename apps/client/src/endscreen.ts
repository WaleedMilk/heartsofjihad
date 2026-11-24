import { COMMANDERS, commanderIdOf } from "@hoj/sim";
import { audio } from "./audio";
import { TEAM_COLORS, TILE } from "./config";
import type { Game } from "./game";
import { recordRivals } from "./rivalry";
import { markMet } from "./unlocks";
import { emblem, esc, teamHex } from "./menus/parts";

/**
 * The match-over screen (also shown, with "Keep watching", when your own Citadel falls but the match goes on).
 * Contract: `frame()` is called every render frame; it must render a given state ONCE (so its buttons stay
 * clickable), never re-create the DOM every frame. Menus owner: restyle freely (endscreen.ts + style/menus.css).
 */
export interface EndScreen { frame(): void }

const $ = (id: string): HTMLElement => document.getElementById(id)!;

export function createEndScreen(game: Game): EndScreen {
  const online = new URLSearchParams(location.search).has("room");
  let dismissed = false;
  let holdAt = 0;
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
    if (a === "again") {
      const on = (id: string): boolean => (document.getElementById(id) as HTMLInputElement | null)?.checked === true;
      window.dispatchEvent(new CustomEvent("hoj-rematch", { detail: { rotateMap: on("rm-map"), swapTeams: on("rm-teams"), reroll: on("rm-cmd") } }));
    }
    else if (a === "moment") { const b = (e.target as HTMLElement).closest<HTMLElement>("button")!; game.camera.x = Number(b.dataset["x"]) * TILE; game.camera.y = Number(b.dataset["y"]) * TILE; dismissed = true; $("banner").style.display = "none"; }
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
      const rep = g.report;
      if (over && !rep) return; // wait for the report so the table is not missing
      if (over && rep && !holdAt) {
        // let the final Citadel fall play out on screen for a moment before the card covers it
        holdAt = performance.now();
        const fall = [...rep.moments].reverse().find((m) => m.k === "citadelFall");
        if (fall) { g.camera.x = fall.x * TILE; g.camera.y = fall.y * TILE; }
        markMet(Array.from({ length: g.players }, (_, i) => commanderIdOf(g.heroes[i * 3] ?? 0) ?? ""));
      }
      if (over && performance.now() - holdAt < 1800) return; // not marked seen: we come back to it
      const k = `${g.winner}|${g.report ? 1 : 0}|${out ? 1 : 0}`;
      if (dismissed && !over) return;
      if (k === key) return;
      key = k;
      dismissed = false;
      const mine = g.teamOf(g.viewer);
      const byHost = over && g.report?.endedByHost === true;
      const title = out ? "Defeated" : byHost ? "Ended by the host" : g.winner === -1 ? "Draw" : g.winner === mine ? "Victory" : "Defeat";
      const tone = out || (g.winner !== -1 && g.winner !== mine) ? "lose" : g.winner === -1 ? "draw" : "win";
      if (over) audio.play(g.winner === mine ? "win" : "lose", 0.9);
      if (over) { if (g.report && !banner.dataset["counted"]) { banner.dataset["counted"] = "1"; if (!byHost) recordResult(g.winner === -1 ? "draws" : g.winner === mine ? "wins" : "losses");
        if (online && g.winner !== -1 && !byHost) recordRivals(Array.from({ length: g.players }, (_, i) => i).filter((i) => g.teamOf(i) !== mine).map((i) => g.names[i] ?? ""), g.winner === mine);
      } }
      const rec = over ? record() : null;
      const r = g.report;
      let step = 0;
      const st = (): string => `class="mn-st" style="--i:${step++}"`;
      let sub = out ? "Your Citadel has fallen. Your commander returns as a ghost: neutral, sees everything, fights only if it strikes first. Press Tab to follow other players." : "";
      let body = "";
      if (over && r) {
        const mm = Math.floor(r.ticks / 600), ss = Math.floor((r.ticks / 10) % 60);
        sub = `Match length ${mm}:${String(ss).padStart(2, "0")}${rec ? ` &middot; Your record: ${rec.wins}W ${rec.losses}L ${rec.draws}D` : ""}`;
        const rows = r.players.map((p, i) => {
          const cid = commanderIdOf(g.heroes[i * 3] ?? 0);
          const won = g.teamOf(i) === g.winner;
          return `<tr class="${won ? "win" : ""}" style="--c:${teamHex(TEAM_COLORS[i % 6]!)}"><td class="who"><b>${g.nameOf(i)}</b>${i === g.viewer ? ` <span class="mn-tag">You</span>` : ""}${won ? ` <span class="mn-tag gold">Winner</span>` : ""}${cid ? `<span class="cmd">${emblem(cid, 24)}<span class="dim">${esc(COMMANDERS[cid].name)}</span></span>` : ""}</td><td>${p.kills}</td><td>${p.lost}</td><td>${Math.round(p.goldMined)}</td><td>${Math.round(p.woodChopped)}</td><td>${p.treesBurned}</td><td>${p.commanderKills}</td></tr>`;
        }).join("");
        const awards = r.awards.map((a) => `<li class="mn-chipaward" style="--c:${teamHex(TEAM_COLORS[a.player % 6]!)}"><i></i><b>${esc(a.title)}</b><span>${g.nameOf(a.player)} (${a.value})</span></li>`).join("");
        const f = r.biggestFight;
        const nm = (p: number): string => (p >= 0 ? g.nameOf(p) : "the wilds");
        const clock = (t: number): string => `${Math.floor(t / 600)}:${String(Math.floor((t / 10) % 60)).padStart(2, "0")}`;
        const story = r.moments.map((m) => {
          const txt = m.k === "firstBlood" ? `First blood: ${nm(m.to)} lost a unit to ${nm(m.by)}` : m.k === "commanderKill" ? `${nm(m.to)}'s commander fell to ${nm(m.by)}` : m.k === "citadelFall" ? `${nm(m.to)}'s Citadel fell${m.by >= 0 ? ` to ${nm(m.by)}` : ""}` : "The biggest fight of the match";
          return `<li><span class="t">${clock(m.tick)}</span><span>${txt}</span><button type="button" data-a="moment" data-x="${m.x}" data-y="${m.y}" class="mn-btn mini">Show</button></li>`;
        }).join("");
        body = `<div ${st()}><table class="stats"><thead><tr><th></th><th>Kills</th><th>Lost</th><th>Gold</th><th>Wood</th><th title="Forest burned">Burned</th><th title="Commanders felled">Cmdr kills</th></tr></thead><tbody>${rows}</tbody></table></div>
          ${story ? `<ul ${st().replace('class="mn-st"', 'class="story mn-st"')}>${story}</ul>` : ""}
          ${awards ? `<ul ${st().replace('class="mn-st"', 'class="awards mn-st"')}>${awards}</ul>` : ""}
          ${f && f.deaths >= 3 ? `<p ${st().replace('class="mn-st"', 'class="fight mn-st"')}>Biggest fight: <b>${f.deaths} fell</b> in a few seconds near (${Math.round(f.x)}, ${Math.round(f.y)}) <button type="button" data-a="fight" class="mn-btn mini">Show me</button></p>` : ""}`;
      }
      const buttons = over
        ? `${online ? `<div class="rematch-opts"><label><input type="checkbox" id="rm-map"> Next map</label><label><input type="checkbox" id="rm-teams"> Shift teams</label><label><input type="checkbox" id="rm-cmd"> New commanders</label><small>host's choice</small></div>` : ""}<button type="button" class="mn-btn primary big" data-a="again">Rematch</button><button type="button" class="mn-btn big" data-a="menu">Menu</button><button type="button" class="mn-btn ghost" data-a="view">View battlefield</button>`
        : `<button type="button" class="mn-btn primary big" data-a="view">Keep watching</button><button type="button" class="mn-btn big" data-a="menu">Leave match</button>`;
      banner.style.display = "flex";
      banner.innerHTML = `<div class="mn-end ${tone}" role="dialog" aria-label="${title}"><div class="mn-endhead"><h1>${title}</h1>${sub ? `<p class="sub">${sub}</p>` : ""}</div>${body}<div ${st().replace('class="mn-st"', 'class="btns mn-st"')}>${buttons}</div></div>`;
    },
  };
}
