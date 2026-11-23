import type { Graphics } from "pixi.js";
type RippleKind = "move" | "attack" | "gather" | "rally";
/** Short-lived combat and feedback effects (world pixels). Pure drawing: owns timers, draws into the Graphics it is given. */
export declare class Effects {
    private sparks;
    private dust;
    private ripples;
    hitSpark(x: number, y: number): void;
    dustPuff(x: number, y: number, big?: boolean): void;
    ripple(x: number, y: number, kind: RippleKind): void;
    /** sparks, dust and order ripples */
    draw(g: Graphics, now: number): void;
    /** An arrow with an arc in flight, or a melee swing, depending on the attacker. */
    attack(g: Graphics, ranged: boolean, x: number, y: number, tx: number, ty: number, now: number, id: number): void;
    /** Layered flame: dark red base, orange body, yellow core, additive glow and drifting embers; `wind` leans the tongues. */
    flame(g: Graphics, add: Graphics, x: number, y: number, now: number, seed: number, s: number, wind: [number, number]): void;
    /** A column of smoke leaning with the wind. */
    smoke(g: Graphics, x: number, y: number, now: number, seed: number, wind: [number, number], strength?: number): void;
    /** A rally flag with a dashed line to it, for a selected building. */
    rally(g: Graphics, bx: number, by: number, rx: number, ry: number, now: number): void;
}
export {};
