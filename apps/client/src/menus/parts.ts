import { COMMANDERS, HANDICAP, type CommanderId } from "@hoj/sim";
import { CODEX } from "../codex";
import { met } from "../unlocks";
import { ICON } from "./icons";

export const esc = (s: string): string => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
export { hexColor as teamHex } from "../config";

const BODY: Record<string, string> = { cavalry: "Cavalry", archer: "Archer", infantry: "Brute" };
export const kitLine = (id: CommanderId): string => `${BODY[COMMANDERS[id].body] ?? COMMANDERS[id].body} · ${COMMANDERS[id].ability.name}`;

export const emblem = (id: CommanderId, size = 40): string => `<span class="mn-emb" style="--s:${size}px">${COMMANDERS[id].arabic}</span>`;
const plainEmblem = (icon: string, size: number): string => `<span class="mn-emb plain" style="--s:${size}px">${icon}</span>`;

/** Segmented control; each option becomes a button carrying `attrs` plus data-v. */
export function seg(options: Array<[string, string]>, value: string, attrs: string, disabled = false): string {
  return `<div class="mn-seg" role="group">${options.map(([v, label]) => `<button type="button" class="${v === value ? "on" : ""}" ${attrs} data-v="${v}" aria-pressed="${v === value}" ${disabled ? "disabled" : ""}>${label}</button>`).join("")}</div>`;
}

export function toggle(attrs: string, checked: boolean, label: string, hint = "", disabled = false): string {
  return `<label class="mn-tog${disabled ? " dis" : ""}"><input type="checkbox" ${attrs} ${checked ? "checked" : ""} ${disabled ? "disabled" : ""}><span class="mn-track"><i></i></span><span class="mn-tl"><b>${label}</b>${hint ? `<small>${hint}</small>` : ""}</span></label>`;
}

/** The commander button used in every seat: roundel + name + one-line kit. */
export function commanderChip(value: string, attrs: string, can: boolean): string {
  let em: string, name: string, kit: string;
  if (value === "random") { em = plainEmblem(ICON.dice, 34); name = "Random"; kit = "Drawn when the match starts"; }
  else if (value === "") { em = plainEmblem(ICON.ban, 34); name = "No commander"; kit = "Ordinary units only"; }
  else { const id = value as CommanderId; em = emblem(id, 34); name = COMMANDERS[id].name; kit = kitLine(id); }
  return `<button type="button" class="mn-cchip" ${attrs} title="${esc(name)}" ${can ? "" : "disabled"}>${em}<span class="mn-ct"><b>${esc(name)}</b><small>${esc(kit)}</small></span></button>`;
}

function detailHtml(v: string): string {
  if (v === "random") return `<div class="mn-dhead">${plainEmblem(ICON.dice, 56)}<div><b>Random</b><small>A commander is drawn when the match starts, from those nobody else chose.</small></div></div>`;
  if (v === "") return `<div class="mn-dhead">${plainEmblem(ICON.ban, 56)}<div><b>No commander</b><small>This seat plays with ordinary units only.</small></div></div>`;
  const c = COMMANDERS[v as CommanderId];
  return `<div class="mn-dhead">${emblem(c.id, 56)}<div><b>${esc(c.name)}</b><small>${esc(c.title)}</small></div></div>
    <dl class="mn-kit"><dt>Class</dt><dd>${BODY[c.body] ?? c.body}</dd><dt>Ability</dt><dd><b>${esc(c.ability.name)}</b> (${c.ability.cooldownSec} s) &mdash; ${esc(c.ability.blurb)}</dd><dt>Passive</dt><dd>${esc(c.passive)}</dd></dl>
    <p class="mn-codex">${CODEX[c.id] ? (met().includes(c.id) ? esc(CODEX[c.id]!) : `<i>History: play with or against ${esc(c.name)} to read about them.</i>`) : ""}</p>`;
}

/** Handicap button text and the next value in the -30..+30 cycle (steps of 10). */
export const hcLabel = (h: number): string => (h > 0 ? `+${h}%` : h < 0 ? `${h}%` : "Even");
export const hcNext = (h: number): number => (h >= HANDICAP.max ? HANDICAP.min : h + HANDICAP.step);

let popEl: HTMLElement | null = null;
export function closeCommanderPicker(): void { popEl?.remove(); popEl = null; }

/** Modal commander picker (mounted on <body>, so lobby re-renders do not close it). */
export function openCommanderPicker(o: { current: string; ids: CommanderId[]; onPick: (v: string) => void }): void {
  closeCommanderPicker();
  const pop = document.createElement("div");
  pop.className = "mn-pop";
  const chips: Array<[string, string]> = [["random", ""], ["", ""], ...o.ids.map((id): [string, string] => [id, id])];
  const chipHtml = (v: string): string => {
    const em = v === "random" ? plainEmblem(ICON.dice, 38) : v === "" ? plainEmblem(ICON.ban, 38) : emblem(v as CommanderId, 38);
    const nm = v === "random" ? "Random" : v === "" ? "None" : COMMANDERS[v as CommanderId].name;
    return `<button type="button" class="mn-pchip${v === o.current ? " on" : ""}" data-pick="${v}">${em}<span>${esc(nm)}</span></button>`;
  };
  pop.innerHTML = `<div class="mn-pop-card" role="dialog" aria-label="Choose commander"><header><h3>Choose a commander</h3><button type="button" class="mn-x" data-close="1" aria-label="Close">${ICON.close}</button></header>
    <div class="mn-pop-grid">${chips.map(([v]) => chipHtml(v)).join("")}</div><div class="mn-pop-detail">${detailHtml(o.current)}</div></div>`;
  const detail = pop.querySelector<HTMLElement>(".mn-pop-detail")!;
  const show = (v: string): void => { detail.innerHTML = detailHtml(v); };
  pop.addEventListener("mouseover", (e) => { const v = (e.target as HTMLElement).closest<HTMLElement>("[data-pick]")?.dataset["pick"]; if (v !== undefined) show(v); });
  pop.addEventListener("focusin", (e) => { const v = (e.target as HTMLElement).closest<HTMLElement>("[data-pick]")?.dataset["pick"]; if (v !== undefined) show(v); });
  pop.addEventListener("click", (e) => {
    const t = e.target as HTMLElement;
    const v = t.closest<HTMLElement>("[data-pick]")?.dataset["pick"];
    if (v !== undefined) { closeCommanderPicker(); o.onPick(v); }
    else if (t === pop || t.closest("[data-close]")) closeCommanderPicker();
  });
  pop.addEventListener("keydown", (e) => { e.stopPropagation(); if (e.key === "Escape") closeCommanderPicker(); });
  pop.addEventListener("keyup", (e) => e.stopPropagation());
  document.body.appendChild(pop);
  popEl = pop;
  (pop.querySelector<HTMLElement>(".mn-pchip.on") ?? pop.querySelector<HTMLElement>(".mn-pchip"))?.focus();
}

