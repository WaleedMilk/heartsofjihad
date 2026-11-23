import type { Game } from "./game";
/**
 * The match-over screen (also shown, with "Keep watching", when your own Citadel falls but the match goes on).
 * Contract: `frame()` is called every render frame; it must render a given state ONCE (so its buttons stay
 * clickable), never re-create the DOM every frame. Menus owner: restyle freely (endscreen.ts + style/menus.css).
 */
export interface EndScreen {
    frame(): void;
}
export declare function createEndScreen(game: Game): EndScreen;
