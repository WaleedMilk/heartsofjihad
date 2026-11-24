import { describe, expect, it } from "vitest";
import { decodeSnap, encodeSnap } from "@hoj/protocol";
import { snapshotFor, worldFromMap } from "@hoj/sim";
import { mapFrom, rows } from "../../../packages/sim/test/helpers";

describe("snapshot codec", () => {
  it("carries the crown leader and King of the Hill time over the wire", () => {
    const w = worldFromMap(mapFrom(rows(20, 20)), 1, 2, { koth: true });
    w.leader = 1;
    w.hold[0] = 42;
    const back = decodeSnap(encodeSnap({ t: "snap", ...snapshotFor(w, 0) } as never));
    expect(back.leader).toBe(1);
    expect(back.hold[0]).toBe(42);
  });
});
