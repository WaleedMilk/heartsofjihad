import { readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import type { AssetSpec } from "./spec";

const here = dirname(fileURLToPath(import.meta.url));
export const ASSET_DIR = join(here, "assets");
export const OUT_DIR = join(here, "..", "out");

const isSpec = (v: unknown): v is AssetSpec =>
  typeof v === "object" && v !== null && typeof (v as AssetSpec).id === "string" && typeof (v as AssetSpec).svg === "function";

/** Load AssetSpecs exported from a module file (any export that looks like one). */
export async function loadSpecs(file: string): Promise<AssetSpec[]> {
  const mod = (await import(pathToFileURL(file).href)) as Record<string, unknown>;
  return Object.values(mod).filter(isSpec);
}

/** Auto-discover every asset module in src/assets, so agents never need to register anything. */
export async function discover(): Promise<AssetSpec[]> {
  const files = readdirSync(ASSET_DIR).filter((f) => f.endsWith(".ts")).sort();
  const all: AssetSpec[] = [];
  for (const f of files) all.push(...(await loadSpecs(join(ASSET_DIR, f))));
  return all;
}

const TEAM_RE = /<g data-team="1">[\s\S]*?<\/g>/g;

/** Split an SVG into the base art (team region removed) and a team mask layer (only the team region). */
export function splitTeam(svg: string): { base: string; mask: string | null } {
  const groups = svg.match(TEAM_RE);
  if (!groups) return { base: svg, mask: null };
  const header = svg.slice(0, svg.indexOf(">") + 1);
  return { base: svg.replace(TEAM_RE, ""), mask: `${header}${groups.join("")}</svg>` };
}
