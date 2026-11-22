/** Dev page: plays every rendered model's animations in all 8 directions, with team tint. /models.html */
interface Meta { id: string; kind: "unit" | "building"; frame: number | [number, number]; cols: number; rows: number; anims?: Record<string, { n: number; fps: number }>; dirs?: number; feet: number }
const ANIMS = ["idle", "walk", "attack", "die"];
const COLORS = ["#e24b3b", "#3b7de2", "#e2c23b", "#3bb85a"];
let anim = "walk";
let colorIdx = 0;
let zoom = 1;

const load = (src: string): Promise<HTMLImageElement> => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; });

const bar = document.getElementById("bar")!;
const out = document.getElementById("out")!;
function renderBar(): void {
  bar.innerHTML = [...ANIMS.map((a) => `<button data-a="${a}" class="${a === anim ? "on" : ""}">${a}</button>`), `<span>&nbsp;team:</span>`, ...COLORS.map((c, i) => `<button data-c="${i}" class="${i === colorIdx ? "on" : ""}" style="background:${c}">&nbsp;</button>`), `<span>&nbsp;zoom:</span>`, ...[0.5, 1, 2].map((z) => `<button data-z="${z}" class="${z === zoom ? "on" : ""}">${z}x</button>`)].join("");
}
bar.addEventListener("click", (e) => {
  const d = (e.target as HTMLElement).closest("button")?.dataset;
  if (!d) return;
  if (d["a"]) anim = d["a"];
  if (d["c"]) colorIdx = Number(d["c"]);
  if (d["z"]) zoom = Number(d["z"]);
  renderBar();
  build();
});

interface Entry { meta: Meta; base: HTMLImageElement; team: HTMLImageElement }
const entries: Entry[] = [];
const tintCv = document.createElement("canvas");

function drawFrame(g: CanvasRenderingContext2D, e: Entry, sx: number, sy: number, sw: number, sh: number, dx: number, dy: number, dw: number, dh: number): void {
  g.drawImage(e.base, sx, sy, sw, sh, dx, dy, dw, dh);
  tintCv.width = sw; tintCv.height = sh;
  const t = tintCv.getContext("2d")!;
  t.globalCompositeOperation = "source-over";
  t.clearRect(0, 0, sw, sh);
  t.fillStyle = COLORS[colorIdx]!;
  t.fillRect(0, 0, sw, sh);
  t.globalCompositeOperation = "multiply";
  t.drawImage(e.team, sx, sy, sw, sh, 0, 0, sw, sh);
  t.globalCompositeOperation = "destination-in";
  t.drawImage(e.team, sx, sy, sw, sh, 0, 0, sw, sh);
  g.drawImage(tintCv, 0, 0, sw, sh, dx, dy, dw, dh);
}

let raf = 0;
function build(): void {
  cancelAnimationFrame(raf);
  out.replaceChildren();
  const cvs: Array<{ e: Entry; cv: HTMLCanvasElement; d: number }> = [];
  for (const e of entries) {
    const h = document.createElement("h2");
    h.textContent = `${e.meta.id} (${e.meta.kind})`;
    out.append(h);
    const row = document.createElement("div");
    row.className = "row";
    out.append(row);
    if (e.meta.kind === "unit") {
      const f = e.meta.frame as number;
      for (let d = 0; d < 8; d++) {
        const cv = document.createElement("canvas");
        cv.width = f * 0.5 * zoom * 2; cv.height = f * 0.5 * zoom * 2;
        cv.style.width = `${f * 0.5 * zoom}px`; cv.style.height = `${f * 0.5 * zoom}px`;
        row.append(cv);
        cvs.push({ e, cv, d });
      }
    } else {
      const [w, hh] = e.meta.frame as [number, number];
      const cv = document.createElement("canvas");
      cv.width = w * zoom; cv.height = hh * zoom;
      cv.style.width = `${(w * zoom) / 2}px`; cv.style.height = `${(hh * zoom) / 2}px`;
      row.append(cv);
      cvs.push({ e, cv, d: 0 });
    }
  }
  const t0 = performance.now();
  const tick = (): void => {
    const now = performance.now();
    for (const { e, cv, d } of cvs) {
      const g = cv.getContext("2d")!;
      g.clearRect(0, 0, cv.width, cv.height);
      if (e.meta.kind === "unit") {
        const f = e.meta.frame as number;
        const a = e.meta.anims![anim]!;
        const ai = ANIMS.indexOf(anim);
        let fr = Math.floor(((now - t0) / 1000) * a.fps) % a.n;
        if (anim === "die") fr = Math.min(a.n - 1, Math.floor((((now - t0) / 1000) * a.fps) % (a.n + 6)));
        drawFrame(g, e, fr * f, (ai * 8 + d) * f, f, f, 0, 0, cv.width, cv.height);
      } else {
        const [w, hh] = e.meta.frame as [number, number];
        drawFrame(g, e, 0, 0, w, hh, 0, 0, cv.width, cv.height);
      }
    }
    raf = requestAnimationFrame(tick);
  };
  tick();
}

async function main(): Promise<void> {
  const ids = (await (await fetch(import.meta.env.BASE_URL + "assets/models.json")).json()) as string[];
  for (const id of ids) {
    const [meta, base, team] = await Promise.all([fetch(`${import.meta.env.BASE_URL}assets/${id}.json`).then((r) => r.json() as Promise<Meta>), load(`${import.meta.env.BASE_URL}assets/${id}.png`), load(`${import.meta.env.BASE_URL}assets/${id}_team.png`)]);
    entries.push({ meta, base, team });
  }
  renderBar();
  build();
}
void main();
