import { FLAG } from "@hoj/sim";
import type { Game } from "./game";

/** A step with nothing to do: done once it has been on screen this many seconds of game time. */
let readSince = -1;
const readFor = (g: Game, sec: number): boolean => {
  if (readSince < 0) readSince = g.tick;
  if (g.tick - readSince < sec * 10) return false;
  readSince = -1;
  return true;
};
interface Step { title: string; text: string; done: (g: Game) => boolean }

const mineUnits = (g: Game) => [...g.units.values()].filter((u) => g.isMine(u.owner));
const military = (g: Game): number => mineUnits(g).filter((u) => u.kind !== "settler" && u.kind !== "boat").length;

/** The guided first match: each step waits for you to actually do the thing before moving on. */
const STEPS: Step[] = [
  { title: "Select your settlers", text: "Drag a box around your four settlers beside the Citadel, or press <b>V</b> to select every settler.", done: (g) => g.selectedUnits().some((u) => u.kind === "settler") },
  { title: "Gather wood", text: "With settlers selected, <b>right-click</b> (or <b>Shift+click</b>) a tree. They chop and carry wood back to the Citadel. Wood pays for buildings.", done: (g) => mineUnits(g).some((u) => (u.flags & FLAG.carryWood) !== 0) },
  { title: "Dig gold", text: "Settlers also dig the glittering gold vein in your base (4 per vein). Right-click it. Gold pays for units. Your home vein is small: soon you will need to expand to the bigger veins outside.", done: (g) => mineUnits(g).some((u) => (u.flags & FLAG.carryGold) !== 0) },
  { title: "Build a Barracks", text: "Select settlers, open <b>Build</b> in the panel below, choose <b>Barracks</b> and click open ground to place it. More settlers on one building build it faster.", done: (g) => [...g.buildings.values()].some((b) => g.isMine(b.owner) && b.kind === "barracks") },
  { title: "Claim ground with a flag", text: "You can only gather and build <b>inside your border</b> (the coloured outline). Select settlers, pick <b>Border Flag</b> in the Extra tiles and place one near the edge of your border to push it outward. Bridges are the one building allowed outside.", done: (g) => [...g.buildings.values()].some((b) => g.isMine(b.owner) && b.kind === "flag") },
  { title: "Expand", text: "When your home gold runs low, build a <b>Citadel</b> (Production tiles) beside a vein outside your walls. Each Citadel claims ground, takes deposits and trains settlers, and you lose only when every Citadel has fallen. Rich veins out toward the middle hold the most gold.", done: (g) => readFor(g, 10) },
  { title: "Train soldiers", text: "When the Barracks is finished, click it and train <b>Brutes</b> or <b>Archers</b>. You start with 2 soldiers; get to 5.", done: (g) => military(g) >= 5 },
  { title: "Raise your army", text: "Press <b>E</b> to select all your soldiers. Press <b>Z</b> to cycle formation, and <b>Ctrl+1</b> to save them as a group.", done: (g) => g.selectedUnits().length >= 3 && g.selectedUnits().every((u) => u.kind !== "settler") },
  { title: "Attack", text: "Press <b>C</b>, then click toward the enemy base: your army attack-moves, fighting whatever it meets. Enemy bases are hidden until you find them, so scout first. Destroy every enemy Citadel to win!", done: () => false },
];

export function initTutorial(game: Game): { frame: () => void } {
  const el = document.createElement("div");
  el.id = "tut";
  document.body.appendChild(el);
  let step = 0;
  let hidden = false;
  el.addEventListener("click", (e) => { if ((e.target as HTMLElement).dataset["skip"]) { hidden = true; el.style.display = "none"; } });
  let sig = "";
  return {
    frame: () => {
      if (hidden) return;
      while (step < STEPS.length - 1 && STEPS[step]!.done(game)) step++;
      const s = STEPS[step]!;
      const html = `<div class="tuthead"><b>Tutorial</b> <span>${step + 1}/${STEPS.length}</span><button data-skip="1" class="mini">Skip</button></div><h4>${s.title}</h4><p>${s.text}</p><div class="tutbar"><i style="width:${(step / (STEPS.length - 1)) * 100}%"></i></div>`;
      if (html !== sig) { sig = html; el.innerHTML = html; }
    },
  };
}
