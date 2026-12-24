import {
  ALL_COMMANDER_IDS, COMMANDERS, HERO_FX, POINT_FLOATS, POINT_KINDS, POINTS, unitDef,
  TERRITORY, VEINS, ECONOMY,
  BUILDING_FLOATS, BUILDING_KINDS, BUILDINGS, canPlace, computeTerritory, countOwned, settleAllows, sourcesOf, territoryAllows, unitCapFromTiles, type TSource, FLAG, BFLAG, isForest, stormCovers, T, UNIT_FLOATS, UNIT_KINDS, UNITS,
  UPGRADE_IDS, buildingMaxHp, commanderIdOf, QUEUE_BASE, type BuildingKind, type CommanderId, type UnitKind,
} from "@hoj/sim";
import { unpackMask, type MapData, type SnapMsg } from "@hoj/protocol";
import { Application, Container, Graphics, Sprite, Text, Texture } from "pixi.js";
import { hash01, makeTreeArt, placeTrees, type TreeArt, type TreeSpot } from "./art";
import { audio } from "./audio";
import { Ambient } from "./ambient";
import { Camera } from "./camera";
import { Effects } from "./fx";
import { SPRITE_SCALE, TEAM_COLORS, TEAM_NAMES, TILE } from "./config";
import { esc } from "./menus/parts";
import { dirFor, loadToon, type Anim, type Dir, type Toon, type ToonUnit } from "./toon";
import { drawPointArt, drawPointGround } from "./pointsRender";
import { bakeTerrain, type MapTheme, ELEV_PX, elevationAt, PX, raisedGrid } from "./terrainRender";

/** Bracing up or braced (a spearman or shieldman that is digging in or dug in): the state the Brace button toggles. */
export const isBraced = (u: { flags: number }): boolean => (u.flags & (FLAG.dugIn | FLAG.digging)) !== 0;

export interface UView {
  id: number; owner: number; kind: UnitKind;
  px: number; py: number; cx: number; cy: number;
  hp: number; flags: number; aimX: number; aimY: number;
  node: Container; body: Sprite;
  facing: number; animT0: number;
  /** performance.now() until which an out-of-sight enemy is shown as a ghost (0 = live) */
  ghostUntil: number;
  /** commander index+1 (0 = ordinary unit) and ability cooldown seconds left */
  hero: number; cd: number;
  /** commander name tag */
  label: Text | null;
  /** hero name plate behind the label, and the end of the white hit flash */
  plate: Graphics | null;
  flashUntil: number;
}
export interface BView {
  id: number; owner: number; kind: BuildingKind; x: number; y: number; w: number; h: number;
  hp: number; maxHp: number; progress: number; qLen: number; qProg: number; flags: number; aimX: number; aimY: number;
  /** an Armoury's upgrade in progress (`UPGRADE_IDS`), else null; its progress is `qProg` */
  research: string | null;
  /** queued unit kinds, head first */
  queue: UnitKind[];
  /** damage overlay sprite (swapped by health) and the footprint class used to pick it */
  dmg: Sprite | null; dmgStage: number;
  /** wooden scaffold shown while under construction */
  scaf: Sprite | null;
  node: Container; stale: boolean;
  /** reveals the sprite from the ground up while under construction */
  mask: Graphics | null; lastDust: number;
}
interface Fx { k: "puff" | "splash" | "boom" | "spark"; x: number; y: number; t0: number }

/** commanders with their own sprite set (the easter eggs); everyone else uses their body kind */
const HERO_SPRITE: Record<string, string> = {
  agent: "hero_agent", ahmadRaza: "hero_ahmad", salahuddin: "hero_salahuddin", suleiman: "hero_suleiman", harun: "hero_harun",
  baybars: "hero_baybars", alpArslan: "hero_alpArslan", umarMukhtar: "hero_umarMukhtar",
};

const SNAP_MS = 100;
const GHOST_MS = 20000;

/** below this zoom, units get role pips and team rings so crowds stay readable */
const LOW_ZOOM = 0.75;

export class Game {
  readonly world = new Container();
  readonly units = new Map<number, UView>();
  readonly buildings = new Map<number, BView>();
  camera!: Camera;
  map!: MapData;
  players = 1;
  teams: number[] = [0];
  tiles!: Uint8Array;
  blocked!: Uint8Array;
  road!: Uint8Array;
  vis!: Uint8Array;
  explored: Uint8Array[] = [];
  viewer = 0;
  res: Float32Array = new Float32Array(2);
  /** neutral capture points (POINT_FLOATS each) and per-player commander info */
  points: Float32Array = new Float32Array(0);
  heroes: Float32Array = new Float32Array(3);
  /** per gold vein: gold left, settlers assigned */
  veins: Float32Array = new Float32Array(0);
  /** what the cursor is over (for the hover box) */
  hover: { k: "u" | "b" | "v" | "p"; id: number } | null = null;
  /** settlers, military per player (public) */
  pop: Int32Array = new Int32Array(2);
  /** players whose Citadel we have seen fall (their start marker leaves the minimap) */
  fallen = new Set<number>();
  /** the viewer's finished upgrades, as bits by index in UPGRADE_IDS */
  upgrades = 0;
  hasUpgrade(id: string): boolean { return (this.upgrades & (1 << UPGRADE_IDS.indexOf(id))) !== 0; }
  /** player names by seat (set by the lobby online, "You"/"AI n" offline); falls back to the colour name */
  names: string[] = [];
  /** false when the Fire match option is off: no torching (set from the ready message) */
  fireOn = true;
  /** the viewer's leader power cooldowns in seconds (from the snapshot; empty with no leader) */
  powerCd: number[] = [];
  /** Firestorm blazes in sight: x, y, radius, seconds left (four numbers each) */
  blazes: number[] = [];
  /** people watching the match without a seat (online only) */
  spectators = 0;
  /** HTML-safe display name of a player seat */
  nameOf(p: number): string { return esc(this.names[p] || TEAM_NAMES[p % 6]!); }
  /** the leader a player picked (from the snapshot), or null for none */
  commanderOf(p: number): CommanderId | null { return commanderIdOf(this.heroes[p * 3] ?? 0) ?? null; }
  tick = 0;
  winner = -2;
  /** player wearing the crown (clear leader), -1 = nobody */
  leader = -1;
  /** King of the Hill: seconds banked per team (empty when off) */
  hold: number[] = [];
  /** post-match summary (arrives with the winning snapshot) and the flood / sandstorm state */
  report: SnapMsg["report"] | undefined;
  env: SnapMsg["env"] = { flood: [3, 0], storm: [3, 0, 0, 0, 0, 0] };
  /** recent attacks on our units/buildings, for the minimap ping and the "jump to the fight" key */
  pings: Array<{ x: number; y: number; at: number }> = [];
  lastPing: { x: number; y: number } | null = null;
  onAlert: ((x: number, y: number) => void) | null = null;
  wind: [number, number] = [1, 0];
  selected = new Set<number>();
  selectedBuilding: number | null = null;
  ghost: { kind: BuildingKind; tx: number; ty: number; ok: boolean } | null = null;
  roadPreview: number[] = [];
  lastSnapAt = 0;

  private ground = new Container();
  private decals = new Graphics();
  private entities = new Container();
  private fire = new Graphics();
  /** additive glow for flames and embers */
  private fireAdd = new Graphics();
  readonly effects = new Effects();
  /** where each unit we ordered was sent, drawn as a faint line while it travels */
  orderTargets = new Map<number, { x: number; y: number; kind: "move" | "attack" | "gather" }>();
  private overlay = new Graphics();
  /** borders: faint team tint plus an edge line, redrawn only when a Citadel or flag appears or falls */
  private borderG = new Graphics();
  private ambient: Ambient | null = null;
  private citadelHitAt = new Map<number, number>();
  private terr: { key: string; grid: Int8Array; src: TSource[]; owned: number[] } | null = null;
  private pointGround = new Graphics();
  private pointNodes = new Map<number, { node: Container; art: Graphics; spr: Sprite | null; team: number; looted: boolean }>();
  private veinNodes: Container[] = [];
  private fogSprite: Sprite | null = null;
  private elevG: Float32Array = new Float32Array(1);
  private raised = new Container();
  /** flood warning pulses and the sandstorm, redrawn every frame */
  private eventG = new Graphics();
  private fogCanvas!: HTMLCanvasElement;
  private fogTex!: Texture;
  private treeArt!: TreeArt;
  private treeSprites = new Map<number, Array<{ s: Sprite; v: number; scale: number }>>();
  private fireTiles = new Set<number>();
  private decalTiles = new Set<number>();
  private fx: Fx[] = [];
  /** big one-off effects: incoming missiles, blasts, laser beams */
  private bigFx: Array<{ k: "missile" | "blast" | "laser"; x: number; y: number; x2?: number; y2?: number; t0: number }> = [];
  private shakeUntil = 0;
  private fogImg: ImageData | null = null;
  private fordTiles: number[] | null = null;
  private stormKey = "";
  private stormCells: Array<{ tx: number; ty: number; edge: number }> = [];
  private toon: Toon | null = null;
  private fallingTrees: Array<{ s: Sprite; t0: number; dir: number }> = [];
  private corpses: Array<{ node: Container; body: Sprite; unit: ToonUnit; team: number; dir: Dir; flip: boolean; t0: number }> = [];
  private regrow = new Map<number, number>();

  constructor(private app: Application) {
    this.entities.sortableChildren = true;
    this.world.addChild(this.ground, this.decals, this.raised, this.pointGround, this.borderG, this.entities, this.fire, this.fireAdd, this.overlay, this.eventG);
    this.fireAdd.blendMode = "add";
    app.stage.addChild(this.world);
  }

  /** Load only what this match needs: the first `teams` colours, and the sprite sets of the commanders in play ("all" for online, where seats pick on the server). */
  async loadAssets(teams: number, commanders: ReadonlyArray<string | null> | "all"): Promise<void> {
    const heroes = commanders === "all" ? Object.values(HERO_SPRITE) : commanders.map((c) => (c ? HERO_SPRITE[c] : undefined)).filter((n): n is string => !!n);
    this.toon = await loadToon([...UNIT_KINDS, ...new Set(heroes)], BUILDING_KINDS, teams);
  }

  // ---------- setup ----------
  init(map: MapData, players: number, teams: number[], theme: MapTheme = "steppe"): void {
    this.treeArt = makeTreeArt(theme);
    this.map = map;
    this.players = players;
    this.teams = teams;
    const n = map.w * map.h;
    this.tiles = map.tiles.slice();
    this.blocked = new Uint8Array(n);
    this.road = new Uint8Array(n);
    this.vis = new Uint8Array(Math.ceil(n / 8));
    this.explored = Array.from({ length: players }, () => new Uint8Array(n));
    this.res = new Float32Array(players * 2);

    const baked = bakeTerrain(map, theme);
    this.elevG = raisedGrid(map);
    const t = Texture.from(baked.ground);
    t.source.scaleMode = "linear";
    const g = new Sprite(t);
    g.scale.set(TILE / PX);
    this.ground.addChild(g);
    // plateaus: the top surface sits ELEV px above its footprint, with the cliff face baked into the ground below it
    const tt = Texture.from(baked.top);
    tt.source.scaleMode = "linear";
    const topSpr = new Sprite(tt);
    topSpr.scale.set(TILE / PX);
    topSpr.y = -ELEV_PX;
    this.raised.addChild(topSpr);

    // gold veins: natural deposits that run dry (sprite from the cartoon set, else a hand-drawn pile)
    const veinArt = this.toon?.points["goldVein"];
    map.gold.forEach((d, i) => {
      const node = new Container();
      const cx = (d.x + 0.5) * TILE, cy = (d.y + 0.5) * TILE;
      if (veinArt) {
        const spr = new Sprite(veinArt.tex);
        spr.anchor.set(veinArt.ax, veinArt.ay);
        spr.scale.set(SPRITE_SCALE);
        node.addChild(spr);
      } else {
        const dep = new Graphics();
        dep.ellipse(0, 5, 20, 10).fill({ color: 0x3a2a12, alpha: 0.45 });
        for (let k = 0; k < 7; k++) {
          const ang = k * 1.7, r = 6 + (k % 3) * 4;
          const x = Math.cos(ang) * r, y = Math.sin(ang) * r * 0.6;
          dep.poly([x, y - 6, x + 5, y, x, y + 5, x - 5, y]).fill(0xf2c230).stroke({ width: 1, color: 0x7a5a10 });
          dep.poly([x, y - 6, x + 5, y, x, y]).fill({ color: 0xfff0a0, alpha: 0.7 });
        }
        node.addChild(dep);
      }
      // a rich vein is a bigger heap with a warm glow; a starting vein a smaller one
      if (d.kind === "rich") {
        const glow = new Graphics().ellipse(0, 4, 30, 15).fill({ color: 0xffd34a, alpha: 0.22 });
        node.addChildAt(glow, 0);
        node.scale.set(1.35);
      } else if (d.kind === "main") node.scale.set(0.85);
      node.position.set(cx, cy + 6 - this.elev(d.x + 0.5, d.y + 0.5));
      node.zIndex = cy + 6;
      this.entities.addChild(node);
      this.veinNodes[i] = node;
    });

    // forests: one removable sprite per tree
    const spots: TreeSpot[] = placeTrees(map, theme);
    for (const sp of spots) {
      const art = this.treeArt.alive[sp.v]!;
      const s = new Sprite(art.tex);
      s.anchor.set(art.ax, art.ay);
      s.scale.set(SPRITE_SCALE * sp.s);
      s.position.set(sp.x * TILE, sp.y * TILE - this.elev(sp.x, sp.y));
      s.zIndex = sp.y * TILE;
      s.cullable = true;
      this.entities.addChild(s);
      const arr = this.treeSprites.get(sp.tile) ?? [];
      arr.push({ s, v: sp.v, scale: SPRITE_SCALE * sp.s });
      this.treeSprites.set(sp.tile, arr);
    }
    // fog of war overlay (1 px per tile, smoothed by linear filtering)
    this.fogCanvas = document.createElement("canvas");
    this.fogCanvas.width = map.w;
    this.fogCanvas.height = map.h;
    this.fogTex = Texture.from(this.fogCanvas);
    this.fogTex.source.scaleMode = "linear";
    this.fogSprite = new Sprite(this.fogTex);
    this.fogSprite.scale.set(TILE);
    this.fogSprite.zIndex = 1e9;
    this.fogSprite.visible = new URLSearchParams(location.search).get("fog") !== "0";
    this.world.addChild(this.fogSprite);
    this.ambient = new Ambient(map.w, map.h, map.tiles);
    this.world.addChildAt(this.ambient.layer, this.world.getChildIndex(this.fire));
    this.addPaperEdge(map.w * TILE, map.h * TILE);

    this.camera = new Camera(this.world, map.w * TILE, map.h * TILE);
    this.camera.zoom = 0.8;
    this.goHome();
  }

  /** Elevation in world px at a tile-space point (plateaus are drawn raised). */
  elev(x: number, y: number): number { return elevationAt(this.elevG, this.map.w, this.map.h, x, y); }
  /** Screen point -> ground world point, undoing the raise of plateau surfaces. */
  toGround(sx: number, sy: number): { x: number; y: number } {
    const p = this.camera.toWorld(sx, sy);
    let y = p.y;
    for (let i = 0; i < 3; i++) y = p.y + this.elev(p.x / TILE, y / TILE);
    return { x: p.x, y };
  }

  goHome(): void {
    const s = this.map.starts[this.viewer % this.map.starts.length]!;
    this.camera.x = (s.x + 0.5) * TILE;
    this.camera.y = (s.y + 0.5) * TILE;
  }

  /** After a reconnect the server sends the current map: apply any terrain changes we missed. */
  /** Fold the server's explored map for a viewer into ours: a rejoining player keeps the terrain they had already scouted. */
  mergeExplored(seat: number, bits: string): void {
    const ex = this.explored[seat];
    if (!ex) return;
    const m = unpackMask(bits, ex.length);
    for (let i = 0; i < ex.length; i++) if (m[i]) ex[i] = 1;
  }

  /** Catch up after a reconnect or a late join: terrain and roads changed while we were not listening. */
  resync(tiles: Uint8Array, roads: number[] = []): void {
    let changed = false;
    for (const i of roads) if (!this.road[i]) { this.road[i] = 1; this.decalTiles.add(i); changed = true; }
    for (let i = 0; i < tiles.length; i++) if (this.tiles[i] !== tiles[i]) { this.setTile(i, tiles[i]!); changed = true; }
    if (changed) this.drawDecals();
  }

  setViewer(p: number): void {
    this.viewer = p;
    for (const v of this.units.values()) v.node.destroy({ children: true });
    this.units.clear();
    for (const b of this.buildings.values()) b.node.destroy({ children: true });
    this.buildings.clear();
    this.selected.clear();
    this.selectedBuilding = null;
    this.goHome();
  }

  /** 0..1 loudness of something happening at a tile, by distance from where the camera is looking. */
  private near(x: number, y: number): number { return Math.max(0, 1 - Math.hypot(x - this.camera.x / TILE, y - this.camera.y / TILE) / 45); }

  private eventSound(k: string, x: number, y: number): void {
    const n = this.near(x, y);
    switch (k) {
      case "death": audio.play("death", n * 0.8); break;
      case "ignite": audio.play("ignite", n); break;
      case "sweep": audio.play("sweep", Math.max(n, 0.5)); break;
      case "bridge": case "fall": audio.play("collapse", Math.max(n, 0.5)); break;
      case "missile": audio.play("missileLaunch", 1); break;
      case "strike": audio.play("blast", 1); break;
      case "shell": audio.play("citadelHit", n * 0.9); break;
      case "laser": audio.play("laser", Math.max(n, 0.6)); break;
      case "floodWarn": audio.play("floodWarn", 1); break;
      case "flood": audio.play("flood", 1); break;
      case "stormWarn": audio.play("stormWarn", 1); break;
      default:
    }
  }

  /** An attack on our stuff: merge into a recent nearby ping, otherwise raise a new one (and the alert). */
  private ping(x: number, y: number): void {
    const now = performance.now();
    const near = this.pings.find((p) => now - p.at < 4000 && Math.hypot(p.x - x, p.y - y) < 10);
    if (near) return;
    this.pings.push({ x, y, at: now });
    this.lastPing = { x, y };
    this.onAlert?.(x, y);
  }

  queueOf(buildingId: number): UnitKind[] { return this.buildings.get(buildingId)?.queue ?? []; }
  /** rally points we set this session (the snapshot does not carry them), drawn as flags */
  rallies = new Map<number, { x: number; y: number }>();

  teamOf(owner: number): number { return this.teams[owner] ?? owner; }
  isMine(owner: number): boolean { return this.teamOf(owner) === this.teamOf(this.viewer); }
  isVisible(tx: number, ty: number): boolean {
    if (tx < 0 || ty < 0 || tx >= this.map.w || ty >= this.map.h) return false;
    const i = ty * this.map.w + tx;
    return (this.vis[i >> 3]! & (1 << (i & 7))) !== 0;
  }

  // ---------- snapshots ----------
  applySnap(m: SnapMsg): void {
    const now = performance.now();
    this.tick = m.tick;
    this.winner = m.winner;
    this.leader = m.leader;
    // a player is out only when their last Citadel has fallen (they may build more than one)
    for (const p of m.out ?? []) this.fallen.add(p);
    this.upgrades = m.upg?.[this.viewer] ?? 0;
    this.hold = m.hold;
    if (m.report) this.report = m.report;
    this.env = m.env;
    this.wind = m.wind;
    const goldBefore = this.res[this.viewer * 2] ?? 0;
    this.res = m.res;
    if ((m.res[this.viewer * 2] ?? 0) > goldBefore + 4) audio.play("coin", 0.5);
    this.pop = m.pop;
    this.points = m.points;
    this.heroes = m.heroes;
    this.powerCd = m.pw;
    this.blazes = m.bz;
    this.veins = m.veins;
    this.vis = m.vis;
    this.lastSnapAt = now;

    // terrain diffs
    for (let k = 0; k < m.tiles.length; k += 2) this.setTile(m.tiles[k]!, m.tiles[k + 1]!);
    for (const i of m.roads) { this.road[i] = 1; this.decalTiles.add(i); }
    if (m.tiles.length || m.roads.length) this.drawDecals();

    // explored memory + fog texture
    const ex = this.explored[this.viewer]!;
    const g = this.fogCanvas.getContext("2d")!;
    let img = this.fogImg;
    if (!img || img.width !== this.map.w || img.height !== this.map.h) { // colour is constant: written once, only alpha changes per snapshot
      img = this.fogImg = g.createImageData(this.map.w, this.map.h);
      for (let i = 0; i < ex.length; i++) { img.data[i * 4] = 10; img.data[i * 4 + 1] = 8; img.data[i * 4 + 2] = 14; }
    }
    for (let i = 0; i < ex.length; i++) {
      const v = (this.vis[i >> 3]! & (1 << (i & 7))) !== 0;
      if (v) ex[i] = 1;
      img.data[i * 4 + 3] = v ? 0 : ex[i] ? 120 : 235;
    }
    g.putImageData(img, 0, 0);
    this.fogTex.source.update();

    // units
    const seen = new Set<number>();
    let swordNear = 0, arrowNear = 0;
    for (let i = 0; i < m.units.length; i += UNIT_FLOATS) {
      const id = m.units[i]!;
      seen.add(id);
      const owner = m.units[i + 1]!;
      const kind = UNIT_KINDS[m.units[i + 2]!]!;
      let v = this.units.get(id);
      const known = v !== undefined;
      if (!v) v = this.makeUnit(id, owner, kind, m.units[i + 3]!, m.units[i + 4]!);
      v.px = v.cx; v.py = v.cy;
      v.cx = m.units[i + 3]!; v.cy = m.units[i + 4]!;
      if (known && m.units[i + 5]! < v.hp - 0.05) {
        if (this.isMine(owner)) this.ping(v.cx, v.cy);
        if (this.isVisible(Math.floor(v.cx), Math.floor(v.cy))) { this.effects.hitSpark(v.cx * TILE, v.cy * TILE - 14); v.flashUntil = now + 110; }
      }
      if (!known && this.tick > 20 && this.isMine(owner) && this.isVisible(Math.floor(v.cx), Math.floor(v.cy))) this.effects.dustPuff(v.cx * TILE, v.cy * TILE, false);
      v.hp = m.units[i + 5]!; v.flags = m.units[i + 7]!;
      if (v.flags & FLAG.attacking) {
        const nr = this.near(v.cx, v.cy);
        if (kind === "archer" || kind === "horseArcher") arrowNear = Math.max(arrowNear, nr); else swordNear = Math.max(swordNear, nr);
      }
      v.facing = m.units[i + 6]!;
      v.aimX = m.units[i + 8]!; v.aimY = m.units[i + 9]!;
      v.hero = m.units[i + 10]!; v.cd = m.units[i + 11]!;
      if (v.hero && !v.label) {
        const c = COMMANDERS[ALL_COMMANDER_IDS[v.hero - 1]!];
        v.label = new Text({ text: c.name, style: { fontSize: 11, fontWeight: "700", fill: 0xffffff, stroke: { color: 0x15110c, width: 3 } } });
        v.label.anchor.set(0.5, 0);
        v.plate = new Graphics();
        v.node.addChild(v.plate);
        v.node.addChild(v.label);
        v.label.style.fill = TEAM_COLORS[v.owner % TEAM_COLORS.length]!;
      }
      v.ghostUntil = 0;
    }
    for (const [id, v] of this.units) {
      if (seen.has(id)) continue;
      if (this.isMine(v.owner) || (v.ghostUntil && now > v.ghostUntil) || this.isVisible(Math.floor(v.cx), Math.floor(v.cy))) {
        if (!v.ghostUntil && v.hp > 0 && this.isVisible(Math.floor(v.cx), Math.floor(v.cy))) this.spawnCorpse(v, now);
        v.node.destroy({ children: true });
        this.units.delete(id);
        this.selected.delete(id);
      } else if (!v.ghostUntil) { v.ghostUntil = now + GHOST_MS; v.px = v.cx; v.py = v.cy; v.flags = 0; }
    }

    if (swordNear > 0) audio.play("sword", swordNear * 0.7);
    if (arrowNear > 0) audio.play("arrow", arrowNear * 0.6);

    // buildings
    const seenB = new Set<number>();
    for (let i = 0; i < m.buildings.length; i += BUILDING_FLOATS) {
      const id = m.buildings[i]!;
      seenB.add(id);
      const kind = BUILDING_KINDS[m.buildings[i + 2]!]!;
      let b = this.buildings.get(id);
      if (!b) b = this.makeBuilding(id, m.buildings[i + 1]!, kind, m.buildings[i + 3]!, m.buildings[i + 4]!);
      if (this.isMine(b.owner) && b.progress >= 1 && m.buildings[i + 5]! < b.hp - 0.05) this.ping(b.x + b.w / 2, b.y + b.h / 2);
      if (this.isMine(b.owner) && m.buildings[i + 7]! < b.qLen) audio.play("trainDone", 0.7);
      if (m.buildings[i + 5]! < b.hp - 0.5 && b.progress >= 1 && this.isVisible(b.x, b.y)) {
        this.effects.dustPuff((b.x + Math.random() * b.w) * TILE, (b.y + b.h * 0.6) * TILE, true);
        // chips fly off whatever was hit; a struck Citadel also booms (louder when it is ours)
        const hx = (b.x + Math.random() * b.w) * TILE, hy = (b.y + b.h * (0.3 + Math.random() * 0.5)) * TILE;
        this.effects.hitSpark(hx, hy);
        if (Math.random() < 0.5) this.effects.hitSpark(hx + 6, hy - 4);
        if (b.kind === "citadel") {
          if (this.isMine(b.owner)) this.shakeUntil = Math.max(this.shakeUntil, now + 140);
          if (now - (this.citadelHitAt.get(b.id) ?? 0) > 450) { this.citadelHitAt.set(b.id, now); audio.play("citadelHit", this.isMine(b.owner) ? 0.9 : 0.55); }
        }
      }
      b.maxHp = buildingMaxHp(this.commanderOf(b.owner), b.kind); // a doctrine may weaken towers or Citadels
      b.hp = m.buildings[i + 5]!; b.progress = m.buildings[i + 6]!; b.qLen = m.buildings[i + 7]!;
      this.updateDamage(b); b.qProg = m.buildings[i + 8]!;
      b.flags = m.buildings[i + 9]!; b.aimX = m.buildings[i + 10]!; b.aimY = m.buildings[i + 11]!;
      b.queue = [];
      if (kind === "armoury") {
        // an Armoury's queue fields carry its research, not units
        const res = b.qLen > 0 ? UPGRADE_IDS[m.buildings[i + 12]! - 1] ?? null : null;
        if (b.research && !res && this.isMine(b.owner)) audio.play("trainDone", 0.7);
        b.research = res;
        b.qLen = 0;
      } else for (let p = m.buildings[i + 12]!; p >= 1; p = Math.floor(p / QUEUE_BASE)) { const k = UNIT_KINDS[(p % QUEUE_BASE) - 1]; if (k) b.queue.push(k); }
      b.stale = false;
    }
    for (const [id, b] of [...this.buildings]) {
      if (seenB.has(id)) continue;
      let visible = false;
      for (let y = b.y; y < b.y + b.h && !visible; y++) for (let x = b.x; x < b.x + b.w; x++) if (this.isVisible(x, y)) { visible = true; break; }
      if (this.isMine(b.owner) || visible) this.removeBuilding(id, b);
      else b.stale = true;
    }
    this.recomputeBlocked();
    this.refreshTerritory();

    for (const e of m.events) {
      this.eventSound(e.k, e.x, e.y);
      if (e.k === "death") { this.fx.push({ k: "puff", x: e.x, y: e.y, t0: now }); this.effects.dustPuff(e.x * TILE, e.y * TILE, true); }
      else if (e.k === "sweep" || e.k === "bridge") this.fx.push({ k: "splash", x: e.x, y: e.y, t0: now });
      else if (e.k === "ignite") this.fx.push({ k: "boom", x: e.x, y: e.y, t0: now });
      else if (e.k === "shell") { this.fx.push({ k: "boom", x: e.x, y: e.y, t0: now }); if (e.x2 !== undefined && e.y2 !== undefined) this.fx.push({ k: "puff", x: e.x2, y: e.y2 - 0.6, t0: now }); this.effects.dustPuff(e.x * TILE, e.y * TILE, true); }
      else if (e.k === "missile") this.bigFx.push({ k: "missile", x: e.x, y: e.y, t0: now });
      else if (e.k === "strike") { this.bigFx.push({ k: "blast", x: e.x, y: e.y, t0: now }); this.shakeUntil = now + 700; }
      else if (e.k === "laser" && e.x2 !== undefined && e.y2 !== undefined) this.bigFx.push({ k: "laser", x: e.x, y: e.y, x2: e.x2, y2: e.y2, t0: now });
    }
  }

  /** Cracks and soot overlays at under 66% and under 33% health. */
  private updateDamage(b: BView): void {
    if (b.kind === "bridge" || !this.toon) return;
    const stage = b.progress < 1 ? 0 : b.hp / b.maxHp < 0.33 ? 2 : b.hp / b.maxHp < 0.66 ? 1 : 0;
    if (stage === b.dmgStage) return;
    b.dmgStage = stage;
    b.dmg?.destroy();
    b.dmg = null;
    if (!stage) return;
    const cls = b.w >= 3 ? "3x3" : b.w === 2 ? "2x2" : "1x1";
    const art = this.toon.overlays[`damage${stage}_${cls}`];
    if (!art) return;
    const s = new Sprite(art.tex);
    s.anchor.set(art.ax, art.ay);
    s.scale.set(SPRITE_SCALE);
    b.node.addChild(s);
    b.dmg = s;
  }

  /** Rubble where a building stood, fading away after a while. */
  private leaveRubble(b: BView): void {
    if (b.kind === "bridge" || b.kind === "palisade" || !this.toon || b.progress < 1) return;
    const cls = b.w >= 3 ? "3x3" : b.w === 2 ? "2x2" : "1x1";
    const art = this.toon.overlays[`rubble_${cls}`];
    if (!art) return;
    const s = new Sprite(art.tex);
    s.anchor.set(art.ax, art.ay);
    s.scale.set(SPRITE_SCALE);
    s.position.copyFrom(b.node.position);
    s.zIndex = b.node.zIndex - 1;
    this.entities.addChild(s);
    this.rubble.push({ s, t0: performance.now() });
    this.effects.dustPuff((b.x + b.w / 2) * TILE, (b.y + b.h * 0.6) * TILE, true);
  }
  private rubble: Array<{ s: Sprite; t0: number }> = [];

  private removeBuilding(id: number, b: BView): void {
    if (b.hp <= 1 || b.progress >= 1) this.leaveRubble(b);
    b.node.destroy({ children: true });
    this.buildings.delete(id);
    if (this.selectedBuilding === id) this.selectedBuilding = null;
    if (b.kind === "bridge") this.decalTiles.delete(b.y * this.map.w + b.x);
  }

  private recomputeBlocked(): void {
    this.blocked.fill(0);
    for (const b of this.buildings.values()) {
      if (!BUILDINGS[b.kind].blocks) continue;
      for (let y = b.y; y < b.y + b.h; y++) for (let x = b.x; x < b.x + b.w; x++) this.blocked[y * this.map.w + x] = 1;
    }
  }

  private setTile(i: number, code: number): void {
    const prev = this.tiles[i]!;
    this.tiles[i] = code;
    const trees = this.treeSprites.get(i);
    this.fireTiles.delete(i);
    if (code === T.BRIDGE || code === T.BURNING_BRIDGE || code === T.ASH || code === T.FLOODED) this.decalTiles.add(i);
    else if (!this.road[i]) this.decalTiles.delete(i);
    if (code === T.BURNING || code === T.SMOLDER || code === T.BURNING_BRIDGE) this.fireTiles.add(i);
    if (!trees) return;
    if ((prev === T.FOREST || prev === T.SMOLDER) && code === T.STUMP) {
      // felled by a settler: the standing trees topple over before vanishing
      const now = performance.now();
      trees.forEach((t, k) => {
        if (!t.s.visible || !t.s.parent) return;
        const c = new Sprite(t.s.texture);
        c.anchor.copyFrom(t.s.anchor); c.scale.copyFrom(t.s.scale); c.position.copyFrom(t.s.position);
        c.zIndex = t.s.zIndex + 1;
        t.s.parent.addChild(c);
        this.fallingTrees.push({ s: c, t0: now + k * 90, dir: ((i + k) & 1 ? 1 : -1) * (1.25 + ((i * 7 + k * 3) % 5) * 0.06) });
      });
    }
    trees.forEach((t, k) => {
      const spr = t.s;
      if (code === T.FOREST || code === T.SMOLDER) {
        spr.texture = this.treeArt.alive[t.v]!.tex;
        spr.tint = 0xffffff; spr.visible = true;
        if (prev === T.ASH || prev === T.STUMP) { spr.scale.set(t.scale * 0.2); this.regrow.set(i, performance.now()); } else spr.scale.set(t.scale);
      } else if (code === T.BURNING) {
        spr.texture = this.treeArt.alive[t.v]!.tex; spr.tint = 0xff9a4a; spr.visible = true; spr.scale.set(t.scale);
      } else if (code === T.ASH) {
        spr.texture = this.treeArt.burnt[t.v]!.tex; spr.tint = 0xffffff; spr.visible = true; spr.scale.set(t.scale);
      } else if (code === T.STUMP) {
        spr.texture = this.treeArt.stump.tex; spr.anchor.set(this.treeArt.stump.ax, this.treeArt.stump.ay); spr.tint = 0xffffff; spr.visible = k === 0; spr.scale.set(SPRITE_SCALE * 1.1);
      } else spr.visible = false;
      if (code !== T.STUMP) spr.anchor.set(this.treeArt.alive[t.v]!.ax, this.treeArt.alive[t.v]!.ay);
    });
  }

  private drawDecals(): void {
    const g = this.decals;
    g.clear();
    const { w } = this.map;
    for (const i of this.decalTiles) {
      const tx = i % w, ty = (i / w) | 0;
      const x = tx * TILE, y = ty * TILE;
      const t = this.tiles[i]!;
      if (t === T.FLOODED) {
        g.roundRect(x - 2, y - 2, TILE + 4, TILE + 4, 9).fill({ color: 0x3f78a8, alpha: 0.9 });
        g.rect(x + 3, y + 8, TILE - 6, 2).fill({ color: 0x9fd0ea, alpha: 0.5 });
        g.rect(x + 7, y + 20, TILE - 12, 2).fill({ color: 0x9fd0ea, alpha: 0.4 });
      } else if (t === T.ASH) {
        g.ellipse(x + 16, y + 17, 17, 13).fill({ color: 0x2a2523, alpha: 0.55 });
        g.ellipse(x + 13, y + 15, 9, 6).fill({ color: 0x3d3633, alpha: 0.5 });
      } else if (t === T.BRIDGE || t === T.BURNING_BRIDGE) {
        const burning = t === T.BURNING_BRIDGE;
        const liquid = (dx: number, dy: number): boolean => { const c = this.tiles[(ty + dy) * w + tx + dx]; return c === T.WATER || c === T.FORD || c === T.BRIDGE || c === T.BURNING_BRIDGE; };
        // planks run across the river: if water is above/below, the deck spans left-right
        const horizontal = (liquid(0, -1) || liquid(0, 1)) && !(liquid(-1, 0) && liquid(1, 0));
        const plank = burning ? 0x6b3a1e : 0x9a7040, rail = burning ? 0x3b2010 : 0x5e4224;
        if (horizontal) {
          g.rect(x - 5, y + 5, TILE + 10, TILE - 10).fill(plank).stroke({ width: 1, color: 0x4a3018 });
          for (let k = 1; k < 7; k++) g.moveTo(x - 5 + k * (TILE + 10) / 7, y + 5).lineTo(x - 5 + k * (TILE + 10) / 7, y + TILE - 5).stroke({ width: 1, color: rail, alpha: 0.7 });
          g.rect(x - 5, y + 3, TILE + 10, 3).fill(rail);
          g.rect(x - 5, y + TILE - 6, TILE + 10, 3).fill(rail);
          for (const px of [x - 3, x + TILE / 2 - 1, x + TILE + 1]) { g.rect(px, y + 1, 3, 6).fill(0x3e2a16); g.rect(px, y + TILE - 7, 3, 6).fill(0x3e2a16); }
        } else {
          g.rect(x + 5, y - 5, TILE - 10, TILE + 10).fill(plank).stroke({ width: 1, color: 0x4a3018 });
          for (let k = 1; k < 7; k++) g.moveTo(x + 5, y - 5 + k * (TILE + 10) / 7).lineTo(x + TILE - 5, y - 5 + k * (TILE + 10) / 7).stroke({ width: 1, color: rail, alpha: 0.7 });
          g.rect(x + 3, y - 5, 3, TILE + 10).fill(rail);
          g.rect(x + TILE - 6, y - 5, 3, TILE + 10).fill(rail);
          for (const py of [y - 3, y + TILE / 2 - 1, y + TILE + 1]) { g.rect(x + 1, py, 6, 3).fill(0x3e2a16); g.rect(x + TILE - 7, py, 6, 3).fill(0x3e2a16); }
        }
      } else if (this.road[i]) {
        g.roundRect(x + 2, y + 2, TILE - 4, TILE - 4, 8).fill({ color: 0xb59b6b, alpha: 0.75 });
        g.roundRect(x + 7, y + 7, TILE - 14, TILE - 14, 5).fill({ color: 0xc9b283, alpha: 0.6 });
      }
    }
  }

  // ---------- views ----------
  /** the sprite set for a unit; some commanders (the easter eggs) have their own look */
  private unitArt(kind: UnitKind, hero = 0): ToonUnit {
    if (hero > 0) { const own = this.toon!.units[HERO_SPRITE[ALL_COMMANDER_IDS[hero - 1]!] ?? ""]; if (own) return own; }
    return this.toon!.units[kind] ?? this.toon!.units["infantry"]!;
  }

  private makeUnit(id: number, owner: number, kind: UnitKind, x: number, y: number): UView {
    const node = new Container();
    const art = this.unitArt(kind);
    const body = new Sprite(art.frames[owner % art.frames.length]!.south.idle[0]!);
    body.anchor.set(art.ax, art.ay);
    body.scale.set(SPRITE_SCALE);
    node.addChild(body);
    this.entities.addChild(node);
    const v: UView = { id, owner, kind, px: x, py: y, cx: x, cy: y, hp: UNITS[kind].hp, flags: 0, aimX: 0, aimY: 0, node, body, facing: Math.PI / 2, animT0: performance.now() - id * 37, ghostUntil: 0, hero: 0, cd: 0, label: null, plate: null, flashUntil: 0 };
    this.units.set(id, v);
    return v;
  }

  private spawnCorpse(v: UView, now: number): void {
    const art = this.unitArt(v.kind, v.hero);
    const team = v.owner % art.frames.length;
    const { dir, flip } = dirFor(v.facing, art.diag);
    const node = new Container();
    const body = new Sprite(art.frames[team]![dir].die[0]!);
    body.anchor.set(art.ax, art.ay);
    body.scale.set(flip ? -SPRITE_SCALE : SPRITE_SCALE, SPRITE_SCALE);
    node.addChild(body);
    node.position.copyFrom(v.node.position);
    node.zIndex = v.node.zIndex - 1;
    this.entities.addChild(node);
    this.corpses.push({ node, body, unit: art, team, dir, flip, t0: now });
  }

  private makeBuilding(id: number, owner: number, kind: BuildingKind, x: number, y: number): BView {
    const d = BUILDINGS[kind];
    const node = new Container();
    const art = this.toon!.buildings[kind];
    let mask: Graphics | null = null;
    const tex = art?.tex[owner % Math.max(1, art.tex.length)];
    if (art && tex) {
      const base = new Sprite(tex);
      base.anchor.set(art.ax, art.ay);
      base.scale.set(SPRITE_SCALE);
      node.addChild(base);
      if (kind !== "bridge") {
        mask = new Graphics();
        node.addChild(mask);
        base.mask = mask;
      }
    }
    node.position.set((x + d.w / 2) * TILE, (y + d.h) * TILE - this.elev(x + d.w / 2, y + d.h - 0.5));
    node.zIndex = (y + d.h) * TILE;
    if (kind === "bridge") node.visible = false; // drawn as a ground decal
    this.entities.addChild(node);
    const scafArt = kind === "bridge" ? undefined : this.toon!.overlays[`scaffold_${d.w >= 3 ? "3x3" : d.w === 2 ? "2x2" : "1x1"}`];
    let scaf: Sprite | null = null;
    if (scafArt) { scaf = new Sprite(scafArt.tex); scaf.anchor.set(scafArt.ax, scafArt.ay); scaf.scale.set(SPRITE_SCALE); node.addChild(scaf); }
    const b: BView = { id, owner, kind, x, y, w: d.w, h: d.h, hp: d.hp, maxHp: d.hp, progress: 0, qLen: 0, qProg: 0, research: null, flags: 0, aimX: 0, aimY: 0, queue: [], dmg: null, dmgStage: 0, scaf, node, stale: false, mask, lastDust: 0 };
    this.buildings.set(id, b);
    return b;
  }

  // ---------- queries ----------
  tileCode(tx: number, ty: number): number { return this.tiles[ty * this.map.w + tx] ?? T.MOUNTAIN; }
  worldToTile(sx: number, sy: number): { tx: number; ty: number } {
    const p = this.toGround(sx, sy);
    return { tx: Math.floor(p.x / TILE), ty: Math.floor(p.y / TILE) };
  }
  maxHp(v: UView): number {
    return v.hero ? COMMANDERS[ALL_COMMANDER_IDS[v.hero - 1]!].hp : UNITS[v.kind].hp;
  }
  /** my commander, if on the field */
  myHero(): UView | null {
    for (const v of this.units.values()) if (v.hero && this.isMine(v.owner) && !v.ghostUntil) return v;
    return null;
  }
  /** Paper-coloured gradient strips just inside the map border, over fog and terrain, so the edge fades into the paper background. */
  private addPaperEdge(w: number, h: number): void {
    const F = TILE * 3;
    const mk = (horizontal: boolean): Texture => {
      const c = document.createElement("canvas");
      c.width = horizontal ? 64 : 1;
      c.height = horizontal ? 1 : 64;
      const x = c.getContext("2d")!;
      const gr = horizontal ? x.createLinearGradient(0, 0, 64, 0) : x.createLinearGradient(0, 0, 0, 64);
      gr.addColorStop(0, "rgba(23,18,13,1)");
      gr.addColorStop(1, "rgba(23,18,13,0)");
      x.fillStyle = gr;
      x.fillRect(0, 0, c.width, c.height);
      const t = Texture.from(c);
      t.source.scaleMode = "linear";
      return t;
    };
    const v = mk(false), hz = mk(true);
    const strip = (t: Texture, x: number, y: number, sx: number, sy: number, bw: number, bh: number): void => {
      const s = new Sprite(t);
      s.position.set(x, y);
      s.width = bw * Math.abs(sx);
      s.height = bh * Math.abs(sy);
      if (sx < 0) { s.scale.x *= -1; }
      if (sy < 0) { s.scale.y *= -1; }
      s.zIndex = 1e9 + 1;
      this.world.addChild(s);
    };
    strip(v, 0, 0, 1, 1, w, F);
    strip(v, 0, h, 1, -1, w, F);
    strip(hz, 0, 0, 1, 1, F, h);
    strip(hz, w, 0, -1, 1, F, h);
  }
  pointById(id: number): ReturnType<Game["pointNear"]> {
    for (let i = 0; i < this.points.length; i += POINT_FLOATS) {
      if (this.points[i] !== id) continue;
      const isP = POINT_KINDS[this.points[i + 1]!] === "pyramid";
      return { id, kind: POINT_KINDS[this.points[i + 1]!]!, x: this.points[i + 2]! + (isP ? 1 : 0.5), y: this.points[i + 3]! + (isP ? 1 : 0.5), team: this.points[i + 4]! };
    }
    return null;
  }
  /** nearest neutral capture point within `r` tiles of (x, y) */
  pointNear(x: number, y: number, r: number): { id: number; kind: (typeof POINT_KINDS)[number]; x: number; y: number; team: number } | null {
    let best: ReturnType<Game["pointNear"]> = null;
    let bd = r;
    for (let i = 0; i < this.points.length; i += POINT_FLOATS) {
      const isP = POINT_KINDS[this.points[i + 1]!] === "pyramid";
      const px = this.points[i + 2]! + (isP ? 1 : 0.5), py = this.points[i + 3]! + (isP ? 1 : 0.5);
      const d = Math.hypot(px - x, py - y);
      if (d < bd) { bd = d; best = { id: this.points[i]!, kind: POINT_KINDS[this.points[i + 1]!]!, x: px, y: py, team: this.points[i + 4]! }; }
    }
    return best;
  }

  /** vein stock bars, digger pips, dimming as they run dry, hover ring */
  private frameVeins(ov: Graphics): void {
    this.map.gold.forEach((d, i) => {
      const node = this.veinNodes[i];
      if (!node) return;
      const full = d.kind ? VEINS[d.kind].gold : ECONOMY.veinGold;
      const base = d.kind === "rich" ? 1.35 : d.kind === "main" ? 0.85 : 1;
      const left = this.veins[i * 2] ?? full, workers = this.veins[i * 2 + 1] ?? 0;
      const frac = Math.max(0, Math.min(1, left / full));
      const known = this.explored[this.viewer]?.[d.y * this.map.w + d.x] === 1;
      node.visible = known;
      if (!known) return;
      node.alpha = left <= 0 ? 0.35 : 0.55 + 0.45 * frac;
      node.scale.set(base * (left <= 0 ? 0.8 : 0.85 + 0.15 * frac));
      const x = (d.x + 0.5) * TILE, y = (d.y + 0.5) * TILE - this.elev(d.x + 0.5, d.y + 0.5);
      if (this.hover?.k === "v" && this.hover.id === i) {
        ov.ellipse(x, y + 4, 26, 15).fill({ color: 0xffe08a, alpha: 0.12 }).stroke({ width: 2, color: 0xffe08a, alpha: 0.95 });
        ov.rect(x - 18, y + 18, 36, 5).fill({ color: 0x000000, alpha: 0.65 }).rect(x - 18, y + 18, 36 * frac, 5).fill(0xf2c230);
        const crew = d.kind ? VEINS[d.kind].miners : ECONOMY.minersPerVein;
        for (let k = 0; k < crew; k++) ov.circle(x - (crew - 1) * 3 + k * 6, y + 29, 2.4).fill(k < workers ? 0xf2e3b0 : 0x3a3326).stroke({ width: 1, color: 0x15110c });
      }
    });
  }

  private framePoints(now: number): void {
    const pg = this.pointGround;
    pg.clear();
    const pts = this.points;
    const ex = this.explored[this.viewer];
    for (let i = 0; i < pts.length; i += POINT_FLOATS) {
      const id = pts[i]!, kind = POINT_KINDS[pts[i + 1]!]!, tx = pts[i + 2]!, ty = pts[i + 3]!, team = pts[i + 4]!, prog = pts[i + 5]!, swarm = pts[i + 6]! > 0, claim = pts[i + 7]!;
      const known = ex ? ex[ty * this.map.w + tx] === 1 : true;
      const garrison = pts[i + 8]!;
      let pn = this.pointNodes.get(id);
      const flag = team >= 0 ? this.teamColor(team) : null;
      const looted = false; // ruins keep paying while held: they always show their gold
      if (!pn) {
        const node = new Container();
        const art = new Graphics();
        const pa = this.toon?.points[kind];
        let spr: Sprite | null = null;
        if (pa) { spr = new Sprite(pa.tex); spr.anchor.set(pa.ax, pa.ay); spr.scale.set(SPRITE_SCALE); if (kind === "pyramid") spr.y = 52; /* sit on the 4x4 footprint, not its centre */ node.addChild(spr); }
        node.addChild(art);
        this.entities.addChild(node);
        pn = { node, art, spr, team: -2, looted: false };
        this.pointNodes.set(id, pn);
      }
      pn.node.visible = known;
      if (!known) continue;
      if (pn.team !== team || pn.looted !== looted) {
        pn.team = team; pn.looted = looted;
        drawPointArt(pn.art, kind, flag, looted, pn.spr !== null);
        if (pn.spr) pn.spr.tint = looted ? 0xb8b0a0 : 0xffffff;
      }
      const off = kind === "pyramid" ? 1 : 0.5;
      const x = (tx + off) * TILE, y = (ty + off) * TILE - this.elev(tx + 0.5, ty + 0.5);
      pn.node.position.set(x, y);
      pn.node.zIndex = (ty + off) * TILE;
      drawPointGround(pg, x, y, kind, flag, claim >= 0 ? this.teamColor(claim) : null, prog, swarm, now, id, garrison);
    }
  }
  /** colour of the team that player `team`'s first member plays as */
  private teamColor(team: number): number {
    const p = this.teams.indexOf(team);
    return TEAM_COLORS[(p < 0 ? team : p) % TEAM_COLORS.length]!;
  }

  /** a commander is a banner unit: gold ring underfoot and a small, light standard floating well above the head */
  private heroMark(ov: Graphics, x: number, y: number, owner: number, now: number): void {
    const col = TEAM_COLORS[owner % TEAM_COLORS.length]!;
    ov.ellipse(x, y + 3, 15, 7).stroke({ width: 2, color: 0xf2c230, alpha: 0.9 });
    const bob = Math.sin(now / 500) * 1.5;
    const px = x, base = y - 60 + bob, top = y - 88 + bob;
    const wave = Math.sin(now / 260), wave2 = Math.sin(now / 260 + 1.1);
    // a thin pale staff, with a gold knob
    ov.moveTo(px, base).lineTo(px, top).stroke({ width: 1.5, color: 0xe6d8b4 });
    ov.circle(px, top - 2, 2.4).fill(0xf2c230).stroke({ width: 1, color: 0x8a6a1a });
    // a small swallow-tailed pennant that ripples
    const w = 17, h = 12, t = top + 1;
    ov.poly([px, t, px + w * 0.5, t + wave * 1.2, px + w, t + wave * 1.6, px + w - 3, t + h * 0.5 + wave2, px + w, t + h + wave2 * 1.6, px + w * 0.5, t + h - 1 + wave * 1.2, px, t + h]).fill(col).stroke({ width: 1, color: 0xf6e7b0, alpha: 0.9 });
    ov.circle(px + 5, t + h * 0.5, 1.8).fill(0xf6e7b0);
  }

  unitPos(v: UView, t = 1): { x: number; y: number } { return { x: v.px + (v.cx - v.px) * t, y: v.py + (v.cy - v.py) * t }; }
  mineUnits(): UView[] { return [...this.units.values()].filter((u) => this.isMine(u.owner) && !u.ghostUntil); }
  selectedUnits(): UView[] { return [...this.selected].map((id) => this.units.get(id)).filter((u): u is UView => !!u && this.isMine(u.owner)); }

  /** click-box of a unit in screen space: an ellipse around its body (bigger for mounts, siege and commanders) */
  hitBox(v: UView): { cx: number; cy: number; rx: number; ry: number } {
    const p = this.unitPos(v, 1);
    const base = this.camera.toScreen(p.x * TILE, p.y * TILE - this.elev(p.x, p.y));
    const z = this.camera.zoom;
    const wide = v.kind === "cavalry" || v.kind === "knight" || v.kind === "horseArcher" || v.kind === "mangonel" || v.kind === "bombard" || v.kind === "yurt" || v.kind === "boat";
    const k = v.hero ? 1.3 : 1;
    const rx = (wide ? 20 : 13) * k * z, ry = (wide ? 19 : 17) * k * z;
    return { cx: base.x, cy: base.y - ry * 0.85, rx, ry };
  }
  pickUnit(sx: number, sy: number, mineOnly: boolean): UView | null {
    let best: UView | null = null;
    let bd = 1;
    for (const v of this.units.values()) {
      if (v.ghostUntil || (v.flags & FLAG.inside) || this.isMine(v.owner) !== mineOnly) continue;
      const h = this.hitBox(v);
      const d = ((sx - h.cx) / h.rx) ** 2 + ((sy - h.cy) / h.ry) ** 2;
      if (d <= bd) { bd = d; best = v; }
    }
    return best;
  }
  /** index of the gold vein under a world point (tiles), or -1 */
  veinAt(x: number, y: number): number {
    let best = -1;
    let bd = 1.7;
    this.map.gold.forEach((d, i) => {
      const dist = Math.hypot(d.x + 0.5 - x, d.y + 0.2 - y);
      if (dist < bd) { bd = dist; best = i; }
    });
    return best;
  }
  buildingAtTile(tx: number, ty: number): BView | null {
    for (const b of this.buildings.values()) if (tx >= b.x && tx < b.x + b.w && ty >= b.y && ty < b.y + b.h) return b;
    return null;
  }

  /** Enemy Citadels and flags the server says we have explored (restored after a reconnect); dropped once we see the spot is empty. */
  private remembered = new Map<number, { id: number; owner: number; kind: BuildingKind; x: number; y: number }>();
  rememberSources(list: number[]): void {
    for (let i = 0; i + 4 < list.length; i += 5) this.remembered.set(list[i]!, { id: list[i]!, owner: list[i + 1]!, kind: list[i + 2] === 0 ? "citadel" : "flag", x: list[i + 3]!, y: list[i + 4]! });
    this.terr = null;
    if (this.map) this.refreshTerritory();
  }

  /** Border grid from the Citadels and flags we know of (our own are exact; enemy ones where we have seen them). */
  private refreshTerritory(): void {
    const known = [...this.buildings.values()].map((b) => ({ id: b.id, owner: b.owner, kind: b.kind, x: b.x, y: b.y, built: b.progress >= 1, dead: false }));
    for (const [id, r] of this.remembered) {
      if (this.buildings.has(id) || this.isVisible(r.x, r.y)) { this.remembered.delete(id); continue; } // seen again, or seen to be gone
      known.push({ ...r, built: true, dead: false });
    }
    const src = sourcesOf(known);
    const key = src.map((s) => s.id).join(",");
    if (this.terr && this.terr.key === key) return;
    const grid = computeTerritory(this.map.w, this.map.h, src);
    this.terr = { key, grid, src, owned: countOwned(grid, this.tiles, this.players) };
    this.drawBorders();
  }

  /** Is this tile inside the viewed player's borders? (Always true before any claim is known.) */
  ownsGround(tx: number, ty: number): boolean {
    const t = this.terr;
    if (!t || !t.src.some((s) => s.owner === this.viewer)) return true;
    return tx >= 0 && ty >= 0 && tx < this.map.w && ty < this.map.h && t.grid[ty * this.map.w + tx] === this.viewer;
  }

  /** Unit limit for the viewed player: grows with the walkable ground inside their borders. */
  unitCap(): number {
    let bonus = 0;
    const team = this.teamOf(this.viewer);
    for (let i = 0; i < this.points.length; i += POINT_FLOATS) {
      const k = POINT_KINDS[this.points[i + 1]!];
      if ((k === "diwan" || k === "pyramid") && this.points[i + 4] === team) bonus += POINTS.diwan.capBonus;
    }
    return unitCapFromTiles(this.terr?.owned[this.viewer] ?? 0, bonus);
  }

  private drawBorders(): void {
    const g = this.borderG, t = this.terr!, W = this.map.w, H = this.map.h;
    g.clear();
    const at = (x: number, y: number): number => (x < 0 || y < 0 || x >= W || y >= H ? -1 : t.grid[y * W + x]!);
    for (let o = 0; o < this.players; o++) {
      const col = TEAM_COLORS[o % 6]!;
      let any = false;
      for (let y = 0; y < H; y++) {
        for (let x = 0; x < W; x++) {
          if (at(x, y) !== o) continue;
          any = true;
          g.rect(x * TILE, y * TILE, TILE, TILE);
        }
      }
      if (!any) continue;
      g.fill({ color: col, alpha: 0.12 });
      for (let y = 0; y < H; y++) {
        for (let x = 0; x < W; x++) {
          if (at(x, y) !== o) continue;
          if (at(x, y - 1) !== o) g.moveTo(x * TILE, y * TILE).lineTo((x + 1) * TILE, y * TILE);
          if (at(x, y + 1) !== o) g.moveTo(x * TILE, (y + 1) * TILE).lineTo((x + 1) * TILE, (y + 1) * TILE);
          if (at(x - 1, y) !== o) g.moveTo(x * TILE, y * TILE).lineTo(x * TILE, (y + 1) * TILE);
          if (at(x + 1, y) !== o) g.moveTo((x + 1) * TILE, y * TILE).lineTo((x + 1) * TILE, (y + 1) * TILE);
        }
      }
      g.stroke({ width: 3, color: col, alpha: 0.85 });
    }
  }

  /** Why a building can't go here, for the toast: "" when it can. */
  placeWhy(kind: BuildingKind, tx: number, ty: number): string {
    if (!this.terr) return "";
    return territoryAllows(this.terr.grid, this.map.w, this.map.h, this.terr.src, this.viewer, kind, tx, ty) ? "" : kind === "flag" ? "A flag must stand inside your borders, connected to your Citadel and 4 tiles from your other flags" : kind === "camp" ? "A camp cannot stand on another player's ground, or within 4 tiles of your other camps and Citadels" : kind === "citadel" ? `A new Citadel must stand inside your borders, ${TERRITORY.citadelSpacing} tiles from your other Citadels` : "Outside your borders: build a flag to claim more ground";
  }

  /** Alp Arslan's yurt train: may a Citadel unpack at tx,ty (top-left)? */
  settleWhy(tx: number, ty: number): string {
    if (!this.terr) return "";
    return settleAllows(this.terr.grid, this.map.w, this.map.h, this.terr.src, this.viewer, tx, ty) ? "" : `A Citadel cannot stand on another player's ground, or within ${TERRITORY.citadelSpacing} tiles of your other Citadels`;
  }
  settleOk(tx: number, ty: number): boolean {
    if (this.settleWhy(tx, ty)) return false;
    const refs = [...this.buildings.values()].map((b) => ({ kind: b.kind, x: b.x, y: b.y }));
    return canPlace({ w: this.map.w, h: this.map.h, tiles: this.tiles, blocked: this.blocked, gold: this.map.gold }, refs, "citadel", tx, ty);
  }

  placeOk(kind: BuildingKind, tx: number, ty: number): boolean {
    if (this.placeWhy(kind, tx, ty)) return false;
    const refs = [...this.buildings.values()].map((b) => ({ kind: b.kind, x: b.x, y: b.y }));
    return canPlace({ w: this.map.w, h: this.map.h, tiles: this.tiles, blocked: this.blocked, gold: this.map.gold }, refs, kind, tx, ty);
  }

  // ---------- per-frame ----------
  /** Ford warning pulses before the flood, and the sandstorm dust (soft-edged, never over a Citadel). */
  private frameEvents(now: number): void {
    const g = this.eventG;
    g.clear();
    const [fp] = this.env.flood;
    const { w } = this.map;
    if (fp === 1) {
      if (!this.fordTiles) { // fords cannot change during the warning, so scan the map once
        const list: number[] = [];
        for (let i = 0; i < this.tiles.length; i++) if (this.tiles[i] === T.FORD) list.push(i);
        this.fordTiles = list;
      }
      const pulse = 0.35 + 0.35 * Math.sin(now / 160);
      for (const i of this.fordTiles) g.rect((i % w) * TILE, Math.floor(i / w) * TILE, TILE, TILE).fill({ color: 0xff5a3c, alpha: pulse * 0.6 });
    } else this.fordTiles = null;
    const [sp, sx, sy, sr, dx, dy] = this.env.storm;
    if (sp !== 2) return;
    const t = now / 1000;
    const key = `${sx},${sy},${sr}`;
    if (key !== this.stormKey) { // the front only moves with each snapshot: find its tiles then, not every frame
      this.stormKey = key;
      this.stormCells = [];
      // the storm spares every Citadel (we draw it around the ones we know of)
      const safeSpots = [...this.buildings.values()].filter((b) => b.kind === "citadel").map((b) => ({ x: b.x + 1.5, y: b.y + 1.5 }));
      const x0 = Math.max(0, Math.floor(sx - sr - 1)), x1 = Math.min(w - 1, Math.ceil(sx + sr + 1));
      const y0 = Math.max(0, Math.floor(sy - sr - 1)), y1 = Math.min(this.map.h - 1, Math.ceil(sy + sr + 1));
      for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) {
        const cx = tx + 0.5, cy = ty + 0.5;
        if (stormCovers({ x: sx, y: sy, r: sr }, safeSpots, cx, cy)) this.stormCells.push({ tx, ty, edge: Math.min(1, (sr - Math.hypot(cx - sx, cy - sy)) / 4) });
      }
    }
    for (const { tx, ty, edge } of this.stormCells) {
      const swirl = 0.78 + 0.22 * Math.sin(t * 2.2 + tx * 0.9 + ty * 0.6 + (tx * dx + ty * dy) * 0.5);
      g.rect(tx * TILE - 0.5, ty * TILE - 0.5, TILE + 1, TILE + 1).fill({ color: 0xc9a266, alpha: 0.74 * edge * swirl });
      if (((tx * 7 + ty * 13) & 3) === 0) {
        const o = ((t * 90 + tx * 31 + ty * 17) % 60) - 30;
        g.moveTo(tx * TILE + 16 + dx * o - dy * 4, ty * TILE + 16 + dy * o + dx * 4).lineTo(tx * TILE + 16 + dx * (o + 22) - dy * 4, ty * TILE + 16 + dy * (o + 22) + dx * 4).stroke({ width: 2, color: 0xf0dcae, alpha: 0.45 * edge });
      }
    }
  }

  /** shieldmen: arrows that hit the raised shield stick and pile up; spearmen: a planted-spear brace mark */
  private arrowsStuck = new Map<number, number>();
  private stuckAt = new Map<number, number>();
  private drawDugIn(ov: Graphics, v: UView, x: number, y: number, now: number): void {
    const active = (v.flags & FLAG.dugIn) !== 0;
    const col = active ? 0xf2e2b0 : 0xb8a878;
    ov.ellipse(x, y + 2, 11, 5.5).stroke({ width: 2, color: col, alpha: active ? 0.9 : 0.5 });
    if (v.kind !== "shieldman" || !active) return;
    let n = this.arrowsStuck.get(v.id) ?? 0;
    const slot = Math.floor(now / 450);
    if (n < 9 && this.stuckAt.get(v.id) !== slot) {
      this.stuckAt.set(v.id, slot);
      for (const e of this.units.values()) {
        if ((e.kind === "archer" || e.kind === "horseArcher") && e.owner !== v.owner && (e.flags & FLAG.attacking) && Math.hypot(e.cx - v.cx, e.cy - v.cy) < 8) { n++; this.arrowsStuck.set(v.id, n); break; }
      }
    }
    for (let k = 0; k < n; k++) {
      const a = -1.9 + k * 0.38, r = 6 + (k % 3) * 2;
      const ax = x + Math.cos(a) * r, ay = y - 16 + Math.sin(a) * r * 0.9;
      ov.moveTo(ax, ay).lineTo(ax + 1.5 * (k % 2 ? 1 : -1), ay - 6).stroke({ width: 1.2, color: 0x3a2a18, alpha: 0.95 });
    }
  }

  frame(): void {
    const now = performance.now();
    const t = Math.min(1, (now - this.lastSnapAt) / SNAP_MS);
    const fireG = this.fire;
    const ov = this.overlay;
    fireG.clear();
    this.fireAdd.clear();
    ov.clear();
    if (this.ambient) {
      const a = this.camera.toWorld(0, 0), b = this.camera.toWorld(window.innerWidth, window.innerHeight);
      this.ambient.frame(now, this.wind, { x0: a.x, y0: a.y, x1: b.x, y1: b.y });
    }
    this.framePoints(now);
    this.frameVeins(ov);
    this.frameEvents(now);

    for (const v of this.units.values()) {
      v.node.visible = (v.flags & FLAG.inside) === 0;
      if (!v.node.visible) { this.selected.delete(v.id); continue; }
      const p = this.unitPos(v, v.ghostUntil ? 1 : t);
      const x = p.x * TILE, y = p.y * TILE - this.elev(p.x, p.y);
      v.node.position.set(x, y);
      v.node.zIndex = p.y * TILE;
      const moving = (v.flags & FLAG.moving) !== 0;
      const art = this.unitArt(v.kind, v.hero);
      const anim: Anim = v.ghostUntil ? "idle" : v.flags & (FLAG.dugIn | FLAG.digging | FLAG.leaving) ? "stance" : v.flags & FLAG.attacking ? "attack" : moving ? "walk" : v.flags & FLAG.working ? "attack" : "idle";
      const { dir, flip } = dirFor(v.facing, art.diag);
      const list = art.frames[v.owner % art.frames.length]![dir][anim];
      // dug-in: frame 0 while settling or standing down, then the held frames breathe
      const fi = anim === "stance" && list.length > 1
        ? (v.flags & (FLAG.digging | FLAG.leaving) ? 0 : 1 + (Math.floor(((now - v.animT0) / 1000) * art.fps[anim]) % (list.length - 1)))
        : ((Math.floor(((now - v.animT0) / 1000) * art.fps[anim]) % list.length) + list.length) % list.length;
      v.body.texture = list[fi]!;
      const big = v.hero ? SPRITE_SCALE * 1.3 : SPRITE_SCALE;
      v.body.scale.set(flip ? -big : big, big);
      const stunned = (v.flags & FLAG.stunned) !== 0;
      v.node.alpha = v.ghostUntil ? 0.35 : v.flags & FLAG.ghost ? 0.4 : (v.flags & FLAG.ambush) && !this.isMine(v.owner) ? 0.75 : 1;
      v.body.tint = now < v.flashUntil ? 0xffd6c8 : stunned ? 0x9fb4ff : v.flags & FLAG.slowed ? 0x8fd0ff : 0xffffff;
      if (v.flags & (FLAG.dugIn | FLAG.digging | FLAG.leaving)) this.drawDugIn(ov, v, x, y, now);
      if (this.selected.has(v.id)) {
        const tc = TEAM_COLORS[v.owner % TEAM_COLORS.length]!;
        ov.ellipse(x, y + 3, 13.5, 7).stroke({ width: 4.5, color: 0x000000, alpha: 0.45 });
        ov.ellipse(x, y + 3, 13.5, 7).stroke({ width: 2.6, color: tc, alpha: 1 });
        if (v.hero) ov.ellipse(x, y + 3, 17, 9).stroke({ width: 1.6, color: 0xf2c230, alpha: 0.95 });
        const ot = this.orderTargets.get(v.id);
        if (ot && (v.flags & FLAG.moving)) {
          const tx = ot.x * TILE, ty = ot.y * TILE - this.elev(ot.x, ot.y), len = Math.hypot(tx - x, ty - y);
          if (len > 24) {
            for (let d = 0; d < len; d += 14) { const k0 = d / len, k1 = Math.min(1, (d + 6) / len); ov.moveTo(x + (tx - x) * k0, y + (ty - y) * k0).lineTo(x + (tx - x) * k1, y + (ty - y) * k1); }
            ov.stroke({ width: 1.2, color: ot.kind === "attack" ? 0xff8a7a : 0xcdfcc4, alpha: 0.5 });
          }
        }
      }
      if (this.hover?.k === "u" && this.hover.id === v.id) {
        // hover box: shows exactly where to click, tinted by friend or foe
        const hb = this.isMine(v.owner) ? 0x7dff9a : 0xff6b5a;
        const wide = v.kind === "cavalry" || v.kind === "knight" || v.kind === "horseArcher" || v.kind === "mangonel" || v.kind === "bombard" || v.kind === "yurt" || v.kind === "boat", k = v.hero ? 1.3 : 1;
        const rx = (wide ? 20 : 13) * k, ry = (wide ? 19 : 17) * k;
        ov.roundRect(x - rx, y - ry * 1.85, rx * 2, ry * 1.85 + 4, 5).fill({ color: hb, alpha: 0.12 }).stroke({ width: 1.5, color: hb, alpha: 0.95 });
      }
      if (v.hero && v.label) {
        const show = this.camera.zoom >= 0.55 && !v.ghostUntil;
        v.label.position.set(0, 14); v.label.visible = show;
        if (v.plate) {
          v.plate.visible = show;
          if (show && v.plate.width < 2) {
            const w = v.label.width + 14, h = v.label.height + 4;
            v.plate.roundRect(-w / 2, 12, w, h, 7).fill({ color: 0x0f1816, alpha: 0.82 }).stroke({ width: 1.5, color: TEAM_COLORS[v.owner % TEAM_COLORS.length]!, alpha: 0.95 });
          }
        }
      }
      const max = this.maxHp(v);
      const hs = Math.max(0.9, Math.min(1.9, 1 / Math.pow(this.camera.zoom, 0.6)));
      const lowZoom = this.camera.zoom < LOW_ZOOM;
      if (!v.ghostUntil && (v.hp < max || this.selected.has(v.id) || (this.hover?.k === "u" && this.hover.id === v.id))) {
        this.hpBar(x - 11 * hs, y - 30, 22 * hs, v.hp / max, this.isMine(v.owner));
        this.rolePip(x - 11 * hs - 5 * hs, y - 28.5, v.kind, hs);
      } else if (!v.ghostUntil && lowZoom) this.rolePip(x, y - 30, v.kind, hs);
      const rank = (v.flags >> 16) & 7;
      if (rank && !v.ghostUntil) this.rankChevrons(x + 11 * hs + 4 * hs, y - 27, rank, hs);
      if (!v.ghostUntil && lowZoom && !this.selected.has(v.id)) {
        // zoomed out, units blur into one blob: a team-colour ring underfoot keeps each side readable
        const tc = TEAM_COLORS[v.owner % TEAM_COLORS.length]!;
        ov.ellipse(x, y + 3, 11, 5.5).stroke({ width: 3.2, color: 0x000000, alpha: 0.35 }).ellipse(x, y + 3, 11, 5.5).stroke({ width: 1.8, color: tc, alpha: 0.95 });
      }
      if (v.flags & FLAG.attacking) {
        this.attackFx(v.kind === "archer" || v.kind === "horseArcher" || v.kind === "naphtha" || v.kind === "janissary" || v.kind === "rifleman", x, y - 10, v.aimX * TILE, v.aimY * TILE, now, v.id);
        if ((v.kind === "janissary" || v.kind === "rifleman" || v.kind === "bombard") && (now + v.id * 97) % 900 < 60) this.fx.push({ k: "puff", x: v.cx + (v.aimX - v.cx) * 0.08, y: v.cy - 0.4, t0: now }); // musket and gun smoke
        if (v.kind === "naphtha" && this.fireOn) this.flame(v.aimX * TILE, v.aimY * TILE, now, v.id, 0.6); // the pot bursts into flame
      }
      if (v.flags & (FLAG.carryGold | FLAG.carryWood)) {
        // load on the back: a gold nugget or a bundle of logs
        const cx = x + 7, cy = y - 24;
        if (v.flags & FLAG.carryGold) ov.poly([cx, cy - 5, cx + 5, cy, cx, cy + 4, cx - 5, cy]).fill(0xf2c230).stroke({ width: 1, color: 0x7a5a10 });
        else ov.rect(cx - 6, cy - 2, 12, 3).fill(0x8a5a2b).rect(cx - 6, cy + 1, 12, 3).fill(0x6b4420).stroke({ width: 1, color: 0x3e2a16 });
      }
      if (v.kind === "boat" && v.cd > 0) for (let k = 0; k < v.cd; k++) ov.rect(x - 14 + k * 4, y - 36, 3, 5).fill(0xf2e3b0).stroke({ width: 1, color: 0x3a2a14 });
      if (v.hero && this.fallen.has(v.owner)) {
        // a defeated player's commander: a pale ghostly ring marks it as neutral
        ov.ellipse(x, y + 3, 14, 7).stroke({ width: 2, color: 0xdfe8f2, alpha: 0.55 + 0.25 * Math.sin(now / 400) });
      }
      if (v.hero) this.heroMark(ov, x, y, v.owner, now);
      if (v.hero && ALL_COMMANDER_IDS[v.hero - 1] === "ahmadRaza") {
        // the force field: a shimmering dome that swallows arrows
        const R = HERO_FX.shield.radius * TILE, pulse = 0.5 + 0.5 * Math.sin(now / 350);
        ov.ellipse(x, y - 4, R, R * 0.62).fill({ color: 0x6fb8ff, alpha: 0.08 + 0.04 * pulse }).stroke({ width: 2, color: 0xa8dcff, alpha: 0.45 + 0.25 * pulse });
        ov.ellipse(x, y - 4, R * 0.82, R * 0.5).stroke({ width: 1, color: 0xdff4ff, alpha: 0.2 });
      }
      if (v.flags & FLAG.healing) {
        const tx = v.aimX * TILE, ty = v.aimY * TILE - 14, p2 = 0.6 + 0.4 * Math.sin(now / 90);
        ov.moveTo(x, y - 22).lineTo(tx, ty).stroke({ width: 7, color: 0x6fe38a, alpha: 0.25 * p2 }).moveTo(x, y - 22).lineTo(tx, ty).stroke({ width: 2.5, color: 0xd6ffe0, alpha: 0.9 });
        ov.circle(tx, ty, 5 + 2 * p2).fill({ color: 0x9bf5ae, alpha: 0.6 });
      }
      if (v.flags & FLAG.hasted) ov.moveTo(x - 8, y - 6).lineTo(x - 24, y - 6).moveTo(x - 6, y - 12).lineTo(x - 22, y - 12).stroke({ width: 2, color: 0xffe08a, alpha: 0.7 });
      if (v.flags & FLAG.burning) this.flame(x, y - 8, now, v.id, 0.7);
      if (v.flags & FLAG.charging) ov.moveTo(x - 10, y + 2).lineTo(x - 22, y + 2).stroke({ width: 2, color: 0xffffff, alpha: 0.5 });
    }
    for (const b of this.buildings.values()) {
      const built = (b.flags & BFLAG.built) !== 0;
      b.node.alpha = b.stale ? 0.55 : 1;
      const bx = b.node.position.x, by = b.node.position.y;
      if (b.mask) {
        const spr = b.node.children[0] as Sprite;
        if (built) { spr.mask = null; b.mask.destroy(); b.mask = null; }
        else {
          // rises from the foundations: reveal height follows progress, with a scaffold and dust at the working line
          const sw = spr.width, sh = spr.height, bottom = sh * (1 - spr.anchor.y);
          const frac = 0.12 + 0.88 * b.progress;
          b.mask.clear().rect(-sw * spr.anchor.x, bottom - sh * frac, sw, sh * frac).fill(0xffffff);
          const top = by + bottom - sh * frac, fw = b.w * TILE * 0.5, bot = by + bottom;
          if (now - b.lastDust > 260) { b.lastDust = now; this.fx.push({ k: "puff", x: b.x + Math.random() * b.w, y: b.y + b.h - 0.2 - Math.random() * 0.5, t0: now }); }
        }
      }
      if (b.scaf) b.scaf.visible = !built;
      const sel = this.selectedBuilding === b.id;
      if (sel && this.isMine(b.owner)) { const r = this.rallies.get(b.id); if (r) this.effects.rally(ov, bx, by, r.x * TILE, r.y * TILE - this.elev(r.x, r.y), now); }
      if (sel) ov.rect(b.x * TILE - 2, b.y * TILE - 2, b.w * TILE + 4, b.h * TILE + 4).stroke({ width: 2, color: 0xffffff, alpha: 0.9 });
      if (!built) ov.rect(bx - 16, by - b.h * TILE - 8, 32, 4).fill({ color: 0x000000, alpha: 0.6 }).rect(bx - 16, by - b.h * TILE - 8, 32 * b.progress, 4).fill(0xf2c230);
      else if (b.hp < b.maxHp || sel) this.hpBar(bx - 16, by - b.h * TILE - 8, 32, b.hp / b.maxHp, this.isMine(b.owner));
      if ((b.qLen > 0 || b.research) && built) {
        const sprH = (b.node.children[0] as Sprite | undefined)?.height ?? b.h * TILE, bw = Math.max(32, b.w * TILE * 0.7), bxl = bx - bw / 2, byt = by - sprH * 0.92 - 22;
        ov.rect(bxl - 1, byt - 1, bw + 2, 7).fill({ color: 0x000000, alpha: 0.65 }).rect(bxl, byt, bw * Math.min(1, b.qProg), 5).fill(0x6fc3ff);
      }
      if (b.dmgStage === 2 && !(b.flags & BFLAG.burning)) this.effects.smoke(this.fire, bx, by - b.h * TILE * 0.6, now, b.id, this.wind, 0.8);
      if (b.flags & BFLAG.burning) { b.node.tint = 0xff9a4a; this.flame(bx, by - 8, now, b.id, 1.2); } else b.node.tint = 0xffffff;
      if (b.flags & BFLAG.attacking && b.kind !== "battery") this.attackFx(true, bx, by - b.h * TILE * 0.6, b.aimX * TILE, b.aimY * TILE, now, b.id);
    }

    for (let i = this.rubble.length - 1; i >= 0; i--) {
      const r = this.rubble[i]!, age = now - r.t0;
      r.s.alpha = age < 30000 ? 1 : Math.max(0, 1 - (age - 30000) / 15000);
      if (age > 45000) { r.s.destroy(); this.rubble.splice(i, 1); }
    }

    // felled trees toppling over
    for (let i = this.fallingTrees.length - 1; i >= 0; i--) {
      const f = this.fallingTrees[i]!;
      const k = (now - f.t0) / 900;
      if (k < 0) { f.s.visible = false; continue; }
      f.s.visible = true;
      if (k >= 1.35) { f.s.destroy(); this.fallingTrees.splice(i, 1); continue; }
      const kk = Math.min(1, k);
      f.s.rotation = f.dir * (kk * kk * (1.4 - 0.4 * kk));
      f.s.alpha = k > 1 ? 1 - (k - 1) / 0.35 : 1;
    }

    // death animations
    for (let i = this.corpses.length - 1; i >= 0; i--) {
      const c = this.corpses[i]!;
      const el = (now - c.t0) / 1000, list = c.unit.frames[c.team]![c.dir].die;
      const fi = Math.min(list.length - 1, Math.floor(el * c.unit.fps.die));
      c.body.texture = list[fi]!;
      const fade = el - list.length / c.unit.fps.die - 2.5;
      c.node.alpha = fade > 0 ? 1 - fade / 1.5 : 1;
      if (fade >= 1.5) { c.node.destroy({ children: true }); this.corpses.splice(i, 1); }
    }

    // regrowth animation
    for (const [i, t0] of this.regrow) {
      const k = Math.min(1, (now - t0) / 4000);
      this.treeSprites.get(i)?.forEach((tr) => tr.s.scale.set(tr.scale * (0.2 + 0.8 * k)));
      if (k >= 1) this.regrow.delete(i);
    }

    // fire on tiles
    const { w } = this.map;
    const sw = this.app.screen.width, sh = this.app.screen.height;
    // every flame is ~20 vector shapes redrawn every frame, so a big blaze (hundreds of tiles) dragged the frame rate: draw the on-screen
    // fires in full detail only while there are few, then thin them (fewer tongues, smoke on some tiles) so the cost stays flat
    const seen: number[] = [];
    for (const i of this.fireTiles) {
      const cx = ((i % w) + 0.5) * TILE, cy = (((i / w) | 0) + 0.7) * TILE;
      const sp = this.camera.toScreen(cx, cy); // off-screen fire is not drawn
      if (sp.x < -90 || sp.y < -140 || sp.x > sw + 90 || sp.y > sh + 90) continue;
      seen.push(i);
    }
    const tongues = seen.length <= 30 ? 3 : seen.length <= 80 ? 2 : 1;
    const smokeEvery = seen.length <= 40 ? 1 : seen.length <= 120 ? 2 : 4;
    for (const i of seen) {
      const tx = i % w, ty = (i / w) | 0;
      const code = this.tiles[i]!;
      const cx = (tx + 0.5) * TILE, cy = (ty + 0.7) * TILE;
      if (code === T.SMOLDER) {
        for (let k = 0; k < 3; k++) {
          const ph = ((now / 1400 + hash01(i, k)) % 1);
          fireG.circle(cx + (hash01(i, k + 5) - 0.5) * 16 + Math.sin(ph * 6) * 3 + this.wind[0] * ph * 22, cy - ph * 34 + this.wind[1] * ph * 8, 4 + ph * 6).fill({ color: 0x6a6460, alpha: 0.5 * (1 - ph) });
        }
      } else {
        for (let k = 0; k < tongues; k++) this.flame(cx + (hash01(i, k) - 0.5) * 20, cy - 4 - k * 2, now, i * 3 + k, tongues === 1 ? 1.25 : 1);
        if (i % smokeEvery === 0) this.effects.smoke(fireG, cx, cy - 20, now, i, this.wind);
      }
    }
    // Firestorm: a glowing ring of ground fire, flames spread over the area, fading out as it burns down
    for (let j = 0; j + 3 < this.blazes.length; j += 4) {
      const bx = this.blazes[j]! * TILE, by = this.blazes[j + 1]! * TILE, br = this.blazes[j + 2]! * TILE, left = this.blazes[j + 3]!;
      const sp = this.camera.toScreen(bx, by);
      if (sp.x < -br - 90 || sp.y < -br - 140 || sp.x > sw + br + 90 || sp.y > sh + br + 90) continue;
      const fade = Math.min(1, left / 1.5);
      fireG.circle(bx, by, br).fill({ color: 0xe8541a, alpha: 0.22 * fade });
      fireG.circle(bx, by, br * 0.6).fill({ color: 0xffb347, alpha: 0.16 * fade });
      const n = tongues === 3 ? 16 : tongues === 2 ? 11 : 7;
      for (let k = 0; k < n; k++) {
        const a = hash01(j, k) * Math.PI * 2, d = Math.sqrt(hash01(j, k + 40)) * br * 0.9;
        this.flame(bx + Math.cos(a) * d, by + Math.sin(a) * d, now, j * 31 + k, 0.8 + 0.4 * fade);
      }
      if (j % 8 === 0) this.effects.smoke(fireG, bx, by - 24, now, j, this.wind);
    }
    this.effects.draw(fireG, now);
    // one-shot effects
    this.fx = this.fx.filter((f) => now - f.t0 < 700);
    for (const f of this.fx) {
      const k = (now - f.t0) / 700;
      const x = f.x * TILE, y = f.y * TILE;
      if (f.k === "puff") fireG.circle(x, y - 6 - k * 10, 6 + k * 10).fill({ color: 0x8a817a, alpha: 0.5 * (1 - k) });
      else if (f.k === "splash") { fireG.circle(x, y, 8 + k * 22).stroke({ width: 2, color: 0xdff4ff, alpha: 1 - k }); fireG.circle(x, y - k * 12, 5).fill({ color: 0xbfe6ff, alpha: 0.7 * (1 - k) }); }
      else if (f.k === "boom") fireG.circle(x, y, 6 + k * 14).fill({ color: 0xffb040, alpha: 0.6 * (1 - k) });
    }

    this.drawBigFx(fireG, now);
    this.world.x += this.shakeUntil > now ? (Math.random() - 0.5) * 10 : 0;
    this.world.y += this.shakeUntil > now ? (Math.random() - 0.5) * 10 : 0;

    // placement ghost / road preview
    if (this.ghost) {
      const d = BUILDINGS[this.ghost.kind];
      ov.rect(this.ghost.tx * TILE, this.ghost.ty * TILE, d.w * TILE, d.h * TILE).fill({ color: this.ghost.ok ? 0x4cd964 : 0xe24b3b, alpha: 0.35 }).stroke({ width: 2, color: this.ghost.ok ? 0x4cd964 : 0xe24b3b });
    }
    for (let k = 0; k < this.roadPreview.length; k += 2) ov.rect(this.roadPreview[k]! * TILE + 4, this.roadPreview[k + 1]! * TILE + 4, TILE - 8, TILE - 8).fill({ color: 0xc9b283, alpha: 0.6 });
  }

  private drawBigFx(g: Graphics, now: number): void {
    const MISSILE_MS = HERO_FX.missile.delaySec * 1000;
    this.bigFx = this.bigFx.filter((f) => now - f.t0 < (f.k === "missile" ? MISSILE_MS : f.k === "blast" ? 1100 : 500));
    for (const f of this.bigFx) {
      const age = now - f.t0;
      const tx = f.x * TILE, ty = f.y * TILE - this.elev(f.x, f.y);
      if (f.k === "missile") {
        const p = Math.min(1, age / MISSILE_MS);
        const R = HERO_FX.missile.radius * TILE;
        // danger zone on the ground, pulsing faster as the missile closes in
        const pulse = 0.5 + 0.5 * Math.sin(age / (200 - 120 * p));
        g.ellipse(tx, ty, R, R * 0.6).fill({ color: 0xff3b2e, alpha: 0.08 + 0.1 * pulse }).stroke({ width: 3, color: 0xff5a4a, alpha: 0.5 + 0.4 * pulse });
        g.moveTo(tx - 22, ty).lineTo(tx + 22, ty).moveTo(tx, ty - 14).lineTo(tx, ty + 14).stroke({ width: 2, color: 0xffd0c8, alpha: 0.9 });
        // the missile itself comes from beyond the screen edge, accelerating
        const L = Math.max(this.app.screen.width, this.app.screen.height) / this.camera.zoom + 360;
        const e = p * p * (0.4 + 0.6 * p);
        const sx = tx + 0.38 * L, sy = ty - L;
        const mx = sx + (tx - sx) * e, my = sy + (ty - sy) * e;
        const dx = tx - sx, dy = ty - sy, dl = Math.hypot(dx, dy), ux = dx / dl, uy = dy / dl, px = -uy, py = ux;
        // exhaust flame and smoke trail
        g.poly([mx - ux * 8 + px * 5, my - uy * 8 + py * 5, mx - ux * (44 + 14 * Math.sin(age / 40)), my - uy * (44 + 14 * Math.sin(age / 40)), mx - ux * 8 - px * 5, my - uy * 8 - py * 5]).fill({ color: 0xffa23a, alpha: 0.95 });
        for (let k = 1; k <= 8; k++) g.circle(mx - ux * (26 + k * 22), my - uy * (26 + k * 22), 5 + k * 1.6).fill({ color: 0xd8d3cc, alpha: 0.28 * (1 - k / 9) });
        // body, nose cone and fins
        g.poly([mx - ux * 18 + px * 5, my - uy * 18 + py * 5, mx + ux * 12 + px * 5, my + uy * 12 + py * 5, mx + ux * 12 - px * 5, my + uy * 12 - py * 5, mx - ux * 18 - px * 5, my - uy * 18 - py * 5]).fill(0xe8eaee).stroke({ width: 1.5, color: 0x4a4f58 });
        g.poly([mx + ux * 12 + px * 5, my + uy * 12 + py * 5, mx + ux * 26, my + uy * 26, mx + ux * 12 - px * 5, my + uy * 12 - py * 5]).fill(0xd8382e).stroke({ width: 1.5, color: 0x6a1812 });
        g.poly([mx - ux * 18 + px * 5, my - uy * 18 + py * 5, mx - ux * 26 + px * 11, my - uy * 26 + py * 11, mx - ux * 10 + px * 5, my - uy * 10 + py * 5]).fill(0xd8382e);
        g.poly([mx - ux * 18 - px * 5, my - uy * 18 - py * 5, mx - ux * 26 - px * 11, my - uy * 26 - py * 11, mx - ux * 10 - px * 5, my - uy * 10 - py * 5]).fill(0xd8382e);
      } else if (f.k === "blast") {
        const k = age / 1100, R = HERO_FX.missile.radius * TILE;
        if (age < 220) g.circle(tx, ty - 10, R * 0.9 * (age / 220)).fill({ color: 0xffffff, alpha: 0.95 * (1 - age / 260) });
        g.ellipse(tx, ty, R * (0.2 + 1.0 * Math.min(1, k * 2)), R * (0.12 + 0.6 * Math.min(1, k * 2))).stroke({ width: 5 * (1 - k) + 1, color: 0xffd27a, alpha: 1 - k });
        g.ellipse(tx, ty - 8 * k, R * 0.7 * Math.min(1, k * 3 + 0.2), R * 0.42 * Math.min(1, k * 3 + 0.2)).fill({ color: 0xff7a1a, alpha: 0.55 * (1 - k) });
        for (let i = 0; i < 14; i++) {
          const a = i * 0.9 + hash01(i, 3) * 3, r = R * 0.8 * Math.min(1, k * 2.2) * (0.4 + hash01(i, 5) * 0.6);
          g.circle(tx + Math.cos(a) * r, ty + Math.sin(a) * r * 0.6 - k * 34 * (0.5 + hash01(i, 7)), 9 + k * 16).fill({ color: 0x3b3633, alpha: 0.4 * (1 - k) });
        }
      } else {
        const k = age / 500, x2 = (f.x2 ?? f.x) * TILE, y2 = (f.y2 ?? f.y) * TILE - this.elev(f.x2 ?? f.x, f.y2 ?? f.y);
        const oy = ty - 24;
        g.moveTo(tx, oy).lineTo(x2, y2 - 14).stroke({ width: 26 * (1 - k) + 4, color: 0x59d8ff, alpha: 0.28 * (1 - k) });
        g.moveTo(tx, oy).lineTo(x2, y2 - 14).stroke({ width: 10 * (1 - k) + 2, color: 0xaef0ff, alpha: 0.85 * (1 - k) });
        g.moveTo(tx, oy).lineTo(x2, y2 - 14).stroke({ width: 4 * (1 - k) + 1, color: 0xffffff, alpha: 1 - k });
        g.circle(tx, oy, 16 * (1 - k) + 4).fill({ color: 0xdff9ff, alpha: 0.8 * (1 - k) });
      }
    }
  }

  /** A tiny role marker next to the health bar so soldiers can be told apart in a crowd: square infantry, triangle archer, diamond cavalry, hexagon siege, dot settler. */
  private rolePip(x: number, y: number, kind: UView["kind"], k: number): void {
    const o = this.overlay, s = 3.2 * k;
    switch (kind) {
      case "infantry": case "spearman": case "shieldman": o.rect(x - s, y - s, s * 2, s * 2); break;
      case "archer": o.poly([x, y - s - 0.6, x + s + 0.6, y + s, x - s - 0.6, y + s]); break;
      case "cavalry": case "knight": case "horseArcher": o.poly([x, y - s - 1, x + s + 1, y, x, y + s + 1, x - s - 1, y]); break;
      case "mangonel": o.poly([x - s, y - s * 0.6, x, y - s * 1.2, x + s, y - s * 0.6, x + s, y + s * 0.6, x, y + s * 1.2, x - s, y + s * 0.6]); break;
      default: o.circle(x, y, s * 0.85);
    }
    o.fill(0xf3e9c8).stroke({ width: 1, color: 0x1a1208 });
  }
  /** veteran rank: one or two gold chevrons beside the health bar */
  private rankChevrons(x: number, y: number, rank: number, k: number): void {
    const o = this.overlay, s = 2.6 * k;
    for (let i = 0; i < rank; i++) {
      const yy = y - i * 3.2 * k;
      o.moveTo(x - s, yy + s * 0.6).lineTo(x, yy - s * 0.4).lineTo(x + s, yy + s * 0.6).stroke({ width: 1.6 * k, color: 0xf2c230 });
    }
  }
  private hpBar(x: number, y: number, w: number, f: number, friendly: boolean): void {
    const c = f > 0.6 ? 0x4cd964 : f > 0.3 ? 0xf2c230 : 0xe24b3b;
    this.overlay.rect(x - 1, y - 1, w + 2, 5).fill({ color: 0x000000, alpha: 0.7 }).rect(x, y, w * Math.max(0, f), 3).fill(friendly ? c : 0xe24b3b);
  }
  private flame(x: number, y: number, now: number, seed: number, s: number): void {
    this.effects.flame(this.fire, this.fireAdd, x, y, now, seed, s, this.wind);
  }
  private attackFx(ranged: boolean, x: number, y: number, tx: number, ty: number, now: number, id: number): void {
    this.effects.attack(this.fire, ranged, x, y, tx, ty, now, id);
  }

  /** burning tiles within r of a tile (for the fire sound bed) */
  fireNear(tx: number, ty: number, r: number): number {
    let n = 0;
    for (const i of this.fireTiles) if (Math.hypot((i % this.map.w) - tx, Math.floor(i / this.map.w) - ty) <= r) n++;
    return n;
  }
  /** water tiles within r of a tile (for the water sound bed) */
  waterNear(tx: number, ty: number, r: number): number {
    let n = 0;
    for (let y = Math.max(0, ty - r); y <= Math.min(this.map.h - 1, ty + r); y++) for (let x = Math.max(0, tx - r); x <= Math.min(this.map.w - 1, tx + r); x++) { const c = this.tiles[y * this.map.w + x]; if (c === T.WATER || c === T.FORD || c === T.FLOODED) n++; }
    return n;
  }

  isForestTile(tx: number, ty: number): boolean { return isForest(this.tileCode(tx, ty)); }
}
