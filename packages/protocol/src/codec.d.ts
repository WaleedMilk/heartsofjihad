import type { SnapMsg } from "./index";
export declare function encodeSnap(m: SnapMsg): ArrayBuffer;
export declare function decodeSnap(buf: ArrayBuffer): SnapMsg;
