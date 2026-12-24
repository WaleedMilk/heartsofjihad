/**
 * Map symmetry. Every map is drawn once for player 0 and copied for the others, so all players get the same ground.
 *  - "none": one copy (test maps)
 *  - "rot180": a half-turn about the centre; any rectangle (two players, or two per side)
 *  - "rot90": quarter turns; square maps only (four corners)
 *  - "mirrorXY": mirrored left-right and top-bottom; any rectangle (four corners, left team against right team)
 * Copy order is the start-slot order. Slot 2 is always the half-turn of slot 0, so a two-player game on a four-slot map
 * takes slots 0 and 2 and the pair is exactly symmetric.
 */
export type Sym = "none" | "rot180" | "rot90" | "mirrorXY" | "radial3" | "radial5" | "radial6";

/** How many copies a symmetry makes. */
export const symCount = (sym: Sym): number =>
  sym === "none" ? 1 : sym === "rot180" ? 2 : sym === "radial3" ? 3 : sym === "radial5" ? 5 : sym === "radial6" ? 6 : 4;

/** Radial symmetries (square maps, any player count): turns about the centre. Not tile-exact; rims may differ by a tile. */
const radialN = (sym: Sym): number => (sym === "radial3" ? 3 : sym === "radial5" ? 5 : sym === "radial6" ? 6 : 0);
const turn = (w: number, h: number, x: number, y: number, a: number): [number, number] => {
  const cx = w / 2, cy = h / 2, dx = x - cx, dy = y - cy;
  return [cx + dx * Math.cos(a) - dy * Math.sin(a), cy + dx * Math.sin(a) + dy * Math.cos(a)];
};

/** Every copy of tile (x, y), in slot order. Tile-exact: copies of a tile centre land on tile centres. */
export function tileCopies(sym: Sym, w: number, h: number, x: number, y: number): Array<[number, number]> {
  const X = w - 1 - x, Y = h - 1 - y;
  const n = radialN(sym);
  if (n) {
    return Array.from({ length: n }, (_, k) => {
      const [px, py] = turn(w, h, x + 0.5, y + 0.5, (k * 2 * Math.PI) / n);
      return [Math.min(w - 1, Math.max(0, Math.floor(px))), Math.min(h - 1, Math.max(0, Math.floor(py)))] as [number, number];
    });
  }
  switch (sym) {
    case "none": return [[x, y]];
    case "rot180": return [[x, y], [X, Y]];
    case "mirrorXY": return [[x, y], [X, y], [X, Y], [x, Y]];
    case "rot90": {
      // square only: (x, y) -> (S - y, x)
      const S = w - 1;
      return [[x, y], [S - y, x], [S - x, S - y], [y, S - x]];
    }
    default: return [[x, y]];
  }
}

/** The same for a continuous point (tile units, 0..w). */
export function pointCopies(sym: Sym, w: number, h: number, x: number, y: number): Array<[number, number]> {
  const X = w - x, Y = h - y;
  const n = radialN(sym);
  if (n) return Array.from({ length: n }, (_, k) => turn(w, h, x, y, (k * 2 * Math.PI) / n));
  switch (sym) {
    case "none": return [[x, y]];
    case "rot180": return [[x, y], [X, Y]];
    case "mirrorXY": return [[x, y], [X, y], [X, Y], [x, Y]];
    case "rot90": return [[x, y], [w - y, x], [w - x, w - y], [y, w - x]];
    default: return [[x, y]];
  }
}

/** Fold a tile into player 0's part of the map (where layouts are authored), so noise sampled there is symmetric. */
export function canonTile(sym: Sym, w: number, h: number, x: number, y: number): [number, number] {
  const X = w - 1 - x, Y = h - 1 - y;
  const n = radialN(sym);
  if (n) {
    // fold the angle into player 0's sector, which is centred on straight up (player 0 starts at the top)
    const sector = (2 * Math.PI) / n;
    const dx = x + 0.5 - w / 2, dy = y + 0.5 - h / 2;
    const r = Math.hypot(dx, dy);
    let a = Math.atan2(dy, dx) + Math.PI / 2 + sector / 2;
    a = ((a % sector) + sector) % sector - sector / 2 - Math.PI / 2;
    return [w / 2 + r * Math.cos(a) - 0.5, h / 2 + r * Math.sin(a) - 0.5];
  }
  switch (sym) {
    case "none": return [x, y];
    case "rot180": return x < w / 2 ? [x, y] : [X, Y];
    case "mirrorXY": return [x < w / 2 ? x : X, y < h / 2 ? y : Y];
    case "rot90": {
      // player 0's quarter is the top-left triangle wedge (x <= y side of the anti-diagonal is folded by turning)
      let px = x, py = y;
      const S = w - 1;
      for (let k = 0; k < 4; k++) {
        if (px < w / 2 && py < h / 2) return [px, py];
        [px, py] = [py, S - px];
      }
      return [x, y];
    }
    default: return [x, y];
  }
}

/** Does every tile equal all of its copies? Returns how many tiles break the symmetry. */
export function symmetryBreaks(sym: Sym, w: number, h: number, tiles: Uint8Array): number {
  if (radialN(sym)) return 0; // turns of a grid are not tile-exact: not checked
  let bad = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const t = tiles[y * w + x];
    for (const [cx, cy] of tileCopies(sym, w, h, x, y)) if (tiles[cy * w + cx] !== t) { bad++; break; }
  }
  return bad;
}
