// Parametric rigs for the four unit types. Coordinates are 1x px; frame 64x64 (humanoids), feet at (32,58).
import { Fig, ell, tube, ik, kf, mix, SEPIA, clamp, lerp } from './lib.mjs';

const TAU = Math.PI * 2;
export const TEAMS = {
  red: { m: '#c25641', l: '#e19a80', d: '#86342b' },
  blue: { m: '#4b7aa8', l: '#93b8d6', d: '#2c4f73' },
};
const C = {
  skin: '#e0b08a', skinD: '#c99370', cream: '#eee2c4', ochre: '#d8b574', trouOchre: '#b39668',
  brown: '#8d6440', leather: '#7a5236', iron: '#b9bdbc', ironD: '#8e9696', wood: '#a9794d',
  olive: '#86995a', oliveD: '#66793f', burlap: '#c9a876', hair: '#4c3628', steel: '#dde1e0', gold: '#cfa84c',
  horse: '#a26d45', horseD: '#5b3d2a', trou: '#cdbd96',
};
const dark = (c, t = 0.17) => mix(c, SEPIA, t);

export const FRAMES = { idle: 2, walk: 8, attack: { settler: 5, infantry: 5, archer: 6, cavalry: 5 } };
export const nFrames = (unit, anim) => (anim === 'attack' ? FRAMES.attack[unit] : FRAMES[anim]);

// ---------------------------------------------------------------- humanoid building blocks
function reach(sh, G, max = 13.4) {
  const dx = G[0] - sh[0], dy = G[1] - sh[1], d = Math.hypot(dx, dy);
  return d > max ? [sh[0] + (dx / d) * max, sh[1] + (dy / d) * max] : G;
}
function arm(f, id, sh, hand, fill, far, skin) {
  const { mid, end } = ik(sh, hand, 7.1, 7.1, 1);
  f.part(id, tube([sh, mid, end], [3.0, 2.5, 2.1]), { fill: far ? dark(fill) : fill, k: 2, w: 1 });
  f.part(id + 'h', ell(end[0], end[1], 2.1, 2.1, 0, 8), { fill: far ? dark(skin) : skin, k: 1, w: 0.8, sketch: false, shade: 0.15 });
  return end;
}
function leg(f, id, hip, foot, fill, shoe, far, dir = -1) {
  const { mid, end } = ik(hip, foot, 7.9, 7.9, dir);
  f.part(id, tube([hip, mid, end], [3.7, 3.0, 2.3]), { fill: far ? dark(fill) : fill, k: 2, w: 1 });
  f.part(id + 's', ell(end[0] + 2, end[1] + 0.3, 3.7, 1.9, 0, 8), { fill: far ? dark(shoe) : shoe, k: 1, w: 0.9, sketch: false, shade: 0.2 });
}
function legF(f, id, hip, foot, fill, shoe, side) {
  const mid = [(hip[0] + foot[0]) / 2 + side * 0.5, (hip[1] + foot[1]) / 2 - 0.4];
  f.part(id, tube([hip, mid, [foot[0], foot[1] - 1]], [3.5, 3.0, 2.4]), { fill, k: 2, w: 1 });
  f.part(id + 's', ell(foot[0], foot[1] + 0.2, 3.3, 2.0, 0, 8), { fill: shoe, k: 1, w: 0.9, sketch: false, shade: 0.2 });
}

function basePose(view, anim, i, n) {
  const w = anim === 'walk', ph = w ? (i / n) * TAU : 0;
  const hy = w ? 44 + 1.3 * Math.sin(ph) ** 2 : 44 + (anim === 'idle' ? (i % 2) * 0.8 : 0);
  if (view === 'east') {
    const lean = 1.4, Sx = 32 + lean, Sy = hy - 13, sw = w ? Math.sin(ph) : 0;
    const lift = (p) => 3.6 * Math.max(0, Math.cos(p));
    return {
      w, ph, hy, lean, sw,
      nf: w ? [32 + 7 * Math.sin(ph), 58 - lift(ph)] : [34.5, 58],
      ff: w ? [32 + 7 * Math.sin(ph + Math.PI), 58 - lift(ph + Math.PI)] : [29, 58],
      nh: [Sx + 0.5 - 5 * sw, Sy + 12.5 - (w ? 1.2 * Math.max(0, Math.cos(ph + Math.PI)) : 0)],
      fh: [Sx + 0.5 + 5 * sw, Sy + 12.5 - (w ? 1.2 * Math.max(0, Math.cos(ph)) : 0)],
    };
  }
  const bob = w ? Math.abs(Math.sin(ph)) * 1.0 : (anim === 'idle' ? (i % 2) * 0.8 : 0);
  const Sy = 44 + bob - 13;
  const fy = (p) => 58 + 1.8 * Math.sin(p) - 3 * Math.max(0, Math.cos(p));
  return {
    w, ph, hy: 44 + bob, sw: w ? Math.sin(ph) : 0,
    lf: [28.6, w ? fy(ph) : 58], rf: [35.4, w ? fy(ph + Math.PI) : 58],
    lh: [23.6, Sy + 12.5 + (w ? 2.4 * Math.sin(ph + Math.PI) : 0)],
    rh: [40.4, Sy + 12.5 + (w ? 2.4 * Math.sin(ph) : 0)],
  };
}

function humanE(f, P, K) {
  const { hy, lean } = P, hx = 32, Sx = hx + lean, Sy = hy - 13, S = [Sx, Sy];
  const sway = P.w ? 1.6 * Math.sin(P.ph) : 0;
  f.shadow(33, 58.6, 11.5, 2.9);
  K.pre?.(f, P, S, 'east');
  arm(f, 'fa', [Sx - 0.5, Sy + 2.2], P.fh, K.sleeve, true, K.skin);
  K.farItem?.(f, P, S);
  leg(f, 'fl', [hx - 1, hy + 0.5], P.ff, K.trou, K.shoe, true);
  leg(f, 'nl', [hx + 1, hy + 0.5], P.nf, K.trou, K.shoe, false);
  f.part('torso', [[Sx - 4.9, Sy + 1.5], [Sx - 1.5, Sy - 1.3], [Sx + 3.2, Sy - 0.7], [Sx + 4.9, Sy + 4], [hx + 5.9 + sway, hy + 6.9], [hx - 0.5, hy + 7.6], [hx - 6.6 - sway, hy + 7], [hx - 5.2, hy - 1]], { fill: K.tunic, k: 2, w: 1.15 });
  f.part('belt', [[hx - 5.4, hy - 3.2], [hx + 4.8, hy - 3.4], [hx + 5, hy - 1], [hx - 5.6, hy - 0.8]], { fill: K.belt, k: 2, w: 0.8, sketch: false, shade: 0.2 });
  K.mid?.(f, P, S, 'east');
  const Cc = [Sx + 1.3, Sy - 7.3];
  f.part('neck', ell(Sx + 0.6, Sy - 1.8, 2.3, 2.6, 0, 8), { fill: K.skinD, k: 1, sketch: false, w: 0.8 });
  f.part('head', ell(Cc[0], Cc[1], 4.7, 5.1, 0, 12), { fill: K.skin, k: 1, w: 1 });
  f.part('nose', [[Cc[0] + 4.2, Cc[1] - 0.8], [Cc[0] + 6.1, Cc[1] + 1.7], [Cc[0] + 4, Cc[1] + 2.3]], { fill: K.skin, k: 1, w: 0.8, sketch: false, shade: 0.1, mis: 0.2 });
  if (K.beard) f.part('beard', [[Cc[0] + 0.2, Cc[1] + 2.4], [Cc[0] + 4.5, Cc[1] + 1.6], [Cc[0] + 4.2, Cc[1] + 5.3], [Cc[0] + 1.6, Cc[1] + 7], [Cc[0] - 1.6, Cc[1] + 4.8]], { fill: C.hair, k: 1, w: 0.8, fop: 0.85, shade: 0, sketch: false });
  K.head(f, P, S, Cc, 'east');
  const nh = arm(f, 'na', [Sx + 0.5, Sy + 2.4], P.nh, K.sleeve, false, K.skin);
  K.post?.(f, P, S, nh);
}

function humanF(f, P, K, back) {
  const hy = P.hy, Sy = hy - 13, S = [32, Sy], view = back ? 'north' : 'south';
  f.shadow(32, 58.6, 11.5, 2.9);
  K.pre?.(f, P, S, view);
  legF(f, 'll', [29.2, hy + 2], P.lf, K.trou, K.shoe, -1);
  legF(f, 'rl', [34.8, hy + 2], P.rf, K.trou, K.shoe, 1);
  f.part('torso', [[25.8, Sy + 1.6], [29.5, Sy - 1.2], [34.5, Sy - 1.2], [38.2, Sy + 1.6], [39.3, hy + 7], [32, hy + 7.8], [24.7, hy + 7]], { fill: K.tunic, k: 2, w: 1.15 });
  f.part('belt', [[26, hy - 3.3], [38, hy - 3.3], [38.3, hy - 1], [25.7, hy - 1]], { fill: K.belt, k: 2, w: 0.8, sketch: false, shade: 0.2 });
  K.mid?.(f, P, S, view);
  K.armsOverride ? K.armsOverride(f, P, S, view) : null;
  const lh = arm(f, 'la', [25.8, Sy + 2.4], P.lh, K.sleeve, false, K.skin);
  const rh = arm(f, 'ra', [38.2, Sy + 2.4], P.rh, K.sleeve, false, K.skin);
  f.part('neck', ell(32, Sy - 1.8, 2.4, 2.5, 0, 8), { fill: K.skinD, k: 1, sketch: false, w: 0.8 });
  if (back) f.part('head', ell(32, Sy - 7.4, 4.8, 5.2, 0, 12), { fill: C.hair, k: 1, w: 1 });
  else {
    f.part('head', ell(32, Sy - 7.4, 4.7, 5.2, 0, 12), { fill: K.skin, k: 1, w: 1 });
    if (K.beard) f.part('beard', [[27.6, Sy - 5], [36.4, Sy - 5], [36, Sy - 0.8], [32, Sy + 0.6], [28, Sy - 0.8]], { fill: C.hair, k: 1, w: 0.8, fop: 0.85, shade: 0, sketch: false });
    f.part('nose', [[31.2, Sy - 8], [32.8, Sy - 8], [33, Sy - 5.2], [31, Sy - 5.2]], { fill: K.skinD, k: 1, w: 0.6, sketch: false, shade: 0, mis: 0.2, fop: 0.5 });
  }
  K.head(f, P, [32, Sy], [32, Sy - 7.4], view);
  K.post?.(f, P, S, view, lh, rh);
}

// ---------------------------------------------------------------- held items
function tool(f, id, G, b, sc, kind, T) {
  const d = [Math.cos(b), Math.sin(b)], n = [-d[1], d[0]];
  const at = (m, t) => [G[0] + n[0] * m * sc + d[0] * t * sc, G[1] + n[1] * m * sc + d[1] * t * sc];
  if (kind === 'pick') {
    f.part(id + 'h', tube([at(0, -7), at(0, 13.5)], [1.25, 1.05]), { fill: C.wood, k: 2, w: 0.9, shade: 0.2, sketch: false });
    f.part(id + 'i', [at(-8.2, 2.2), at(-4.2, 4.4), at(0, 5.2), at(4.2, 4.4), at(8.2, 2.2), at(4.4, 2.9), at(0, 2.4), at(-4.4, 2.9)].map((p) => p), { fill: C.iron, k: 1, w: 0.9, sketch: false, shade: 0.25, mis: 0.4 });
  } else if (kind === 'sword') {
    f.part(id + 'g', tube([at(0, -3), at(0, 2)], [1.3, 1.3]), { fill: C.leather, k: 1, w: 0.8, sketch: false, shade: 0.1 });
    f.part(id + 'b', [at(-1.3, 3), at(-1.1, 16.5), at(0, 20), at(1.1, 16.5), at(1.3, 3)], { fill: C.steel, k: 2, w: 0.9, shade: 0.28, sketch: false, mis: 0.3 });
    f.part(id + 'c', tube([at(-3.6, 2.6), at(3.6, 2.6)], [0.95, 0.95]), { fill: C.gold, k: 1, w: 0.8, sketch: false, shade: 0.1, mis: 0.2 });
  } else if (kind === 'lance') {
    f.part(id + 'h', tube([at(0, -13), at(0, 30)], [1.3, 0.95]), { fill: C.wood, k: 3, w: 0.9, shade: 0.2, sketch: false });
    f.part(id + 'i', [at(-1.9, 29.5), at(0, 38), at(1.9, 29.5)], { fill: C.steel, k: 1, w: 0.9, sketch: false, shade: 0.2, mis: 0.2 });
  }
}
function arcBow(f, id, cx, cy, span, bulge, sx = 1) {
  const pts = [];
  for (let i = 0; i <= 6; i++) {
    const t = i / 3 - 1;
    pts.push([cx + sx * bulge * (1 - t * t) - sx * 0.0, cy + t * span]);
  }
  const rs = [0.7, 0.95, 1.25, 1.35, 1.25, 0.95, 0.7];
  f.part(id, tube(pts, rs), { fill: C.wood, k: 2, w: 0.9, shade: 0.2, sketch: false });
  return [pts[0], pts[6]];
}

// ---------------------------------------------------------------- SETTLER
const SETTLER_KEYS = {
  east: [[0, { G: [7, 1], b: -1.1, sc: 1, lean: 1.4 }], [0.25, { G: [1, -10], b: -2.45, sc: 1, lean: -0.8 }], [0.5, { G: [9, 0], b: -0.5, sc: 1, lean: 3.2 }], [0.75, { G: [12, 8], b: 0.75, sc: 1, lean: 4.2 }], [1, { G: [8, 3], b: -1.0, sc: 1, lean: 1.6 }]],
  south: [[0, { G: [8, 3], b: -1.45, sc: 1, lean: 0 }], [0.25, { G: [7, -10], b: -1.75, sc: 1.05, lean: 0 }], [0.5, { G: [8, -1], b: -1.1, sc: 0.85, lean: 0 }], [0.75, { G: [9, 7], b: 1.35, sc: 0.62, lean: 0 }], [1, { G: [8, 3], b: -1.45, sc: 1, lean: 0 }]],
  north: [[0, { G: [8, 3], b: -1.45, sc: 1, lean: 0 }], [0.25, { G: [7, -10], b: -1.75, sc: 1.05, lean: 0 }], [0.5, { G: [8, -4], b: -1.3, sc: 0.9, lean: 0 }], [0.75, { G: [9, 1], b: -1.0, sc: 0.65, lean: 0 }], [1, { G: [8, 3], b: -1.45, sc: 1, lean: 0 }]],
};
function settlerKit(T, item) {
  const K = {
    tunic: '#dcba7a', sleeve: '#e0c488', trou: C.trouOchre, shoe: C.leather, belt: T.m, skin: C.skin, skinD: C.skinD, beard: false,
    pre(f, P, S, view) {
      if (view === 'south') f.part('sack', ell(23.5, S[1] + 6.5, 5, 6.5, 0.2, 10), { fill: C.burlap, k: 1, w: 1 });
      if (view === 'east') {
        const sw = P.w ? Math.sin(P.ph * 2) * 0.5 : 0;
        f.part('sack', ell(S[0] - 6.3, S[1] + 5 + sw, 5.6, 7.2, -0.25, 10), { fill: C.burlap, k: 1, w: 1.1 });
        f.part('sackk', [[S[0] - 8.8, S[1] - 1.4], [S[0] - 7, S[1] - 4.8], [S[0] - 5, S[1] - 1.4]], { fill: C.burlap, k: 1, w: 0.9, sketch: false, shade: 0.2 });
        f.line('sackl', [[S[0] - 9, S[1] + 3], [S[0] - 4, S[1] + 8]], { w: 0.6, op: 0.55 });
      }
    },
    mid(f, P, S, view) {
      if (view === 'north') {
        f.part('sack', ell(32, S[1] + 5.5, 7.3, 7.8, 0, 12), { fill: C.burlap, k: 1, w: 1.1 });
        f.part('sackk', [[29, S[1] - 1], [32, S[1] - 5], [35, S[1] - 1]], { fill: C.burlap, k: 1, w: 0.9, sketch: false, shade: 0.2 });
        f.line('sl1', [[27, S[1] + 4], [37, S[1] + 8.5]], { w: 0.6, op: 0.55 });
        f.line('sl2', [[27, S[1] + 8], [34, S[1] + 11]], { w: 0.6, op: 0.45 });
      }
      if (view === 'south') f.part('strap', tube([[26.5, S[1] + 1], [37.5, S[1] + 12]], [0.9, 0.9]), { fill: C.leather, k: 2, w: 0.7, sketch: false, shade: 0.1 });
    },
    head(f, P, S, Cc, view) {
      const [x, y] = Cc, fl = P.w ? Math.sin(P.ph) * 1.8 : 0.8 * (P.hy - 44);
      if (view === 'east') {
        f.part('tail', [[x - 4.4, y + 0.5], [x - 10 - fl, y + 4], [x - 13 - fl, y + 9.5], [x - 8 - fl * 0.6, y + 9], [x - 4, y + 5]], { fill: C.cream, k: 2, w: 0.9, shade: 0.25 });
        f.part('scarf', [[x + 3.9, y - 3], [x + 1, y - 5.9], [x - 3, y - 5.5], [x - 5.3, y - 1], [x - 5.2, y + 3.4], [x - 2.5, y + 5.2], [x - 1.2, y + 2.8], [x + 1.5, y + 0.8], [x + 3.9, y - 0.6]], { fill: C.cream, k: 2, w: 1.05 });
        f.part('band', [[x + 4, y - 3], [x + 1, y - 6], [x - 1.2, y - 5.8], [x + 0.2, y - 2.8], [x + 3.8, y - 1.4]], { fill: T.m, k: 1, w: 0.8, sketch: false, shade: 0.25 });
      } else if (view === 'south') {
        f.part('scarf', [[x - 5.3, y + 0.5], [x - 4.7, y - 4.4], [x, y - 6.3], [x + 4.7, y - 4.4], [x + 5.3, y + 0.5], [x + 5.6, y + 5.6], [x + 3.3, y + 2.6], [x - 3.3, y + 2.6], [x - 5.6, y + 5.6]], { fill: C.cream, k: 2, w: 1.05 });
        f.part('band', [[x - 4.9, y - 2], [x - 3.4, y - 4.8], [x, y - 6], [x + 3.4, y - 4.8], [x + 4.9, y - 2], [x + 4.5, y - 0.6], [x, y - 3], [x - 4.5, y - 0.6]], { fill: T.m, k: 1, w: 0.8, sketch: false, shade: 0.25 });
      } else {
        f.part('scarf', [[x - 5.4, y + 0.5], [x - 4.8, y - 4.4], [x, y - 6.3], [x + 4.8, y - 4.4], [x + 5.4, y + 0.5], [x + 4.5, y + 4.8], [x + 1.5 + fl * 0.4, y + 8.6], [x - 1.5 + fl * 0.4, y + 8.6], [x - 4.5, y + 4.8]], { fill: C.cream, k: 2, w: 1.05 });
        f.part('band', [[x - 5, y - 1.5], [x + 5, y - 1.5], [x + 5.1, y + 0.6], [x - 5.1, y + 0.6]], { fill: T.m, k: 1, w: 0.8, sketch: false, shade: 0.25 });
      }
    },
    post(f, P, S, a, lh, rh) {
      if (typeof a === 'string') { const G = item.G; tool(f, 'pk', G, item.b, item.sc, 'pick', T); }
      else tool(f, 'pk', item.G, item.b, item.sc, 'pick', T);
    },
  };
  return K;
}
function settler(view, anim, i, n, T) {
  const f = new Fig(64, 64, `a${i}`), P = basePose(view, anim, i, n);
  let item;
  if (anim === 'attack') {
    const k = kf(SETTLER_KEYS[view], i / (n - 1));
    if (view === 'east') {
      P.lean = k.lean; P.hy = 44 + (k.lean - 1.4) * 0.35; P.nf = [35.5, 58]; P.ff = [28.5, 58];
      const Sx = 32 + P.lean, Sy = P.hy - 13, G = reach([Sx + 0.5, Sy + 2.4], [Sx + k.G[0], Sy + k.G[1]]);
      item = { G, b: k.b, sc: k.sc }; P.nh = G; P.fh = [G[0] - Math.cos(k.b) * 5, G[1] - Math.sin(k.b) * 5];
    } else {
      P.hy = 44 + (i === 3 ? 1.4 : 0); const Sy = P.hy - 13;
      const G = reach([38.2, Sy + 2.4], [32 + k.G[0], Sy + k.G[1]]);
      item = { G, b: k.b, sc: k.sc }; P.rh = G; P.lh = [G[0] - 3.5, G[1] + 2.5];
    }
  } else if (view === 'east') {
    const Sx = 33.4, Sy = P.hy - 13, G = [Sx + 4.6, Sy + 9 + (P.w ? 0.8 * Math.sin(P.ph * 2) : 0)];
    item = { G, b: -1.05, sc: 1 }; P.nh = G;
  } else {
    const Sy = P.hy - 13, G = [40.6, Sy + 10 + (P.w ? 1.2 * P.sw : 0)];
    item = { G, b: -1.42, sc: 1.05 }; P.rh = G;
  }
  const K = settlerKit(T, item);
  if (view === 'east') humanE(f, P, K); else humanF(f, P, K, view === 'north');
  return f;
}

// ---------------------------------------------------------------- INFANTRY
const SWORD_KEYS = {
  east: [[0, { G: [8, 6], b: -1.25, lean: 1.4 }], [0.25, { G: [2, -9], b: -2.5, lean: -0.6 }], [0.5, { G: [11, 1], b: -0.4, lean: 3.2 }], [0.75, { G: [11, 9], b: 0.65, lean: 3.7 }], [1, { G: [8, 7], b: -1.1, lean: 1.6 }]],
  south: [[0, { G: [9, 8], b: -1.45, lean: 0 }], [0.25, { G: [8, -8], b: -1.9, lean: 0 }], [0.5, { G: [9, 0], b: -0.6, lean: 0 }], [0.75, { G: [9, 8], b: 1.0, lean: 0 }], [1, { G: [9, 8], b: -1.45, lean: 0 }]],
  north: [[0, { G: [9, 8], b: -1.45, lean: 0 }], [0.25, { G: [8, -8], b: -1.9, lean: 0 }], [0.5, { G: [9, -3], b: -1.3, lean: 0 }], [0.75, { G: [9, 3], b: -1.6, lean: 0 }], [1, { G: [9, 8], b: -1.45, lean: 0 }]],
};
function shield(f, cx, cy, rx, ry, T, back) {
  if (back) {
    f.part('shd', ell(cx, cy, rx, ry, 0, 14), { fill: '#9a7650', k: 1, w: 1.2 });
    f.part('shdr', ell(cx, cy, rx * 0.55, ry * 0.55, 0, 10), { fill: '#7d5b3b', k: 1, w: 0.8, sketch: false, shade: 0.2 });
    return;
  }
  f.part('shd', ell(cx, cy, rx, ry, 0, 14), { fill: T.d, k: 1, w: 1.25 });
  f.part('shf', ell(cx, cy, rx * 0.78, ry * 0.78, 0, 12), { fill: C.cream, k: 1, w: 0.7, sketch: false, shade: 0.25 });
  f.part('shx', ell(cx, cy, rx * 0.5, ry * 0.5, 0, 10), { fill: T.m, k: 1, w: 0.7, sketch: false, shade: 0.2 });
  f.part('shb', ell(cx, cy, rx * 0.25, ry * 0.25, 0, 8), { fill: C.iron, k: 1, w: 0.9, sketch: false, shade: 0.3 });
}
function infantry(view, anim, i, n, T) {
  const f = new Fig(64, 64, `b${i}`), P = basePose(view, anim, i, n);
  let item, smear = null;
  const t = i / (n - 1);
  if (view === 'east') {
    let lean = 1.4;
    if (anim === 'attack') {
      const k = kf(SWORD_KEYS.east, t); lean = k.lean; P.lean = lean; P.hy = 44 + (lean - 1.4) * 0.3; P.nf = [36.5, 58]; P.ff = [28, 58];
      const Sx = 32 + lean, Sy = P.hy - 13, G = reach([Sx + 0.5, Sy + 2.4], [Sx + k.G[0], Sy + k.G[1]]);
      item = { G, b: k.b }; P.nh = G;
      if (i === 2 || i === 3) smear = { Sx, Sy, i };
    } else {
      const Sx = 33.4, Sy = P.hy - 13, G = [Sx + 7.5, Sy + 8.5 + (P.w ? 0.8 * Math.sin(P.ph * 2) : 0)];
      item = { G, b: -1.2 + (P.w ? 0.12 * Math.sin(P.ph) : 0) }; P.nh = G;
    }
    const Sx = 32 + P.lean, Sy = P.hy - 13;
    P.fh = [Sx + 3.8, Sy + 9.5 + (P.w ? 0.6 * Math.sin(P.ph * 2) : 0)];
  } else {
    let Sy = P.hy - 13;
    if (anim === 'attack') {
      const k = kf(SWORD_KEYS[view], t);
      const G = reach([38.2, Sy + 2.4], [32 + k.G[0], Sy + k.G[1]]);
      item = { G, b: k.b }; P.rh = G;
      P.lh = [22.5, Sy + 10 - (t > 0.2 && t < 0.7 ? 2 : 0)];
      if (i === 2 || i === 3) smear = { i, Sy };
    } else {
      const G = [40.8, Sy + 11 + (P.w ? 1.2 * P.sw : 0)];
      item = { G, b: -1.5 + (P.w ? 0.1 * P.sw : 0) }; P.rh = G;
      P.lh = [23.2, Sy + 11 + (P.w ? -1.2 * P.sw : 0)];
    }
  }
  const K = {
    tunic: T.m, sleeve: '#e3d6b2', trou: C.trou, shoe: C.leather, belt: C.leather, skin: C.skin, skinD: C.skinD, beard: true,
    mid(f, P, S, v) {
      if (v === 'east') shield(f, S[0] + 3.6, S[1] + 10, 7.2, 8.8, T, false);
    },
    head(f, P, S, Cc, v) {
      const [x, y] = Cc;
      if (v === 'east') {
        f.part('mail', [[x - 5, y - 0.5], [x - 5.6, y + 4.5], [x - 3.2, y + 6.5], [x - 0.5, y + 4.4], [x - 1.5, y + 1]], { fill: C.ironD, k: 1, w: 0.9, shade: 0.2 });
        f.part('cap', [[x + 4.2, y - 1.8], [x + 3.4, y - 4.8], [x + 0.5, y - 7], [x - 3.2, y - 6.3], [x - 5.4, y - 2.5], [x - 5.2, y - 0.4], [x - 1, y - 1.4], [x + 4.2, y - 1.2]], { fill: C.iron, k: 2, w: 1.1 });
        f.part('nasal', tube([[x + 3.8, y - 3.6], [x + 4.6, y + 1.2]], [0.6, 0.6]), { fill: C.ironD, k: 1, w: 0.7, sketch: false, shade: 0, mis: 0.1 });
        f.part('tuft', [[x - 0.6, y - 6.8], [x - 2.6, y - 11], [x - 6, y - 10.5], [x - 4.2, y - 6.2]], { fill: T.l, k: 1, w: 0.8, sketch: false, shade: 0.25 });
      } else if (v === 'south') {
        f.part('cap', [[x - 5.2, y - 0.8], [x - 4.6, y - 4.5], [x, y - 7], [x + 4.6, y - 4.5], [x + 5.2, y - 0.8], [x + 2.5, y - 1.7], [x - 2.5, y - 1.7]], { fill: C.iron, k: 2, w: 1.1 });
        f.part('nasal', tube([[x, y - 3], [x, y + 1.8]], [0.7, 0.7]), { fill: C.ironD, k: 1, w: 0.7, sketch: false, shade: 0, mis: 0.1 });
        f.part('tuft', [[x - 1.6, y - 6.6], [x, y - 11.5], [x + 1.6, y - 6.6]], { fill: T.l, k: 1, w: 0.8, sketch: false, shade: 0.25 });
      } else {
        f.part('mail', [[x - 5.2, y + 0.5], [x - 4.6, y + 5.5], [x, y + 7], [x + 4.6, y + 5.5], [x + 5.2, y + 0.5]], { fill: C.ironD, k: 1, w: 0.9, shade: 0.2 });
        f.part('cap', [[x - 5.5, y + 0.5], [x - 5, y - 4.5], [x, y - 7.2], [x + 5, y - 4.5], [x + 5.5, y + 0.5], [x, y + 1.5]], { fill: C.iron, k: 2, w: 1.1 });
        f.part('tuft', [[x - 1.6, y - 6.8], [x + 0.4, y - 11.5], [x + 1.8, y - 6.6]], { fill: T.l, k: 1, w: 0.8, sketch: false, shade: 0.25 });
      }
    },
    post(f, P, S, a, lh) {
      const v = typeof a === 'string' ? a : 'east';
      if (v === 'south' || v === 'north') shield(f, P.lh[0] - 0.5, P.lh[1] - 2, 6.3, 8.3, T, v === 'north');
      if (smear) {
        const s = smear;
        const base = v === 'east' ? [s.Sx + 14, s.Sy + 10] : [32 + 8, s.Sy + 12];
        const pts = v === 'east'
          ? (s.i === 2 ? [[s.Sx - 3, s.Sy - 15], [s.Sx + 11, s.Sy - 11], [s.Sx + 19, s.Sy - 1]] : [[s.Sx + 7, s.Sy - 8], [s.Sx + 19, s.Sy + 2], [s.Sx + 21, s.Sy + 12]])
          : (s.i === 2 ? [[26, s.Sy - 13], [34, s.Sy - 8], [43, s.Sy + 2]] : [[40, s.Sy - 6], [47, s.Sy + 5], [43, s.Sy + 15]]);
        void base;
        f.part('smear', tube(pts, [0.4, 1.9, 0.5]), { fill: '#fffaf0', k: 3, noInk: true, fop: 0.55, shade: 0, edge: 0.0, amp: 0.3, mis: 0 });
      }
      tool(f, 'sw', item.G, item.b, 1, 'sword', T);
    },
  };
  if (view === 'east') humanE(f, P, K); else humanF(f, P, K, view === 'north');
  return f;
}

// ---------------------------------------------------------------- ARCHER
const BOW_E = [[0, { sh: [5, 5.5], pull: 0 }], [0.2, { sh: [3, 3.8], pull: 0.4 }], [0.4, { sh: [-0.8, 2.6], pull: 0.9 }], [0.6, { sh: [-1.8, 2.4], pull: 1 }], [0.8, { sh: [6.5, 4.5], pull: 0 }], [1, { sh: [6, 8], pull: 0 }]];
function archer(view, anim, i, n, T) {
  const f = new Fig(64, 64, `c${i}`), P = basePose(view, anim, i, n);
  const atk = anim === 'attack', t = i / (n - 1);
  let draw = null;
  if (view === 'east') {
    let Sx = 33.4, Sy = P.hy - 13;
    if (atk) {
      const k = kf(BOW_E, t); P.lean = i >= 4 ? 0.6 : 1.2; P.hy = 44; P.nf = [35, 58]; P.ff = [28.5, 58];
      Sx = 32 + P.lean; Sy = P.hy - 13;
      P.fh = [Sx + 13.5, Sy + 3]; P.nh = [Sx + k.sh[0], Sy + k.sh[1] + 2];
      draw = { bx: Sx + 14.5, by: Sy + 3, hand: P.nh, pull: k.pull, arrow: i < 4, rel: i === 4 };
    } else {
      P.fh = [Sx + 8, Sy + 10 + (P.w ? 0.8 * Math.sin(P.ph * 2) : 0)];
      draw = { bx: Sx + 9, by: Sy + 10.5 + (P.w ? 0.8 * Math.sin(P.ph * 2) : 0), carry: true };
    }
  } else {
    const Sy = P.hy - 13;
    if (atk) {
      const k = kf(BOW_E, t);
      P.rh = [38.2 + 6.5, Sy + 1]; P.lh = [32 + 3 - k.pull * 3.5, Sy + 0.5 + (i >= 4 ? 4 : 0)];
      draw = { bx: 47.5, by: Sy + 1.5, hand: P.lh, pull: k.pull, arrow: i < 4, rel: i === 4, vf: true };
    } else {
      P.rh = [41, Sy + 11 + (P.w ? 1.2 * P.sw : 0)];
      draw = { bx: 42.4, by: Sy + 8 + (P.w ? 1.2 * P.sw : 0), carry: true, vf: true };
    }
  }
  const K = {
    tunic: '#c9b57d', sleeve: '#bfae78', trou: '#8b7a56', shoe: C.leather, belt: C.leather, skin: C.skin, skinD: C.skinD, beard: true,
    pre(f, P, S, v) {
      const [sx, sy] = S;
      if (v === 'south') {
        for (const [dx, dy] of [[0, 0], [2.6, 1.5], [-2.2, 1.2]]) {
          f.line('ar' + dx, [[sx + 8 + dx * 0.4, sy - 2], [sx + 9.4 + dx * 0.5, sy - 11 - dy]], { w: 0.9, op: 0.85 });
          f.part('af' + dx, [[sx + 9.4 + dx * 0.5, sy - 11 - dy], [sx + 8 + dx * 0.5, sy - 14 - dy], [sx + 10.6 + dx * 0.5, sy - 14 - dy]], { fill: C.cream, k: 1, w: 0.6, sketch: false, shade: 0.1 });
        }
      }
    },
    mid(f, P, S, v) {
      const [sx, sy] = S;
      if (v === 'east') {
        for (const [dx, dy] of [[0, 0], [2.4, 1], [-2.2, 1.6]]) {
          f.line('ar' + dx, [[sx - 6.5 + dx * 0.3, sy + 2], [sx - 8.2 + dx, sy - 10 - dy]], { w: 0.9, op: 0.85 });
          f.part('af' + dx, [[sx - 8.2 + dx, sy - 10 - dy], [sx - 10.2 + dx, sy - 13.5 - dy], [sx - 6.6 + dx, sy - 13.5 - dy]], { fill: C.cream, k: 1, w: 0.6, sketch: false, shade: 0.1 });
        }
        f.part('quiv', tube([[sx - 3.5, sy + 11], [sx - 8, sy - 3]], [2.9, 2.5]), { fill: C.leather, k: 2, w: 1 });
        f.part('qband', tube([[sx - 6.3, sy + 3.6], [sx - 4.3, sy + 3]], [1.2, 1.2]), { fill: T.m, k: 1, w: 0.6, sketch: false, shade: 0.1, mis: 0.2 });
        f.line('strap', [[sx - 2, sy - 0.5], [sx + 3.5, sy + 9]], { w: 0.9, op: 0.65 });
      } else if (v === 'south') {
        f.part('strap', tube([[26.5, sy + 1], [38, sy + 12]], [0.9, 0.9]), { fill: C.leather, k: 2, w: 0.7, sketch: false, shade: 0.1 });
      } else {
        for (const [dx, dy] of [[0, 0], [2.6, 1], [-2.4, 1.5]]) {
          f.line('ar' + dx, [[sx + 4 + dx * 0.3, sy + 2], [sx + 5.6 + dx * 0.8, sy - 10 - dy]], { w: 0.9, op: 0.85 });
          f.part('af' + dx, [[sx + 5.6 + dx * 0.8, sy - 10 - dy], [sx + 3.8 + dx * 0.8, sy - 13.5 - dy], [sx + 7.4 + dx * 0.8, sy - 13.5 - dy]], { fill: C.cream, k: 1, w: 0.6, sketch: false, shade: 0.1 });
        }
        f.part('quiv', tube([[sx - 5.5, sy + 12], [sx + 4.2, sy - 3]], [3, 2.6]), { fill: C.leather, k: 2, w: 1 });
        f.part('qband', tube([[sx - 1.8, sy + 6.2], [sx + 0.5, sy + 3]], [1.3, 1.3]), { fill: T.m, k: 1, w: 0.6, sketch: false, shade: 0.1, mis: 0.2 });
      }
      // mantle over shoulders (team colour)
      if (v === 'east') f.part('mantle', [[sx - 5, sy + 0.5], [sx - 1, sy - 1.8], [sx + 4, sy - 0.8], [sx + 5, sy + 2.5], [sx + 1, sy + 4.8], [sx - 4.5, sy + 3.8]], { fill: T.m, k: 1, w: 1, shade: 0.3 });
      else f.part('mantle', [[sx - 7, sy + 2], [sx - 3, sy - 1.8], [sx + 3, sy - 1.8], [sx + 7, sy + 2], [sx + 6.6, sy + 5.2], [sx, sy + 6.6], [sx - 6.6, sy + 5.2]], { fill: T.m, k: 1, w: 1, shade: 0.3 });
    },
    head(f, P, S, Cc, v) {
      const [x, y] = Cc;
      if (v === 'east') {
        f.part('hood', [[x + 3.9, y - 2.8], [x + 1.5, y - 6.2], [x - 3, y - 7.2], [x - 8, y - 8.4], [x - 5.4, y - 3.6], [x - 5.8, y + 3.4], [x - 4, y + 6.2], [x - 0.8, y + 5.8], [x - 2.6, y + 2], [x + 0.4, y - 0.8], [x + 3.8, y - 0.6]], { fill: C.olive, k: 2, w: 1.1 });
      } else if (v === 'south') {
        f.part('hood', [[x - 5.4, y + 1], [x - 5.2, y - 4.2], [x - 2, y - 6.8], [x, y - 10], [x + 2, y - 6.8], [x + 5.2, y - 4.2], [x + 5.4, y + 1], [x + 6, y + 6], [x + 3, y + 3], [x + 3.2, y - 1.6], [x, y - 3.3], [x - 3.2, y - 1.6], [x - 3, y + 3], [x - 6, y + 6]], { fill: C.olive, k: 2, w: 1.1 });
      } else {
        f.part('hood', [[x - 5.6, y + 1], [x - 5.4, y - 4.4], [x - 2, y - 7], [x - 0.3, y - 10.3], [x + 2, y - 7], [x + 5.4, y - 4.4], [x + 5.6, y + 1], [x + 5.2, y + 6], [x, y + 8], [x - 5.2, y + 6]], { fill: C.olive, k: 2, w: 1.1 });
      }
    },
    post(f, P, S, a, lh) {
      const v = typeof a === 'string' ? a : 'east';
      const d = draw;
      const span = d.carry ? 11.5 : 12.5, bulge = d.vf ? 2.6 : 3.4;
      const sgn = 1;
      const [tipA, tipB] = arcBow(f, 'bow', d.bx, d.by, span, bulge, sgn);
      const drawn = !d.carry;
      let hp;
      if (drawn) {
        hp = [d.hand[0], d.hand[1]];
        const sx = d.vf ? hp[0] : hp[0];
        f.line('str1', [tipA, [sx, hp[1]], tipB], { w: 0.6, op: 0.75, poly: true, amp: 0.1 });
        if (d.arrow) {
          const a0 = [hp[0] - 1, hp[1]], a1 = v === 'east' ? [d.bx + 5, hp[1]] : [d.bx + 1, hp[1] + 3.5];
          f.line('arrow', [a0, a1], { w: 1.15, op: 0.9, poly: true, amp: 0.05 });
          f.part('ahead', [[a1[0] + 3.4, a1[1] + 0.4], [a1[0] - 0.2, a1[1] - 1.5], [a1[0] - 0.2, a1[1] + 2.1]], { fill: C.steel, k: 1, w: 0.6, sketch: false, shade: 0, mis: 0.1 });
          f.part('afl', [[a0[0] + 0.5, a0[1]], [a0[0] - 2.6, a0[1] - 1.6], [a0[0] - 2.6, a0[1] + 1.6]], { fill: C.cream, k: 1, w: 0.5, sketch: false, shade: 0, mis: 0.1 });
        }
        if (d.rel) {
          const sx = v === 'east' ? d.bx + 22 : d.bx + 1;
          f.part('rel', tube(v === 'east' ? [[d.bx + 6, d.by], [d.bx + 16, d.by]] : [[d.bx + 1, d.by + 4], [d.bx + 3, d.by + 11]], [0.3, 0.9]), { fill: '#fffaf0', k: 2, noInk: true, fop: 0.5, shade: 0, edge: 0, mis: 0 });
          void sx;
        }
      } else {
        f.line('str0', [tipA, tipB], { w: 0.55, op: 0.7, poly: true, amp: 0.1 });
      }
    },
  };
  if (view === 'east') humanE(f, P, K); else humanF(f, P, K, view === 'north');
  return f;
}

// ---------------------------------------------------------------- CAVALRY (frame 104x88, ground y=80, x centre 48)
function pennant(f, id, a, fl, T, dirx = -1) {
  f.part(id, [a, [a[0] + dirx * 12, a[1] + 1.2 + fl], [a[0] + dirx * 9, a[1] + 3.3], [a[0] + dirx * 12.5, a[1] + 5.6 - fl], [a[0], a[1] + 5.2]], { fill: T.m, k: 2, w: 0.9, shade: 0.25 });
}
function lanceDraw(f, B, Tp, T, fl, view) {
  const dx = Tp[0] - B[0], dy = Tp[1] - B[1], L = Math.hypot(dx, dy), ux = dx / L, uy = dy / L;
  f.part('lance', tube([B, Tp], [1.3, 0.95]), { fill: C.wood, k: 3, w: 0.9, shade: 0.2, sketch: false });
  const sz = view === 'south' && dy > 0 ? 1.0 + 0.35 * clamp((Tp[1] - 40) / 40, 0, 1) : 1;
  const nx = -uy, ny = ux;
  f.part('ltip', [[Tp[0] + nx * 2 * sz, Tp[1] + ny * 2 * sz], [Tp[0] + ux * 9 * sz, Tp[1] + uy * 9 * sz], [Tp[0] - nx * 2 * sz, Tp[1] - ny * 2 * sz]], { fill: C.steel, k: 1, w: 0.9, sketch: false, shade: 0.2, mis: 0.2 });
  const a = [Tp[0] - ux * 5 - nx * 0, Tp[1] - uy * 5];
  pennant(f, 'penn', a, fl, T, view === 'east' ? -1 : -1);
}
function rider(f, view, o, T) {
  // o: {hip,shoulder,C,...}
  const { hip, sh, Cc } = o;
  if (view === 'east') f.part('rtorso', tube([hip, [hip[0] + (sh[0] - hip[0]) * 0.5, (hip[1] + sh[1]) / 2], sh], [4.8, 4.9, 4.4]), { fill: T.m, k: 2, w: 1.1 });
  else {
    f.part('rtorso', [[sh[0] - 5.6, sh[1] + 1], [sh[0], sh[1] - 1.2], [sh[0] + 5.6, sh[1] + 1], [sh[0] + 7, hip[1]], [sh[0] - 7, hip[1]]], { fill: view === 'north' ? T.d : T.m, k: 2, w: 1.1 });
    f.part('rbelt', [[sh[0] - 6.8, hip[1] - 4], [sh[0] + 6.8, hip[1] - 4], [sh[0] + 7, hip[1] - 1.5], [sh[0] - 7, hip[1] - 1.5]], { fill: C.leather, k: 2, w: 0.8, sketch: false, shade: 0.15 });
  }
  f.part('rneck', ell(sh[0] + 0.3, sh[1] - 2.2, 2.3, 2.4, 0, 8), { fill: C.skinD, k: 1, sketch: false, w: 0.8 });
  const [x, y] = Cc;
  if (view === 'east') {
    f.part('rhead', ell(x, y, 4.3, 4.7, 0, 12), { fill: C.skin, k: 1, w: 1 });
    f.part('rnose', [[x + 3.8, y - 0.8], [x + 5.7, y + 1.5], [x + 3.7, y + 2]], { fill: C.skin, k: 1, w: 0.8, sketch: false, shade: 0.1, mis: 0.2 });
    f.part('rbeard', [[x + 0.2, y + 2.2], [x + 4, y + 1.5], [x + 3.8, y + 4.8], [x + 1.4, y + 6.4], [x - 1.4, y + 4.4]], { fill: C.hair, k: 1, w: 0.8, fop: 0.85, shade: 0, sketch: false });
    f.part('rwrap', [[x + 4.3, y - 2.2], [x + 1, y - 4.6], [x - 3.4, y - 3.9], [x - 5, y - 0.4], [x - 4.2, y + 2.2], [x - 1.6, y + 0.6], [x + 4.2, y - 0.4]], { fill: C.cream, k: 2, w: 1 });
    f.part('rhelm', [[x + 3.8, y - 3.2], [x + 1.4, y - 5.8], [x + 0.6, y - 10.6], [x - 1.6, y - 5.8], [x - 4.2, y - 3.6], [x + 0.4, y - 2.4]], { fill: C.iron, k: 1, w: 1 });
  } else {
    const back = view === 'north';
    f.part('rhead', ell(x, y, 4.4, 4.8, 0, 12), { fill: back ? C.hair : C.skin, k: 1, w: 1 });
    if (!back) f.part('rbeard', [[x - 3.6, y + 0.8], [x + 3.6, y + 0.8], [x + 3.2, y + 4], [x, y + 6], [x - 3.2, y + 4]], { fill: C.hair, k: 1, w: 0.8, fop: 0.85, shade: 0, sketch: false });
    f.part('rwrap', [[x - 4.9, y - 0.5], [x - 4, y - 3.5], [x, y - 4.6], [x + 4, y - 3.5], [x + 4.9, y - 0.5], [x + 4.9, y + 0.8], [x, y - 1.8], [x - 4.9, y + 0.8]], { fill: C.cream, k: 2, w: 1 });
    f.part('rhelm', [[x - 4.4, y - 3], [x - 2.4, y - 5.6], [x, y - 10.6], [x + 2.4, y - 5.6], [x + 4.4, y - 3], [x, y - 2]], { fill: C.iron, k: 1, w: 1 });
  }
}
const hoof = (f, id, p, far) => f.part(id, ell(p[0] + 0.6, p[1] - 0.2, 2.3, 1.5, 0, 8), { fill: '#45332a', k: 1, w: 0.8, sketch: false, shade: 0.1 });

const LANCE_E = [[0, { G: [57, 45], b: -1.2, ex: 0 }], [0.25, { G: [57, 47], b: -0.35, ex: 0 }], [0.5, { G: [59, 48], b: -0.1, ex: 5 }], [0.75, { G: [60, 49], b: -0.04, ex: 10 }], [1, { G: [57, 46], b: -0.9, ex: 0 }]];
function cavE(f, anim, i, n, T) {
  const w = anim === 'walk', atk = anim === 'attack', ph = w ? (i / n) * TAU : 0;
  const by = w ? 0.9 * Math.sin(ph * 2) : anim === 'idle' ? (i % 2) * 0.7 : 0;
  const t = i / (n - 1);
  const lk = atk ? kf(LANCE_E, t) : { G: [57, 45 + by], b: -1.5708, ex: 0 };
  const fl = w ? Math.sin(ph) * 1.8 : atk ? 1.2 : (i % 2) * 1.2;
  f.shadow(49, 81, 28, 4.2, 0.28);
  const foot = (hx, off, idleX, lifted = 0) => {
    if (w) return [hx + 6 * Math.sin(ph + off), 80 - 5.5 * Math.max(0, Math.cos(ph + off))];
    return [hx + idleX, 80 - lifted];
  };
  const fr = atk && i >= 1 && i <= 3;
  const fLn = foot(63, 0, 3, fr ? 5 : 0), fRn = foot(60, Math.PI, -3), hLn = foot(33, Math.PI * 1.5, -2), hRn = foot(35, Math.PI * 0.5, 3);
  const L = (id, hip, ft, far, dirI) => {
    const { mid, end } = ik(hip, ft, 10.4, 10.4, dirI);
    f.part(id, tube([hip, mid, end], [3.9, 2.4, 2]), { fill: far ? dark(C.horse, 0.3) : C.horse, k: 2, w: 1 });
    hoof(f, id + 'f', end, far);
  };
  L('hfl', [60, 61 + by], fRn, true, -1);
  L('hhl', [35, 61 + by], hRn, true, 1);
  // tail
  f.part('tail', tube([[27, 53 + by], [22, 58 + by], [19 - fl, 68 + by]], [2.6, 3.3, 2.1]), { fill: C.horseD, k: 2, w: 1 });
  // mane (behind neck)
  f.part('mane', [[63, 48 + by], [66, 39 + by], [70, 33 + by], [73, 33 + by], [69, 42 + by], [67, 51 + by]], { fill: C.horseD, k: 2, w: 1 });
  f.part('body', [[67, 52 + by], [58, 49.5 + by], [46, 51 + by], [34, 49.5 + by], [27, 52.5 + by], [26, 60 + by], [31, 66 + by], [46, 67.5 + by], [60, 66 + by], [68, 60 + by]], { fill: C.horse, k: 2, w: 1.2 });
  f.part('neck', tube([[63, 55 + by], [68.5, 47 + by], [73, 40.5 + by]], [6, 4.8, 3.6]), { fill: C.horse, k: 2, w: 1.1 });
  f.part('head', tube([[72.5, 40.5 + by], [77.5, 44 + by], [83, 52 + by]], [3.8, 3.2, 2.5]), { fill: C.horse, k: 2, w: 1.1 });
  f.part('muzzle', ell(83, 52.5 + by, 2.6, 2.5, 0.6, 8), { fill: '#6a4a38', k: 1, w: 0.8, sketch: false, shade: 0.1 });
  f.part('ear', [[70.5, 37.5 + by], [71.4, 32 + by], [74, 36.6 + by]], { fill: C.horse, k: 1, w: 0.8, sketch: false, shade: 0.1 });
  f.part('cloth', [[39, 49.5 + by], [55, 49.5 + by], [56.5, 59 + by], [48, 63 + by], [38.5, 59 + by]], { fill: T.m, k: 2, w: 1 });
  f.part('clothtr', [[38.8, 56 + by], [56.3, 56 + by], [56.5, 59 + by], [48, 63 + by], [38.5, 59 + by]], { fill: T.d, k: 1, w: 0.8, sketch: false, shade: 0.1, fop: 0.7 });
  L('nfl', [64, 61 + by], fLn, false, -1);
  L('nhl', [32, 61 + by], hLn, false, 1);
  f.part('saddle', ell(48, 49 + by, 6.5, 2.6, 0, 8), { fill: C.leather, k: 1, w: 0.9, sketch: false });
  // rider cloak (flutter)
  f.part('cloak', [[48, 39 + by], [44, 40 + by], [35 - fl, 45 + by], [33 - fl, 52 + by], [42, 50 + by]], { fill: T.d, k: 2, w: 1, shade: 0.2 });
  f.part('rleg', tube([[48, 50 + by], [55.5, 57 + by], [52.5, 66 + by]], [3.5, 2.9, 2.2]), { fill: C.trou, k: 2, w: 1 });
  f.part('rfoot', ell(54.5, 67 + by, 3.4, 1.8, 0, 8), { fill: C.leather, k: 1, w: 0.9, sketch: false, shade: 0.2 });
  const sh = [50.5, 38.5 + by], Cc = [52, 32.5 + by];
  rider(f, 'east', { hip: [48, 49.5 + by], sh, Cc }, T);
  const G = [lk.G[0], lk.G[1] + (atk ? by : 0)];
  const B = [G[0] - Math.cos(lk.b) * 14, G[1] - Math.sin(lk.b) * 14], Tp = [G[0] + Math.cos(lk.b) * (atk ? 30 : 33) + lk.ex * 0, G[1] + Math.sin(lk.b) * (atk ? 30 : 33)];
  lanceDraw(f, B, Tp, T, fl, 'east');
  const { mid, end } = ik([sh[0], sh[1] + 2], G, 7, 7.2, 1);
  f.part('rarm', tube([[sh[0], sh[1] + 2], mid, end], [3, 2.5, 2.1]), { fill: T.m, k: 2, w: 1 });
  f.part('rhand', ell(end[0], end[1], 2.1, 2.1, 0, 8), { fill: C.skin, k: 1, w: 0.8, sketch: false, shade: 0.1 });
}
function cavF(f, anim, i, n, T, back) {
  const w = anim === 'walk', atk = anim === 'attack', ph = w ? (i / n) * TAU : 0;
  const by = w ? 0.9 * Math.abs(Math.sin(ph)) : anim === 'idle' ? (i % 2) * 0.7 : 0;
  const t = i / (n - 1);
  f.shadow(49, 81, 20, 4.2, 0.28);
  const fy = (p) => 80 - (w ? 5 * Math.max(0, Math.cos(p)) + 0 : 0) + (w ? 1.8 * Math.sin(p) : 0);
  const lift = atk && i >= 1 && i <= 3 && !back ? 4 : 0;
  const footL = [41.5, fy(ph) - lift], footR = [54.5, fy(ph + Math.PI)];
  const leg = (id, hip, ft) => {
    f.part(id, tube([hip, [(hip[0] + ft[0]) / 2, (hip[1] + ft[1]) / 2], ft], [3.9, 2.6, 2.1]), { fill: C.horse, k: 2, w: 1 });
    f.part(id + 'f', ell(ft[0], ft[1], 2.8, 1.8, 0, 8), { fill: '#45332a', k: 1, w: 0.8, sketch: false, shade: 0.1 });
  };
  const hipY = 50 + by, sh = [48, 39 + by], Cc = [48, 32.5 + by];
  const sgn = back ? 1 : 1;
  void sgn;
  const fl = w ? Math.sin(ph) * 1.5 : (i % 2) * 1.0;
  // lance geometry (screen space)
  let B, Tp;
  if (!atk) { B = [57.5, 60 + by]; Tp = [57.5, 12 + by]; }
  else if (!back) {
    const k = kf([[0, { b: [56, 56], t: [57, 14] }], [0.25, { b: [55, 46], t: [60, 32] }], [0.5, { b: [54, 42], t: [60, 52] }], [0.75, { b: [53, 40], t: [61, 70] }], [1, { b: [56, 52], t: [58, 24] }]], t);
    B = k.b; Tp = k.t;
  } else {
    const k = kf([[0, { b: [56, 56], t: [57, 14] }], [0.25, { b: [56, 50], t: [58, 18] }], [0.5, { b: [55, 46], t: [57, 8] }], [0.75, { b: [55, 46], t: [56, 4] }], [1, { b: [56, 54], t: [57, 14] }]], t);
    B = k.b; Tp = k.t;
  }
  if (!back) {
    f.part('hbody', ell(48, 56 + by, 11.2, 9.5, 0, 14), { fill: dark(C.horse, 0.12), k: 1, w: 1.1 });
    f.part('rlegL', tube([[44, 49 + by], [39, 57 + by], [39.5, 66 + by]], [3.4, 2.8, 2.2]), { fill: C.trou, k: 2, w: 1 });
    f.part('rlegR', tube([[52, 49 + by], [57, 57 + by], [56.5, 66 + by]], [3.4, 2.8, 2.2]), { fill: C.trou, k: 2, w: 1 });
    f.part('rfL', ell(39.5, 67 + by, 2.6, 1.8, 0, 8), { fill: C.leather, k: 1, w: 0.9, sketch: false, shade: 0.2 });
    f.part('rfR', ell(56.5, 67 + by, 2.6, 1.8, 0, 8), { fill: C.leather, k: 1, w: 0.9, sketch: false, shade: 0.2 });
    f.part('clothL', [[37.5, 52 + by], [43, 52 + by], [43, 62 + by], [38.5, 60 + by]], { fill: T.m, k: 2, w: 0.9, shade: 0.25 });
    f.part('clothR', [[58.5, 52 + by], [53, 52 + by], [53, 62 + by], [57.5, 60 + by]], { fill: T.m, k: 2, w: 0.9, shade: 0.25 });
    rider(f, 'south', { hip: [48, 51 + by], sh: [48, 39 + by], Cc }, T);
  }
  if (back) {
    f.part('hbody', ell(48, 58 + by, 11.6, 10.4, 0, 14), { fill: C.horse, k: 1, w: 1.1 });
    leg('hlL', [43, 66 + by], footL); leg('hlR', [53, 66 + by], footR);
    f.part('rlegL', tube([[44, 49 + by], [39, 57 + by], [39.5, 66 + by]], [3.4, 2.8, 2.2]), { fill: C.trou, k: 2, w: 1 });
    f.part('rlegR', tube([[52, 49 + by], [57, 57 + by], [56.5, 66 + by]], [3.4, 2.8, 2.2]), { fill: C.trou, k: 2, w: 1 });
    f.part('clothL', [[37.5, 52 + by], [43, 52 + by], [43, 62 + by], [38.5, 60 + by]], { fill: T.m, k: 2, w: 0.9, shade: 0.25 });
    f.part('clothR', [[58.5, 52 + by], [53, 52 + by], [53, 62 + by], [57.5, 60 + by]], { fill: T.m, k: 2, w: 0.9, shade: 0.25 });
    f.part('tailb', tube([[48, 53 + by], [48 + fl * 0.5, 62 + by], [48 + fl, 74 + by]], [3.2, 3.6, 2.4]), { fill: C.horseD, k: 2, w: 1 });
    rider(f, 'north', { hip: [48, 51 + by], sh: [48, 39 + by], Cc }, T);
    f.part('rshield', ell(47.5, 45 + by, 6.8, 7.6, 0, 14), { fill: T.l, k: 1, w: 1.2 });
    f.part('rshield2', ell(47.5, 45 + by, 4.2, 4.8, 0, 10), { fill: C.cream, k: 1, w: 0.7, sketch: false, shade: 0.2 });
    f.part('rshb', ell(47.5, 45 + by, 1.9, 2.1, 0, 8), { fill: C.iron, k: 1, w: 0.8, sketch: false, shade: 0.2 });
  } else {
    // front horse: chest, neck, head over the rider's lap
    leg('fl1', [43, 67 + by], footL); leg('fl2', [53, 67 + by], footR);
    f.part('chest', ell(48, 64 + by, 9.6, 9.2, 0, 14), { fill: C.horse, k: 1, w: 1.1 });
    f.part('cmane', tube([[48, 57 + by], [48, 66 + by]], [3.5, 3.5]), { fill: C.horseD, k: 2, w: 0.9, shade: 0.1 });
    f.part('hhead', tube([[48, 61 + by], [48, 70 + by], [48, 75.5 + by]], [4.6, 4.2, 3.1]), { fill: C.horse, k: 2, w: 1.1 });
    f.part('hmuz', ell(48, 76 + by, 3.2, 2.6, 0, 8), { fill: '#6a4a38', k: 1, w: 0.8, sketch: false, shade: 0.1 });
    f.part('ear1', [[43.8, 63 + by], [44.2, 56.5 + by], [47, 61 + by]], { fill: C.horse, k: 1, w: 0.8, sketch: false, shade: 0.1 });
    f.part('ear2', [[52.2, 63 + by], [51.8, 56.5 + by], [49, 61 + by]], { fill: C.horse, k: 1, w: 0.8, sketch: false, shade: 0.1 });
  }
  // arms and lance
  const rhand = [B[0] + (Tp[0] - B[0]) * 0.3, Math.min(B[1] + (Tp[1] - B[1]) * 0.3, 52 + by)];
  const Gh = back ? [56.5, 48 + by] : atk ? [Math.min(56.8, rhand[0]), 47 + by] : [56.5, 48 + by];
  lanceDraw(f, B, Tp, T, fl, back ? 'north' : 'south');
  const sR = [53.4, sh[1] + 2.2];
  const rr = ik(sR, Gh, 7, 7.2, 1);
  f.part('rarmR', tube([sR, rr.mid, rr.end], [3, 2.5, 2.1]), { fill: back ? T.d : T.m, k: 2, w: 1 });
  f.part('rhandR', ell(rr.end[0], rr.end[1], 2.1, 2.1, 0, 8), { fill: C.skin, k: 1, w: 0.8, sketch: false, shade: 0.1 });
  const sL = [42.6, sh[1] + 2.2], hl = [41.5, 49 + by];
  const ll = ik(sL, hl, 7, 7.2, -1);
  f.part('rarmL', tube([sL, ll.mid, ll.end], [3, 2.5, 2.1]), { fill: back ? T.d : T.m, k: 2, w: 1 });
  f.part('rhandL', ell(ll.end[0], ll.end[1], 2.1, 2.1, 0, 8), { fill: C.skin, k: 1, w: 0.8, sketch: false, shade: 0.1 });
}
function cavalry(view, anim, i, n, T) {
  const f = new Fig(104, 88, `d${i}`);
  if (view === 'east') cavE(f, anim, i, n, T); else cavF(f, anim, i, n, T, view === 'north');
  return f;
}

export const UNITS = {
  settler: { draw: settler, W: 64, H: 64, ax: 32, ay: 58 },
  infantry: { draw: infantry, W: 64, H: 64, ax: 32, ay: 58 },
  archer: { draw: archer, W: 64, H: 64, ax: 32, ay: 58 },
  cavalry: { draw: cavalry, W: 104, H: 88, ax: 48, ay: 80 },
};
void lerp;
