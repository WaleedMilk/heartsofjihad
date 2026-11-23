import { MAPS } from "@hoj/sim";
import { esc } from "./parts";

/** Left-hand panel: big preview of the chosen map and a strip of thumbnails (clickable when `canPick`). Call paintThumbs() after inserting. */
export function mapPanel(selected: string, canPick: boolean): string {
  const m = MAPS.find((x) => x.id === selected) ?? MAPS[0]!;
  const range = m.minPlayers === m.maxPlayers ? `${m.minPlayers} players` : `${m.minPlayers}-${m.maxPlayers} players`;
  return `<section class="mn-panel mn-maps"><div class="mn-preview"><canvas data-thumb="${m.id}" class="mn-pv"></canvas>
      <div class="mn-pvinfo"><div class="mn-pvname"><h3>${esc(m.name)}</h3><span class="mn-tag">${range}</span></div><p>${esc(m.blurb)}</p><div class="mn-badges" data-badges="${m.id}"></div></div></div>
    ${canPick ? `<div class="mn-strip" role="listbox" aria-label="Maps">${MAPS.map((x) => `<button type="button" class="mn-mcard${x.id === m.id ? " on" : ""}" data-map="${x.id}" role="option" aria-selected="${x.id === m.id}" title="${esc(x.blurb)}"><canvas data-thumb="${x.id}"></canvas><span>${esc(x.name)}</span></button>`).join("")}</div>` : ""}</section>`;
}
