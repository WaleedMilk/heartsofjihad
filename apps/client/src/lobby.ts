import { ALL_COMMANDER_IDS, MAPS, type BotLevel, type CommanderId } from "@hoj/sim";
import { rivalLine } from "./rivalry";
import { pickable } from "./unlocks";
import { TEAM_COLORS, TEAM_NAMES } from "./config";
import { ICON } from "./menus/icons";
import { mapPanel } from "./menus/mapPanel";
import { paintThumbs } from "./menus/mapThumb";
import { commanderChip, esc, hcLabel, hcNext, openCommanderPicker, seg, teamHex, toggle } from "./menus/parts";
import type { ClientMsg, LobbyState } from "@hoj/protocol";

const LEVELS: Array<[string, string]> = [["easy", "Easy"], ["normal", "Normal"], ["hard", "Hard"]];

/** Online lobby: room code, seats (humans, AI, open), teams, commanders, map. Host controls everything; players edit their own seat. */
export function renderLobby(el: HTMLElement, lobby: LobbyState, mySeat: number, send: (m: ClientMsg) => void): void {
  const host = lobby.hostSeat === mySeat;
  const map = MAPS.find((m) => m.id === lobby.map) ?? MAPS[0]!;
  const link = `${location.origin}${location.pathname}?room=${lobby.room}`;
  const teamBtn = (i: number, val: number, can: boolean): string =>
    `<button type="button" class="mn-team" data-seat="${i}" data-team="${val}" ${can ? "" : "disabled"} title="${can ? "Click to change team" : "Team"}"><i class="mn-dot" style="background:${teamHex(TEAM_COLORS[val % 6]!)}"></i>${TEAM_NAMES[val % 6]}</button>`;
  const seats = lobby.seats.map((s, i) => {
    const mine = i === mySeat;
    const rival = mine ? "" : rivalLine(s.name);
    const can = host || mine;
    let head: string;
    if (s.kind === "human") head = `<div class="mn-sname"><b>${esc(s.name)}${i === lobby.hostSeat ? ` <span class="mn-host" title="Host">${ICON.star}</span>` : ""}${mine ? " (you)" : ""}</b><small>${s.connected ? "Connected" : "Reconnecting..."}${rival ? ` &middot; ${esc(rival)}` : ""}</small></div>${mine ? `<button type="button" class="mn-btn mini" data-rename="1" title="Change your name">Rename</button>` : ""}${host && !mine ? `<button type="button" class="mn-btn mini" data-kick="${i}" title="Remove this player from the room">Kick</button>` : ""}`;
    else if (s.kind === "ai") head = `<div class="mn-sname"><b>AI</b><small>${s.level[0]!.toUpperCase()}${s.level.slice(1)}</small></div>${host ? seg(LEVELS, s.level, `data-seat="${i}" data-f="level"`) : ""}`;
    else head = `<div class="mn-sname"><b>Open seat</b><small>Waiting for a player...</small></div>`;
    const toggleKind = host && (s.kind !== "human" || !s.connected) ? `<button type="button" class="mn-btn mini" data-seat="${i}" data-kind="${s.kind === "ai" || s.kind === "human" ? "open" : "ai"}">${s.kind === "ai" || s.kind === "human" ? "Make open" : "Make AI"}</button>` : "";
        const hcBtn = s.kind !== "open" ? `<button type="button" class="mn-btn mini hc${s.handicap ? " on" : ""}" data-hc="${i}" ${host ? "" : "disabled"} title="Handicap: speed of gathering, building and training${host ? " (click to change)" : ""}">${hcLabel(s.handicap)}</button>` : "";
    const body = s.kind !== "open" ? `${hcBtn}${teamBtn(i, s.team, can)}${commanderChip(s.commander, `data-seat="${i}" data-f="commander"`, can)}` : "";
    const over = i >= map.maxPlayers;
    return `<div class="mn-seat lob${s.kind === "open" ? " open" : ""}${over ? " over" : ""}" ${over ? `title="${esc(map.name)} fits ${map.maxPlayers} players: this seat will watch"` : ""}><i class="mn-dot" style="background:${teamHex(TEAM_COLORS[i % 6]!)}"></i>${head}<span class="mn-sgrow"></span>${over ? `<span class="mn-tag" title="${esc(map.name)} fits ${map.maxPlayers} players">Spectates</span>` : body}${toggleKind}</div>`;
  }).join("");
  const counts = Array.from({ length: map.maxPlayers - map.minPlayers + 1 }, (_, k) => map.minPlayers + k).filter((n) => n <= 6);
  el.style.display = "flex";
  el.onchange = null;
  el.oninput = null;
  el.onkeydown = null;
  el.innerHTML = `<div class="mn-screen mn-setup"><header class="mn-head mn-lobhead"><div class="mn-room"><span class="mn-lbl">Room</span><h2 class="mn-h2 code">${esc(lobby.room)}</h2></div>
      <div class="mn-share"><span class="mn-linkbox" title="${esc(link)}">${ICON.link}<code>${esc(link)}</code></span><button type="button" class="mn-btn mini" data-copy="1">Copy link</button></div></header>
    <div class="mn-body">${mapPanel(lobby.map, host)}
      <section class="mn-panel mn-side">
        ${host && counts.length > 1 ? `<div class="mn-row"><span class="mn-lbl">Seats</span>${seg(counts.map((n) => [String(n), String(n)]), String(lobby.seats.length), 'data-count="1"')}</div>` : ""}
        <div class="mn-seats">${seats}</div>
        <div class="mn-rules"><span class="mn-lbl">Map events</span><div class="mn-togs">${toggle('data-cfg="flood"', lobby.flood, "River flood", "", !host)}${toggle('data-cfg="storm"', lobby.storm, "Sandstorm", "", !host)}${toggle('data-cfg="fire"', lobby.fire, "Fire", "", !host)}</div>
        <span class="mn-lbl">Mutator</span><div class="mn-togs">${toggle('data-cfg="regicide"', lobby.regicide, "Regicide: lose your commander, lose the game", "", !host)}${toggle('data-cfg="koth"', lobby.koth, "King of the Hill: hold the centre for 3 minutes (maps with a centre prize)", "", !host)}</div></div>
      </section></div>
    <footer class="mn-foot"><span class="mn-hint">${host ? "Open seats are filled by AI when the game starts." : "Waiting for the host to start..."}</span>${host ? `<button type="button" class="mn-btn primary big" data-start="1">${ICON.play}<span>Start game</span></button>` : ""}</footer></div>`;
  paintThumbs(el, lobby.seats.length, lobby.map);
  el.onchange = (e) => {
    const t = e.target as HTMLInputElement;
    if (t.dataset["cfg"] === "flood") send({ t: "config", flood: t.checked });
    else if (t.dataset["cfg"] === "fire") send({ t: "config", fire: t.checked });
    else if (t.dataset["cfg"] === "storm") send({ t: "config", storm: t.checked });
    else if (t.dataset["cfg"] === "regicide") send({ t: "config", regicide: t.checked });
    else if (t.dataset["cfg"] === "koth") send({ t: "config", koth: t.checked });
  };
  el.onclick = (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>("button");
    if (!b || (b as HTMLButtonElement).disabled) return;
    const d = b.dataset;
    if (d["map"]) send({ t: "config", map: d["map"] });
    else if (d["count"]) send({ t: "config", players: Number(d["v"]) });
    else if (d["kind"]) send({ t: "seat", seat: Number(d["seat"]), set: { kind: d["kind"] as "ai" | "open" } });
    else if (d["f"] === "level") send({ t: "seat", seat: Number(d["seat"]), set: { level: d["v"] as BotLevel } });
    else if (d["team"] !== undefined) send({ t: "seat", seat: Number(d["seat"]), set: { team: (Number(d["team"]) + 1) % 6 } });
    else if (d["f"] === "commander") {
      const seat = Number(d["seat"]);
      const cur = lobby.seats[seat]?.commander ?? "random";
      const ids = ALL_COMMANDER_IDS.filter((id) => pickable().includes(id) || id === cur) as CommanderId[];
      openCommanderPicker({ current: cur, ids, onPick: (v) => send({ t: "seat", seat, set: { commander: v } }) });
    }
    else if (d["copy"]) {
      const done = (): void => { b.textContent = "Copied"; setTimeout(() => { b.textContent = "Copy link"; }, 1400); };
      if (navigator.clipboard?.writeText) navigator.clipboard.writeText(link).then(done, () => { /* clipboard blocked */ });
    }
    else if (d["start"]) send({ t: "start" });
    else if (d["hc"] !== undefined) { const i = Number(d["hc"]); const cur = lobby.seats[i]?.handicap ?? 0; send({ t: "seat", seat: i, set: { handicap: hcNext(cur) } }); }
    else if (d["kick"]) send({ t: "kick", seat: Number(d["kick"]) });
    else if (d["rename"]) {
      const cur = lobby.seats[mySeat]?.name ?? "";
      const next = window.prompt("Your name", cur)?.trim().slice(0, 16);
      if (next && next !== cur) {
        send({ t: "seat", seat: mySeat, set: { name: next } });
        try { localStorage.setItem("hoj-name", next); } catch { /* storage unavailable */ }
      }
    }
  };
}
