import { POINTS, type PointKind } from "@hoj/sim";
import type { Graphics } from "pixi.js";
import { TILE } from "./config";

const SAND = 0xcdb98f, SAND_D = 0xa89268, STONE = 0x9b9283, STONE_D = 0x6f685c, TEAL = 0x3f8c86, GOLD = 0xf2c230;

/** Static ruin art, drawn once around (0,0) at the point's ground centre; `flag` is the holder's colour. */
export function drawPointArt(g: Graphics, kind: PointKind, flag: number | null, looted: boolean, bare = false): void {
  g.clear();
  switch (bare ? "none" : kind) {
    case "none": break;
    case "mosque": {
      // a ruined mosque: broken walls, a cracked dome and a snapped minaret
      g.rect(-22, -16, 44, 18).fill(SAND).stroke({ width: 1.5, color: SAND_D });
      g.rect(-22, -16, 7, 18).fill(SAND_D).rect(15, -16, 7, 18).fill(SAND_D);
      g.poly([-14, -16, -14, -22, -8, -26, -4, -16]).fill(SAND).poly([8, -16, 8, -20, 14, -22, 14, -16]).fill(SAND);
      g.arc(0, -16, 12, Math.PI, Math.PI * 1.78).lineTo(8, -16).lineTo(-12, -16).fill(TEAL).stroke({ width: 1.5, color: 0x24605b });
      g.rect(-2, -34, 4, 4).fill(GOLD);
      g.rect(24, -42, 6, 44).fill(SAND).stroke({ width: 1.5, color: SAND_D }).poly([24, -42, 27, -50, 30, -43, 28, -46]).fill(SAND);
      g.moveTo(-8, 0).lineTo(-4, -9).lineTo(-6, -16).stroke({ width: 1, color: STONE_D });
      g.rect(-5, -10, 10, 10).fill(0x2c2a26);
      break;
    }
    case "ruinTower": {
      g.poly([-9, 0, -8, -34, -3, -34, -3, -30, 0, -30, 0, -34, 9, -34, 10, 0]).fill(STONE).stroke({ width: 1.5, color: STONE_D });
      for (let y = -6; y > -34; y -= 8) g.moveTo(-9, y).lineTo(10, y).stroke({ width: 1, color: STONE_D, alpha: 0.6 });
      g.rect(-2, -22, 4, 8).fill(0x2c2a26);
      g.poly([10, 0, 18, 0, 14, -6]).fill(STONE_D);
      break;
    }
    case "oasis": {
      g.ellipse(0, -2, 26, 12).fill(0x3c8fb5).stroke({ width: 2, color: 0x2d6a85 });
      g.ellipse(-6, -4, 10, 4).fill({ color: 0xaee3ff, alpha: 0.5 });
      for (const [px, py, h] of [[-28, -4, 40], [26, -2, 34], [-20, 8, 30]] as const) {
        g.moveTo(px, py).quadraticCurveTo(px + 3, py - h / 2, px + 1, py - h).stroke({ width: 3, color: 0x6b4a26 });
        for (let k = 0; k < 5; k++) { const a = -Math.PI / 2 + (k - 2) * 0.7; g.moveTo(px + 1, py - h).quadraticCurveTo(px + 1 + Math.cos(a) * 12, py - h + Math.sin(a) * 6 - 4, px + 1 + Math.cos(a) * 20, py - h + 6 + Math.abs(Math.sin(a)) * 6).stroke({ width: 3, color: 0x3f8a3a }); }
      }
      break;
    }
    case "pyramid": {
      // the Great Pyramid: stepped limestone faces, a capstone and a shadowed doorway
      g.poly([-64, 6, 0, -96, 64, 6, 0, 22]).fill(0xd9c08a).stroke({ width: 2, color: SAND_D });
      g.poly([0, -96, 64, 6, 0, 22]).fill(0xb99a60);
      for (let k = 1; k < 7; k++) { const t = k / 7; g.moveTo(-64 * (1 - t), 6 - 102 * t).lineTo(64 * (1 - t), 6 - 102 * t).stroke({ width: 1, color: SAND_D, alpha: 0.5 }); }
      g.poly([0, -96, -5, -88, 5, -88]).fill(GOLD);
      g.rect(-7, -8, 14, 14).fill(0x2c2a26);
      break;
    }
    case "diwan": {
      // the Sultan's Diwan: a stepped dais under an open domed pavilion, ringed by arches (no figures)
      g.ellipse(0, 2, 46, 18).fill(SAND_D).stroke({ width: 2, color: STONE_D });
      g.ellipse(0, -2, 38, 14).fill(SAND);
      for (const x of [-26, -9, 9, 26]) g.rect(x - 3, -34, 6, 34).fill(STONE).stroke({ width: 1.5, color: STONE_D });
      g.rect(-30, -38, 60, 6).fill(SAND_D).stroke({ width: 1.5, color: STONE_D });
      g.arc(0, -38, 26, Math.PI, 2 * Math.PI).lineTo(26, -38).lineTo(-26, -38).fill(TEAL).stroke({ width: 1.5, color: 0x24605b });
      g.rect(-2, -68, 4, 8).fill(GOLD);
      g.circle(0, -70, 3).fill(GOLD);
      break;
    }
    case "ruins": {
      const c = looted ? STONE_D : STONE;
      for (const [x, h] of [[-18, 24], [-4, 32], [12, 16]] as const) g.rect(x, -h, 9, h).fill(c).stroke({ width: 1.5, color: STONE_D }).rect(x - 2, -h - 3, 13, 4).fill(SAND);
      g.poly([20, 0, 34, 0, 32, -6, 22, -8]).fill(SAND_D).poly([-30, 0, -22, 0, -24, -5]).fill(SAND_D);
      g.moveTo(-18, 2).lineTo(34, 2).stroke({ width: 1, color: SAND_D });
      if (!looted) g.circle(2, -4, 3).fill(GOLD).circle(-10, -2, 2).fill(GOLD);
      break;
    }
  }
  if (flag !== null) {
    g.moveTo(-26, 2).lineTo(-26, -46).stroke({ width: 2, color: 0x5a3d1c });
    g.poly([-26, -46, -8, -41, -26, -34]).fill(flag).stroke({ width: 1, color: GOLD });
  }
}

/** Ground ring, capture progress and (for mosques) the Ababil flock. Cleared and redrawn every frame. */
export function drawPointGround(g: Graphics, x: number, y: number, kind: PointKind, holder: number | null, claim: number | null, prog: number, swarm: boolean, now: number, seed: number, garrison = 0): void {
  const R = (kind === "pyramid" ? POINTS.pyramid.captureRadius : POINTS.captureRadius) * TILE;
  g.ellipse(x, y, R, R * 0.5).stroke({ width: 2, color: holder ?? 0xffffff, alpha: holder === null ? 0.25 : 0.7 });
  if (kind === "diwan") g.ellipse(x, y, POINTS.diwan.healRadius * TILE, POINTS.diwan.healRadius * TILE * 0.5).fill({ color: 0xf2e2a0, alpha: holder === null ? 0.03 : 0.07 });
  if (kind === "mosque") g.ellipse(x, y, POINTS.mosque.healRadius * TILE, POINTS.mosque.healRadius * TILE * 0.5).fill({ color: 0x9be8c9, alpha: holder === null ? 0.03 : 0.07 });
  if (claim !== null && prog > 0) {
    const a0 = -Math.PI / 2, a1 = a0 + Math.PI * 2 * Math.min(1, prog);
    for (let a = a0; a < a1; a += 0.12) g.moveTo(x + Math.cos(a) * R, y + Math.sin(a) * R * 0.5).lineTo(x + Math.cos(a + 0.14) * R, y + Math.sin(a + 0.14) * R * 0.5);
    g.stroke({ width: 4, color: claim, alpha: 0.95 });
  }
  if (kind === "pyramid" && garrison > 0) {
    for (let k = 0; k < POINTS.pyramid.capacity; k++) g.rect(x - 30 + k * 6, y - 112, 5, 7).fill(k < garrison ? 0xf2e3b0 : 0x3a3326).stroke({ width: 1, color: 0x1b1712 });
  }
  if (swarm) {
    // the Ababil: small dark birds wheeling over the offenders
    for (let i = 0; i < 16; i++) {
      const t = now / 700 + i * 0.7 + seed;
      const r = (3 + (i % 5)) * TILE * 0.8;
      const bx = x + Math.cos(t * (1 + (i % 3) * 0.2)) * r, by = y - 30 + Math.sin(t * 1.3) * r * 0.5 - (i % 4) * 8;
      const flap = Math.sin(now / 80 + i) * 3;
      g.moveTo(bx - 6, by - flap).lineTo(bx, by + 1).lineTo(bx + 6, by - flap).stroke({ width: 2, color: 0x2a2630, alpha: 0.9 });
    }
  }
}
