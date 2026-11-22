import { copyFileSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { discover, OUT_DIR, splitTeam } from "./pipeline";
import { coverage, render } from "./render";

const CLIENT_PUBLIC = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..", "apps", "client", "public", "assets");
mkdirSync(OUT_DIR, { recursive: true });
mkdirSync(CLIENT_PUBLIC, { recursive: true });

const specs = await discover();
const ids = new Set<string>();
const rows: string[] = [];
let failed = 0;
for (const a of specs) {
  if (ids.has(a.id)) throw new Error(`duplicate asset id ${a.id}`);
  ids.add(a.id);
  const svg = a.svg();
  const { base, mask } = splitTeam(svg);
  const full = render(svg, 2);
  const cov = coverage(full.rgba);
  const ok = cov > 0.12 && cov < 0.85;
  if (!ok) failed++;
  writeFileSync(join(OUT_DIR, `${a.id}.svg`), svg);
  writeFileSync(join(OUT_DIR, `${a.id}.png`), render(base, 2).png);
  copyFileSync(join(OUT_DIR, `${a.id}.png`), join(CLIENT_PUBLIC, `${a.id}.png`));
  if (mask) {
    writeFileSync(join(OUT_DIR, `${a.id}_team.png`), render(mask, 2).png);
    copyFileSync(join(OUT_DIR, `${a.id}_team.png`), join(CLIENT_PUBLIC, `${a.id}_team.png`));
  }
  rows.push(
    `<figure style="display:inline-block;margin:8px;text-align:center;font:12px system-ui"><img src="${a.id}.svg" width="128" style="background:#8a7a55"><figcaption>${a.id}<br>coverage ${(cov * 100).toFixed(0)}% ${ok ? "OK" : "FAIL"}${mask ? " +team" : ""}</figcaption></figure>`,
  );
}
writeFileSync(join(OUT_DIR, "contact-sheet.html"), `<!doctype html><meta charset=utf-8><title>Contact sheet</title><body style="background:#2b251c;color:#eee">${rows.join("")}</body>`);
console.log(`assets: ${specs.length} built, ${failed} failed -> ${OUT_DIR}/contact-sheet.html`);
if (failed) process.exit(1);
