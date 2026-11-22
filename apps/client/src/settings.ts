import { runTerminal } from "./unlocks";

/** The ⚙ settings menu: controls reference and a terminal for cheat codes. */
export function initSettings(): void {
  const btn = document.getElementById("gear")!;
  const panel = document.getElementById("settings")!;
  const log: string[] = ["Hearts of Jihad terminal. Type help."];
  const render = (): void => {
    panel.innerHTML = `<div class="box"><button class="x" data-close="1">×</button><h2>Settings</h2>
      <h3>Controls</h3><ul class="keys">
        <li><b>Drag</b> select · <b>double-click</b> all of a kind on screen · <b>Ctrl/Cmd+click</b> add to selection</li>
        <li><b>Right-click</b> or <b>Shift+click</b> move / attack / chop / mine / board / escort the commander</li>
        <li><b>E</b> all soldiers · <b>V</b> all settlers · <b>I</b> idle settlers · <b>Ctrl+A</b> everything</li>
        <li><b>C</b> attack (click an enemy, or the ground to attack-move) · <b>X</b> stop · <b>F</b> torch</li>
        <li><b>Q</b> commander ability · <b>U</b> unload boat / leave pyramid · <b>1-2</b> formations</li>
        <li><b>WASD</b> pan · <b>wheel</b> zoom · <b>H</b> home · <b>Tab</b> switch view (offline)</li></ul>
      <h3>Terminal</h3><pre class="term">${log.map(esc).join("\n")}</pre>
      <form class="termform"><span>&gt;</span><input id="termin" autocomplete="off" spellcheck="false" placeholder="type a command or cheat code"></form></div>`;
    const pre = panel.querySelector<HTMLElement>(".term")!;
    pre.scrollTop = pre.scrollHeight;
    panel.querySelector<HTMLInputElement>("#termin")!.focus();
  };
  const open = (): void => { panel.style.display = "flex"; render(); };
  const close = (): void => { panel.style.display = "none"; };
  btn.addEventListener("click", () => (panel.style.display === "flex" ? close() : open()));
  panel.addEventListener("click", (e) => { const t = e.target as HTMLElement; if (t.dataset["close"] || t === panel) close(); });
  panel.addEventListener("submit", (e) => {
    e.preventDefault();
    const inp = panel.querySelector<HTMLInputElement>("#termin")!;
    const line = inp.value;
    log.push(`> ${line}`);
    for (const out of runTerminal(line)) { if (out === "\u0000clear") log.length = 0; else log.push(out); }
    render();
  });
  // keep typing in the terminal from steering the game
  panel.addEventListener("keydown", (e) => { e.stopPropagation(); if (e.key === "Escape") close(); });
  panel.addEventListener("keyup", (e) => e.stopPropagation());
}
const esc = (s: string): string => s.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c]!);
