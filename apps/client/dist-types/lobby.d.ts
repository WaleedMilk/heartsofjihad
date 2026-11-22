import type { ClientMsg, LobbyState } from "@hoj/protocol";
/** Online lobby: room code, seats (humans, AI, open), teams, commanders, map. Host controls everything; players edit their own seat. */
export declare function renderLobby(el: HTMLElement, lobby: LobbyState, mySeat: number, send: (m: ClientMsg) => void): void;
