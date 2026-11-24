// ZzFX parameter sets for Age of Sultanate.
// Order: [volume, randomness, frequency, attack, sustain, release, shape, shapeCurve,
//         slide, deltaSlide, pitchJump, pitchJumpTime, repeatTime, noise, modulation,
//         bitCrush, delay, sustainVolume, decay, tremolo]
// Shapes: 0 sine, 1 triangle, 2 sawtooth, 3 tangent, 4 noise.
// Historical-medieval palette: woody, metallic and noisy textures. Only `laser` and
// `missile` (missileLaunch) are fantasy easter-egg sounds and lean whooshing.

export type SfxName =
  | "click"
  | "select"
  | "order"
  | "build"
  | "trainDone"
  | "coin"
  | "chop"
  | "sword"
  | "arrow"
  | "death"
  | "bridgeBurn"
  | "ignite"
  | "collapse"
  | "sweep"
  | "ababil"
  | "ability"
  | "missileLaunch"
  | "blast"
  | "laser"
  | "floodWarn"
  | "flood"
  | "stormWarn"
  | "alert"
  | "error"
  | "win"
  | "lose"
  | "spearTap"
  | "shieldTap"
  | "toolClink"
  | "bowCreak"
  | "hoofClop"
  | "boatCreak"
  | "splash"
  | "timberGroan"
  | "citadelHit";

export const SFX: Record<SfxName, number[]> = {
  // Very short dry wood tick, like a fingernail on a table. UI feedback for button presses.
  click: [0.35, 0, 520, 0, 0.002, 0.03, 1, 0, -20, 0, 0, 0, 0, 0.1],

  // Soft higher wooden knock, a little rounder than click. Unit or building selection.
  select: [0.35, 0.05, 300, 0, 0.004, 0.06, 1, 0.4, 0, 0, 0, 0, 0, 0.45],

  // Short brass-ish horn call with an upward slide. Acknowledging a move or attack order.
  order: [0.45, 0.05, 210, 0, 0.02, 0.08, 4, 0.5, 0, 0, 0, 0, 0, 0.55],

  // Pair of hammer thunks on timber: low noisy knocks repeated twice. Construction starting or progressing.
  build: [0.6, 0.05, 180, 0.005, 0.05, 0.12, 4, 0, 0, 0, 0, 0, 0.18, 0.6, 0, 0, 0, 0, 0.2],

  // Bright two-note bell chime, warm and rounded. A unit or building finished training.
  trainDone: [0.5, 0, 523, 0.01, 0.2, 0.4, 1, 0.6, 0, 0, 0, 0, 0, 0, 0.2],

  // Tiny metallic clink with a quick pitch hop up. Gold income.
  coin: [0.3, 0.1, 1250, 0, 0.005, 0.09, 2, 0.2, 0, 0, 300, 0.02, 0.05, 0.35],

  // Woody axe thock: noisy, short, with a decaying low body. Wood gathering.
  chop: [0.6, 0.05, 200, 0, 0.01, 0.1, 4, 0.8, 0, 0, 0, 0, 0, 0.7],

  // Steel clang on a blade strike: sawtooth ring with a noise bite and quick falloff. Melee hit.
  sword: [0.5, 0.05, 900, 0, 0.02, 0.3, 2, 0.3, -40, 0, 0, 0, 0, 0.6],

  // Bowstring twang followed by a short downward whistle. Ranged attack launching.
  arrow: [0.4, 0, 600, 0.02, 0.08, 0.2, 0, 1, -300, 0, 0, 0, 0, 0.2],

  // Low dull groan that sags downward and fades. A unit falling.
  death: [0.6, 0, 160, 0.02, 0.2, 0.5, 2, 1, -40, 0, 0, 0, 0, 0.3],

  // Crackling low fire with a rough texture and a long tail. A bridge catching fire and burning.
  bridgeBurn: [0.6, 0, 90, 0.01, 0.3, 0.5, 4, 0, 0, 0, 0, 0, 0, 1],

  // Quick whoomph with a bit of rising hiss. Something catching fire.
  ignite: [0.5, 0, 300, 0.005, 0.05, 0.2, 4, 0, 200, 0, 0, 0, 0, 0.5],

  // Long heavy rumble of timber and stone sinking down. A building collapsing.
  collapse: [0.7, 0, 120, 0.02, 0.4, 0.8, 4, 0, -30, 0, 0, 0, 0, 1],

  // Airy swish that rises then fades, like a broom or wind across grass. Area sweep or a wide command.
  sweep: [0.4, 0, 400, 0.1, 0.1, 0.3, 4, 0, 0, 0, 0, 0, 0, 0.9],

  // Flock of small birds: a fast chirp cluster with a flutter. Ababil bird swarm.
  ababil: [0.45, 0, 1400, 0, 0.02, 0.05, 0, 0, 200, 0, 600, 0.03, 0.1, 0.1, 0.3],

  // Rising war-cry like a short chanted horn tone. Hero or commander ability activated.
  ability: [0.5, 0, 440, 0.05, 0.15, 0.3, 2, 0.4, 300, 0, 0, 0, 0, 0],

  // Energetic fantasy whoosh with a fizzing noise rise and fast slide up. Easter-egg missile launch.
  missileLaunch: [0.6, 0, 200, 0.01, 0.2, 0.4, 4, 0.5, 600, 0, 0, 0, 0, 0.7],

  // Heavy low thud with a broad noise burst and long decay. Explosion from fire or siege.
  blast: [0.7, 0.1, 80, 0, 0.05, 0.6, 4, 1, -20, 0, 0, 0, 0, 1],

  // Fantasy energy zap: fast downward sweep with a buzzing modulation. Easter-egg laser weapon.
  laser: [0.5, 0, 1600, 0, 0.05, 0.2, 0, 1, -1200, 0, 0, 0, 0, 0, 30],

  // Two-tone warbling alarm, insistent but not shrill. Flood incoming warning.
  floodWarn: [0.5, 0, 400, 0.02, 0.2, 0.2, 1, 0, 0, 0, 0, 0, 0.3, 0, 14],

  // Rushing water hiss with a slow swell and a gurgle tail. Flood in progress.
  flood: [0.5, 0, 250, 0.2, 0.4, 0.5, 4, 0, 0, 0, 0, 0, 0, 0.8],

  // Low drum-like rumble with a slow brass swell. Storm approaching warning.
  stormWarn: [0.5, 0, 220, 0.05, 0.2, 0.4, 2, 1, 0, 0, 0, 0, 0, 0.1],

  // Two wooden bell strikes in quick succession. General attention alert.
  alert: [0.6, 0.05, 105, 0, 0.03, 0.2, 4, 0.7, 0, 0, 0, 0, 0.16, 0.4],

  // Low buzzy thunk with a dull sawtooth edge. Invalid action or command rejected.
  error: [0.4, 0, 140, 0, 0.05, 0.15, 2, 1, 0, 0, 0, 0, 0, 0.1],

  // Short rising triangle arpeggio, celebratory and clean. Victory.
  win: [0.6, 0, 392, 0.01, 0.1, 0.3, 1, 0.5, 0, 0, 300, 0.15, 0, 0],

  // Falling sawtooth phrase that drops and fades. Defeat.
  lose: [0.6, 0, 330, 0.02, 0.2, 0.5, 2, 0.8, -200, 0, 0, 0, 0, 0.1],

  // Role acknowledgement sounds (non-verbal): spear tap on wood, shield thump, tool clink, bow creak, boat creak, splash, timber groan.
  spearTap: [0.5, 0.05, 320, 0, 0.01, 0.09, 4, 0.6, -10, 0, 0, 0, 0, 0.5],
  shieldTap: [0.55, 0.05, 180, 0, 0.01, 0.12, 4, 0.7, 0, 0, 0, 0, 0, 0.8],
  toolClink: [0.4, 0.05, 1400, 0, 0.01, 0.12, 1, 0, 0, 0, 300, 0.02, 0.08, 0.05],
  bowCreak: [0.3, 0.05, 140, 0.05, 0.12, 0.15, 2, 1, 40, 0, 0, 0, 0, 0.5],
  hoofClop: [0.5, 0.05, 110, 0, 0.01, 0.07, 4, 0.8, 0, 0, 0, 0, 0, 0.7], // replaced by a 3-clop sequence below
  boatCreak: [0.35, 0.05, 90, 0.1, 0.25, 0.3, 2, 1, -15, 0, 0, 0, 0, 0.4, 6],
  splash: [0.4, 0, 600, 0.02, 0.1, 0.35, 4, 0, -100, 0, 0, 0, 0, 0.9],
  timberGroan: [0.5, 0, 70, 0.15, 0.4, 0.5, 2, 1, -10, 0, 0, 0, 0, 0.3, 3],
  citadelHit: [0.6, 0.05, 70, 0, 0.04, 0.4, 4, 0.8, -8, 0, 0, 0, 0, 0.9],
};

/** Extra variations per frequent event; the engine picks randomly among SFX[name] and these. */
export const SFX_VARIANTS: Partial<Record<SfxName, number[][]>> = {
  sword: [
    [0.5, 0.08, 1250, 0, 0.015, 0.25, 2, 0.4, -60, 0, 0, 0, 0, 0.5],
    [0.45, 0.05, 700, 0, 0.03, 0.35, 1, 0.3, -30, 0, 0, 0, 0, 0.7],
  ],
  arrow: [
    [0.35, 0.05, 780, 0.01, 0.06, 0.18, 0, 1, -400, 0, 0, 0, 0, 0.3],
    [0.4, 0.05, 520, 0.02, 0.1, 0.22, 1, 0.8, -250, 0, 0, 0, 0, 0.15],
  ],
  death: [
    [0.55, 0.05, 200, 0.02, 0.15, 0.55, 2, 1, -50, 0, 0, 0, 0, 0.4],
    [0.55, 0.05, 130, 0.03, 0.25, 0.6, 1, 1, -30, 0, 0, 0, 0, 0.25],
  ],
  select: [
    [0.35, 0.05, 340, 0, 0.004, 0.06, 1, 0.4, 0, 0, 0, 0, 0, 0.4],
    [0.35, 0.05, 260, 0, 0.004, 0.07, 1, 0.4, 0, 0, 0, 0, 0, 0.5],
  ],
  order: [
    [0.45, 0.05, 250, 0, 0.02, 0.07, 4, 0.5, 0, 0, 0, 0, 0, 0.5],
    [0.45, 0.05, 180, 0, 0.02, 0.09, 4, 0.5, 0, 0, 0, 0, 0, 0.6],
  ],
  click: [
    [0.35, 0, 600, 0, 0.002, 0.03, 1, 0, -25, 0, 0, 0, 0, 0.12],
    [0.35, 0, 450, 0, 0.002, 0.03, 1, 0, -15, 0, 0, 0, 0, 0.08],
  ],
  build: [
    [0.6, 0.05, 150, 0.005, 0.05, 0.12, 4, 0, 0, 0, 0, 0, 0.22, 0.6, 0, 0, 0, 0, 0.2],
    [0.6, 0.05, 220, 0.005, 0.04, 0.1, 4, 0, 0, 0, 0, 0, 0.15, 0.5, 0, 0, 0, 0, 0.2],
  ],
  chop: [
    [0.6, 0.05, 160, 0, 0.01, 0.12, 4, 0.8, 0, 0, 0, 0, 0, 0.7],
    [0.55, 0.05, 240, 0, 0.01, 0.09, 4, 0.8, 0, 0, 0, 0, 0, 0.6],
  ],
  spearTap: [[0.5, 0.05, 260, 0, 0.01, 0.1, 4, 0.6, -10, 0, 0, 0, 0, 0.6]],
  toolClink: [[0.4, 0.05, 1700, 0, 0.01, 0.1, 1, 0, 0, 0, 200, 0.02, 0.08, 0.05]],
};

export interface SfxSeqNote { at: number; p: number[]; gain?: number }

/**
 * Multi-layer / multi-note sounds. When a name is listed here the sequence is mixed into one buffer
 * (note onsets in seconds) instead of using SFX[name] / SFX_VARIANTS.
 */
export const SFX_SEQUENCES: Partial<Record<SfxName, SfxSeqNote[]>> = {
  // A finished unit: soft wood knock then two plucked-string notes (oud-like: short sawtooth with a little noise), not a bell.
  trainDone: [
    { at: 0, p: [0.4, 0.05, 260, 0, 0.01, 0.07, 4, 0.5, 0, 0, 0, 0, 0, 0.5] },
    { at: 0.06, p: [0.3, 0.03, 392, 0, 0.02, 0.16, 2, 0.4, 0, 0, 0, 0, 0, 0.12] },
    { at: 0.17, p: [0.3, 0.03, 523, 0, 0.02, 0.22, 2, 0.4, 0, 0, 0, 0, 0, 0.12] },
  ],
  // Victory: rising Hijaz-flavoured phrase D F# G A D' with a bright octave shimmer on the last note.
  win: [
    { at: 0, p: [0.3, 0, 293.66, 0.01, 0.1, 0.25, 2, 0.4, 0, 0, 0, 0, 0, 0.1] },
    { at: 0.16, p: [0.3, 0, 369.99, 0.01, 0.1, 0.25, 2, 0.4, 0, 0, 0, 0, 0, 0.1] },
    { at: 0.32, p: [0.3, 0, 392, 0.01, 0.1, 0.25, 2, 0.4, 0, 0, 0, 0, 0, 0.1] },
    { at: 0.48, p: [0.3, 0, 440, 0.01, 0.12, 0.3, 2, 0.4, 0, 0, 0, 0, 0, 0.1] },
    { at: 0.68, p: [0.5, 0, 587.33, 0.01, 0.35, 0.8, 2, 0.4, 0, 0, 0, 0, 0, 0.1] },
    { at: 0.68, p: [0.3, 0, 293.66, 0.02, 0.35, 0.8, 0, 1] },
    { at: 0.68, p: [0.18, 0, 1174.66, 0.01, 0.2, 0.7, 0, 1], gain: 0.8 },
  ],
  // Defeat: slow falling phrase A G F E ... settling on a low D with a rough sawtooth tail.
  lose: [
    { at: 0, p: [0.3, 0, 440, 0.02, 0.18, 0.3, 2, 0.5, 0, 0, 0, 0, 0, 0.12] },
    { at: 0.3, p: [0.3, 0, 392, 0.02, 0.18, 0.3, 2, 0.5, 0, 0, 0, 0, 0, 0.12] },
    { at: 0.6, p: [0.3, 0, 329.63, 0.02, 0.2, 0.35, 2, 0.5, 0, 0, 0, 0, 0, 0.12] },
    { at: 0.95, p: [0.3, 0, 293.66, 0.03, 0.4, 0.9, 2, 0.5, 0, 0, 0, 0, 0, 0.12] },
    { at: 0.95, p: [0.3, 0, 146.83, 0.05, 0.5, 1, 2, 1, -0.2] },
  ],
  // Horn blast: two long brassy blasts a fifth apart (low and a touch nasal). Flood incoming.
  floodWarn: [
    { at: 0, p: [0.4, 0, 165, 0.07, 0.5, 0.3, 2, 0.7] },
    { at: 0, p: [0.22, 0, 247, 0.09, 0.5, 0.3, 2, 0.7] },
    { at: 0.95, p: [0.4, 0, 196, 0.07, 0.6, 0.4, 2, 0.7] },
    { at: 0.95, p: [0.22, 0, 294, 0.09, 0.6, 0.4, 2, 0.7] },
  ],
  // Long slow rumble with a sub swell and a gritty upper layer. Storm approaching.
  stormWarn: [
    { at: 0, p: [0.5, 0, 60, 0.5, 1.2, 0.8, 4, 0, 0, 0, 0, 0, 0.3, 1, 0, 0, 0, 1, 0, 0.6] },
    { at: 0, p: [0.3, 0, 45, 0.6, 1.1, 0.8, 0, 1] },
    { at: 0.3, p: [0.2, 0, 400, 0.8, 0.8, 0.8, 4, 0, 0, 0, 0, 0, 0, 0.9] },
  ],
  // Weighty flood: deep surge, hissing wash, sub tail.
  flood: [
    { at: 0, p: [0.55, 0, 70, 0.3, 0.9, 0.8, 4, 0, 0, 0, 0, 0, 0, 1] },
    { at: 0.1, p: [0.35, 0, 300, 0.4, 0.8, 0.7, 4, 0, 0, 0, 0, 0, 0, 0.9] },
    { at: 0.8, p: [0.3, 0, 55, 0.2, 0.4, 0.6, 0, 1, -0.1] },
  ],
  // Heavy blast: noise thud, sub boom, short high crack.
  blast: [
    { at: 0, p: [0.7, 0.1, 80, 0, 0.05, 0.6, 4, 1, -20, 0, 0, 0, 0, 1] },
    { at: 0, p: [0.55, 0, 60, 0, 0.1, 0.7, 0, 1, -0.1] },
    { at: 0.02, p: [0.3, 0, 1200, 0, 0.01, 0.12, 4, 0, 0, 0, 0, 0, 0, 1] },
  ],
  // Citadel struck: deep stone boom, a short rubble crack and a low timber groan.
  citadelHit: [
    { at: 0, p: [0.6, 0.05, 60, 0, 0.05, 0.5, 0, 1, -0.2] },
    { at: 0, p: [0.5, 0.08, 95, 0, 0.03, 0.3, 4, 0.8, 0, 0, 0, 0, 0, 0.9] },
    { at: 0.05, p: [0.25, 0.1, 700, 0, 0.01, 0.1, 4, 0, 0, 0, 0, 0, 0, 1] },
  ],
  // Three hoof clops (galloping-ish).
  hoofClop: [
    { at: 0, p: [0.5, 0.05, 110, 0, 0.01, 0.07, 4, 0.8, 0, 0, 0, 0, 0, 0.7] },
    { at: 0.11, p: [0.45, 0.05, 140, 0, 0.01, 0.07, 4, 0.8, 0, 0, 0, 0, 0, 0.7] },
    { at: 0.22, p: [0.5, 0.05, 115, 0, 0.01, 0.07, 4, 0.8, 0, 0, 0, 0, 0, 0.7] },
  ],
};
