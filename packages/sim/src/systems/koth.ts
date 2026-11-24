import { KOTH } from "../data/world";
import type { CapturePoint, World } from "../types";
import { addEvent, DT } from "./common";

/** The hill of King of the Hill: the centre prize (Diwan) or the Great Pyramid. Maps without one have no hill. */
export const hillOf = (w: World): CapturePoint | undefined => w.points.find((p) => p.kind === "diwan" || p.kind === "pyramid");

/** Whoever holds the hill banks time; the first team to bank KOTH.holdSec wins. Banked time is kept when the hill changes hands. */
export function stepKoth(w: World): void {
  if (!w.koth || w.winnerTeam !== null) return;
  const hill = hillOf(w);
  if (!hill || hill.team < 0) return;
  w.hold[hill.team] = (w.hold[hill.team] ?? 0) + DT;
  if (w.hold[hill.team]! >= KOTH.holdSec) {
    w.winnerTeam = hill.team;
    addEvent(w, "win", 0, 0);
  }
}
