export type FormationKind = "line" | "square";
export const FORMATIONS: readonly FormationKind[] = ["line", "square"];

export const FORMATION_SPACING: Record<FormationKind, number> = { line: 1.1, square: 0.9 };

export interface Slot { x: number; y: number; u: number; v: number }

/**
 * Slot positions for `n` units around destination (cx,cy), facing unit vector (fx,fy).
 * u = distance forward of the centre, v = sideways (left positive in screen terms along the perpendicular).
 */
export function formationSlots(kind: FormationKind, n: number, cx: number, cy: number, fx: number, fy: number): Slot[] {
  const sp = FORMATION_SPACING[kind];
  const local: Array<[number, number]> = [];
  switch (kind) {
    case "line": {
      const ranks = Math.max(1, Math.ceil(n / 12));
      const cols = Math.ceil(n / ranks);
      for (let i = 0; i < n; i++) {
        const r = Math.floor(i / cols);
        const c = i % cols;
        const inRow = Math.min(cols, n - r * cols);
        local.push([-r * sp, (c - (inRow - 1) / 2) * sp]);
      }
      break;
    }
    case "square": {
      const cols = Math.ceil(Math.sqrt(n));
      for (let i = 0; i < n; i++) {
        const r = Math.floor(i / cols);
        const c = i % cols;
        const inRow = Math.min(cols, n - r * cols);
        local.push([-r * sp, (c - (inRow - 1) / 2) * sp]);
      }
      break;
    }
  }
  // centre the block on the destination along u
  const meanU = local.reduce((s, p) => s + p[0], 0) / Math.max(1, n);
  const px = -fy;
  const py = fx;
  return local.map(([u0, v]) => {
    const u = u0 - meanU;
    return { x: cx + fx * u + px * v, y: cy + fy * u + py * v, u, v };
  });
}

/**
 * Pair units with slots. Front slots are filled first, each by the nearest free unit, so the leading
 * units take the front ranks and nobody has to push through an already-settled rank.
 */
export function assignSlots<T extends { x: number; y: number }>(
  units: T[], slots: Slot[], _fx: number, _fy: number,
): Array<{ unit: T; slot: Slot }> {
  const free = [...units];
  const out: Array<{ unit: T; slot: Slot }> = [];
  for (const slot of [...slots].sort((a, b) => b.u - a.u || a.v - b.v)) {
    let bi = 0;
    let bd = Infinity;
    free.forEach((u, i) => {
      const d = (u.x - slot.x) ** 2 + (u.y - slot.y) ** 2;
      if (d < bd) { bd = d; bi = i; }
    });
    out.push({ unit: free.splice(bi, 1)[0]!, slot });
  }
  return out;
}
