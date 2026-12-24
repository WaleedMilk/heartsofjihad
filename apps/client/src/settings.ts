import { audio } from "./audio";
import { runTerminal } from "./unlocks";
import { ICON } from "./menus/icons";
import { esc, toggle } from "./menus/parts";
import { ambientOn } from "./ambient";
import { RELEASES } from "./changelog";
import { KEY_ACTIONS, RESERVED, keyLabel, rebind, resetKeys } from "./keys";

type Tab = "audio" | "controls" | "graphics" | "news" | "secrets";
const TABS: Array<[Tab, string, string]> = [["audio", "Audio", ICON.sound], ["controls", "Controls", ICON.keys], ["graphics", "Graphics", ICON.screen], ["news", "What's new", ICON.book], ["secrets", "Secrets", ICON.lock]];

const KEYS: Array<[string, string]> = [
  ["Select", "Drag a box; double-click selects all of a kind; Ctrl/Cmd+click adds to the selection"],
  ["Orders", "Right-click or Shift+click to move, attack or gather"],
  ["Quick select", "Soldiers, settlers and idle settlers have remappable keys above; Ctrl+A selects everything"],
  ["Control groups", "Ctrl+1..9 sets a group, 1..9 recalls it (double-tap centres on it)"],
  ["Game", "P pause (offline), Space jump to last alert, . centre on selection, Tab switch view (offline)"],
  ["Camera", "Camera keys (remappable above), arrow keys, screen edge or middle-mouse to pan; wheel zooms (trackpad: turn on Trackpad scrolling in Graphics for two-finger pan); H goes home"],
];

const get = (k: string): string | null => { try { return localStorage.getItem(k); } catch { return null; } };
const put = (k: string, v: string): void => { try { localStorage.setItem(k, v); } catch { /* storage unavailable */ } };
const scaleNow = (): number => { const n = Number(get("hoj-ui-scale")); return Number.isFinite(n) && n >= 0.8 && n <= 1.4 ? n : 1; };
/** The HUD shrinks on short screens (laptops) so the bottom bar never swallows the map; the Settings slider multiplies this. */
const autoFit = (): number => Math.min(1, Math.max(window.innerHeight < 500 ? 0.62 : 0.78, window.innerHeight / 900)); // phones in landscape shrink further
const applyScale = (n: number): void => { document.documentElement.style.setProperty("--ui-scale", String(+(n * autoFit()).toFixed(3))); };
const pct = (v: number, min: number, max: number): string => `${Math.round(((v - min) / (max - min)) * 100)}%`;

const slider = (label: string, attrs: string, v: number, min: number, max: number, step: number, show: string): string =>
  `<label class="mn-slider"><span class="mn-sl">${label}</span><input type="range" min="${min}" max="${max}" step="${step}" value="${v}" ${attrs} style="--v:${pct(v, min, max)}"><output>${show}</output></label>`;

/** The settings menu behind the gear button: Audio / Controls / Graphics / Secrets (cheat terminal). */
export function initSettings(): void {
  const btn = document.getElementById("gear")!;
  const panel = document.getElementById("settings")!;
  const log: string[] = ["Age of Sultanate terminal. Type help."];
  let tab: Tab = "audio";
  let fresh = false;
  /** the action waiting for its new key, and a message about the last attempt */
  let capture: string | null = null;
  let keyMsg = "";
  applyScale(scaleNow());
  window.addEventListener("resize", () => applyScale(scaleNow()));

  const pane = (): string => {
    if (tab === "audio") {
      const p = audio.prefs;
      return `<div class="mn-sliders">${slider("Master", 'data-snd="master"', p.master, 0, 1, 0.05, `${Math.round(p.master * 100)}%`)}${slider("Effects", 'data-snd="sfx"', p.sfx, 0, 1, 0.05, `${Math.round(p.sfx * 100)}%`)}${slider("Music", 'data-snd="music"', p.music, 0, 1, 0.05, `${Math.round(p.music * 100)}%`)}</div>
        <div class="mn-togs">${toggle('data-snd="musicOn"', p.musicOn, "Music on", "Background music while you play")}</div>`;
    }
    if (tab === "controls") {
      const rows = KEY_ACTIONS.map((a) => `<button type="button" class="mn-keyrow${capture === a.id ? " on" : ""}" data-remap="${a.id}"><span>${esc(a.label)}</span><kbd>${capture === a.id ? "press a key…" : esc(keyLabel(a.id))}</kbd></button>`).join("");
      return `<p class="mn-lead">Click an action, then press the key you want (Esc cancels). ${esc(keyMsg)}</p><div class="mn-remap">${rows}</div><button type="button" class="mn-keyreset" data-keyreset="1">Reset keys to defaults</button>
        <dl class="mn-keys">${KEYS.map(([k, v]) => `<dt>${k}</dt><dd>${esc(v)}</dd>`).join("")}</dl>`;
    }
    if (tab === "graphics") {
      const sc = scaleNow();
      return `<div class="mn-sliders">${slider("UI scale", 'data-gfx="scale"', sc, 0.8, 1.4, 0.05, `${Math.round(sc * 100)}%`)}</div>
        <div class="mn-togs">${toggle('data-gfx="help"', get("hoj-help") !== "0", "Show help", "Control hints on the map while you play")}${toggle('data-gfx="edge"', get("hoj-edge") !== "0", "Edge scrolling", "Move the mouse to the screen edge to pan")}${toggle('data-gfx="ambient"', ambientOn(), "Ambient effects", "Drifting cloud shadows and sparkling water. Turn off to save battery")}${toggle('data-gfx="trackpad"', get("hoj-trackpad") === "1", "Trackpad scrolling", "Two-finger scroll pans the map and pinch zooms. Leave off if you use a mouse wheel")}</div>`;
    }
    if (tab === "news") {
      return RELEASES.map((r) => `<h3 class="mn-rel">Version ${esc(r.version)} <small>${esc(r.title)}</small></h3>${r.groups.map((g) => `<h4 class="mn-relg">${esc(g.name)}</h4><ul class="mn-relist">${g.items.map((i) => `<li>${esc(i)}</li>`).join("")}</ul>`).join("")}`).join("");
    }
    return `<p class="mn-lead">A terminal for cheat codes. Type help for commands.</p><pre class="mn-term">${log.map(esc).join("\n")}</pre>
      <form class="mn-termform"><span>&gt;</span><input id="termin" autocomplete="off" spellcheck="false" placeholder="type a command or cheat code"></form>`;
  };

  const render = (): void => {
    panel.innerHTML = `<div class="mn-set${fresh ? " in" : ""}" role="dialog" aria-label="Settings"><header><h2 class="mn-h2">Settings</h2><button type="button" class="mn-x" data-close="1" aria-label="Close">${ICON.close}</button></header>
      <nav class="mn-tabs" role="tablist">${TABS.map(([id, label, ic]) => `<button type="button" role="tab" class="${id === tab ? "on" : ""}" aria-selected="${id === tab}" data-tab="${id}">${ic}<span>${label}</span></button>`).join("")}</nav>
      <div class="mn-tabpane">${pane()}</div></div>`;
    if (tab === "secrets") {
      const pre = panel.querySelector<HTMLElement>(".mn-term")!;
      pre.scrollTop = pre.scrollHeight;
      panel.querySelector<HTMLInputElement>("#termin")!.focus();
    } else if (!panel.contains(document.activeElement) || document.activeElement === panel) panel.querySelector<HTMLElement>(".mn-tabs .on")?.focus();
  };
  const open = (): void => { panel.style.display = "flex"; fresh = true; render(); fresh = false; };
  const close = (): void => { panel.style.display = "none"; };
  btn.addEventListener("click", () => (panel.style.display === "flex" ? close() : open()));
  panel.addEventListener("click", (e) => {
    const t = e.target as HTMLElement;
    const rm = t.closest<HTMLElement>("[data-remap]")?.dataset["remap"];
    if (rm) { capture = capture === rm ? null : rm; keyMsg = ""; render(); return; }
    if (t.closest("[data-keyreset]")) { resetKeys(); capture = null; keyMsg = "Keys reset."; render(); return; }
    const tb = t.closest<HTMLElement>("[data-tab]")?.dataset["tab"] as Tab | undefined;
    if (tb) { tab = tb; render(); }
    else if (t.closest("[data-close]") || t === panel) close();
  });
  panel.addEventListener("input", (e) => {
    const t = e.target as HTMLInputElement;
    const k = t.dataset["snd"] as "master" | "sfx" | "music" | "musicOn" | undefined;
    const g = t.dataset["gfx"];
    if (t.type === "range") {
      t.style.setProperty("--v", pct(Number(t.value), Number(t.min), Number(t.max)));
      const out = t.parentElement?.querySelector("output");
      if (out) out.textContent = `${Math.round(Number(t.value) * 100)}%`;
    }
    if (k) {
      audio.unlock();
      if (k === "musicOn") audio.prefs.musicOn = t.checked; else audio.prefs[k] = Number(t.value);
      audio.apply();
      audio.save();
    } else if (g === "scale") { put("hoj-ui-scale", String(Number(t.value))); applyScale(Number(t.value)); }
    else if (g === "help") put("hoj-help", t.checked ? "1" : "0");
    else if (g === "edge") put("hoj-edge", t.checked ? "1" : "0");
    else if (g === "ambient") put("hoj-ambient", t.checked ? "1" : "0");
    else if (g === "trackpad") put("hoj-trackpad", t.checked ? "1" : "0");
    if (g) window.dispatchEvent(new CustomEvent("hoj-prefs"));
  });
  panel.addEventListener("submit", (e) => {
    e.preventDefault();
    const inp = panel.querySelector<HTMLInputElement>("#termin")!;
    const line = inp.value;
    log.push(`> ${line}`);
    for (const out of runTerminal(line)) { if (out === "\u0000clear") log.length = 0; else log.push(out); }
    render();
  });
  // keep typing in the terminal from steering the game
  panel.addEventListener("keydown", (e) => {
    e.stopPropagation();
    if (capture) {
      e.preventDefault();
      const k = e.key.toLowerCase();
      if (k === "escape") { capture = null; keyMsg = ""; render(); return; }
      if (["shift", "control", "alt", "meta"].includes(k)) return;
      if (RESERVED.has(k)) keyMsg = "That key is reserved (digits are control groups).";
      else {
        const clash = rebind(capture, k);
        keyMsg = clash ? `Already used by "${clash}".` : "";
        if (!clash) capture = null;
      }
      render();
      return;
    }
    if (e.key === "Escape") close();
  });
  panel.addEventListener("keyup", (e) => e.stopPropagation());
}
