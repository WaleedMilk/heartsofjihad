import { D, f, P, TEAM, line, circ, ell, poly, path, rect, star, ik, polar, add, mapv, lin, planar, shield } from './lib.mjs';

const KITS = {
  settler: { robe: P.saff, robeD: P.saffD, trou: '#74503a', trouD: '#533826', trim: P.emer },
  infantry: { robe: P.emer, robeD: P.emerD, trou: '#e7dbbd', trouD: '#c4b690', trim: P.gold },
  archer: { robe: P.ivory, robeD: P.ivoryD, trou: '#2f6f78', trouD: '#1f4d55', trim: P.saff },
  rider: { robe: P.turq, robeD: P.turqD, trou: P.ivory, trouD: P.ivoryD, trim: P.gold },
};
const SHY = -28.5;
const shoulder = (view, which) => {
  if (view === 'E') return which === 'near' ? [1.2, SHY] : [-0.6, SHY];
  const sideL = view === 'S' ? 1 : -1; // character's left on screen
  return [(which === 'L' ? sideL : -sideL) * 4.3, SHY];
};
const sideOf = (view, which) => (view === 'E' ? 0 : (which === 'L' ? 1 : -1) * (view === 'S' ? 1 : -1));

// arm from shoulder to a hand offset (E-space rel. to shoulder); returns {svg, hand}
function arm(view, which, rel, k, opts = {}) {
  const sh = shoulder(view, which);
  const m = mapv(view, rel);
  const sd = sideOf(view, which);
  let hand = [sh[0] + m[0] + sd * 0.9, sh[1] + m[1]];
  const bend = view === 'E' ? 1 : (sd > 0 ? -1 : 1);
  const [el, h2] = ik(sh, hand, 6.6, 6.6, opts.bend ?? bend);
  const col = which === 'far' ? k.robeD : k.robe;
  const svg = line([sh, el, h2], 3.0, col) + line([add(h2, [(el[0] - h2[0]) * 0.22, (el[1] - h2[1]) * 0.22]), h2], 3.1, k.trim === P.gold ? P.gold : k.trim) + circ(h2[0], h2[1], 1.55, P.skin);
  return { svg, hand: h2 };
}

function legs(view, k, pose) {
  const s = [];
  const lf = pose.lf || [0, 0], ln = pose.ln || [0, 0];
  if (view === 'E') {
    const hip = [0, -16];
    for (const [lg, col] of [[lf, k.trouD], [ln, k.trou]]) {
      const foot = [lg[0], -1.3 - lg[1]];
      const [knee] = ik(hip, foot, 8.3, 8.3, -1);
      s.push(line([hip, knee, foot], 3.2, col));
      s.push(ell(foot[0] + 1.4, foot[1] + 0.2, 2.9, 1.5, P.boot));
    }
  } else {
    for (const sd of [-1, 1]) {
      const lg = sd < 0 ? lf : ln;
      const foot = [sd * 2.3, -1.3 - lg[1] + (view === 'S' ? 1 : -1) * lg[0] * 0.2];
      const hip = [sd * 2.1, -16];
      const knee = [(hip[0] + foot[0]) / 2 + sd * 0.4, (hip[1] + foot[1]) / 2];
      s.push(line([hip, knee, foot], 3.3, sd < 0 ? k.trouD : k.trou));
      s.push(ell(foot[0], foot[1] + 0.3, 2.3, 1.45, P.boot));
    }
  }
  return s.join('');
}

function torso(view, k, T, o = {}) {
  const hem = o.hem ?? -10, sw = o.sw || 0, s = [];
  if (view === 'E') {
    s.push(path(`M-3.7,-29.6 Q0.2,-31.4 3.9,-29.6 L4.7,-18.5 Q6.6,-13.5 6.4,${hem} L-5.9,${hem} Q-4.6,-13.5 -4.3,-18.5 Z`, k.robe));
    s.push(path(`M-4.3,-18.5 Q-4.8,-13.5 -5.9,${hem} L-3.4,${hem} L-2.6,-18.5 Z`, k.robeD, 'opacity="0.55"'));
    s.push(line([[4.1, -29], [4.9, -18.5], [6.4, hem]], 0.8, k.trim === P.gold ? P.gold : P.gold));
    s.push(poly([[-5.9, hem - 1.9], [6.3, hem - 1.9], [6.4, hem], [-5.9, hem]], P.gold));
    s.push(line([[-5.6, hem - 0.95], [6.2, hem - 0.95]], 0.55, P.ink, 'stroke-dasharray="1.1 0.9" opacity="0.7"'));
    if (!o.noSash) {
      s.push(poly([[-4.5, -20.4], [4.8, -20.4], [4.9, -17.5], [-4.6, -17.5]], T.m));
      s.push(line([[-4.5, -17.5], [4.9, -17.5]], 0.6, P.gold));
      s.push(poly([[-4.2, -18.8], [-6.8, -12.6], [-4.8, -12.2], [-3, -17.4]], T.d));
    }
  } else {
    s.push(path(`M-4.8,-29.2 Q0,-31.4 4.8,-29.2 L4.3,-18.5 L6.8,${hem} L-6.8,${hem} L-4.3,-18.5 Z`, k.robe));
    s.push(poly([[-4.8, -29.2], [-4.3, -18.5], [-6.8, hem], [-4.6, hem], [-2.6, -18.5], [-2.6, -29.5]], k.robeD, 'opacity="0.35"'));
    if (view === 'S') {
      s.push(poly([[-1.9, -30], [1.9, -30], [0, -24.5]], P.ivory));
      s.push(line([[0, -24.5], [0, hem]], 0.8, P.gold));
    } else {
      // back medallion: a lozenge in trim colour
      s.push(poly([[0, -28], [3.1, -24.3], [0, -20.8], [-3.1, -24.3]], k.trim === P.gold ? P.gold : k.trim, `stroke="${P.goldD}" stroke-width="0.35"`));
      s.push(poly([[0, -26.4], [1.5, -24.3], [0, -22.4], [-1.5, -24.3]], T.m));
    }
    s.push(poly([[-6.8, hem - 1.9], [6.8, hem - 1.9], [6.8, hem], [-6.8, hem]], P.gold));
    s.push(line([[-6.5, hem - 0.95], [6.5, hem - 0.95]], 0.55, P.ink, 'stroke-dasharray="1.1 0.9" opacity="0.7"'));
    if (!o.noSash) {
      s.push(poly([[-4.4, -20.5], [4.4, -20.5], [4.5, -17.4], [-4.5, -17.4]], T.m));
      s.push(line([[-4.4, -17.4], [4.5, -17.4]], 0.6, P.gold));
      if (view === 'S') s.push(poly([[0, -21.2], [1.4, -19], [0, -16.8], [-1.4, -19]], P.gold));
      else s.push(poly([[-1.6, -17.5], [-2.8, -11.8], [-0.6, -12.4], [0.1, -17.5]], T.d) + poly([[0.4, -17.5], [1.5, -12], [3.2, -13], [2.2, -17.5]], T.m));
    }
  }
  return s.join('');
}

// ---- heads
const neck = (view) => (view === 'E' ? rect(-0.6, -31.8, 3.2, 3, P.skinD) : rect(-1.4, -31.8, 2.8, 3, P.skinD));
function head(kind, view, T) {
  const s = [neck(view)];
  const E = view === 'E', S = view === 'S';
  const fx = E ? 1.2 : 0;
  if (kind === 'settler') {
    if (E) {
      s.push(poly([[-3.4, -36], [-6.2, -27.8], [-1.5, -29], [1, -32]], P.ivoryD));
      s.push(ell(0.6, -34.6, 4.4, 4.7, P.ivory));
      s.push(ell(2.7, -34, 2.3, 2.7, P.skin));
      s.push(path('M-3.6,-37.4 Q0,-40.2 4.2,-37', 'none', `stroke="${T.m}" stroke-width="1.5" stroke-linecap="round"`));
      s.push(path('M-3.9,-33 Q-3.6,-38.6 1,-39', 'none', `stroke="${P.saff}" stroke-width="0.7"`));
      s.push(circ(3.5, -34.4, 0.45, P.ink));
    } else {
      s.push(poly([[-4.8, -33], [-6.4, -26.5], [-2.6, -28.5], [-1.6, -32]], P.ivoryD));
      s.push(poly([[4.8, -33], [6.4, -26.5], [2.6, -28.5], [1.6, -32]], P.ivoryD));
      s.push(ell(0, -34.6, 4.9, 5.1, P.ivory));
      if (S) {
        s.push(ell(0, -33.7, 2.7, 3.1, P.skin));
        s.push(circ(-1, -34, 0.4, P.ink) + circ(1, -34, 0.4, P.ink));
      } else {
        s.push(poly([[-4.6, -32], [4.6, -32], [5.4, -25], [0, -23.4], [-5.4, -25]], P.ivory));
        s.push(line([[-4.6, -32], [-5.4, -25], [0, -23.4], [5.4, -25], [4.6, -32]], 0.7, P.saff));
      }
      s.push(path('M-4.6,-37.2 Q0,-40.4 4.6,-37.2', 'none', `stroke="${T.m}" stroke-width="1.5" stroke-linecap="round"`));
    }
  } else if (kind === 'infantry') {
    if (E) {
      s.push(poly([[-3.3, -36], [-4, -31.2], [-0.2, -31.4], [0.6, -35]], P.steelD));
      s.push(ell(1.3, -34.2, 2.9, 3.3, P.skin));
      s.push(circ(2.8, -34.3, 0.45, P.ink));
      s.push(path('M-3.5,-35.4 Q-3.6,-41.9 1.7,-42 Q6,-41.6 5.7,-35.4 Z', P.steel));
      s.push(path('M1.7,-42 Q6,-41.6 5.7,-35.4 L3,-35.4 Q3.6,-39.5 1.7,-42 Z', P.steelD, 'opacity="0.6"'));
      s.push(poly([[-3.6, -37.2], [5.8, -37.2], [5.8, -35.4], [-3.6, -35.4]], P.gold));
      s.push(poly([[1.2, -42], [2.2, -42], [1.7, -45.2]], P.gold));
      s.push(poly([[1.7, -44], [-2.2, -43.2], [-4.6, -45], [-3.2, -42.4]], T.m));
    } else {
      s.push(poly([[-4.1, -36], [-4.7, -30.5], [-2.7, -30.6], [-2.4, -35]], P.steelD));
      s.push(poly([[4.1, -36], [4.7, -30.5], [2.7, -30.6], [2.4, -35]], P.steelD));
      if (S) {
        s.push(ell(0, -33.8, 2.9, 3.4, P.skin));
        s.push(circ(-1, -34, 0.4, P.ink) + circ(1, -34, 0.4, P.ink));
        s.push(poly([[-0.5, -36], [0.5, -36], [0.4, -32.3], [-0.4, -32.3]], P.steelD));
      } else {
        s.push(ell(0, -33.2, 3.6, 3.4, P.steelD));
        s.push(line([[-2.8, -32.5], [2.8, -32.5]], 0.4, P.ink, 'opacity=".6"'));
      }
      s.push(path('M-4.2,-35.4 Q-4.3,-42 0,-42.2 Q4.3,-42 4.2,-35.4 Z', P.steel));
      s.push(path('M0,-42.2 Q4.3,-42 4.2,-35.4 L1.8,-35.4 Q2.2,-39.5 0,-42.2 Z', P.steelD, 'opacity="0.55"'));
      s.push(poly([[-4.3, -37.2], [4.3, -37.2], [4.3, -35.4], [-4.3, -35.4]], P.gold));
      s.push(poly([[-0.5, -42.2], [0.5, -42.2], [0, -45.4]], P.gold));
      if (!S) s.push(poly([[-0.2, -43], [-2.2, -39.5], [-0.8, -38.8]], T.m) + poly([[0.2, -43], [2.2, -39.5], [0.8, -38.8]], T.d));
      else s.push(poly([[0.4, -44], [3.4, -42.2], [2.4, -40.8]], T.m));
    }
  } else if (kind === 'archer') {
    if (E) {
      s.push(poly([[-3.2, -37], [-9, -33.4], [-3.4, -31.2]], T.d));
      s.push(ell(0.5, -34.7, 4.6, 4.8, T.m));
      s.push(poly([[-1.5, -38], [-4, -41.2], [2, -39]], T.m));
      s.push(ell(2.5, -34.1, 2.3, 2.8, P.skin));
      s.push(path('M-3.8,-35.5 Q-1,-40.6 3.6,-37.6', 'none', `stroke="${P.gold}" stroke-width="0.8"`));
      s.push(circ(3.4, -34.4, 0.45, P.ink));
    } else {
      s.push(ell(0, -34.7, 4.9, 5.1, T.m));
      s.push(poly([[-3.4, -38.2], [0.4, -43.4], [3.4, -38.2]], T.m));
      if (S) {
        s.push(ell(0, -33.7, 2.6, 3.1, P.skin));
        s.push(circ(-1, -34, 0.4, P.ink) + circ(1, -34, 0.4, P.ink));
        s.push(path('M-3.9,-31.5 Q-4.6,-37.8 0,-38.3 Q4.6,-37.8 3.9,-31.5', 'none', `stroke="${P.gold}" stroke-width="0.8"`));
      } else {
        s.push(poly([[-4.3, -32], [4.3, -32], [3.2, -27.8], [0, -29.2], [-3.2, -27.8]], T.d));
        s.push(line([[0, -42], [0, -29.5]], 0.7, T.l, 'opacity=".6"'));
        s.push(path('M-4.4,-37 Q0,-41 4.4,-37', 'none', `stroke="${P.gold}" stroke-width="0.8"`));
      }
    }
  } else if (kind === 'rider') {
    const turb = (cx, cy, w) => [
      ell(cx, cy - 0.6, w, 3.1, P.ivory),
      path(`M${f(cx - w)},${cy - 0.2} Q${cx},${cy - 4.1} ${f(cx + w)},${cy - 0.2}`, 'none', `stroke="${P.ivoryD}" stroke-width="0.7"`),
      poly([[cx - w, cy + 0.6], [cx + w, cy + 0.6], [cx + w - 0.3, cy - 1.4], [cx - w + 0.3, cy - 1.4]], T.m),
      circ(cx + w * 0.55, cy - 0.4, 0.85, P.gold),
      poly([[cx + w * 0.5, cy - 1.2], [cx + w * 0.5 + 0.4, cy - 4.7], [cx + w * 0.5 + 1.1, cy - 1.2]], P.gold),
    ].join('');
    if (E) {
      s.push(poly([[-3.4, -36.6], [-7.2, -30.6], [-2.4, -31]], T.d));
      s.push(ell(1.3, -34.2, 2.9, 3.3, P.skin));
      s.push(circ(2.8, -34.3, 0.45, P.ink));
      s.push(ell(0.8, -37.6, 4.7, 3.4, P.ivory) + turb(0.8, -37.2, 4.7).slice(0));
    } else {
      s.push(ell(0, -33.8, 3, 3.4, P.skin));
      if (S) s.push(circ(-1, -34, 0.4, P.ink) + circ(1, -34, 0.4, P.ink));
      else s.push(ell(0, -33.2, 3.6, 3.4, P.ink));
      s.push(turb(0, -37.4, 4.9));
      if (!S) s.push(poly([[0.5, -35], [2.4, -29], [4.4, -30.2], [3, -35.2]], T.m));
    }
  }
  return s.join('');
}

// motion smear: faint ivory arc swept by the weapon tip between two angles
function smear(view, hand, pose, L, wd = 1.8) {
  if (!pose.sm) return '';
  const [a0, a1] = pose.sm, pts = [];
  for (let k = 0; k <= 6; k++) {
    const a = a0 + ((a1 - a0) * k) / 6;
    pts.push(add(hand, mapv(view, polar(a, L + 1))));
  }
  return line(pts, wd, P.ivory, 'opacity="0.6"') + line(pts.slice(2), wd * 0.5, '#fff', 'opacity="0.7"');
}

// ---- unit assembly. Returns SVG in local coords (feet at 0,0).
function figure(kind, view, T, pose) {
  const k = kind === 'rider' ? KITS.rider : KITS[kind];
  const bob = pose.bob || 0, lean = pose.lean || 0;
  const E = view === 'E';
  const back = [], behind = [], front = [];
  const L = view === 'S' ? 'L' : 'L', R = 'R';
  const nearW = E ? 'near' : R, farW = E ? 'far' : L; // weapon-ish side naming differs per unit below

  if (kind === 'infantry') {
    // sword arm: far (E) / right; shield arm: near (E) / left
    const aw = pose.aw ?? 165;
    const swordArm = arm(view, E ? 'far' : 'R', pose.hR, k);
    const swordDraw = (len) => [
      poly([[-3.2, -0.7], [1, -0.7], [1, 0.7], [-3.2, 0.7]], P.woodD),
      circ(-3.6, 0, 1, P.gold),
      poly([[0.9, -2.5], [2, -2.5], [2, 2.5], [0.9, 2.5]], P.gold),
      path(`M2,-1 L${len - 4},-1.2 Q${len},-1.2 ${len + 0.4},0.9 L${len - 5},1 L2,1 Z`, P.steel),
      line([[3, 0], [len - 4, -0.1]], 0.35, P.steelD),
    ].join('');
    const sideR = view === 'S' ? -1 : 1;
    const sw = lin(view, swordArm.hand, polar(aw, 16), swordDraw, E ? 0 : sideR * (pose.lat ?? 5)) + smear(view, swordArm.hand, pose, 16);
    const shArm = arm(view, E ? 'near' : 'L', pose.hL, k);
    const shc = E ? add(shArm.hand, [1.4, -1.4]) : add(shArm.hand, [(view === 'S' ? 1 : -1) * 0.8, -1.2]);
    const sh = planar(view === 'N' ? 'E' : 'E', [0, 0], shield(shc[0], shc[1], 6.4, T, view === 'N'));
    if (E) { back.push(swordArm.svg + sw); front.push(shArm.svg + sh); }
    else if (view === 'S') { front.push(swordArm.svg + sw, shArm.svg, sh); }
    else {
      const bs = shield(shc[0] + (view === 'N' ? -1.5 : 0), shc[1] + 1, 6.0, T, true);
      behind.push(bs);
      front.push(shArm.svg, swordArm.svg + sw);
    }
  } else if (kind === 'settler') {
    // pick in near/right hand (two-handed when chopping), sack on back
    const pw = pose.pw;
    const handN = arm(view, E ? 'near' : 'R', pose.hR, k);
    const sideRp = view === 'S' ? -1 : 1;
    const pick = smear(view, handN.hand, pose, 19, 2.2) + lin(view, handN.hand, polar(pw, 19), (len) => [
      line([[-3.5, 0], [len, 0]], 1.5, P.wood),
      line([[-3.5, 0], [len - 2, 0]], 0.5, P.gold, 'stroke-dasharray="1 1.2"'),
      rect(len - 4.4, -1.4, 2.4, 2.8, P.gold),
      path(`M${len - 3.2},-7.8 Q${len + 3},0 ${len - 3.2},7.8 Q${len - 0.2},0 ${len - 3.2},-7.8 Z`, P.steel),
      path(`M${len - 3.2},-7.8 Q${len + 3},0 ${len - 3.2},7.8 Q${len + 1.2},0 ${len - 3.2},-7.8 Z`, P.steelD, 'opacity=".5"'),
    ].join(''), E ? 0 : sideRp * (pose.lat ?? 3));
    let handF;
    if (pose.hF) handF = arm(view, E ? 'far' : 'L', pose.hF, k);
    else handF = arm(view, E ? 'far' : 'L', pose.hL || [2, 9], k);
    const sack = E
      ? path('M-3.2,-29 Q-11.5,-30 -10.5,-22 Q-10,-16.5 -4.2,-17.5 Z', P.saff) + path('M-3.2,-29 Q-8,-27 -9.6,-22', 'none', `stroke="${P.saffD}" stroke-width="0.9"`) + circ(-8.4, -27.6, 1.2, P.saffD) + line([[-4.3, -28.5], [1, -19]], 0.9, P.woodD)
      : view === 'N'
        ? path('M-6.4,-27.5 Q-7.8,-33 0,-33.4 Q7.8,-33 6.4,-27.5 Q8,-17.5 0,-16.5 Q-8,-17.5 -6.4,-27.5 Z', P.saff) + path('M-3.5,-31.5 Q0,-28.5 3.5,-31.5', 'none', `stroke="${P.saffD}" stroke-width="1.1"`) + star(0, -23.5, 3.1, T.m, `stroke="${P.goldD}" stroke-width=".3"`) + circ(0, -32.2, 1.1, P.saffD)
        : path('M2,-30 Q9.5,-33 8.8,-26 Q8.4,-19 4.8,-20 Z', P.saff) + circ(7.6, -30.2, 1.1, P.saffD);
    const apron = E ? poly([[1.5, -18], [6.4, -18], [6.4, -11], [1.5, -11]], T.m, 'opacity="0"') : '';
    behind.push(sack);
    if (E) { back.push(handF.svg); front.push(handN.svg + pick); }
    else front.push(handF.svg, handN.svg + pick);
  } else if (kind === 'archer') {
    const d = pose.draw || 0;
    const bowRel = pose.bowRel;
    const bowArm = arm(view, E ? 'near' : 'L', bowRel, k);
    const strRel = add(bowRel, [-2.6 - 9 * d + (E ? 1.8 : 0), 0]);
    const strArm = arm(view, E ? 'far' : 'R', strRel, k);
    const g = bowArm.hand;
    const bowShape = (dd) => {
      const nock = -2.6 - 9 * dd;
      return [
        path('M-2.6,-12 Q7,0 -2.6,12', 'none', `stroke="${P.woodD}" stroke-width="2.1" stroke-linecap="round"`),
        path('M-2.6,-12 Q7,0 -2.6,12', 'none', `stroke="${P.saff}" stroke-width="0.7" stroke-dasharray="1.3 1.3"`),
        circ(-2.7, -12, 1.1, P.gold), circ(-2.7, 12, 1.1, P.gold),
        rect(0.1, -2.1, 3.4, 4.2, T.m),
        line([[-2.7, -12], [nock, 0], [-2.7, 12]], 0.55, P.ivory),
      ].join('');
    };
    const bow = planar(view, g, bowShape(d));
    let arrow = '';
    if (pose.arrow) {
      const nockAbs = add(g, mapv(view, [-2.6 - 9 * d, 0]));
      const ax = pose.arrowAdv || 0;
      arrow = lin(view, add(nockAbs, mapv(view, [ax, 0])), [pose.arrowLen || 19, 0], (len) => [
        line([[0, 0], [len - 2, 0]], 0.9, P.ivoryD),
        poly([[len - 3.5, -1.5], [len + 1.2, 0], [len - 3.5, 1.5]], P.steel),
        poly([[-0.5, 0], [3, -1.9], [3.6, 0], [3, 1.9]], T.m),
      ].join(''));
    }
    const quiver = E
      ? poly([[-4.6, -28], [-2.4, -29.6], [-7.8, -17.5], [-10.4, -19]], P.woodD) + poly([[-4.6, -28], [-2.4, -29.6], [-3.4, -27.6], [-5.8, -26.4]], P.gold) + poly([[-4.4, -28.6], [-5.6, -33], [-4, -32.6]], T.m) + poly([[-3.4, -29.2], [-3.8, -33.8], [-2.4, -33]], T.d)
      : view === 'N'
        ? poly([[-5.2, -29.4], [-2.2, -30.6], [4.4, -18.4], [1.2, -17]], P.woodD) + poly([[-5.2, -29.4], [-2.2, -30.6], [-1.2, -28.6], [-4.4, -27.2]], P.gold) + poly([[-4.4, -30], [-5.6, -34.5], [-3.8, -33.6]], T.m) + poly([[-3.2, -30.8], [-3, -35], [-1.6, -33.4]], T.d)
        : poly([[-5.2, -29.4], [-3.4, -30.4], [-2, -33.6], [-4.6, -32.8]], P.woodD, 'opacity="0"') + poly([[-5.4, -30], [-4.4, -34.6], [-3.2, -33.8], [-3.8, -30]], T.m);
    behind.push(quiver);
    if (E) { back.push(strArm.svg); front.push(bowArm.svg + bow + arrow); }
    else front.push(strArm.svg, bowArm.svg + bow + arrow);
  } else if (kind === 'rider') {
    const handN = arm(view, E ? 'near' : 'R', pose.hR, k);
    const lance = lin(view, handN.hand, polar(pose.aw, pose.lanceLen || 34), (len) => [
      line([[-12, 0], [len, 0]], 1.5, P.wood),
      line([[-12, 0], [len - 6, 0]], 0.5, P.gold, 'stroke-dasharray="1 1.4"'),
      poly([[len - 0.5, -1.5], [len + 6, 0], [len - 0.5, 1.5]], P.steel),
      rect(len - 1.9, -1.2, 1.6, 2.4, P.gold),
      path(`M${len - 2},0 L${len - 12},-3.4 Q${len - 9.4},0 ${len - 12.6},3.8 Z`, T.m),
      path(`M${len - 2},0 L${len - 12},-3.4 Q${len - 9},-0.4 ${len - 8},-0.2 Z`, T.l, 'opacity=".5"'),
    ].join(''), E ? 0 : (view === 'S' ? -1 : 1) * (pose.lat ?? 5));
    const handF = arm(view, E ? 'far' : 'L', pose.hL || [3, 8], k);
    if (E) { back.push(handF.svg); front.push(handN.svg + lance); }
    else front.push(handF.svg, handN.svg + lance);
  }

  const upper = `<g transform="translate(${f(lean)} ${f(bob)})">` + behind.join('') + back.join('') +
    torso(view, k, T, { hem: pose.hem ?? -10, noSash: false }) + head(kind, view, T) + front.join('') + '</g>';
  return (pose.noLegs ? '' : legs(view, k, pose)) + upper;
}

// ---------- poses
const TAU = Math.PI * 2;
function gait(i, n = 8, stride = 4.6, lift = 2.6) {
  const ph = (i / n) * TAU;
  return {
    s: Math.sin(ph), c: Math.cos(ph),
    lf: [Math.sin(ph) * stride, Math.max(0, Math.cos(ph)) * lift],
    ln: [-Math.sin(ph) * stride, Math.max(0, -Math.cos(ph)) * lift],
    bob: -Math.abs(Math.cos(ph)) * 0.9,
  };
}
const planted = (v = 2) => ({ lf: [-v, 0], ln: [v, 0] });
const R12 = (a) => polar(a, 12);

export const FRAMES = { idle: 2, walk: 8, attack: 6 };

function infantryPose(anim, i) {
  if (anim === 'idle') return { ...planted(1.6), bob: -0.55 * i, hR: [8 + i * 0.4, 8], hL: [5, 9 - i * 0.4], aw: 168 - i * 4 };
  if (anim === 'walk') { const g = gait(i); return { ...g, hR: [7 + 2 * g.s, 8], hL: [5 - 1.5 * g.s, 9], aw: 160 + 9 * g.s }; }
  const A = [[150, 200, -1, 0], [162, 214, -2.2, 0], [112, 132, 0, 0], [72, 84, 2.6, 0], [52, 56, 2, 1], [40, 120, 0.4, 0]];
  const SM = [null, null, [215, 140], [140, 78], [78, 52], null][i];
  const [a, aw, lean] = A[i];
  return { ...planted(i >= 3 ? 3 : 2), lean, bob: i === 3 ? 0.4 : 0, hR: R12(a), hL: [6.5 + (i === 3 ? 1.5 : 0), 7], aw, sm: SM, lat: 2 };
}
function settlerPose(anim, i) {
  if (anim === 'idle') return { ...planted(1.6), bob: -0.5 * i, hR: [5, 8 + i * 0.4], pw: 172 - i * 3, hL: [2, 9], lat: 6 };
  if (anim === 'walk') { const g = gait(i, 8, 4.2, 2.4); return { ...g, hR: [6, 4 + g.s * 0.8], pw: 140 + g.s * 5, hL: [2.5 - g.s, 8], lat: 6 }; }
  // chop: raise overhead, strike forward-down, rest
  const A = [
    { rel: [4, -6], pw: 195, lean: -1.2 }, { rel: [2, -12], pw: 215, lean: -2.4 }, { rel: [6, -7], pw: 150, lean: 0 },
    { rel: [9, 5], pw: 85, lean: 2.8 }, { rel: [9, 7], pw: 80, lean: 3 }, { rel: [6, 4], pw: 130, lean: 1 },
  ][i];
  return { ...planted(i >= 3 ? 3 : 2), lean: A.lean, bob: i === 3 ? 0.6 : 0, hR: A.rel, pw: A.pw, hF: add(A.rel, [-1.2, -0.5]), sm: [null, null, [215, 150], [150, 85], null, null][i] };
}
function archerPose(anim, i) {
  const base = { bowRel: [9, 4], draw: 0, arrow: false };
  if (anim === 'idle') return { ...planted(1.6), ...base, bob: -0.5 * i, bowRel: [8, 6 + i * 0.3] };
  if (anim === 'walk') { const g = gait(i); return { ...g, ...base, bowRel: [9, 5 + g.s * 0.7] }; }
  const A = [
    { bowRel: [10, 2], draw: 0, arrow: true, lean: -0.3 }, { bowRel: [12, -0.5], draw: 0.35, arrow: true, lean: -0.8 },
    { bowRel: [13, -1], draw: 0.75, arrow: true, lean: -1.4 }, { bowRel: [13, -1], draw: 1, arrow: true, lean: -1.6 },
    { bowRel: [13.6, -1], draw: 0, arrow: true, arrowAdv: 12, lean: -0.4, rel: true }, { bowRel: [10, 4], draw: 0, arrow: false, lean: 0 },
  ][i];
  return { ...planted(3), ...A };
}

// cavalry rider pose (hand + lance) is merged with horse pose in cavalry.mjs
export const POSES = { infantry: infantryPose, settler: settlerPose, archer: archerPose };
export { figure, KITS, gait, planted };
