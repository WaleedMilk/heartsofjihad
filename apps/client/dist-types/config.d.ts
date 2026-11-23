import { type UnitKind } from "@hoj/sim";
export declare const TILE = 32;
export declare const TEAM_COLORS: readonly [14830395, 3898850, 14860859, 3913818, 10898402, 14844731];
export declare const TEAM_NAMES: readonly ["Red", "Blue", "Gold", "Green", "Purple", "Orange"];
export declare const SPRITE_SCALE = 0.5;
export declare const BUILDING_LABEL: Record<string, string>;
/** "#rrggbb" for a 0xrrggbb number (team colours, canvas fills). */
export declare const hexColor: (n: number) => string;
export declare const KIND_LABEL: Record<UnitKind, string>;
/** Minimap and map-preview tile colours. */
export declare const TILE_COLOR: Record<number, string>;
