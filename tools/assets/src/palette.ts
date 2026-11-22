/** Shared palette. See docs/STYLE_GUIDE.md. Team-coloured regions use TEAM_MASK and are tinted at runtime. */
export const PAL = {
  outline: "#2a1d12",
  skin: "#c8956a",
  cloth: "#d9c9a3",
  clothShade: "#b3a07a",
  leather: "#7a5230",
  metal: "#9aa3a8",
  metalShade: "#6b7479",
  wood: "#8a5a2b",
  woodShade: "#5e3c1b",
  sand: "#d8bf84",
  stone: "#b9ae98",
  stoneShade: "#8c836f",
  /** pure white-ish region the client multiplies by the player colour */
  TEAM_MASK: "#ffffff",
} as const;
export const OUTLINE_W = 1.5;
export const LIGHT_DIR = "top-left";
