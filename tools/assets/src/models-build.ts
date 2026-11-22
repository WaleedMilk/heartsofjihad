import { copyFileSync, mkdirSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { Resvg } from "@resvg/resvg-js";
import { buildingSheets, unitSheets, type SheetMeta } from "./model/sheet";
import type { AnyModel } from "./model/types";

const here = dirname(fileURLToPath(import.meta.url));
export const MODEL_DIR = join(here, "models");
export const OUT = join(here, "..", "out");
export const CLIENT_ASSETS = join(here, "..", "..", "..", "apps", "client", "public", "assets");

const isModel = (v: unknown): v is AnyModel => typeof v === "object" && v !== null && ((v as AnyModel).kind === "unit" || (v as AnyModel).kind === "building") && typeof (v as AnyModel).id === "string";

export async function loadModels(file: string): Promise<AnyModel[]> {
  const mod = (await import(pathToFileURL(file).href)) as Record<string, unknown>;
  return Object.values(mod).filter(isModel);
}
export async function discoverModels(): Promise<AnyModel[]> {
  const out: AnyModel[] = [];
  for (const f of readdirSync(MODEL_DIR).filter((x) => x.endsWith(".ts")).sort()) out.push(...(await loadModels(join(MODEL_DIR, f))));
  return out;
}

const png = (svg: string, w: number): Buffer => new Resvg(svg, { fitTo: { mode: "width", value: w }, background: "rgba(0,0,0,0)" }).render().asPng();

/** Render a model into base + team sheets and a manifest; returns the manifest. */
export function renderModel(m: AnyModel, outDirs: string[]): SheetMeta {
  const s = m.kind === "unit" ? unitSheets(m) : buildingSheets(m);
  for (const dir of outDirs) {
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, `${m.id}.png`), png(s.base, s.w));
    writeFileSync(join(dir, `${m.id}_team.png`), png(s.team, s.w));
    writeFileSync(join(dir, `${m.id}.json`), JSON.stringify(s.meta));
  }
  return s.meta;
}

export function writeIndex(ids: string[], dirs: string[]): void {
  for (const d of dirs) writeFileSync(join(d, "models.json"), JSON.stringify(ids));
}
export const copyTo = (from: string, to: string): void => copyFileSync(from, to);
