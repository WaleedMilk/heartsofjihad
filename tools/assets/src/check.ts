/** Check ONE asset module: `pnpm --filter @hoj/assets check src/assets/foo.ts`. Used by asset-artist agents. */
import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { loadSpecs, OUT_DIR, splitTeam } from "./pipeline";
import { coverage, render } from "./render";

const file = process.argv[2];
if (!file) throw new Error("usage: check <path to asset module>");
mkdirSync(OUT_DIR, { recursive: true });
const specs = await loadSpecs(resolve(file));
if (specs.length === 0) throw new Error("no AssetSpec exports found");
let bad = 0;
for (const a of specs) {
  const svg = a.svg();
  const { mask } = splitTeam(svg);
  const r = render(svg, 2);
  const cov = coverage(r.rgba);
  const ok = cov > 0.12 && cov < 0.85;
  if (!ok) bad++;
  writeFileSync(join(OUT_DIR, `${a.id}.svg`), svg);
  writeFileSync(join(OUT_DIR, `${a.id}.preview.png`), r.png);
  console.log(`${a.id}: ${r.width}x${r.height}, coverage ${(cov * 100).toFixed(0)}% ${ok ? "OK" : "FAIL (need 12-85%)"}, team region: ${mask ? "yes" : "NO (add team(...))"}`);
}
process.exit(bad ? 1 : 0);
