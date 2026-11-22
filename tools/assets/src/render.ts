import { Resvg } from "@resvg/resvg-js";

export interface Rendered { width: number; height: number; png: Buffer; rgba: Uint8Array }

/** Rasterise SVG at `scale`x. */
export function render(svg: string, scale = 2): Rendered {
  const r = new Resvg(svg, { fitTo: { mode: "zoom", value: scale }, background: "rgba(0,0,0,0)" });
  const img = r.render();
  return { width: img.width, height: img.height, png: img.asPng(), rgba: new Uint8Array(img.pixels) };
}

/** Silhouette check: fraction of pixels that are opaque. Types must be recognisable, not blobs or empty. */
export function coverage(rgba: Uint8Array): number {
  let n = 0;
  for (let i = 3; i < rgba.length; i += 4) if ((rgba[i] ?? 0) > 20) n++;
  return n / (rgba.length / 4);
}
