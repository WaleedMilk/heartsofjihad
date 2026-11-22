import { PAL, OUTLINE_W } from "./palette";

/** Tiny SVG builder so every asset shares outline weight and palette. Canvas is 32x32 by default. */
export interface Part { svg: string; team?: boolean }

const o = `stroke="${PAL.outline}" stroke-width="${OUTLINE_W}" stroke-linejoin="round"`;
const f = (c: string) => `fill="${c}"`;

export const circle = (cx: number, cy: number, r: number, fill: string): string =>
  `<circle cx="${cx}" cy="${cy}" r="${r}" ${f(fill)} ${o}/>`;
export const rect = (x: number, y: number, w: number, h: number, fill: string, rx = 0): string =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" ${f(fill)} ${o}/>`;
export const poly = (pts: Array<[number, number]>, fill: string): string =>
  `<polygon points="${pts.map((p) => p.join(",")).join(" ")}" ${f(fill)} ${o}/>`;
export const ellipse = (cx: number, cy: number, rx: number, ry: number, fill: string): string =>
  `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" ${f(fill)} ${o}/>`;
export const line = (x1: number, y1: number, x2: number, y2: number, stroke: string, w = 2): string =>
  `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${stroke}" stroke-width="${w}" stroke-linecap="round"/>`;
/** Pointed Islamic arch, base width w, springing at y. */
export const arch = (cx: number, baseY: number, w: number, h: number, fill: string): string =>
  `<path d="M ${cx - w / 2} ${baseY} L ${cx - w / 2} ${baseY - h * 0.5} Q ${cx - w / 2} ${baseY - h * 0.9} ${cx} ${baseY - h} Q ${cx + w / 2} ${baseY - h * 0.9} ${cx + w / 2} ${baseY - h * 0.5} L ${cx + w / 2} ${baseY} Z" ${f(fill)} ${o}/>`;
export const dome = (cx: number, baseY: number, r: number, fill: string): string =>
  `<path d="M ${cx - r} ${baseY} A ${r} ${r} 0 0 1 ${cx + r} ${baseY} Z" ${f(fill)} ${o}/>`;

/** Wrap body markup into a full SVG. Shadow ellipse under the sprite for grounding. */
export function svgDoc(body: string, size = 32, shadow = true): string {
  const sh = shadow ? `<ellipse cx="${size / 2}" cy="${size - 4}" rx="${size * 0.32}" ry="${size * 0.1}" fill="#000" opacity="0.25"/>` : "";
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">${sh}${body}</svg>`;
}

/** Marks markup as the team-tinted region (white mask, multiplied at runtime). */
export const team = (inner: string): string => `<g data-team="1">${inner}</g>`;
