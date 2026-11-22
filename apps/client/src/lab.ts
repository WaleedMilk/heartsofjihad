import { fbm } from "../../../packages/sim/src/mapgen/noise";

type G = CanvasRenderingContext2D;
const W = 440;
const H = 300;
const rng = (s: number) => { let a = s >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const hex = (h: string): number[] => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const mix = (a: string, b: string, t: number): string => { const x = hex(a), y = hex(b); return `rgb(${x.map((v, i) => Math.round(v + (y[i]! - v) * t)).join(",")})`; };
const poly = (g: G, pts: Array<[number, number]>, fill: string): void => { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.fillStyle = fill; g.fill(); };

const P = { grass: "#8DA45A", steppe: "#C9A96A", sand: "#E3C58E", rockL: "#C7B49A", rockM: "#8F7B67", rockD: "#5C4B3F", snow: "#F3F0E6", snowS: "#B9C4D0", haze: "#AEBCC0",
  forest: "#4F6B3A", forestL: "#6F8A4E", forestD: "#2F4226", shadow: "rgba(59,47,74,0.32)" };

function ground(g: G, seed: number, a = P.grass, b = P.steppe): void {
  const r = rng(seed);
  g.fillStyle = a; g.fillRect(0, 0, W, H);
  for (let i = 0; i < 160; i++) {
    g.fillStyle = r() > 0.5 ? mix(a, b, 0.5) : mix(a, "#6E8443", 0.5);
    g.globalAlpha = 0.18;
    g.beginPath(); g.ellipse(r() * W, r() * H, 14 + r() * 30, 8 + r() * 16, 0, 0, 7); g.fill();
  }
  g.globalAlpha = 1;
}

let infantry: HTMLImageElement | null = null;
const scaleRef = (g: G, x = 14, y = H - 54): void => { if (infantry) g.drawImage(infantry, x, y, 40, 40); };

// ---------- MOUNTAINS ----------
function peakA(g: G, px: number, py: number, w: number, h: number, tone: number, r: () => number): void {
  const lit = mix(P.rockL, P.haze, tone), shade = mix(P.rockM, P.haze, tone * 0.7), sn = mix(P.snow, P.haze, tone * 0.5), sns = mix(P.snowS, P.haze, tone * 0.4);
  const apex: [number, number] = [px, py - h], bl: [number, number] = [px - w / 2, py], br: [number, number] = [px + w / 2, py];
  const mid: [number, number] = [px + w * (0.04 + r() * 0.12), py];
  poly(g, [bl, [apex[0] + h * 0.9, py + h * 0.26], br], P.shadow); // cast shadow, light from top-left
  poly(g, [apex, bl, mid], lit);
  poly(g, [apex, mid, br], shade);
  // a smaller shoulder peak for an irregular silhouette
  const sx = px - w * 0.26, sh = h * 0.55, sApex: [number, number] = [sx, py - sh];
  poly(g, [sApex, [sx - w * 0.22, py], [sx + w * 0.05, py]], mix(lit, P.rockL, 0.3));
  poly(g, [sApex, [sx + w * 0.05, py], [sx + w * 0.3, py]], shade);
  // jagged snow caps
  const cap = (a: [number, number], b: [number, number], c: [number, number], fill: string): void => {
    const t = 0.42; const pb: [number, number] = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
    const pc: [number, number] = [a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t];
    const pts: Array<[number, number]> = [a, pb];
    for (let i = 1; i < 6; i++) { const u = i / 6; pts.push([pb[0] + (pc[0] - pb[0]) * u, pb[1] + (pc[1] - pb[1]) * u + (i % 2 ? 7 : -3) * (0.6 + r() * 0.8)]); }
    pts.push(pc); poly(g, pts, fill);
  };
  if (h > 80) { cap(apex, bl, mid, sn); cap(apex, mid, br, sns); }
  g.fillStyle = P.rockM; g.globalAlpha = 0.5;
  for (let i = 0; i < 26; i++) g.fillRect(px - w * 0.55 + r() * w * 1.1, py - 1 + r() * 6, 2, 2);
  g.globalAlpha = 1;
}
function mountainsA(g: G): void {
  ground(g, 3); const r = rng(11);
  const rows = [{ y: H * 0.5, n: 6, s: 0.62, t: 0.5 }, { y: H * 0.72, n: 5, s: 0.85, t: 0.22 }, { y: H * 0.95, n: 4, s: 1.05, t: 0 }];
  for (const row of rows) for (let i = 0; i < row.n; i++) {
    const h = (62 + r() * 60) * row.s; peakA(g, (i + 0.5 + (r() - 0.5) * 0.6) * (W / row.n), row.y, h * (1 + r() * 0.35), h, row.t, r);
  }
  scaleRef(g);
}

function mountainsB(g: G): void {
  ground(g, 3); const r = rng(21);
  const peaks: Array<{ cx: number; cy: number; R: number; h: number }> = [];
  for (let i = 0; i < 9; i++) peaks.push({ cx: 40 + r() * (W - 80), cy: 120 + r() * 160, R: 34 + r() * 30, h: 60 + r() * 70 });
  peaks.sort((a, b) => a.cy - b.cy);
  const L = [-0.55, -0.5, 0.67];
  for (const p of peaks) {
    const N = 9; const ring: Array<[number, number, number]> = [];
    for (let i = 0; i < N; i++) { const a = (i / N) * Math.PI * 2 + r() * 0.3; const rad = p.R * (0.75 + r() * 0.5); ring.push([Math.cos(a) * rad, Math.sin(a) * rad, 0]); }
    const apex = [(r() - 0.5) * 8, (r() - 0.5) * 8, p.h];
    poly(g, ring.map(([x, y]) => [p.cx + x + p.h * 0.7, p.cy + y * 0.5 + p.h * 0.2] as [number, number]), P.shadow);
    const facets = ring.map((a, i) => ({ a, b: ring[(i + 1) % N]! })).map(({ a, b }) => {
      const u = [b[0] - a[0], b[1] - a[1], 0], v = [apex[0]! - a[0], apex[1]! - a[1], p.h];
      const n = [u[1]! * v[2]! - u[2]! * v[1]!, u[2]! * v[0]! - u[0]! * v[2]!, u[0]! * v[1]! - u[1]! * v[0]!];
      const len = Math.hypot(n[0]!, n[1]!, n[2]!) || 1;
      const lit = Math.max(0, (n[0]! * L[0]! + n[1]! * L[1]! + n[2]! * L[2]!) / len);
      return { a, b, lit, ys: (a[1] + b[1]) / 2 };
    }).sort((x, y) => x.ys - y.ys);
    const pr = (x: number, y: number, z: number): [number, number] => [p.cx + x, p.cy + y * 0.5 - z];
    for (const f of facets) {
      const c = mix(P.rockD, P.rockL, Math.min(1, 0.15 + f.lit * 0.95));
      poly(g, [pr(f.a[0], f.a[1], 0), pr(f.b[0], f.b[1], 0), pr(apex[0]!, apex[1]!, p.h)], c);
      if (p.h > 80) { // snow on the upper 40% of each facet
        const t = 0.6; const at = (q: number[]): [number, number] => pr(q[0]! * (1 - t) + apex[0]! * t, q[1]! * (1 - t) + apex[1]! * t, p.h * t);
        poly(g, [at(f.a), at(f.b), pr(apex[0]!, apex[1]!, p.h)], mix(P.snowS, P.snow, Math.min(1, f.lit * 1.4)));
      }
    }
  }
  scaleRef(g);
}

function mountainsC(g: G): void {
  ground(g, 3);
  const img = g.getImageData(0, 0, W, H);
  const Hf = new Float32Array(W * H); const r = rng(31);
  const peaks = Array.from({ length: 7 }, () => ({ x: 50 + r() * (W - 100), y: 90 + r() * 190, R: 55 + r() * 40, h: 70 + r() * 70 }));
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let h = 0;
    for (const p of peaks) { const d = Math.hypot((x - p.x) / 1.0, (y - p.y) / 0.8) / p.R; if (d < 1) { const ridge = 1 - Math.abs(fbm(x * 0.03, y * 0.03, 5, 3) * 2 - 1); h = Math.max(h, p.h * Math.pow(1 - d, 1.15) * (0.7 + 0.5 * ridge)); } }
    Hf[y * W + x] = h;
  }
  const lx = 0.7, ly = 0.5; // shadows fall toward +x,+y
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const h = Hf[y * W + x]!;
    const dx = (Hf[y * W + Math.min(W - 1, x + 1)]! - Hf[y * W + Math.max(0, x - 1)]!) * 0.5;
    const dy = (Hf[Math.min(H - 1, y + 1) * W + x]! - Hf[Math.max(0, y - 1) * W + x]!) * 0.5;
    const lam = Math.max(0, Math.min(1, 0.55 + (-dx * 0.7 - dy * 0.6) * 0.9));
    let shadow = 0;
    for (let k = 2; k < 70; k += 2) {
      const sx = Math.round(x - lx * k), sy = Math.round(y - ly * k);
      if (sx < 0 || sy < 0 || sx >= W || sy >= H) break;
      if (Hf[sy * W + sx]! > h + k * 0.9) { shadow = 1; break; }
    }
    const o = (y * W + x) * 4;
    const gr = [img.data[o]!, img.data[o + 1]!, img.data[o + 2]!];
    if (h > 0.5 || shadow) {
      const t = Math.min(1, h / 120);
      let c = hex(mix(P.rockM, P.rockL, Math.min(1, t * 1.3)).replace(/rgb\((\d+),(\d+),(\d+)\)/, (_m, a, b, cc) => "#" + [a, b, cc].map((v) => (+v).toString(16).padStart(2, "0")).join("")));
      const snow = Math.max(0, Math.min(1, (t - 0.62) * 6));
      c = c.map((v, i) => v + (hex(P.snow)[i]! - v) * snow);
      const k = 0.42 + lam * 0.85 - shadow * 0.28;
      const blend = Math.min(1, h / 5);
      for (let i = 0; i < 3; i++) img.data[o + i] = gr[i]! + (c[i]! * k - gr[i]!) * blend;
      if (!blend && shadow) for (let i = 0; i < 3; i++) img.data[o + i] = gr[i]! * 0.78;
    }
  }
  g.putImageData(img, 0, 0);
  scaleRef(g);
}

// ---------- TREES ----------
function darts(r: () => number, cx: number, cy: number, rx: number, ry: number, n: number, minD: number): Array<[number, number]> {
  const pts: Array<[number, number]> = [];
  for (let i = 0; i < 400 && pts.length < n; i++) {
    const a = r() * 7, d = Math.sqrt(r()); const x = cx + Math.cos(a) * d * rx, y = cy + Math.sin(a) * d * ry;
    if (pts.every(([px, py]) => Math.hypot(px - x, (py - y) * 1.3) > minD)) pts.push([x, y]);
  }
  return pts;
}
function grove(g: G, r: () => number, cx: number, cy: number, rx: number, ry: number, n: number, minD: number, draw: (x: number, y: number, s: number, k: number) => void): void {
  g.fillStyle = "rgba(30,48,26,0.30)";
  g.beginPath(); g.ellipse(cx, cy + 4, rx * 1.02, ry * 1.0, 0, 0, 7); g.fill(); // darker forest floor
  darts(r, cx, cy, rx, ry, n, minD).sort((a, b) => a[1] - b[1]).forEach(([x, y]) => { g.fillStyle = P.shadow; g.beginPath(); g.ellipse(x + 6, y + 3, 9, 4, 0, 0, 7); g.fill(); draw(x, y, 0.8 + r() * 0.5, r()); });
}
function olive(g: G, x: number, y: number, s: number, k: number): void {
  g.fillStyle = "#6B4F36"; g.fillRect(x - 1.5 * s, y - 8 * s, 3 * s, 9 * s);
  for (const [dx, dy, R] of [[-5, -13, 7], [5, -12, 7], [0, -18, 8]] as const) {
    const cx = x + dx * s, cy = y + dy * s, rr = R * s;
    g.fillStyle = mix(P.forest, "#5A7058", k * 0.5); g.beginPath(); g.arc(cx, cy, rr, 0, 7); g.fill();
    g.fillStyle = mix(P.forestL, "#98A988", k * 0.4); g.beginPath(); g.arc(cx - rr * 0.18, cy - rr * 0.2, rr * 0.82, 0, 7); g.fill();
    g.fillStyle = mix("#A3B684", "#C9CFA0", k); g.beginPath(); g.arc(cx - rr * 0.35, cy - rr * 0.4, rr * 0.45, 0, 7); g.fill();
  }
}
function cypress(g: G, x: number, y: number, s: number): void {
  const h = 36 * s, w = 8 * s;
  g.fillStyle = "#5B432E"; g.fillRect(x - s, y - 3 * s, 2 * s, 4 * s);
  poly(g, [[x, y - h], [x - w, y - 2 * s], [x, y - 3 * s]], P.forestL);
  poly(g, [[x, y - h], [x, y - 3 * s], [x + w, y - 2 * s]], P.forestD);
}
function acacia(g: G, x: number, y: number, s: number): void {
  g.strokeStyle = "#6B4F36"; g.lineWidth = 2.2 * s; g.lineCap = "round";
  g.beginPath(); g.moveTo(x, y); g.lineTo(x, y - 10 * s); g.lineTo(x - 6 * s, y - 15 * s); g.moveTo(x, y - 10 * s); g.lineTo(x + 7 * s, y - 15 * s); g.stroke();
  g.fillStyle = P.forestD; g.beginPath(); g.ellipse(x, y - 15 * s, 16 * s, 6.5 * s, 0, 0, 7); g.fill();
  g.fillStyle = "#7E9456"; g.beginPath(); g.ellipse(x - 1.5 * s, y - 17 * s, 14 * s, 5 * s, 0, 0, 7); g.fill();
  g.fillStyle = "#A9BB78"; g.beginPath(); g.ellipse(x - 4 * s, y - 18.5 * s, 7 * s, 2.6 * s, 0, 0, 7); g.fill();
}
function treesA(g: G): void {
  ground(g, 5, P.grass, P.steppe); const r = rng(41);
  const kinds = (x: number, y: number, s: number, k: number): void => { if (k < 0.55) olive(g, x, y, s, k * 1.8); else if (k < 0.8) cypress(g, x, y, s); else acacia(g, x, y, s); };
  grove(g, r, 150, 150, 120, 70, 34, 21, kinds);
  grove(g, r, 330, 210, 80, 50, 16, 22, kinds);
  grove(g, r, 340, 90, 60, 40, 11, 22, kinds);
  scaleRef(g);
}
function conifer(g: G, x: number, y: number, s: number): void {
  g.fillStyle = "#4E3A28"; g.fillRect(x - 1.5, y - 4 * s, 3, 5 * s);
  for (let i = 0; i < 3; i++) {
    const by = y - 3 * s - i * 9 * s, w = (12 - i * 2.8) * s, hh = 14 * s;
    poly(g, [[x, by - hh], [x - w, by], [x, by + 2]], mix(P.forestL, "#8FB060", i * 0.25));
    poly(g, [[x, by - hh], [x, by + 2], [x + w, by]], mix(P.forestD, P.forest, i * 0.3));
  }
}
function treesB(g: G): void {
  ground(g, 5, P.grass, P.steppe); const r = rng(51);
  const f = (x: number, y: number, s: number): void => conifer(g, x, y, s);
  grove(g, r, 150, 150, 120, 70, 30, 24, f); grove(g, r, 330, 210, 80, 50, 14, 25, f); grove(g, r, 340, 90, 60, 40, 9, 25, f);
  scaleRef(g);
}
function paint(g: G, x: number, y: number, s: number, k: number): void {
  for (const [dx, dy, R] of [[-6, -10, 9], [6, -9, 9], [0, -17, 10], [-2, -6, 10]] as const) {
    const cx = x + dx * s, cy = y + dy * s, rr = R * s;
    const gr = g.createRadialGradient(cx - rr * 0.35, cy - rr * 0.4, rr * 0.1, cx, cy, rr);
    gr.addColorStop(0, mix("#C4CF7A", "#E3D58A", k)); gr.addColorStop(0.45, "#6B8F3A"); gr.addColorStop(1, "#2F4A1E");
    g.fillStyle = gr; g.beginPath(); g.arc(cx, cy, rr, 0, 7); g.fill();
  }
}
function treesC(g: G): void {
  ground(g, 5, P.grass, P.steppe); const r = rng(61);
  const f = (x: number, y: number, s: number, k: number): void => paint(g, x, y, s, k);
  grove(g, r, 150, 150, 120, 70, 24, 24, f); grove(g, r, 330, 210, 80, 50, 11, 25, f); grove(g, r, 340, 90, 60, 40, 8, 25, f);
  scaleRef(g);
}

const items: Array<[string, string, (g: G) => void]> = [
  ["M1 Paper-cut peaks", "Flat lit/shaded faces, jagged snow caps, long cast shadows, hazy back ranges. Strong silhouettes.", mountainsA],
  ["M2 Low-poly facets", "3D cones faceted by a light direction; each peak has real volume and its own shadow.", mountainsB],
  ["M3 Relief + cast shadows", "Heightmap with strong directional light, ray-cast shadows, snow only on the highest ridges.", mountainsC],
  ["T1 Flat species mix", "Olive, cypress and acacia in flat tones, no outlines, dark forest floor under groves.", treesA],
  ["T2 Faceted conifers", "Two-tone stacked triangles, hard silhouettes (cedar/cypress forest).", treesB],
  ["T3 Painterly masses", "Soft clumped canopy blobs with warm highlights (closest to the current look, but cleaner).", treesC],
];
const img = new Image();
img.onload = () => { infantry = img; render(); };
img.onerror = () => render();
img.src = import.meta.env.BASE_URL + "assets/unit_infantry_down.png";
function render(): void {
  const grid = document.getElementById("grid")!;
  grid.replaceChildren();
  for (const [title, desc, fn] of items) {
    const fig = document.createElement("figure");
    const cv = document.createElement("canvas"); cv.width = W; cv.height = H;
    fn(cv.getContext("2d")!);
    const cap = document.createElement("figcaption"); cap.innerHTML = `<b>${title}</b> — ${desc}`;
    fig.append(cv, cap); grid.append(fig);
  }
}
