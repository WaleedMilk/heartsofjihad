/** Add a result against each named human opponent (win = you won, loss = they won). Draws are not counted. */
export declare function recordRivals(opponents: string[], won: boolean): void;
/** One short line for the lobby, or "" when you have never met. */
export declare function rivalLine(name: string): string;
