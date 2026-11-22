import {
  ALL_COMMANDER_IDS, COMMANDERS, ECONOMY, UNIT_KINDS, POINT_FLOATS, POINT_KINDS, POINTS, anchorFor, BUILDING_KINDS, BUILDINGS, FORMATIONS, T, UNITS, type BuildingKind, type Command, type FormationKind, type UnitKind,
} from "@hoj/sim";
import type { SimIn } from "@hoj/protocol";
import type { Application } from "pixi.js";
import { BUILDING_LABEL, TEAM_COLORS, TEAM_NAMES, TILE } from "./config";
import type { Game } from "./game";

type Mode = { t: "none" } | { t: "build"; kind: BuildingKind } | { t: "road"; tiles: Set<number>; painting: boolean } | { t: "torch" } | { t: "ability" } | { t: "attack" };
const $ = (id: string): HTMLElement => document.getElementById(id)!;
const KIND_LABEL: Record<UnitKind, string> = { settler: "Settler", infantry: "Infantry", archer: "Archer", cavalry: "Cavalry", boat: "Boat", spearman: "Spearman", knight: "Knight", mangonel: "Mangonel" };
const TILE_COLOR: Record<number, string> = {
  [T.STEPPE]: "#9fae62", [T.DUNES]: "#d8bf84", [T.FOREST]: "#4a6b34", [T.WATER]: "#3f78a8", [T.FORD]: "#7fb4c4", [T.ROCK]: "#8d8577",
  [T.MOUNTAIN]: "#6d655c", [T.HILL]: "#b9b86e", [T.STUMP]: "#9fae62", [T.SMOLDER]: "#4a6b34", [T.BURNING]: "#e8541a", [T.ASH]: "#3a3432",
  [T.BRIDGE]: "#9a7040", [T.BURNING_BRIDGE]: "#e8541a",
};
const MM = 180;

export class UI {
  mode: Mode = { t: "none" };
  formation: FormationKind = "line";
  private lastFacing = { x: 0, y: 1 };
  private drag: { sx: number; sy: number; cx: number; cy: number } | null = null;
  private shiftCmd = false;
  private lastClick = { t: 0, id: 0 };
  private rdrag: { sx: number; sy: number; cx: number; cy: number } | null = null;
  private held = new Set<string>();
  private panelSig = "";
  private mmBase: HTMLCanvasElement | null = null;
  private mmTick = 0;
  private cursor = { x: 0, y: 0 };
  private lastRes = { t: 0, gold: -1, rate: 0 };
  private hudAt = 0;
  private resHtml = "";

  constructor(private game: Game, private send: (m: SimIn) => void, private app: Application, private opts: { sandbox: boolean; online?: boolean }) {
    this.bindInput();
    this.bindMinimap();
    $("speed").addEventListener("click", (e) => {
      const s = Number((e.target as HTMLElement).dataset["s"]);
      if (s) this.send({ t: "speed", speed: s });
    });
  }

  private cmd(c: Command): void { this.send({ t: "cmd", cmd: c }); }
  private me(): number { return this.game.viewer; }

  // ---------- orders ----------
  private issueMove(x: number, y: number, facing?: { x: number; y: number }, reform = false, attackMove = false): void {
    const sel = this.game.selectedUnits();
    if (sel.length === 0) return;
    let f = facing;
    if (!f) {
      const cx = sel.reduce((s, u) => s + u.cx, 0) / sel.length, cy = sel.reduce((s, u) => s + u.cy, 0) / sel.length;
      const dx = x - cx, dy = y - cy, l = Math.hypot(dx, dy);
      f = !reform && l > 0.5 ? { x: dx / l, y: dy / l } : this.lastFacing;
    }
    this.lastFacing = f;
    this.cmd({ t: "move", owner: this.me(), ids: sel.map((u) => u.id), x, y, formation: this.formation, facing: f, ...(attackMove ? { attackMove: true } : {}) });
  }
  setFormation(f: FormationKind): void {
    this.formation = f;
    const sel = this.game.selectedUnits().filter((u) => u.kind !== "settler");
    if (sel.length > 0) {
      const cx = sel.reduce((s, u) => s + u.cx, 0) / sel.length, cy = sel.reduce((s, u) => s + u.cy, 0) / sel.length;
      this.cmd({ t: "move", owner: this.me(), ids: sel.map((u) => u.id), x: cx, y: cy, formation: f, facing: this.lastFacing });
    }
    this.panelSig = "";
  }

  private rightClick(sx: number, sy: number, rd: { sx: number; sy: number; cx: number; cy: number }): void {
    const g = this.game;
    const sel = g.selectedUnits();
    const { tx, ty } = g.worldToTile(sx, sy);
    const p = g.toGround(sx, sy);
    const dragLen = Math.hypot(rd.cx - rd.sx, rd.cy - rd.sy);
    if (sel.length === 0) {
      const b = g.selectedBuilding !== null ? g.buildings.get(g.selectedBuilding) : null;
      if (b && g.isMine(b.owner)) this.cmd({ t: "rally", owner: this.me(), building: b.id, x: p.x / TILE, y: p.y / TILE });
      return;
    }
    const ids = sel.map((u) => u.id);
    const enemyU = g.pickUnit(sx, sy, false);
    if (enemyU) { this.cmd({ t: "attack", owner: this.me(), ids, target: { k: "u", id: enemyU.id } }); return; }
    const leader = g.pickUnit(sx, sy, true);
    if (leader && leader.hero && sel.some((u) => u.id !== leader.id && u.kind !== "settler" && u.kind !== "boat")) {
      this.cmd({ t: "follow", owner: this.me(), ids: ids.filter((id) => id !== leader.id), leader: leader.id });
      this.toast(`Escorting ${COMMANDERS[ALL_COMMANDER_IDS[leader.hero - 1]!].name}: the escort moves with the commander and fights on its own`);
      return;
    }
    const vein = g.veinAt(p.x / TILE, p.y / TILE);
    if (vein >= 0 && sel.some((u) => u.kind === "settler")) {
      if ((g.veins[vein * 2] ?? 1) <= 0) this.toast("That vein has run dry");
      else this.cmd({ t: "mine", owner: this.me(), ids: sel.filter((u) => u.kind === "settler").map((u) => u.id), vein });
      return;
    }
    const myBoat = g.pickUnit(sx, sy, true);
    if (myBoat && myBoat.kind === "boat" && sel.some((u) => u.kind !== "boat")) { this.cmd({ t: "board", owner: this.me(), ids, boat: myBoat.id }); return; }
    const pyr = g.pointNear(p.x / TILE, p.y / TILE, 3);
    if (pyr && pyr.kind === "pyramid" && pyr.team === g.teamOf(g.viewer)) { this.cmd({ t: "garrison", owner: this.me(), ids, point: pyr.id }); this.toast("Garrisoning the Pyramid (U to leave)"); return; }
    const b = g.buildingAtTile(tx, ty);
    if (b && !g.isMine(b.owner)) { this.cmd({ t: "attack", owner: this.me(), ids, target: { k: "b", id: b.id } }); return; }
    if (b && g.isMine(b.owner) && !(b.flags & 2) && sel.some((u) => u.kind === "settler")) { this.cmd({ t: "assist", owner: this.me(), ids, building: b.id }); return; }
    if (sel.some((u) => u.kind === "settler") && dragLen < 14) {
      // trees are drawn taller than their tile, so also accept a click on the canopy (forest tiles just below)
      const f = this.treeNear(p.x / TILE, p.y / TILE);
      if (f) { this.cmd({ t: "chop", owner: this.me(), ids, tx: f.tx, ty: f.ty }); return; }
    }
    this.issueMove(p.x / TILE, p.y / TILE, dragLen > 14 ? { x: (rd.cx - rd.sx) / dragLen, y: (rd.cy - rd.sy) / dragLen } : undefined);
  }

  private treeNear(x: number, y: number): { tx: number; ty: number } | null {
    let best: { tx: number; ty: number } | null = null;
    let bd = Infinity;
    for (let dy = -1; dy <= 3; dy++) for (let dx = -1; dx <= 1; dx++) {
      const tx = Math.floor(x) + dx, ty = Math.floor(y) + dy;
      if (this.game.tileCode(tx, ty) !== T.FOREST) continue;
      const d = Math.hypot(tx + 0.5 - x, ty - 0.2 - y); // canopy sits above the tile centre
      if (d < bd && d < 1.7) { bd = d; best = { tx, ty }; }
    }
    return best;
  }

  // ---------- input ----------
  private local(e: MouseEvent): { x: number; y: number } {
    const r = this.app.canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }
  /** hover box + cursor: pointer on your own, crosshair on something you could attack */
  private updateHover(sx: number, sy: number): void {
    const g = this.game;
    const canvas = this.app.canvas;
    const sel = g.selectedUnits();
    g.hover = null;
    let cursor = "default";
    const mine = g.pickUnit(sx, sy, true);
    const foe = g.pickUnit(sx, sy, false);
    if (foe) { g.hover = { k: "u", id: foe.id }; cursor = sel.length ? "crosshair" : "pointer"; }
    else if (mine) { g.hover = { k: "u", id: mine.id }; cursor = "pointer"; }
    else {
      const { tx, ty } = g.worldToTile(sx, sy);
      const b = g.buildingAtTile(tx, ty);
      const p = g.toGround(sx, sy);
      const v = g.veinAt(p.x / TILE, p.y / TILE);
      if (b) { g.hover = { k: "b", id: b.id }; cursor = !g.isMine(b.owner) && sel.length ? "crosshair" : "pointer"; }
      else if (v >= 0) { g.hover = { k: "v", id: v }; cursor = sel.some((u) => u.kind === "settler") ? "copy" : "pointer"; }
    }
    if (this.mode.t === "attack") cursor = "crosshair";
    canvas.style.cursor = cursor;
  }

  private cancelMode(): void { this.mode = { t: "none" }; this.game.ghost = null; this.game.roadPreview = []; this.panelSig = ""; }

  private bindInput(): void {
    const canvas = this.app.canvas;
    const g = this.game;
    canvas.addEventListener("contextmenu", (e) => e.preventDefault());
    canvas.addEventListener("pointerdown", (e) => {
      const p = this.local(e);
      canvas.setPointerCapture(e.pointerId);
      if (e.button === 2) {
        if (this.mode.t !== "none") { this.cancelMode(); return; }
        this.rdrag = { sx: p.x, sy: p.y, cx: p.x, cy: p.y };
      } else if (e.button === 0) {
        if (this.mode.t === "build") { this.placeBuilding(p.x, p.y, e.shiftKey); return; }
        if (this.mode.t === "torch") { this.torchAt(p.x, p.y); return; }
        if (this.mode.t === "ability") { this.castAt(p.x, p.y); return; }
        if (this.mode.t === "attack") { this.attackAt(p.x, p.y); return; }
        if (this.mode.t === "road") { this.mode.painting = true; this.paintRoad(p.x, p.y); return; }
        // Shift+click is the laptop-friendly "right click": move / attack / chop / mine / board
        if (e.shiftKey) { this.shiftCmd = true; this.rdrag = { sx: p.x, sy: p.y, cx: p.x, cy: p.y }; return; }
        this.drag = { sx: p.x, sy: p.y, cx: p.x, cy: p.y };
      }
    });
    canvas.addEventListener("pointermove", (e) => {
      const p = this.local(e);
      this.cursor = p;
      if (this.drag) { this.drag.cx = p.x; this.drag.cy = p.y; }
      if (this.rdrag) { this.rdrag.cx = p.x; this.rdrag.cy = p.y; }
      if (e.buttons & 4) g.camera.pan(e.movementX, e.movementY);
      this.updateHover(p.x, p.y);
      if (this.mode.t === "build") {
        const { tx, ty } = g.worldToTile(p.x, p.y);
        const a = anchorFor(this.mode.kind, tx, ty);
        g.ghost = { kind: this.mode.kind, tx: a.x, ty: a.y, ok: g.placeOk(this.mode.kind, a.x, a.y) };
      } else if (this.mode.t === "road" && this.mode.painting) this.paintRoad(p.x, p.y);
    });
    canvas.addEventListener("pointerup", (e) => {
      const p = this.local(e);
      if (e.button === 0 && this.mode.t === "road" && this.mode.painting) {
        const tiles = [...this.mode.tiles].flatMap((i) => [i % g.map.w, (i / g.map.w) | 0]);
        const ids = g.selectedUnits().filter((u) => u.kind === "settler").map((u) => u.id);
        if (tiles.length && ids.length) this.cmd({ t: "road", owner: this.me(), ids, tiles });
        this.cancelMode();
        return;
      }
      if (e.button === 0 && this.drag) {
        const d = this.drag;
        this.drag = null;
        this.finishSelect(d, p, e.ctrlKey || e.metaKey);
      } else if ((e.button === 2 || (e.button === 0 && this.shiftCmd)) && this.rdrag) {
        const d = this.rdrag;
        this.rdrag = null;
        this.shiftCmd = false;
        this.rightClick(d.sx, d.sy, { ...d, cx: p.x, cy: p.y });
      }
    });
    canvas.addEventListener("wheel", (e) => {
      e.preventDefault();
      const p = this.local(e);
      g.camera.zoomAt(p.x, p.y, Math.exp(-e.deltaY * 0.0015), this.app.screen.width, this.app.screen.height);
    }, { passive: false });

    window.addEventListener("keydown", (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "a") {
        e.preventDefault();
        this.selectGroup("all");
        return;
      }
      const k = e.key.toLowerCase();
      if (k >= "1" && k <= String(FORMATIONS.length)) this.setFormation(FORMATIONS[Number(k) - 1]!);
      else if (k === "tab") { e.preventDefault(); this.switchViewer(); }
      else if (k === "h") g.goHome();
      else if (k === "escape") { this.cancelMode(); g.selected.clear(); g.selectedBuilding = null; this.panelSig = ""; }
      else if (k === "x") { const ids = g.selectedUnits().map((u) => u.id); if (ids.length) this.cmd({ t: "stop", owner: this.me(), ids }); }
      else if (k === "f") this.startTorch();
      else if (k === "q") this.startAbility();
      else if (k === "e") this.selectGroup("military");
      else if (k === "v") this.selectGroup("settlers");
      else if (k === "i") this.selectGroup("idle");
      else if (k === "u") this.leave();
      else if (k === "c") { if (g.selectedUnits().length) { this.mode = { t: "attack" }; this.toast("Attack: click an enemy, or the ground to attack-move (Esc cancels)"); } }
      else if (k === "delete" || k === "backspace") this.demolish();
      else this.held.add(k);
    });
    window.addEventListener("keyup", (e) => this.held.delete(e.key.toLowerCase()));
    window.addEventListener("blur", () => this.held.clear());
  }

  private finishSelect(d: { sx: number; sy: number }, p: { x: number; y: number }, shift: boolean): void {
    const g = this.game;
    const moved = Math.hypot(p.x - d.sx, p.y - d.sy) > 5;
    if (!shift) { g.selected.clear(); g.selectedBuilding = null; }
    if (!moved) {
      const u = g.pickUnit(p.x, p.y, true);
      if (u) {
        const now = performance.now();
        if (this.lastClick.id === u.id && now - this.lastClick.t < 400) {
          // double-click: everything of that kind you can see on screen
          for (const v of g.mineUnits()) {
            const s = g.camera.toScreen(v.cx * TILE, v.cy * TILE);
            if (v.kind === u.kind && v.hero === u.hero && s.x >= 0 && s.y >= 0 && s.x <= this.app.screen.width && s.y <= this.app.screen.height) g.selected.add(v.id);
          }
        } else if (shift && g.selected.has(u.id)) g.selected.delete(u.id); else g.selected.add(u.id);
        this.lastClick = { t: now, id: u.id };
      }
      else {
        const { tx, ty } = g.worldToTile(p.x, p.y);
        const b = g.buildingAtTile(tx, ty);
        if (b && g.isMine(b.owner)) g.selectedBuilding = b.id;
      }
    } else {
      const x0 = Math.min(d.sx, p.x), x1 = Math.max(d.sx, p.x), y0 = Math.min(d.sy, p.y), y1 = Math.max(d.sy, p.y);
      for (const v of g.mineUnits()) {
        const s = g.camera.toScreen(v.cx * TILE, v.cy * TILE);
        if (s.x >= x0 && s.x <= x1 && s.y >= y0 && s.y <= y1) g.selected.add(v.id);
      }
    }
    this.panelSig = "";
  }

  private placeBuilding(sx: number, sy: number, keep: boolean): void {
    const g = this.game;
    if (this.mode.t !== "build") return;
    const { tx, ty } = g.worldToTile(sx, sy);
    const a = anchorFor(this.mode.kind, tx, ty);
    const ids = g.selectedUnits().filter((u) => u.kind === "settler").map((u) => u.id);
    if (!g.placeOk(this.mode.kind, a.x, a.y) || ids.length === 0) { this.toast("Can't build there"); return; }
    const kind = this.mode.kind;
    this.cmd({ t: "build", owner: this.me(), ids, kind, x: a.x, y: a.y });
    if (!keep) this.cancelMode();
  }

  private paintRoad(sx: number, sy: number): void {
    if (this.mode.t !== "road") return;
    const { tx, ty } = this.game.worldToTile(sx, sy);
    const code = this.game.tileCode(tx, ty);
    // roads go on open ground only (not forest, water, cliffs or under buildings)
    if (![T.STEPPE, T.DUNES, T.STUMP, T.ASH, T.HILL].includes(code as never) || this.game.buildingAtTile(tx, ty)) return;
    this.mode.tiles.add(ty * this.game.map.w + tx);
    this.game.roadPreview = [...this.mode.tiles].flatMap((i) => [i % this.game.map.w, (i / this.game.map.w) | 0]);
  }

  private startTorch(): void {
    if (!this.game.selectedUnits().some((u) => u.kind === "infantry")) { this.toast("Select infantry to torch"); return; }
    this.mode = { t: "torch" };
    this.toast("Click a forest, bridge or palisade to set it alight (Esc cancels)");
  }
  private torchAt(sx: number, sy: number): void {
    const g = this.game;
    const { tx, ty } = g.worldToTile(sx, sy);
    const ids = g.selectedUnits().filter((u) => u.kind === "infantry").map((u) => u.id);
    const code = g.tileCode(tx, ty);
    const b = g.buildingAtTile(tx, ty);
    if (ids.length && (code === T.FOREST || code === T.BRIDGE || b?.kind === "palisade")) this.cmd({ t: "torch", owner: this.me(), ids, tx, ty });
    else this.toast("Nothing flammable there");
    this.cancelMode();
  }
  /** the commander to command: the selected one, else mine */
  private heroUnit(): ReturnType<Game["myHero"]> {
    const sel = this.game.selectedUnits().find((u) => u.hero);
    return sel ?? this.game.myHero();
  }
  private startAbility(): void {
    const h = this.heroUnit();
    if (!h) { this.toast("Your commander has fallen"); return; }
    const a = COMMANDERS[ALL_COMMANDER_IDS[h.hero - 1]!].ability;
    if (h.cd > 0.2) { this.toast(`${a.name} recharging (${Math.ceil(h.cd)}s)`); return; }
    if (a.target === "self") { this.cmd({ t: "ability", owner: this.me(), id: h.id }); return; }
    this.mode = { t: "ability" };
    this.toast(`${a.name}: ${a.target === "ground" ? "click a spot" : a.target === "building" ? "click one of your buildings" : a.target === "ally" ? "click a friendly unit" : "click an enemy"} (Esc cancels)`);
  }
  private castAt(sx: number, sy: number): void {
    const g = this.game;
    const h = this.heroUnit();
    this.cancelMode();
    if (!h) return;
    const a = COMMANDERS[ALL_COMMANDER_IDS[h.hero - 1]!].ability;
    const p = g.toGround(sx, sy);
    const base = { t: "ability" as const, owner: this.me(), id: h.id };
    if (a.target === "ground") this.cmd({ ...base, x: p.x / TILE, y: p.y / TILE });
    else if (a.target === "building") {
      const { tx, ty } = g.worldToTile(sx, sy);
      const b = g.buildingAtTile(tx, ty);
      if (b && g.isMine(b.owner)) this.cmd({ ...base, target: b.id }); else this.toast("Pick one of your buildings");
    } else {
      const u = g.pickUnit(sx, sy, a.target === "ally");
      if (u) this.cmd({ ...base, target: u.id }); else this.toast(a.target === "ally" ? "Pick a friendly unit" : "Pick an enemy unit");
    }
  }

  /** a deliberate attack order; the only way to strike a mosque, so a stray right-click can never call the Ababil */
  private attackAt(sx: number, sy: number): void {
    const g = this.game;
    this.cancelMode();
    const ids = g.selectedUnits().map((u) => u.id);
    if (!ids.length) return;
    const p = g.toGround(sx, sy);
    const eu = g.pickUnit(sx, sy, false);
    if (eu) { this.cmd({ t: "attack", owner: this.me(), ids, target: { k: "u", id: eu.id } }); return; }
    const { tx, ty } = g.worldToTile(sx, sy);
    const b = g.buildingAtTile(tx, ty);
    if (b && !g.isMine(b.owner)) { this.cmd({ t: "attack", owner: this.me(), ids, target: { k: "b", id: b.id } }); return; }
    const pt = g.pointNear(p.x / TILE, p.y / TILE, 3);
    if (pt && (pt.kind === "mosque" || pt.kind === "pyramid") && pt.team !== g.teamOf(g.viewer)) {
      this.cmd({ t: "attack", owner: this.me(), ids, target: { k: "n", id: pt.id } });
      this.toast(pt.kind === "mosque" ? "You struck a mosque: the Ababil descend on your troops!" : "Assaulting the Pyramid");
      return;
    }
    // nothing to hit there: attack-move, fighting whatever is met on the way
    this.issueMove(p.x / TILE, p.y / TILE, undefined, false, true);
  }

  /** U: unload the selected boat, else leave the nearest Pyramid garrison */
  private leave(): void {
    const g = this.game;
    const boat = g.selectedUnits().find((u) => u.kind === "boat");
    if (boat) { this.cmd({ t: "unload", owner: this.me(), boat: boat.id }); return; }
    const sel = g.selectedUnits()[0] ?? g.myHero();
    const c = sel ? { x: sel.cx, y: sel.cy } : { x: g.camera.x / TILE, y: g.camera.y / TILE };
    const pyr = g.pointNear(c.x, c.y, 60);
    if (pyr && pyr.kind === "pyramid" && pyr.team === g.teamOf(g.viewer)) this.cmd({ t: "ungarrison", owner: this.me(), point: pyr.id });
  }

  /** select-all shortcuts (also the buttons in the HUD) */
  selectGroup(which: "military" | "settlers" | "idle" | "all"): void {
    const g = this.game;
    g.selected.clear();
    g.selectedBuilding = null;
    for (const u of g.mineUnits()) {
      if (u.flags & 4096) continue; // inside a boat or fortress
      const settler = u.kind === "settler";
      const ok = which === "all" || (which === "military" && !settler && u.kind !== "boat") || (which === "settlers" && settler) || (which === "idle" && settler && !(u.flags & 64) && !(u.flags & 1));
      if (ok) g.selected.add(u.id);
    }
    this.panelSig = "";
    if (g.selected.size === 0) this.toast(which === "military" ? "No soldiers" : which === "settlers" ? "No settlers" : "Nothing to select");
  }

  private demolish(): void {
    const g = this.game;
    const b = g.selectedBuilding !== null ? g.buildings.get(g.selectedBuilding) : null;
    if (b && g.isMine(b.owner) && b.kind !== "citadel") { this.cmd({ t: "demolish", owner: this.me(), building: b.id }); g.selectedBuilding = null; this.panelSig = ""; }
  }
  private switchViewer(): void {
    if (this.opts.online) return; // online you only ever see your own side
    const g = this.game;
    const n = (g.viewer + 1) % g.players;
    g.setViewer(n);
    this.send({ t: "viewer", player: n });
    this.panelSig = "";
    this.cancelMode();
  }

  // ---------- HUD ----------
  toast(msg: string): void {
    const t = $("toast");
    t.textContent = msg;
    t.style.opacity = "1";
    window.clearTimeout((t as unknown as { _h?: number })._h);
    (t as unknown as { _h?: number })._h = window.setTimeout(() => (t.style.opacity = "0"), 2400);
  }

  private panel(): void {
    const g = this.game;
    const sel = g.selectedUnits();
    const b = g.selectedBuilding !== null ? g.buildings.get(g.selectedBuilding) : null;
    const gold = g.res[g.viewer * 2] ?? 0, wood = g.res[g.viewer * 2 + 1] ?? 0;
    const counts: Record<string, number> = {};
    sel.forEach((u) => (counts[u.kind] = (counts[u.kind] ?? 0) + 1));
    const hero = sel.find((u) => u.hero) ?? null;
    const sig = JSON.stringify([counts, hero ? Math.ceil(hero.cd) : -1, b?.id, b?.qLen, b ? b.flags : 0, this.mode.t, this.formation, BUILDING_KINDS.map((k) => (wood >= BUILDINGS[k].costWood ? 1 : 0)), UNIT_KINDS.map((k) => (gold >= UNITS[k].costGold && wood >= UNITS[k].costWood ? 1 : 0))]);
    const el = $("panel");
    if (sig !== this.panelSig) {
      this.panelSig = sig;
      const parts: string[] = [];
      if (sel.length) {
        parts.push(`<div class="sum">${Object.entries(counts).map(([k, n]) => `${n} ${KIND_LABEL[k as UnitKind]}${n > 1 && k !== "infantry" ? "s" : ""}`).join(" · ")}</div>`);
        if (sel.some((u) => u.kind !== "settler")) {
          parts.push(`<div class="row">${FORMATIONS.map((f, i) => `<button data-a="form" data-v="${f}" class="${f === this.formation ? "on" : ""}">${i + 1} ${f}</button>`).join("")}</div>`);
          parts.push(`<div class="row"><button data-a="stop">Stop (X)</button>${sel.some((u) => u.kind === "infantry") ? `<button data-a="torch" class="${this.mode.t === "torch" ? "on" : ""}">🔥 Torch (F)</button>` : ""}</div>`);
        }
        if (hero) {
          const c = COMMANDERS[ALL_COMMANDER_IDS[hero.hero - 1]!];
          parts.push(`<div class="row"><button data-a="ability" class="${this.mode.t === "ability" ? "on" : ""}" ${hero.cd > 0.2 ? "disabled" : ""} title="${c.ability.blurb}">Q ${c.ability.name} <i>${hero.cd > 0.2 ? `${Math.ceil(hero.cd)}s` : "ready"}</i></button></div><div class="dim">${c.name}: ${c.passive}</div>`);
        }
        if (sel.some((u) => u.kind === "settler")) {
          parts.push(`<div class="row wrap">${BUILDING_KINDS.filter((k) => BUILDINGS[k].buildable).map((k) => `<button data-a="build" data-v="${k}" ${wood < BUILDINGS[k].costWood ? "disabled" : ""} class="${this.mode.t === "build" && this.mode.kind === k ? "on" : ""}">${BUILDING_LABEL[k]} <i>${BUILDINGS[k].costWood}w</i></button>`).join("")}<button data-a="road" class="${this.mode.t === "road" ? "on" : ""}">Road <i>1w/tile</i></button></div>`);
        }
      }
      if (b && g.isMine(b.owner)) {
        const d = BUILDINGS[b.kind];
        parts.push(`<div class="sum">${BUILDING_LABEL[b.kind]}${b.flags & 2 ? "" : " (under construction)"}${b.qLen ? ` · training ${b.qLen}` : ""}</div>`);
        if (b.flags & 2 && b.qLen) parts.push(`<div class="qbar"><i></i></div>`);
        if (b.flags & 2 && d.trains.length) parts.push(`<div class="row">${d.trains.map((k) => `<button data-a="train" data-v="${k}" ${gold < UNITS[k].costGold || wood < UNITS[k].costWood ? "disabled" : ""}>${KIND_LABEL[k]} <i>${UNITS[k].costGold}g${UNITS[k].costWood ? ` ${UNITS[k].costWood}w` : ""}</i></button>`).join("")}</div><div class="dim">Right-click ground to set rally point</div>`);
        if (b.kind !== "citadel") parts.push(`<div class="row"><button data-a="demolish">Demolish (Del)</button></div>`);
      }
      el.innerHTML = parts.join("");
      el.style.display = parts.length ? "block" : "none";
    }
    const fill = el.querySelector<HTMLElement>(".qbar i");
    if (fill && b) fill.style.width = `${Math.round(Math.min(1, b.qProg) * 100)}%`;
  }

  private bindMinimap(): void {
    const mm = $("minimap") as HTMLCanvasElement;
    mm.width = MM; mm.height = MM;
    const to = (e: MouseEvent): { x: number; y: number } => {
      const r = mm.getBoundingClientRect();
      return { x: ((e.clientX - r.left) / r.width) * this.game.map.w, y: ((e.clientY - r.top) / r.height) * this.game.map.h };
    };
    let down = false;
    mm.addEventListener("contextmenu", (e) => e.preventDefault());
    mm.addEventListener("pointerdown", (e) => {
      const p = to(e);
      if (e.button === 2) this.issueMove(p.x, p.y);
      else { down = true; this.game.camera.x = p.x * TILE; this.game.camera.y = p.y * TILE; }
    });
    mm.addEventListener("pointermove", (e) => { if (down) { const p = to(e); this.game.camera.x = p.x * TILE; this.game.camera.y = p.y * TILE; } });
    window.addEventListener("pointerup", () => (down = false));
  }

  private drawMinimap(): void {
    const g = this.game;
    const mm = $("minimap") as HTMLCanvasElement;
    const c = mm.getContext("2d")!;
    const { w, h } = g.map;
    if (!this.mmBase) { this.mmBase = document.createElement("canvas"); this.mmBase.width = w; this.mmBase.height = h; }
    const bg = this.mmBase.getContext("2d")!;
    const img = bg.createImageData(w, h);
    const ex = g.explored[g.viewer]!;
    for (let i = 0; i < w * h; i++) {
      const col = TILE_COLOR[g.tiles[i]!] ?? "#000";
      const n = parseInt(col.slice(1), 16);
      const vis = (g.vis[i >> 3]! & (1 << (i & 7))) !== 0;
      const f = vis ? 1 : ex[i] ? 0.55 : 0.12;
      img.data[i * 4] = ((n >> 16) & 255) * f; img.data[i * 4 + 1] = ((n >> 8) & 255) * f; img.data[i * 4 + 2] = (n & 255) * f; img.data[i * 4 + 3] = 255;
    }
    bg.putImageData(img, 0, 0);
    c.imageSmoothingEnabled = false;
    c.drawImage(this.mmBase, 0, 0, MM, MM);
    const k = MM / w;
    for (const b of g.buildings.values()) { c.fillStyle = "#" + TEAM_COLORS[b.owner % 6]!.toString(16).padStart(6, "0"); c.fillRect(b.x * k, b.y * k, Math.max(3, b.w * k), Math.max(3, b.h * k)); }
    // enemy bases are always known: their Citadels stay marked on the minimap, fog or not, until seen to fall
    g.map.starts.forEach((st, p) => {
      if (g.isMine(p) || g.fallen.has(p) || (g.tick > 30 && (g.pop[p * 2] ?? 0) + (g.pop[p * 2 + 1] ?? 0) === 0)) return;
      const bx = st.x * k, by = st.y * k;
      c.fillStyle = "#" + TEAM_COLORS[p % 6]!.toString(16).padStart(6, "0");
      c.fillRect(bx - 4, by - 4, 8, 8);
      c.strokeStyle = "#fff"; c.lineWidth = 1.5; c.strokeRect(bx - 4.5, by - 4.5, 9, 9);
    });
    const ex2 = g.explored[g.viewer]!;
    for (let i = 0; i < g.points.length; i += POINT_FLOATS) {
      const px = g.points[i + 2]!, py = g.points[i + 3]!, team = g.points[i + 4]!;
      if (!ex2[py * w + px]) continue;
      const cx = (px + 0.5) * k, cy = (py + 0.5) * k;
      c.fillStyle = team < 0 ? "#e8e0c8" : "#" + TEAM_COLORS[Math.max(0, g.teams.indexOf(team)) % 6]!.toString(16).padStart(6, "0");
      c.beginPath(); c.moveTo(cx, cy - 4); c.lineTo(cx + 3.5, cy); c.lineTo(cx, cy + 4); c.lineTo(cx - 3.5, cy); c.closePath(); c.fill();
      c.strokeStyle = "#1b1712"; c.lineWidth = 1; c.stroke();
    }
    void POINT_KINDS; void POINTS;
    for (const u of g.units.values()) { if (u.ghostUntil) continue; c.fillStyle = "#" + TEAM_COLORS[u.owner % 6]!.toString(16).padStart(6, "0"); c.fillRect(u.cx * k - 1, u.cy * k - 1, 2, 2); }
    const a = g.camera.toWorld(0, 0), z = g.camera.toWorld(this.app.screen.width, this.app.screen.height);
    c.strokeStyle = "#fff"; c.lineWidth = 1;
    c.strokeRect((a.x / TILE) * k, (a.y / TILE) * k, ((z.x - a.x) / TILE) * k, ((z.y - a.y) / TILE) * k);
  }

  /** per-frame: camera keys, HUD refresh */
  frame(dtMs: number): void {
    const g = this.game;
    const speed = (900 * dtMs) / 1000 / g.camera.zoom;
    if (this.held.has("w") || this.held.has("arrowup")) g.camera.y -= speed;
    if (this.held.has("s") || this.held.has("arrowdown")) g.camera.y += speed;
    if (this.held.has("a") || this.held.has("arrowleft")) g.camera.x -= speed;
    if (this.held.has("d") || this.held.has("arrowright")) g.camera.x += speed;
    g.camera.apply(this.app.screen.width, this.app.screen.height);

    // selection box and facing arrow (screen space)
    const ui = (this as unknown as { uiG?: import("pixi.js").Graphics }).uiG;
    if (ui) {
      ui.clear();
      if (this.drag && Math.hypot(this.drag.cx - this.drag.sx, this.drag.cy - this.drag.sy) > 5) {
        ui.rect(Math.min(this.drag.sx, this.drag.cx), Math.min(this.drag.sy, this.drag.cy), Math.abs(this.drag.cx - this.drag.sx), Math.abs(this.drag.cy - this.drag.sy)).fill({ color: 0xffffff, alpha: 0.08 }).stroke({ width: 1, color: 0xffffff, alpha: 0.8 });
      }
      if (this.rdrag && Math.hypot(this.rdrag.cx - this.rdrag.sx, this.rdrag.cy - this.rdrag.sy) > 14) {
        ui.moveTo(this.rdrag.sx, this.rdrag.sy).lineTo(this.rdrag.cx, this.rdrag.cy).stroke({ width: 3, color: 0xffe08a, alpha: 0.9 });
        ui.circle(this.rdrag.sx, this.rdrag.sy, 5).fill({ color: 0xffe08a });
      }
    }

    const now = performance.now();
    // HUD text and panel are DOM work: refresh at ~5 Hz and only when the content changed
    if (now - this.hudAt > 200) {
      this.hudAt = now;
      const gold = g.res[g.viewer * 2] ?? 0, wood = g.res[g.viewer * 2 + 1] ?? 0;
      if (this.lastRes.gold < 0) this.lastRes = { t: now, gold, rate: 0 };
      else if (now - this.lastRes.t > 2000) this.lastRes = { t: now, gold, rate: Math.max(0, (gold - this.lastRes.gold) / ((now - this.lastRes.t) / 1000)) };
      const col = "#" + TEAM_COLORS[g.viewer % 6]!.toString(16).padStart(6, "0");
      const secs = Math.floor(g.tick / 10);
      const ang = Math.round((Math.atan2(g.wind[1], g.wind[0]) * 180) / Math.PI);
      const html = `<b style="color:${col}">● ${TEAM_NAMES[g.viewer % 6]}</b> &nbsp; <span class="coin"></span> <b>${Math.floor(gold)}</b> <span class="dim">+${this.lastRes.rate.toFixed(1)}/s</span> &nbsp; 🪵 <b>${Math.floor(wood)}</b> &nbsp; <span title="units (limit ${ECONOMY.unitCap})">👥 <b>${(g.pop[g.viewer * 2] ?? 0) + (g.pop[g.viewer * 2 + 1] ?? 0)}</b>/${ECONOMY.unitCap}</span> &nbsp; ⏱ ${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, "0")} &nbsp; <span title="wind">🌬 <span style="display:inline-block;transform:rotate(${ang}deg)">➤</span></span>`;
      if (html !== this.resHtml) { this.resHtml = html; $("res").innerHTML = html; }
      const rows: string[] = [];
      for (let p = 0; p < g.players; p++) {
        const c = "#" + TEAM_COLORS[p % 6]!.toString(16).padStart(6, "0");
        const st = g.pop[p * 2] ?? 0, ml = g.pop[p * 2 + 1] ?? 0;
        const ally = g.teamOf(p) === g.teamOf(g.viewer);
        rows.push(`<div class="p${st + ml === 0 ? " out" : ""}"><b style="color:${c}">● ${TEAM_NAMES[p % 6]}${p === g.viewer ? " (you)" : ally ? " ally" : ""}</b><span>⚔ ${ml}</span><span>⛏ ${st}</span><span class="dim">${st + ml} units</span></div>`);
      }
      const hi = g.heroes[g.viewer * 3] ?? 0;
      const hv = this.heroUnit();
      const hc = $("hero");
      if (hi > 0) {
        const c = COMMANDERS[ALL_COMMANDER_IDS[hi - 1]!];
        const state = hv ? (hv.cd > 0.2 ? `${c.ability.name} in ${Math.ceil(hv.cd)}s` : `<b>Q</b> ${c.ability.name} ready`) : `fallen, returns in ${Math.ceil(g.heroes[g.viewer * 3 + 1] ?? 0)}s`;
        const hh = `<span class="emb">${c.arabic}</span><div><b>${c.name}</b><div class="dim">${state}</div></div>`;
        if (hc.dataset.h !== hh) { hc.dataset.h = hh; hc.innerHTML = hh; hc.style.display = "flex"; }
      } else hc.style.display = "none";
      const pl = $("players");
      const phtml = rows.join("");
      if (pl.dataset.h !== phtml) { pl.dataset.h = phtml; pl.innerHTML = phtml; pl.style.display = "block"; }
      this.panel();
    }
    if (g.tick !== this.mmTick && g.tick % 3 === 0) { this.mmTick = g.tick; this.drawMinimap(); }

    const banner = $("banner");
    if (g.winner !== -2) {
      const mine = g.teamOf(g.viewer);
      banner.style.display = "flex";
      banner.innerHTML = `<div><h1>${g.winner === -1 ? "Draw" : g.winner === mine ? "Victory!" : "Defeat"}</h1><button onclick="location.reload()">Play again</button></div>`;
    }
    void this.opts;
  }

  attachScreenLayer(gr: import("pixi.js").Graphics): void { (this as unknown as { uiG: typeof gr }).uiG = gr; }

  /** panel button clicks */
  onPanelClick(el: HTMLElement): void {
    const a = el.dataset["a"];
    const v = el.dataset["v"];
    const g = this.game;
    if (a === "form") this.setFormation(v as FormationKind);
    else if (a === "stop") { const ids = g.selectedUnits().map((u) => u.id); if (ids.length) this.cmd({ t: "stop", owner: this.me(), ids }); }
    else if (a === "sel") this.selectGroup(v as "military" | "settlers" | "idle");
    else if (a === "ability") this.mode.t === "ability" ? this.cancelMode() : this.startAbility();
    else if (a === "torch") this.mode.t === "torch" ? this.cancelMode() : this.startTorch();
    else if (a === "build") { this.mode = { t: "build", kind: v as BuildingKind }; this.panelSig = ""; this.toast("Click to place (Shift to place several, Esc/right-click cancels)"); }
    else if (a === "road") { this.mode = { t: "road", tiles: new Set(), painting: false }; this.panelSig = ""; this.toast("Drag to paint a road"); }
    else if (a === "train" && g.selectedBuilding !== null) this.cmd({ t: "train", owner: this.me(), building: g.selectedBuilding, unit: v as UnitKind });
    else if (a === "demolish") this.demolish();
  }
}
