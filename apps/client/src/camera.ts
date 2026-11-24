import type { Container } from "pixi.js";

export class Camera {
  /** centre of view in world pixels */
  x = 0;
  y = 0;
  zoom = 1;
  readonly minZoom = 0.3;
  readonly maxZoom = 2.5;
  constructor(private world: Container, private worldW: number, private worldH: number) {}

  /** Screen px the map edge may be dragged inward, so the map's corners can clear the HUD (minimap, bottom bar, resource bar). */
  static readonly OVERSCROLL = { l: 160, r: 320, t: 160, b: 280 };

  apply(sw: number, sh: number): void {
    // keep the view near the map: it may drift past each edge by the HUD margin (centre it when the map is smaller than the screen)
    const hw = sw / 2 / this.zoom;
    const hh = sh / 2 / this.zoom;
    const o = Camera.OVERSCROLL;
    const minX = hw - o.l / this.zoom, maxX = this.worldW - hw + o.r / this.zoom;
    const minY = hh - o.t / this.zoom, maxY = this.worldH - hh + o.b / this.zoom;
    this.x = minX < maxX ? Math.min(maxX, Math.max(minX, this.x)) : this.worldW / 2;
    this.y = minY < maxY ? Math.min(maxY, Math.max(minY, this.y)) : this.worldH / 2;
    this.world.scale.set(this.zoom);
    this.world.position.set(sw / 2 - this.x * this.zoom, sh / 2 - this.y * this.zoom);
  }
  toWorld(sx: number, sy: number): { x: number; y: number } {
    return { x: (sx - this.world.position.x) / this.zoom, y: (sy - this.world.position.y) / this.zoom };
  }
  toScreen(wx: number, wy: number): { x: number; y: number } {
    return { x: wx * this.zoom + this.world.position.x, y: wy * this.zoom + this.world.position.y };
  }
  /** Zoom keeping the world point under (sx,sy) fixed. */
  zoomAt(sx: number, sy: number, factor: number, sw: number, sh: number): void {
    const before = this.toWorld(sx, sy);
    this.zoom = Math.min(this.maxZoom, Math.max(this.minZoom, this.zoom * factor));
    this.world.scale.set(this.zoom);
    this.world.position.set(sw / 2 - this.x * this.zoom, sh / 2 - this.y * this.zoom);
    const after = this.toWorld(sx, sy);
    this.x += before.x - after.x;
    this.y += before.y - after.y;
  }
  pan(dxScreen: number, dyScreen: number): void {
    this.x -= dxScreen / this.zoom;
    this.y -= dyScreen / this.zoom;
  }
}
