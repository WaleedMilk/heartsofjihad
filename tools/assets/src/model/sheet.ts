import { renderGroup } from "./render";
import { ANIM_FPS, ANIM_FRAMES, ANIMS, DIRS, type AnimName, type BuildingModel, type UnitModel } from "./types";

export interface SheetMeta {
  id: string;
  kind: "unit" | "building";
  frame: number | [number, number];
  cols: number;
  rows: number;
  anims?: Record<string, { n: number; fps: number }>;
  dirs?: number;
  /** y of the feet within a frame, 0..1 */
  feet: number;
}

const wrap = (w: number, h: number, body: string): string => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${body}</svg>`;

/** Sheet layout: row = animIndex * 8 + direction, column = frame. Direction d faces heading d * 45 degrees (0 = east, 2 = south...). */
export function unitSheets(m: UnitModel): { base: string; team: string; meta: SheetMeta; w: number; h: number } {
  const cols = Math.max(...ANIMS.map((a) => ANIM_FRAMES[a]));
  const rows = ANIMS.length * DIRS;
  const W = cols * m.frame, H = rows * m.frame;
  const feet = m.feet ?? 0.8;
  const build = (layer: "base" | "team"): string => {
    let body = "";
    let n = 0;
    ANIMS.forEach((anim: AnimName, ai) => {
      for (let d = 0; d < DIRS; d++) {
        for (let f = 0; f < ANIM_FRAMES[anim]; f++) {
          const pose = m.poses[anim](f / ANIM_FRAMES[anim]);
          const ox = f * m.frame, oy = (ai * DIRS + d) * m.frame;
          const id = `c${n++}`;
          body += `<clipPath id="${id}"><rect x="${ox}" y="${oy}" width="${m.frame}" height="${m.frame}"/></clipPath><g clip-path="url(#${id})">${renderGroup(m.root, m.mats, pose, { scale: m.scale, heading: d * 45, cx: ox + m.frame / 2, cy: oy + m.frame * feet, layer, shadow: m.shadow ?? { rx: 0.5, ry: 0.3 } })}</g>`;
        }
      }
    });
    return wrap(W, H, body);
  };
  return {
    base: build("base"), team: build("team"), w: W, h: H,
    meta: { id: m.id, kind: "unit", frame: m.frame, cols, rows, dirs: DIRS, feet, anims: Object.fromEntries(ANIMS.map((a) => [a, { n: ANIM_FRAMES[a], fps: ANIM_FPS[a] }])) },
  };
}

export function buildingSheets(m: BuildingModel): { base: string; team: string; meta: SheetMeta; w: number; h: number } {
  const [W, H] = m.frame;
  const feet = m.feet ?? 0.82;
  const one = (layer: "base" | "team"): string => wrap(W, H, renderGroup(m.root, m.mats, {}, { scale: m.scale, heading: m.heading ?? 90, cx: W / 2, cy: H * feet, layer, shadow: m.shadow ?? { rx: 1.4, ry: 0.8 } }));
  return { base: one("base"), team: one("team"), w: W, h: H, meta: { id: m.id, kind: "building", frame: m.frame, cols: 1, rows: 1, feet } };
}

/** One compact picture for reviewing a model: key frames x all directions (units) or the single view (buildings). Team material shown in red. */
export function previewSvg(m: UnitModel | BuildingModel): { svg: string; w: number; h: number } {
  const mats = Object.fromEntries(Object.entries(m.mats).map(([k, v]) => [k, v.team ? { color: "#d04030" } : v]));
  if (m.kind === "building") {
    const [W, H] = m.frame;
    const body = renderGroup(m.root, mats, {}, { scale: m.scale, heading: m.heading ?? 90, cx: W / 2, cy: H * (m.feet ?? 0.82), layer: "all", shadow: m.shadow ?? { rx: 1.4, ry: 0.8 } });
    return { w: W * 2, h: H * 2, svg: wrap(W * 2, H * 2, `<rect width="100%" height="100%" fill="#8fa35a"/><g transform="scale(2)">${body}</g>`) };
  }
  const shots: Array<[AnimName, number]> = [["idle", 0], ["walk", 1], ["walk", 5], ["attack", 1], ["attack", 3], ["die", 3], ["die", 5]];
  const W = DIRS * m.frame, H = shots.length * m.frame;
  let body = `<rect width="100%" height="100%" fill="#8fa35a"/>`;
  shots.forEach(([anim, f], row) => {
    for (let d = 0; d < DIRS; d++) {
      const pose = m.poses[anim](f / ANIM_FRAMES[anim]);
      const id = `p${row}_${d}`;
      body += `<clipPath id="${id}"><rect x="${d * m.frame}" y="${row * m.frame}" width="${m.frame}" height="${m.frame}"/></clipPath><g clip-path="url(#${id})">${renderGroup(m.root, mats, pose, { scale: m.scale, heading: d * 45, cx: d * m.frame + m.frame / 2, cy: row * m.frame + m.frame * (m.feet ?? 0.8), layer: "all", shadow: m.shadow ?? { rx: 0.5, ry: 0.3 } })}</g>`;
    }
  });
  return { w: W, h: H, svg: wrap(W, H, body) };
}
