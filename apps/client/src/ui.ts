import { actionFor, keyFor } from "./keys";
import {
  ALL_COMMANDER_IDS, COMMANDERS, leaderOf, POWERS, POINT_FLOATS, anchorFor, FORMATIONS, T, type BuildingKind, type Command, type FormationKind, type UnitKind, FLAG } from "@hoj/sim";
import type { SimIn } from "@hoj/protocol";
import type { Application, Graphics } from "pixi.js";
import { hexColor, TEAM_COLORS, TILE, TILE_COLOR } from "./config";
import { audio } from "./audio";
import { Hud } from "./hud";
import { createEndScreen, type EndScreen } from "./endscreen";
import { isBraced, type Game } from "./game";

type Mode = { t: "none" } | { t: "build"; kind: BuildingKind; /** Alp Arslan's yurt trains unpacking a Citadel, not settlers building */ settle?: boolean } | { t: "road"; tiles: Set<number>; painting: boolean } | { t: "torch" } | { t: "ability" } | { t: "power"; slot: number } | { t: "attack" };
const $ = (id: string): HTMLElement => document.getElementById(id)!;
const MM = 180;
/** Minimap size: the map's shape fitted inside an MM x MM box, and the scale from tiles to minimap pixels. */
function mmFit(map: { w: number; h: number }): { W: number; H: number; k: number } {
  const k = MM / Math.max(map.w, map.h);
  return { W: Math.round(map.w * k), H: Math.round(map.h * k), k };
}
/** Size a minimap canvas (pixels and CSS box) to the map's shape; true if it changed. */
function fitCanvas(cv: HTMLCanvasElement, W: number, H: number): boolean {
  if (cv.width === W && cv.height === H) return false;
  cv.width = W; cv.height = H; cv.style.width = `${W}px`; cv.style.height = `${H}px`;
  return true;
}

export class UI {
  private uiG: Graphics | undefined;
  private pingsDrawn = false;
  mode: Mode = { t: "none" };
  formation: FormationKind = "line";
  private lastFacing = { x: 0, y: 1 };
  private drag: { sx: number; sy: number; cx: number; cy: number } | null = null;
  private shiftCmd = false;
  /** touch: active fingers by pointer id, and the single-finger tap/pan in progress */
  private fingers = new Map<number, { x: number; y: number }>();
  private tap: { sx: number; sy: number; moved: boolean } | null = null;
  private lastClick = { t: 0, id: 0 };
  private rdrag: { sx: number; sy: number; cx: number; cy: number } | null = null;
  private held = new Set<string>();
  panelSig = "x";
  private mmBase: HTMLCanvasElement | null = null;
  private mmTick = 0;
  private cursor = { x: 0, y: 0 };
  lastMoveAt = 0;
  hud!: Hud;
  private zoomGoal = 0;
  private lastAlertAt = 0;
  private end: EndScreen;

  /** watching an online match: Tab cycles whose view the server sends */
  spectator = false;
  /** my own seat online (the viewer changes when I follow someone else) */
  ownSeat = 0;
  /** spectating, or knocked out online: Tab follows other players */
  watching(): boolean { return this.spectator || (this.opts.online === true && this.game.fallen.has(this.ownSeat)); }
  constructor(private game: Game, readonly send: (m: SimIn) => void, private app: Application, readonly opts: { sandbox: boolean; online?: boolean }) {
    this.hud = new Hud(game, this, opts.online === true);
    this.bindInput();
    this.bindMinimap();
    this.end = createEndScreen(this.game);
    this.game.onAlert = (x, y) => { audio.play("alert", 0.8); this.alert(x, y); };
  }

  get cursorPos(): { x: number; y: number } { return this.cursor; }
  cmd(c: Command): void {
    this.send({ t: "cmd", cmd: c });
    const g = this.game;
    const mark = (x: number, y: number, kind: "move" | "attack" | "gather", ids: number[] = []): void => {
      g.effects.ripple(x * TILE, y * TILE - g.elev(x, y), kind);
      for (const id of ids) g.orderTargets.set(id, { x, y, kind });
    };
    const lead = g.selectedUnits()[0];
    const role = (a: "select" | "order", v = 0.8): void => audio.playRole(lead ? lead.kind : "infantry", a, v);
    switch (c.t) {
      case "move": mark(c.x, c.y, c.attackMove ? "attack" : "move", c.ids); role("order"); break;
      case "attack": {
        const u = c.target.k === "u" ? g.units.get(c.target.id) : undefined;
        const b = c.target.k === "b" ? g.buildings.get(c.target.id) : undefined;
        if (u) mark(u.cx, u.cy, "attack", c.ids); else if (b) mark(b.x + b.w / 2, b.y + b.h / 2, "attack", c.ids);
        role("order"); break;
      }
      case "chop": mark(c.tx + 0.5, c.ty + 0.5, "gather", c.ids); role("order"); break;
      case "mine": { const v = g.map.gold[c.vein]; if (v) mark(v.x + 0.5, v.y + 0.5, "gather", c.ids); role("order"); break; }
      case "rally": g.effects.ripple(c.x * TILE, c.y * TILE - g.elev(c.x, c.y), "gather"); audio.play("click", 0.6); break;
      case "torch": case "road": case "garrison": case "ungarrison": case "board": case "unload": case "follow": role("order"); break;
      case "build": audio.play("build", 0.9); break;
      case "ability": audio.play("ability", 0.9); break;
      case "train": case "demolish": case "cancelTrain": case "research": case "cancelResearch": audio.play("click", 0.8); break;
      default:
    }
  }
  me(): number { return this.game.viewer; }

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
      if (b && g.isMine(b.owner)) { this.cmd({ t: "rally", owner: this.me(), building: b.id, x: p.x / TILE, y: p.y / TILE }); g.rallies.set(b.id, { x: p.x / TILE, y: p.y / TILE }); }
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
    // a vein or tree outside our borders can't be worked, so the settlers simply walk there (the plain move below)
    if (vein >= 0 && sel.some((u) => u.kind === "settler") && g.ownsGround(Math.floor(p.x / TILE), Math.floor(p.y / TILE))) {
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
      if (f && g.ownsGround(f.tx, f.ty)) { this.cmd({ t: "chop", owner: this.me(), ids, tx: f.tx, ty: f.ty }); return; }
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
      else {
        const pt = g.pointNear(p.x / TILE, p.y / TILE, 1.6);
        if (pt && g.explored[g.viewer]?.[Math.floor(pt.y) * g.map.w + Math.floor(pt.x)] === 1) g.hover = { k: "p", id: pt.id };
      }
    }
    if (this.mode.t === "attack") cursor = "crosshair";
    canvas.style.cursor = cursor;
  }

  /** B: dig the selected spearmen / shieldmen in, or stand them down if any are dug in. */
  toggleStance(): void {
    const ds = this.game.selectedUnits().filter((u) => (u.kind === "spearman" || u.kind === "shieldman") && !(u.flags & FLAG.inside));
    if (!ds.length) return;
    const on = !ds.every(isBraced); // stand down only when every one is braced; any mix braces them all, so the group moves in unison
    this.cmd({ t: "stance", owner: this.me(), ids: ds.map((u) => u.id), on });
    this.panelSig = "";
  }

  /** Harun's Hire switch: train tiles hire at once for a premium instead of queueing */
  hire = false;

  private ghostOk(m: { kind: BuildingKind; settle?: boolean }, x: number, y: number): boolean {
    return m.settle ? this.game.settleOk(x, y) : this.game.placeOk(m.kind, x, y);
  }

  cancelMode(): void { this.mode = { t: "none" }; this.game.ghost = null; this.game.roadPreview = []; this.panelSig = ""; }

  private bindInput(): void {
    const canvas = this.app.canvas;
    const g = this.game;
    canvas.addEventListener("contextmenu", (e) => e.preventDefault());
    canvas.addEventListener("pointerleave", () => { this.edgeVec = { x: 0, y: 0 }; });
    canvas.addEventListener("pointerdown", (e) => {
      const p = this.local(e);
      canvas.setPointerCapture(e.pointerId);
      if (e.pointerType === "touch") { this.touchDown(e, p); return; }
      if (e.button === 2) {
        if (this.mode.t !== "none") { this.cancelMode(); return; }
        this.rdrag = { sx: p.x, sy: p.y, cx: p.x, cy: p.y };
      } else if (e.button === 0) {
        if (this.mode.t === "build") { this.placeBuilding(p.x, p.y, e.shiftKey); return; }
        if (this.mode.t === "torch") { this.torchAt(p.x, p.y); return; }
        if (this.mode.t === "ability") { this.castAt(p.x, p.y); return; }
        if (this.mode.t === "power") { this.castPowerAt(p.x, p.y, this.mode.slot); return; }
        if (this.mode.t === "attack") { this.attackAt(p.x, p.y); return; }
        if (this.mode.t === "road") { this.mode.painting = true; this.paintRoad(p.x, p.y); return; }
        // Shift+click is the laptop-friendly "right click": move / attack / chop / mine / board
        if (e.shiftKey) { this.shiftCmd = true; this.rdrag = { sx: p.x, sy: p.y, cx: p.x, cy: p.y }; return; }
        this.drag = { sx: p.x, sy: p.y, cx: p.x, cy: p.y };
      }
    });
    canvas.addEventListener("pointermove", (e) => {
      const p = this.local(e);
      if (e.pointerType === "touch") { this.touchMove(e, p); return; }
      this.cursor = { x: e.clientX, y: e.clientY };
      this.lastMoveAt = performance.now();
      const W = window.innerWidth, H = window.innerHeight, ex = e.clientX, ey = e.clientY;
      this.edgeVec = { x: ex <= 6 ? -1 : ex >= W - 6 ? 1 : 0, y: ey <= 6 ? -1 : ey >= H - 6 ? 1 : 0 };
      if (this.drag) { this.drag.cx = p.x; this.drag.cy = p.y; }
      if (this.rdrag) { this.rdrag.cx = p.x; this.rdrag.cy = p.y; }
      if (e.buttons & 4) g.camera.pan(e.movementX, e.movementY);
      this.updateHover(p.x, p.y);
      if (this.mode.t === "build") {
        const { tx, ty } = g.worldToTile(p.x, p.y);
        const a = anchorFor(this.mode.kind, tx, ty);
        g.ghost = { kind: this.mode.kind, tx: a.x, ty: a.y, ok: this.ghostOk(this.mode, a.x, a.y) };
      } else if (this.mode.t === "road" && this.mode.painting) this.paintRoad(p.x, p.y);
    });
    canvas.addEventListener("pointerup", (e) => {
      const p = this.local(e);
      if (e.pointerType === "touch") { this.touchUp(e, p); return; }
      if (e.button === 0 && this.mode.t === "road" && this.mode.painting) { this.commitRoad(); return; }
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
    canvas.addEventListener("pointercancel", (e) => { this.fingers.delete(e.pointerId); this.tap = null; });
    canvas.addEventListener("wheel", (e) => {
      e.preventDefault();
      const p = this.local(e);
      // the wheel zooms, and a trackpad pinch (sent as ctrl+wheel) zooms. Two-finger scroll panning is opt-in (Settings > Graphics),
      // because a mouse wheel and a trackpad scroll cannot be told apart reliably.
      let pad = false;
      try { pad = localStorage.getItem("hoj-trackpad") === "1"; } catch { /* storage unavailable */ }
      if (pad && !e.ctrlKey) { this.game.camera.pan(-e.deltaX, -e.deltaY); return; }
      this.zoomAnchor = p;
      this.zoomGoal = Math.max(-1.2, Math.min(1.2, this.zoomGoal - e.deltaY * (e.ctrlKey ? 0.012 : 0.0015)));
    }, { passive: false });

    window.addEventListener("keydown", (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "a") {
        e.preventDefault();
        this.selectGroup("all");
        return;
      }
      const k = e.key.toLowerCase();
      const act = actionFor(k);
      if (e.code.startsWith("Digit") && e.code !== "Digit0") {
        // Ctrl/Cmd or Shift + 1..9 sets a control group (browsers keep Ctrl+digit for tabs on some systems), plain 1..9 recalls it
        e.preventDefault();
        const n = Number(e.code.slice(5));
        if (e.ctrlKey || e.metaKey || e.shiftKey) this.hud.setGroup(n); else this.hud.recallGroup(n);
      }
      else if (act === "formation") this.setFormation(FORMATIONS[(FORMATIONS.indexOf(this.formation) + 1) % FORMATIONS.length]!);
      else if (act === "pause") this.hud.togglePause();
      else if (act === "centre") { const ids = [...g.selected]; if (ids.length) this.hud.centreOn(ids); else if (g.selectedBuilding !== null) { const b = g.buildings.get(g.selectedBuilding); if (b) { g.camera.x = (b.x + b.w / 2) * TILE; g.camera.y = (b.y + b.h / 2) * TILE; } } }
      else if (k === "tab") { e.preventDefault(); this.switchViewer(); }
      else if (act === "home") g.goHome();
      else if (k === " ") { e.preventDefault(); const p = g.lastPing; if (p) { g.camera.x = p.x * TILE; g.camera.y = p.y * TILE; } }
      else if (k === "escape") { this.cancelMode(); g.selected.clear(); g.selectedBuilding = null; this.panelSig = ""; }
      else if (act === "stop") { const ids = g.selectedUnits().map((u) => u.id); if (ids.length) this.cmd({ t: "stop", owner: this.me(), ids }); }
      else if (act === "stance") this.toggleStance();
      else if (act === "torch") this.startTorch();
      else if (act === "ability") this.startAbility();
      else if (act === "power1") this.startPower(0);
      else if (act === "power2") this.startPower(1);
      else if (act === "soldiers") this.selectGroup("military");
      else if (act === "settlers") this.selectGroup("settlers");
      else if (act === "idle") this.selectGroup("idle");
      else if (act === "unload") this.leave();
      else if (act === "attack") this.toggleAttack();
      else if (k === "delete" || k === "backspace") this.demolish();
      else this.held.add(k);
    });
    window.addEventListener("keyup", (e) => this.held.delete(e.key.toLowerCase()));
    window.addEventListener("blur", () => this.held.clear());
  }

  private commitRoad(): void {
    const g = this.game;
    if (this.mode.t !== "road") return;
    const tiles = [...this.mode.tiles].flatMap((i) => [i % g.map.w, (i / g.map.w) | 0]);
    const ids = g.selectedUnits().filter((u) => u.kind === "settler").map((u) => u.id);
    if (tiles.length && ids.length) this.cmd({ t: "road", owner: this.me(), ids, tiles });
    this.cancelMode();
  }

  // ---------- touch: tap = click (select, or command when units are selected), one-finger drag draws a selection box, two fingers pan and pinch zoom ----------
  private touchDown(e: PointerEvent, p: { x: number; y: number }): void {
    this.fingers.set(e.pointerId, p);
    if (this.fingers.size > 1) { this.tap = null; this.drag = null; return; } // second finger: pan and pinch, not a tap or a box
    this.tap = { sx: p.x, sy: p.y, moved: false };
    const m = this.mode;
    if (m.t === "none") this.drag = { sx: p.x, sy: p.y, cx: p.x, cy: p.y };
    if (m.t === "road") { m.painting = true; this.paintRoad(p.x, p.y); }
    if (m.t === "build") { const { tx, ty } = this.game.worldToTile(p.x, p.y); const a = anchorFor(m.kind, tx, ty); this.game.ghost = { kind: m.kind, tx: a.x, ty: a.y, ok: this.ghostOk(m, a.x, a.y) }; }
  }
  private touchMove(e: PointerEvent, p: { x: number; y: number }): void {
    const prev = this.fingers.get(e.pointerId);
    if (!prev) return;
    this.fingers.set(e.pointerId, p);
    if (this.fingers.size >= 2) {
      const other = [...this.fingers.entries()].find(([id]) => id !== e.pointerId)![1];
      this.zoomAnchor = { x: (p.x + other.x) / 2, y: (p.y + other.y) / 2 };
      // two fingers moving together pan the map (the midpoint's travel), spreading or pinching zooms
      this.game.camera.pan(this.zoomAnchor.x - (prev.x + other.x) / 2, this.zoomAnchor.y - (prev.y + other.y) / 2);
      const delta = Math.hypot(p.x - other.x, p.y - other.y) - Math.hypot(prev.x - other.x, prev.y - other.y);
      this.zoomGoal = Math.max(-1.2, Math.min(1.2, this.zoomGoal + delta * 0.006));
      return;
    }
    if (!this.tap) return;
    if (!this.tap.moved && Math.hypot(p.x - this.tap.sx, p.y - this.tap.sy) < 10) return;
    this.tap.moved = true;
    if (this.mode.t === "road") { this.paintRoad(p.x, p.y); return; }
    if (this.mode.t === "build") { // dragging while placing moves the ghost
      const { tx, ty } = this.game.worldToTile(p.x, p.y); const a = anchorFor(this.mode.kind, tx, ty);
      this.game.ghost = { kind: this.mode.kind, tx: a.x, ty: a.y, ok: this.ghostOk(this.mode, a.x, a.y) };
      return;
    }
    if (this.drag) { this.drag.cx = p.x; this.drag.cy = p.y; return; } // selection box
    this.game.camera.pan(p.x - prev.x, p.y - prev.y);
  }
  private touchUp(e: PointerEvent, p: { x: number; y: number }): void {
    this.fingers.delete(e.pointerId);
    const t = this.tap;
    this.tap = null;
    const box = this.drag;
    this.drag = null;
    if (!t) return;
    const g = this.game;
    if (t.moved && box) { this.finishSelect(box, p, false); return; }
    if (this.mode.t === "build") { this.placeBuilding(p.x, p.y, false); return; }
    if (this.mode.t === "road") { this.commitRoad(); return; }
    if (t.moved) return;
    if (this.mode.t === "torch") { this.torchAt(p.x, p.y); return; }
    if (this.mode.t === "ability") { this.castAt(p.x, p.y); return; }
    if (this.mode.t === "power") { this.castPowerAt(p.x, p.y, this.mode.slot); return; }
    if (this.mode.t === "attack") { this.attackAt(p.x, p.y); return; }
    const { tx, ty } = g.worldToTile(p.x, p.y);
    const own = g.pickUnit(p.x, p.y, true);
    const ownBuilding = g.buildingAtTile(tx, ty);
    const onOwn = !!own || (!!ownBuilding && g.isMine(ownBuilding.owner));
    // units selected and the tap is on the world, an enemy or a resource: it is an order
    if (g.selectedUnits().length > 0 && !onOwn) { this.rightClick(p.x, p.y, { sx: p.x, sy: p.y, cx: p.x, cy: p.y }); return; }
    this.finishSelect({ sx: p.x, sy: p.y }, p, false);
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
    if (this.mode.settle) {
      // Alp Arslan: the selected yurt trains roll there and unpack a Citadel
      const yurts = g.selectedUnits().filter((u) => u.kind === "yurt" && !(u.flags & FLAG.working)).map((u) => u.id);
      if (!g.settleOk(a.x, a.y) || yurts.length === 0) { this.toast(g.settleWhy(a.x, a.y) || "Can't settle there"); return; }
      this.cmd({ t: "settle", owner: this.me(), ids: yurts.slice(0, 1), x: a.x, y: a.y });
      this.cancelMode();
      return;
    }
    const ids = g.selectedUnits().filter((u) => u.kind === "settler").map((u) => u.id);
    if (!g.placeOk(this.mode.kind, a.x, a.y) || ids.length === 0) { this.toast(g.placeWhy(this.mode.kind, a.x, a.y) || "Can't build there"); return; }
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

  startTorch(): void {
    if (!this.game.fireOn) { this.toast("Fire is off this match"); return; }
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
  heroUnit(): ReturnType<Game["myHero"]> {
    const sel = this.game.selectedUnits().find((u) => u.hero);
    return sel ?? this.game.myHero();
  }
  startAbility(): void {
    const h = this.heroUnit();
    if (!h) { this.toast("Your commander has fallen"); return; }
    const a = COMMANDERS[ALL_COMMANDER_IDS[h.hero - 1]!].ability;
    if (h.cd > 0.2) { this.toast(`${a.name} recharging (${Math.ceil(h.cd)}s)`); return; }
    if (a.target === "self") { this.cmd({ t: "ability", owner: this.me(), id: h.id }); return; }
    this.mode = { t: "ability" };
    this.toast(`${a.name}: ${a.target === "ground" ? "click a spot" : a.target === "building" ? "click one of your buildings" : a.target === "ally" ? "click a friendly unit" : "click an enemy"} (Esc cancels)`);
  }
  /** a leader power: army-wide ones go at once, ground and building ones wait for a click */
  startPower(slot: number): void {
    const id = leaderOf(this.game.commanderOf(this.game.viewer))?.powers[slot];
    if (!id) return;
    const def = POWERS[id];
    const cd = this.game.powerCd[slot] ?? 0;
    if (cd > 0.2) { this.toast(`${def.name} ready in ${Math.ceil(cd)}s`); return; }
    if (def.target === "none") { this.cmd({ t: "power", owner: this.me(), slot }); return; }
    this.mode = { t: "power", slot };
    this.toast(`${def.name}: ${def.target === "ground" ? "click a spot" : "click one of your buildings"} (Esc cancels)`);
  }
  private castPowerAt(sx: number, sy: number, slot: number): void {
    const g = this.game;
    this.cancelMode();
    const id = leaderOf(g.commanderOf(g.viewer))?.powers[slot];
    if (!id) return;
    if (POWERS[id].target === "building") {
      const { tx, ty } = g.worldToTile(sx, sy);
      const b = g.buildingAtTile(tx, ty);
      if (b && g.isMine(b.owner)) this.cmd({ t: "power", owner: this.me(), slot, target: b.id }); else this.toast("Pick one of your buildings");
      return;
    }
    const p = g.toGround(sx, sy);
    this.cmd({ t: "power", owner: this.me(), slot, x: p.x / TILE, y: p.y / TILE });
  }
  private castAt(sx: number, sy: number): void {
    const g = this.game;
    const h = this.heroUnit();
    this.cancelMode();
    if (!h) return;
    const a = COMMANDERS[ALL_COMMANDER_IDS[h.hero - 1]!].ability;
    const p = g.toGround(sx, sy);
    const base = { t: "ability" as const, owner: this.me(), id: h.id };
    if (a.target === "ground") {
      if (a.range > 0 && Math.hypot(p.x / TILE - h.cx, p.y / TILE - h.cy) > a.range) { this.toast(`Out of range: ${a.name} reaches ${a.range} tiles from your commander`); return; }
      this.cmd({ ...base, x: p.x / TILE, y: p.y / TILE });
    }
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

  demolish(): void {
    const g = this.game;
    const b = g.selectedBuilding !== null ? g.buildings.get(g.selectedBuilding) : null;
    if (b && g.isMine(b.owner) && b.kind !== "citadel") { this.cmd({ t: "demolish", owner: this.me(), building: b.id }); g.selectedBuilding = null; this.panelSig = ""; }
  }
  private switchViewer(): void {
    if (this.opts.online && !this.watching()) return; // online you only ever see your own side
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


  private bindMinimap(): void {
    const mm = $("minimap") as HTMLCanvasElement;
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
    const { W, H, k } = mmFit(g.map);
    fitCanvas(mm, W, H);
    if (!this.mmBase || this.mmBase.width !== w || this.mmBase.height !== h) { this.mmBase = document.createElement("canvas"); this.mmBase.width = w; this.mmBase.height = h; }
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
    c.drawImage(this.mmBase, 0, 0, W, H);
    for (const b of g.buildings.values()) { c.fillStyle = hexColor(TEAM_COLORS[b.owner % 6]!); c.fillRect(b.x * k, b.y * k, Math.max(3, b.w * k), Math.max(3, b.h * k)); }
    const ex2 = g.explored[g.viewer]!;
    for (let i = 0; i < g.points.length; i += POINT_FLOATS) {
      const px = g.points[i + 2]!, py = g.points[i + 3]!, team = g.points[i + 4]!;
      if (!ex2[py * w + px]) continue;
      const cx = (px + 0.5) * k, cy = (py + 0.5) * k;
      c.fillStyle = team < 0 ? "#e8e0c8" : hexColor(TEAM_COLORS[Math.max(0, g.teams.indexOf(team)) % 6]!);
      c.beginPath(); c.moveTo(cx, cy - 4); c.lineTo(cx + 3.5, cy); c.lineTo(cx, cy + 4); c.lineTo(cx - 3.5, cy); c.closePath(); c.fill();
      c.strokeStyle = "#1b1712"; c.lineWidth = 1; c.stroke();
    }
    for (const u of g.units.values()) { if (u.ghostUntil) continue; c.fillStyle = hexColor(TEAM_COLORS[u.owner % 6]!); c.fillRect(u.cx * k - 1, u.cy * k - 1, 2, 2); }
    const [sp, sx, sy, sr] = g.env.storm;
    if (sp === 2) { c.fillStyle = "rgba(205,165,95,0.5)"; c.beginPath(); c.arc(sx * k, sy * k, sr * k, 0, Math.PI * 2); c.fill(); }
    const a = g.camera.toWorld(0, 0), z = g.camera.toWorld(this.app.screen.width, this.app.screen.height);
    c.strokeStyle = "#fff"; c.lineWidth = 1;
    c.strokeRect((a.x / TILE) * k, (a.y / TILE) * k, ((z.x - a.x) / TILE) * k, ((z.y - a.y) / TILE) * k);
  }

  /** per-frame: camera keys, HUD refresh */
  frame(dtMs: number): void {
    const g = this.game;
    const speed = (900 * dtMs) / 1000 / g.camera.zoom;
    if (this.held.has(keyFor("camUp")) || this.held.has("arrowup")) g.camera.y -= speed;
    if (this.held.has(keyFor("camDown")) || this.held.has("arrowdown")) g.camera.y += speed;
    if (this.held.has(keyFor("camLeft")) || this.held.has("arrowleft")) g.camera.x -= speed;
    if (this.held.has(keyFor("camRight")) || this.held.has("arrowright")) g.camera.x += speed;
    g.camera.apply(this.app.screen.width, this.app.screen.height);

    // selection box and facing arrow (screen space)
    const ui = this.uiG;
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
    this.edgeScroll(dtMs);
    this.zoomEase(dtMs);
    this.hud.frame(now);
    this.audioTick(now);
    if (g.tick !== this.mmTick && g.tick % 3 === 0) { this.mmTick = g.tick; this.drawMinimap(); }

    this.drawPings();
    this.eventBar();
    this.selectionSound();
    this.end.frame();
  }

  private selSig = 0;
  /** a soft knock whenever the selection changes to something */
  private selectionSound(): void {
    const g = this.game;
    const sig = g.selected.size * 7919 + (g.selectedBuilding ?? 0) * 31 + [...g.selected].reduce((s, id) => s + id, 0);
    if (sig !== this.selSig) {
      this.selSig = sig;
      const lead = g.selectedUnits()[0];
      if (lead) audio.playRole(lead.kind, "select", 0.7); else if (g.selectedBuilding !== null) audio.play("select", 0.7);
    }
  }

  /** Flood / sandstorm notice across the top of the screen. */
  private eventBar(): void {
    const { flood: [fp, ft], storm: [sp, , , , dx, dy] } = this.game.env;
    const names = ["east", "southeast", "south", "southwest", "west", "northwest", "north", "northeast"];
    const from = names[(((Math.round(Math.atan2(-dy, -dx) / (Math.PI / 4)) % 8) + 8) % 8)]!;
    let msg = "";
    if (fp === 1) msg = `\u26A0 The river is about to flood. Get off the fords! (${Math.ceil(ft)}s)`;
    else if (fp === 2) msg = `The fords are under water for ${Math.ceil(ft)} more seconds`;
    else if (sp === 1) msg = `A sandstorm is rolling in from the ${from}. Nothing can be seen inside it, but Citadels are spared.`;
    else if (sp === 2) msg = "Sandstorm: total fog inside the dust. Raid, or hide.";
    const el = $("evbar");
    if (el.textContent !== msg) el.textContent = msg;
    el.style.display = msg ? "block" : "none";
    el.className = fp === 1 ? "warn" : "";
  }

  private audioAt = 0;
  private intensity = 0;
  /** once a second: how loud the fire, water and wind beds are here, and how hot the fighting is */
  private audioTick(now: number): void {
    if (now - this.audioAt < 1000) return;
    this.audioAt = now;
    const g = this.game;
    const cx = Math.floor(g.camera.x / TILE), cy = Math.floor(g.camera.y / TILE);
    const fire = Math.min(1, g.fireNear(cx, cy, 14) / 8);
    const water = Math.min(1, g.waterNear(cx, cy, 8) / 60);
    const wind = 0.22 + (g.env.storm[0] === 2 ? 0.7 : 0);
    audio.setAmbient({ fire, water: water * 0.8, wind });
    let fighting = 0;
    for (const u of g.units.values()) if ((u.flags & 2) && Math.hypot(u.cx - cx, u.cy - cy) < 30) fighting++;
    const target = Math.min(1, fighting / 14);
    this.intensity += (target - this.intensity) * 0.5;
    audio.setIntensity(this.intensity);
  }

  toggleAttack(): void {
    if (this.mode.t === "attack") { this.cancelMode(); return; }
    if (this.game.selectedUnits().length) { this.mode = { t: "attack" }; this.panelSig = ""; this.toast("Attack: click an enemy, or the ground to attack-move (Esc cancels)"); }
  }

  private edgeVec = { x: 0, y: 0 };
  /** pan when the pointer rests against the window edge (switch off in Settings > Graphics) */
  private edgeScroll(dtMs: number): void {
    let on = true;
    try { on = localStorage.getItem("hoj-edge") !== "0"; } catch { /* ignore */ }
    if (!on || this.drag || this.rdrag || (this.edgeVec.x === 0 && this.edgeVec.y === 0)) return;
    const g = this.game;
    const sp = (900 * dtMs) / 1000 / g.camera.zoom;
    g.camera.x += this.edgeVec.x * sp;
    g.camera.y += this.edgeVec.y * sp;
  }
  private zoomAnchor = { x: 0, y: 0 };
  /** wheel zoom is eased: the wheel adds to a goal that the camera glides toward */
  private zoomEase(dtMs: number): void {
    if (Math.abs(this.zoomGoal) < 0.002) { this.zoomGoal = 0; return; }
    const step = this.zoomGoal * (1 - Math.exp(-dtMs / 85));
    this.zoomGoal -= step;
    this.game.camera.zoomAt(this.zoomAnchor.x, this.zoomAnchor.y, Math.exp(step), this.app.screen.width, this.app.screen.height);
  }

  /** "Under attack" alert, throttled by the HUD; the ping itself is drawn by drawPings. */
  private alert(x: number, y: number): void {
    this.hud.push("attack", "Under attack! (Space jumps there)", "bad", x, y, 6000);
  }


  /** Pulsing red rings on a transparent canvas over the minimap, redrawn every frame so the pulse is smooth. */
  private drawPings(): void {
    const g = this.game;
    const cv = $("mmping") as HTMLCanvasElement;
    const { W, H, k } = mmFit(g.map);
    if (fitCanvas(cv, W, H)) this.pingsDrawn = true;
    const now = performance.now();
    g.pings = g.pings.filter((p) => now - p.at < 5000);
    if (!g.pings.length && !this.pingsDrawn) return; // nothing to draw or clear
    this.pingsDrawn = g.pings.length > 0;
    const c = cv.getContext("2d")!;
    c.clearRect(0, 0, W, H);
    for (const p of g.pings) {
      const age = (now - p.at) / 1000;
      for (let i = 0; i < 2; i++) {
        const ph = ((age * 1.2 + i * 0.5) % 1);
        c.strokeStyle = `rgba(255,60,40,${(1 - ph) * (1 - age / 5)})`;
        c.lineWidth = 2;
        c.beginPath(); c.arc(p.x * k, p.y * k, 3 + ph * 14, 0, Math.PI * 2); c.stroke();
      }
      c.fillStyle = "#ff3c28"; c.beginPath(); c.arc(p.x * k, p.y * k, 3, 0, Math.PI * 2); c.fill();
    }
  }

  attachScreenLayer(gr: Graphics): void { this.uiG = gr; }

  /** panel button clicks */
  onPanelClick(el: HTMLElement): void {
    audio.play("click", 0.7);
    const a = el.dataset["a"];
    const v = el.dataset["v"];
    const g = this.game;
    if (a === "form") this.setFormation(v as FormationKind);
    else if (a === "stop") { const ids = g.selectedUnits().map((u) => u.id); if (ids.length) this.cmd({ t: "stop", owner: this.me(), ids }); }
    else if (a === "sel") this.selectGroup(v as "military" | "settlers" | "idle");
    else if (a === "ability") this.mode.t === "ability" ? this.cancelMode() : this.startAbility();
    else if (a === "stance") this.toggleStance();
    else if (a === "hiremode") { this.hire = !this.hire; this.panelSig = ""; }
    else if (a === "torch") this.mode.t === "torch" ? this.cancelMode() : this.startTorch();
    else if (a === "build") { this.mode = { t: "build", kind: v as BuildingKind }; this.panelSig = ""; this.toast("Click to place (Shift to place several, Esc/right-click cancels)"); }
    else if (a === "road") { this.mode = { t: "road", tiles: new Set(), painting: false }; this.panelSig = ""; this.toast("Drag to paint a road"); }
    else if (a === "train" && g.selectedBuilding !== null && this.hire && v !== "settler" && v !== "trader") this.cmd({ t: "hire", owner: this.me(), building: g.selectedBuilding, unit: v as UnitKind });
    else if (a === "train" && g.selectedBuilding !== null) this.cmd({ t: "train", owner: this.me(), building: g.selectedBuilding, unit: v as UnitKind });
    else if (a === "research" && g.selectedBuilding !== null && v) this.cmd({ t: "research", owner: this.me(), building: g.selectedBuilding, upgrade: v });
    else if (a === "demolish") this.demolish();
    else if (a === "pack" && g.selectedBuilding !== null) this.cmd({ t: "pack", owner: this.me(), building: g.selectedBuilding });
    else if (a === "settle") { this.mode = { t: "build", kind: "citadel", settle: true }; this.panelSig = ""; this.toast("Click where the Citadel should stand (any ground no other player holds)"); }
  }
}
