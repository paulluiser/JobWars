import { ColorMatrixFilter, Container, Graphics, RenderTexture, Sprite, Text, Texture, type Renderer, type TextureSource } from 'pixi.js';

/**
 * GPU warm-up. Pixi uploads a texture the first time it is drawn, and a hero sheet is several megabytes of
 * pixels: uploading one mid-fight (a first special pose, a fresh effect) stalls that frame for 10–80 ms.
 * The warmer uploads the fight's textures ahead of time, a little per frame, while the VS splash plays.
 *
 * It also pins the current fighters' textures so Pixi's GPU garbage collector (which unloads anything idle for
 * a minute) can't drop a rarely used pose in the middle of a long fight and force a second upload.
 */
export class TextureWarmer {
  private queue: TextureSource[] = [];
  private queued = new Set<TextureSource>();
  private pinned = new Set<TextureSource>();

  constructor(private renderer: Renderer) {}

  /** Queue sources for upload (in order, after anything already queued); `pin` keeps them on the GPU. */
  add(sources: Iterable<TextureSource>, pin = false) {
    for (const source of sources) {
      if (pin && source.autoGarbageCollect) {
        source.autoGarbageCollect = false;
        this.pinned.add(source);
      }
      if (this.queued.has(source)) continue;
      this.queued.add(source);
      this.queue.push(source);
    }
  }

  /** A new fight: drop what's still queued and release the previous fight's pins (collectable again once idle). */
  reset() {
    this.queue.length = 0;
    this.queued.clear();
    for (const source of this.pinned) if (!source.destroyed) source.autoGarbageCollect = true;
    this.pinned.clear();
  }

  /** sources still queued that may upload now (with `maxPixels` as in the last update) */
  get pending() {
    return this.queue.length;
  }

  /**
   * Upload queued sources until `budgetMs` is spent (at least one per call). Sources over `maxPixels` stay
   * queued for a later call with a larger limit (a 1920×1600 sheet is a 10–80 ms upload on its own).
   */
  update(budgetMs: number, maxPixels = Infinity) {
    if (!this.queue.length) return;
    const start = performance.now();
    for (let i = 0; i < this.queue.length;) {
      const source = this.queue[i];
      if (source.destroyed || !source.resource) {
        this.queue.splice(i, 1);
        this.queued.delete(source);
        continue;
      }
      if (source.pixelWidth * source.pixelHeight > maxPixels) {
        i++;
        continue;
      }
      this.queue.splice(i, 1);
      this.queued.delete(source);
      // `initSource` uploads only when the source isn't on the GPU yet (Pixi's PrepareSystem does the same)
      this.renderer.texture.initSource(source);
      if (performance.now() - start >= budgetMs) break;
    }
  }
}

/**
 * Compile the shaders the fight uses before the first frame needs them: the hit flash (a colour-matrix
 * filter) and large unbatched shapes otherwise link their programs on first use and hold that frame for
 * 25–40 ms.
 */
export function warmShaders(renderer: Renderer) {
  const target = RenderTexture.create({ width: 32, height: 32 });
  const stage = new Container();
  const flash = new Sprite(Texture.WHITE);
  flash.setSize(16, 16);
  const white = new ColorMatrixFilter();
  white.matrix = [0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 1, 0];
  flash.filters = [white];
  const glow = new Sprite(Texture.WHITE);
  glow.setSize(8, 8);
  glow.blendMode = 'add';
  const shape = new Graphics().circle(8, 8, 6).fill({ color: 0xffffff, alpha: .5 }).stroke({ width: 2, color: 0 });
  // a big shape (over Pixi's 400-vertex batching limit) draws through the separate graphics pipeline
  const big = new Graphics();
  for (let i = 0; i < 24; i++) big.circle(i, 16, 12).fill({ color: 0xffffff, alpha: .1 }).stroke({ width: 2, color: 0, alpha: .2 });
  stage.addChild(flash, glow, shape, big);
  try {
    renderer.render({ container: stage, target, clear: true });
  } finally {
    stage.destroy({ children: true });
    target.destroy(true);
  }
}

/**
 * Draw the combat font once at the sizes floating text uses, so the first damage number or skill nameplate
 * of a fight doesn't pay for the web font's first glyph rasterisation in the middle of the action.
 */
export async function warmText(renderer: Renderer, fontFamily: string) {
  try {
    await document.fonts?.load(`36px ${fontFamily}`);
  } catch { /* the fallback font is fine */ }
  const target = RenderTexture.create({ width: 64, height: 64 });
  const stage = new Container();
  for (const fontSize of [15, 19, 22, 28, 36]) {
    stage.addChild(new Text({
      text: '0123456789 ABCDEFGHIJKLMNOPQRSTUVWXYZ abcdefghijklmnopqrstuvwxyz!+-%·',
      style: { fontFamily, fontSize, fill: 0xffffff, stroke: { color: 0x1d140d, width: Math.max(4, fontSize * .16), join: 'round' }, letterSpacing: 1 },
      resolution: 2,
    }));
  }
  try {
    renderer.render({ container: stage, target, clear: true });
  } finally {
    stage.destroy({ children: true });
    target.destroy(true);
  }
}
