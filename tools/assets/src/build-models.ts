import { CLIENT_ASSETS, discoverModels, OUT, renderModel, writeIndex } from "./models-build";

const models = await discoverModels();
const ids = new Set<string>();
for (const m of models) {
  if (ids.has(m.id)) throw new Error(`duplicate model id ${m.id}`);
  ids.add(m.id);
  renderModel(m, [OUT, CLIENT_ASSETS]);
}
writeIndex([...ids], [OUT, CLIENT_ASSETS]);
console.log(`models: ${ids.size} rendered (${[...ids].join(", ")})`);
