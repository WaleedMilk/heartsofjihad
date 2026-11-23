import { MAPS, T, getMapDef } from "@hoj/sim";
import { TEAM_COLORS } from "../config";
import { ICON } from "./icons";

const COLOR: Record<number, string> = {
  [T.STEPPE]: "#9fae62", [T.DUNES]: "#d8bf84", [T.FOREST]: "#4a6b34", [T.WATER]: "#3f78a8", [T.FORD]: "#7fb4c4", [T.ROCK]: "#8d8577",
  [T.MOUNTAIN]: "#6d655c", [T.HILL]: "#b9b86e", [T.STUMP]: "#9fae62", [T.SMOLDER]: "#4a6b34", [T.BURNING]: "#e8541a", [T.ASH]: "#3a3432",
  [T.BRIDGE]: "#9a7040", [T.BURNING_BRIDGE]: "#e8541a", [T.FLOODED]: "#3f78a8",
};
const SEED = 11;

export interface Thumb { src: HTMLCanvasElement; starts: Array<{ x: number; y: number }>; w: number; h: number; badges: string[] }
const cache = new Map<string, Thumb>();
const pending = new Set<string>();

const keyFor = (id: string, players: number): string => (id === "steppe" ? `${id}:${players}` : id);

function build(id: string, players: number): Thumb {
  const def = getMapDef(id);
  const m = def.build(SEED, id === "steppe" ? players : def.maxPlayers);
  const src = document.createElement("canvas");
  src.width = m.w; src.height = m.h;
  const c = src.getContext("2d")!;
  const img = c.createImageData(m.w, m.h);
  const count = new Map<number, number>();
  for (let i = 0; i < m.w * m.h; i++) {
    const t = m.tiles[i]!;
    count.set(t, (count.get(t) ?? 0) + 1);
    const n = parseInt((COLOR[t] ?? "#000000").slice(1), 16);
    // a touch of light from the north-west so plateaus and rock read as raised
    const up = i >= m.w ? m.tiles[i - m.w]! : t;
    const lift = (t === T.ROCK || t === T.MOUNTAIN || t === T.HILL) && up !== t ? 1.18 : 1;
    img.data[i * 4] = Math.min(255, ((n >> 16) & 255) * lift); img.data[i * 4 + 1] = Math.min(255, ((n >> 8) & 255) * lift); img.data[i * 4 + 2] = Math.min(255, (n & 255) * lift); img.data[i * 4 + 3] = 255;
  }
  c.putImageData(img, 0, 0);
  const total = m.w * m.h;
  const frac = (...ts: number[]): number => ts.reduce((a, t) => a + (count.get(t) ?? 0), 0) / total;
  const badges: string[] = [];
  if (frac(T.WATER, T.FORD) > 0.03) badges.push(`${ICON.drop}Water`);
  if (frac(T.ROCK, T.HILL, T.MOUNTAIN) > 0.02) badges.push(`${ICON.plateau}Plateaus`);
  if (frac(T.FOREST) > 0.08) badges.push(`${ICON.tree}Forest`);
  if (frac(T.BRIDGE) > 0) badges.push(`${ICON.bridge}Bridges`);
  if (m.points.some((p) => p.kind === "pyramid")) badges.push(`${ICON.pyramid}Pyramid`);
  if (def.naval) badges.push(`${ICON.boat}Naval`);
  return { src, starts: m.starts, w: m.w, h: m.h, badges };
}

/** Cached thumbnail data, or null while it is still being built. */
export function thumbFor(id: string, players: number): Thumb | null {
  return cache.get(keyFor(id, players)) ?? null;
}

function ensure(id: string, players: number, done: () => void): void {
  const k = keyFor(id, players);
  if (cache.has(k)) return;
  if (pending.has(k)) return;
  pending.add(k);
  setTimeout(() => {
    try { cache.set(k, build(id, players)); } catch { /* a map that fails to build just keeps its placeholder */ }
    pending.delete(k);
    done();
  }, 0);
}

/** Paint every `canvas[data-thumb]` under root; builds missing thumbnails one per tick, selected map first. */
export function paintThumbs(root: HTMLElement, players: number, firstId?: string): void {
  const canvases = [...root.querySelectorAll<HTMLCanvasElement>("canvas[data-thumb]")];
  canvases.sort((a, b) => (b.dataset["thumb"] === firstId ? 1 : 0) - (a.dataset["thumb"] === firstId ? 1 : 0));
  for (const cv of canvases) {
    const id = cv.dataset["thumb"]!;
    const th = thumbFor(id, players);
    if (!th) { ensure(id, players, () => { if (root.isConnected) paintThumbs(root, players, firstId); }); continue; }
    cv.width = th.w; cv.height = th.h;
    const c = cv.getContext("2d")!;
    c.drawImage(th.src, 0, 0);
    const n = Math.min(players, th.starts.length);
    const r = Math.max(2.5, Math.max(th.w, th.h) / 34);
    for (let i = 0; i < n; i++) {
      const s = th.starts[i]!;
      c.beginPath(); c.arc(s.x, s.y, r, 0, Math.PI * 2);
      c.fillStyle = "#" + TEAM_COLORS[i % 6]!.toString(16).padStart(6, "0");
      c.fill();
      c.lineWidth = r * 0.45; c.strokeStyle = "#f6efd8"; c.stroke();
    }
    cv.classList.add("ready");
    for (const b of root.querySelectorAll<HTMLElement>(`[data-badges="${id}"]`)) b.innerHTML = th.badges.map((x) => `<span class="mn-badge">${x}</span>`).join("");
  }
}

export const MAP_LIST = MAPS;
