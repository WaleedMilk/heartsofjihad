import { ALL_COMMANDER_IDS, COMMANDERS, MAPS } from "@hoj/sim";
import { pickable } from "./unlocks";
import type { ClientMsg, LobbyState } from "@hoj/protocol";

const TEAM_LABEL = ["Red", "Blue", "Gold", "Green", "Purple", "Orange"];

/** Online lobby: room code, seats (humans, AI, open), teams, commanders, map. Host controls everything; players edit their own seat. */
export function renderLobby(el: HTMLElement, lobby: LobbyState, mySeat: number, send: (m: ClientMsg) => void): void {
  const host = lobby.hostSeat === mySeat;
  const map = MAPS.find((m) => m.id === lobby.map) ?? MAPS[0]!;
  const link = `${location.origin}${location.pathname}?room=${lobby.room}`;
  const heroSel = (i: number, val: string, can: boolean): string =>
    `<select data-seat="${i}" data-f="commander" ${can ? "" : "disabled"}><option value="random" ${val === "random" ? "selected" : ""}>Random</option><option value="" ${val === "" ? "selected" : ""}>None</option>${ALL_COMMANDER_IDS.filter((id) => pickable().includes(id) || id === val).map((id) => `<option value="${id}" ${val === id ? "selected" : ""}>${COMMANDERS[id].name}</option>`).join("")}</select>`;
  const teamSel = (i: number, val: number, can: boolean): string =>
    `<select data-seat="${i}" data-f="team" ${can ? "" : "disabled"}>${TEAM_LABEL.map((t, k) => `<option value="${k}" ${val === k ? "selected" : ""}>Team ${t}</option>`).join("")}</select>`;
  const seats = lobby.seats.map((s, i) => {
    const mine = i === mySeat;
    const can = host || mine;
    let head: string;
    if (s.kind === "human") head = `<b>${esc(s.name)}${i === lobby.hostSeat ? " ★" : ""}${mine ? " (you)" : ""}</b><small>${s.connected ? "connected" : "reconnecting…"}</small>`;
    else if (s.kind === "ai") head = `<b>AI</b>${host ? `<select data-seat="${i}" data-f="level">${["easy", "normal", "hard"].map((l) => `<option value="${l}" ${s.level === l ? "selected" : ""}>${l[0]!.toUpperCase()}${l.slice(1)}</option>`).join("")}</select>` : `<small>${s.level}</small>`}`;
    else head = `<b>Open seat</b><small>waiting for a player…</small>`;
    const toggle = host && s.kind !== "human" ? `<button class="card mini" data-seat="${i}" data-kind="${s.kind === "ai" ? "open" : "ai"}">${s.kind === "ai" ? "Make open" : "Make AI"}</button>` : "";
    return `<div class="seat">${head}${s.kind !== "open" ? `<label>Team ${teamSel(i, s.team, can)}</label><label>Commander ${heroSel(i, s.commander, can)}</label>` : ""}${toggle}</div>`;
  }).join("");
  el.style.display = "flex";
  el.innerHTML = `<h2>Room ${lobby.room}</h2><small>Share this link: <code>${esc(link)}</code></small>
    <h3>Map</h3>${host ? `<select data-cfg="map">${MAPS.map((m) => `<option value="${m.id}" ${m.id === lobby.map ? "selected" : ""}>${m.name} (${m.minPlayers === m.maxPlayers ? m.minPlayers : `${m.minPlayers}-${m.maxPlayers}`} players)</option>`).join("")}</select>` : `<b>${map.name}</b>`}
    <div class="dim">${map.blurb}</div>
    ${host ? `<h3>Seats</h3><div class="counts">${Array.from({ length: map.maxPlayers - map.minPlayers + 1 }, (_, k) => map.minPlayers + k).filter((n) => n <= 6).map((n) => `<button class="card cnt${n === lobby.seats.length ? " on" : ""}" data-count="${n}">${n}</button>`).join("")}</div>` : ""}
    <div class="seats">${seats}</div>
    ${host ? `<button class="card start" data-start="1">Start game</button><small>Open seats are filled by AI when the game starts.</small>` : `<small>Waiting for the host to start…</small>`}`;
  el.onchange = (e) => {
    const t = e.target as HTMLSelectElement;
    if (t.dataset["cfg"] === "map") send({ t: "config", map: t.value });
    else if (t.dataset["seat"] !== undefined) {
      const seat = Number(t.dataset["seat"]);
      const f = t.dataset["f"];
      if (f === "team") send({ t: "seat", seat, set: { team: Number(t.value) } });
      else if (f === "commander") send({ t: "seat", seat, set: { commander: t.value } });
      else if (f === "level") send({ t: "seat", seat, set: { level: t.value as "easy" | "normal" | "hard" } });
    }
  };
  el.onclick = (e) => {
    const t = e.target as HTMLElement;
    const cnt = t.closest<HTMLElement>("[data-count]")?.dataset["count"];
    const kind = t.closest<HTMLElement>("[data-kind]");
    if (cnt) send({ t: "config", players: Number(cnt) });
    else if (kind) send({ t: "seat", seat: Number(kind.dataset["seat"]), set: { kind: kind.dataset["kind"] as "ai" | "open" } });
    else if (t.closest("[data-start]")) send({ t: "start" });
  };
}

const esc = (s: string): string => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
