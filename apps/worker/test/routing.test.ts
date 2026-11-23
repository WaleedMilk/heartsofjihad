import { describe, expect, it } from "vitest";
import worker, { type Env } from "../src/index";

function env(seen: string[]): Env {
  return {
    ROOM: {} as DurableObjectNamespace,
    ASSETS: { fetch: async (r: Request) => { seen.push(new URL(r.url).pathname); return new Response("ok"); } } as unknown as Fetcher,
  };
}

describe("/war prefix routing", () => {
  it("looks fallback requests up under /war (where the build puts the files) and marks them noindex", async () => {
    const seen: string[] = [];
    const res = await worker.fetch(new Request("https://cordobatech.ca/war/assets/toon/manifest.json"), env(seen));
    expect(seen).toEqual(["/war/assets/toon/manifest.json"]);
    expect(res.headers.get("X-Robots-Tag")).toContain("noindex");
  });
  it("redirects bare /war to /war/", async () => {
    const seen: string[] = [];
    const r = await worker.fetch(new Request("https://cordobatech.ca/war?room=ABCD"), env([]));
    expect(r.status).toBe(301);
    expect(r.headers.get("Location")).toBe("https://cordobatech.ca/war/?room=ABCD");
  });
});
