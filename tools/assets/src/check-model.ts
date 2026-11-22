/** Render ONE model file: `pnpm --filter @hoj/assets check-model src/models/foo.ts`. Writes sheets to out/ and the client's public/assets. */
import { resolve } from "node:path";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { writeFileSync } from "node:fs";
import { Resvg } from "@resvg/resvg-js";
import { previewSvg } from "./model/sheet";
import { CLIENT_ASSETS, loadModels, OUT, renderModel, writeIndex } from "./models-build";

const file = process.argv[2];
if (!file) throw new Error("usage: check-model <path to model module>");
const models = await loadModels(resolve(file));
if (models.length === 0) throw new Error("no model exports found (need kind: 'unit' | 'building')");
for (const m of models) {
  const t0 = Date.now();
  const meta = renderModel(m, [OUT, CLIENT_ASSETS]);
  const pv = previewSvg(m);
  writeFileSync(join(OUT, `${m.id}.preview.png`), new Resvg(pv.svg, { fitTo: { mode: "width", value: pv.w } }).render().asPng());
  console.log(`${m.id}: ${m.kind}, frame ${JSON.stringify(meta.frame)}, rendered in ${Date.now() - t0} ms -> look at tools/assets/out/${m.id}.preview.png (rows: idle, walk x2, attack x2, die x2; columns: 8 directions) or http://localhost:5173/models.html`);
}

// keep the viewer's index in sync with models rendered one at a time
const idxFile = join(CLIENT_ASSETS, "models.json");
const have: string[] = existsSync(idxFile) ? (JSON.parse(readFileSync(idxFile, "utf8")) as string[]) : [];
writeIndex([...new Set([...have, ...models.map((m) => m.id)])], [CLIENT_ASSETS, OUT]);
