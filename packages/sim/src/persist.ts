import { Rng } from "./rng";
import type { World } from "./types";

/** A World in a form a storage layer can structured-clone: no class instances, no maps built from other fields. */
export type WorldSave = Omit<World, "rng" | "unitById" | "buildingById"> & { rngState: number };

export function exportWorld(w: World): WorldSave {
  const { rng, unitById: _u, buildingById: _b, ...rest } = w;
  return { ...rest, rngState: rng.state };
}

export function importWorld(s: WorldSave): World {
  const { rngState, ...rest } = s;
  const rng = new Rng(0);
  rng.state = rngState;
  // the border grid is derived: force a rebuild on first step
  return { ...rest, terrKey: "?", rng, unitById: new Map(rest.units.map((u) => [u.id, u])), buildingById: new Map(rest.buildings.map((b) => [b.id, b])) };
}
