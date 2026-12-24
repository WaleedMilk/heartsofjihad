import { type BotLevel } from "@hoj/sim";
export interface OnlineChoice {
    room: string;
    name: string;
}
export interface GameSetup {
    /** set when the player chose to host or join an online room instead of playing offline */
    online?: OnlineChoice;
    map: string;
    players: number;
    /** AI difficulty per player index (index 0 is the human, ignored) */
    levels: BotLevel[];
    /** commander per player index; null = none */
    commanders: Array<string | null>;
    /** map events */
    flood: boolean;
    storm: boolean;
    /** false = nothing can be set alight */
    fire?: boolean;
    /** Regicide mutator, and per-seat speed handicap in percent */
    regicide?: boolean;
    koth?: boolean;
    handicaps?: number[];
    /** team per player index (equal numbers are allies) */
    teams?: number[];
    /** the guided first match */
    tutorial?: boolean;
}
/** The pre-game menus: title screen, then one-screen match setup (map, seats, rules) or the online join form. Resolves when a match is chosen. */
export declare function runSetup(initial: {
    map: string;
    players: number;
}): Promise<GameSetup>;
