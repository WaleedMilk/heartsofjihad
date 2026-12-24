import type { SnapMsg } from "./index";

/**
 * Binary framing for snapshots: u32 header length, JSON header (scalars + array lengths), then the typed
 * arrays back to back, each padded to 4 bytes. Roughly 3x smaller than JSON and no parsing of big arrays.
 */
const ARRAYS = ["units", "buildings", "tiles", "roads", "res", "pop", "points", "veins", "heroes", "vis"] as const;
type ArrayKey = (typeof ARRAYS)[number];
const CTORS: Record<ArrayKey, { new (b: ArrayBuffer, o: number, n: number): ArrayBufferView; BYTES_PER_ELEMENT: number }> = {
  units: Float32Array, buildings: Float32Array, tiles: Int32Array, roads: Int32Array, res: Float32Array,
  pop: Int32Array, points: Float32Array, veins: Float32Array, heroes: Float32Array, vis: Uint8Array,
};
const pad4 = (n: number): number => (n + 3) & ~3;

export function encodeSnap(m: SnapMsg): ArrayBuffer {
  const header = JSON.stringify({ tick: m.tick, viewer: m.viewer, winner: m.winner, leader: m.leader, out: m.out, upg: m.upg, pw: m.pw, bz: m.bz, hold: m.hold, wind: m.wind, events: m.events, env: m.env, report: m.report, lens: ARRAYS.map((k) => m[k].length) });
  const hb = new TextEncoder().encode(header);
  const hdr = pad4(4 + hb.length);
  let total = hdr;
  for (const k of ARRAYS) total += pad4(m[k].byteLength);
  const out = new ArrayBuffer(total);
  const bytes = new Uint8Array(out);
  new DataView(out).setUint32(0, hb.length, true);
  bytes.set(hb, 4);
  let o = hdr;
  for (const k of ARRAYS) {
    const a = m[k];
    bytes.set(new Uint8Array(a.buffer, a.byteOffset, a.byteLength), o);
    o += pad4(a.byteLength);
  }
  return out;
}

export function decodeSnap(buf: ArrayBuffer): SnapMsg {
  const hl = new DataView(buf).getUint32(0, true);
  const head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, hl))) as { tick: number; viewer: number; winner: number; leader: number; out?: number[]; upg?: number[]; pw?: number[]; bz?: number[]; hold: number[]; wind: [number, number]; events: SnapMsg["events"]; env: SnapMsg["env"]; report?: SnapMsg["report"]; lens: number[] };
  let o = pad4(4 + hl);
  const arr: Record<string, ArrayBufferView> = {};
  ARRAYS.forEach((k, i) => {
    const C = CTORS[k];
    const n = head.lens[i]!;
    // copy so the result owns aligned memory regardless of where the frame sat in the socket buffer
    const copy = new Uint8Array(n * C.BYTES_PER_ELEMENT);
    copy.set(new Uint8Array(buf, o, n * C.BYTES_PER_ELEMENT));
    arr[k] = new C(copy.buffer, 0, n);
    o += pad4(n * C.BYTES_PER_ELEMENT);
  });
  return { t: "snap", tick: head.tick, viewer: head.viewer, winner: head.winner, leader: head.leader, out: head.out ?? [], upg: head.upg ?? [], pw: head.pw ?? [], bz: head.bz ?? [], hold: head.hold, wind: head.wind, events: head.events, env: head.env, ...(head.report ? { report: head.report } : {}), ...arr } as unknown as SnapMsg;
}
