import {
  SHIMMER_ALPHA,
  SHIMMER_DRIFT,
  SHIMMER_PATHS,
  SHIMMER_RESOLUTION,
  SHIMMER_TILE,
  SURF_ALPHA,
  SURF_PATHS,
  SURF_STEP_MS,
  WATER_MASK_PATH,
} from './ambience.constants';
import { isImageReady, loadImage } from './ambience-images';

/** Moving water over the map picture: glints drifting across the open sea and breakers rolling ashore. */
export class SeaRenderer {
  private readonly mask = loadImage(WATER_MASK_PATH);
  private readonly shimmer = SHIMMER_PATHS.map(loadImage);
  private readonly surf = SURF_PATHS.map(loadImage);
  /** The glints are put together here first, because they have to be cut out along the coast. */
  private readonly layer = document.createElement('canvas').getContext('2d');
  private patterns: readonly (CanvasPattern | null)[] = [];

  /** Expects the map's pan and zoom to be applied to `context` already. */
  draw(context: CanvasRenderingContext2D, width: number, height: number, now: number): void {
    this.drawShimmer(context, width, height, now);
    this.drawSurf(context, width, height, now);
  }

  private drawShimmer(context: CanvasRenderingContext2D, width: number, height: number, now: number): void {
    const layer = this.layer;
    if (!layer || !isImageReady(this.mask) || !this.shimmer.every(isImageReady)) {
      return;
    }
    if (this.patterns.length === 0) {
      this.patterns = this.shimmer.map((image) => layer.createPattern(image, 'repeat'));
    }
    const canvasWidth = Math.ceil(context.canvas.width * SHIMMER_RESOLUTION);
    const canvasHeight = Math.ceil(context.canvas.height * SHIMMER_RESOLUTION);
    if (layer.canvas.width !== canvasWidth || layer.canvas.height !== canvasHeight) {
      layer.canvas.width = canvasWidth;
      layer.canvas.height = canvasHeight;
    }
    layer.setTransform(new DOMMatrix().scale(SHIMMER_RESOLUTION).multiply(context.getTransform()));
    this.shimmer.forEach((image, index) => {
      const pattern = this.patterns[index];
      const drift = SHIMMER_DRIFT[index];
      if (!pattern || !drift) {
        return;
      }
      const scale = SHIMMER_TILE / image.naturalWidth;
      const seconds = now / 1000;
      pattern.setTransform(
        new DOMMatrix([scale, 0, 0, scale, (drift.x * seconds) % SHIMMER_TILE, (drift.y * seconds) % SHIMMER_TILE]),
      );
      layer.globalCompositeOperation = index === 0 ? 'copy' : 'destination-in';
      layer.fillStyle = pattern;
      layer.fillRect(0, 0, width, height);
    });
    layer.globalCompositeOperation = 'destination-in';
    layer.drawImage(this.mask, 0, 0, width, height);

    context.save();
    context.resetTransform();
    context.globalCompositeOperation = 'screen';
    context.globalAlpha = SHIMMER_ALPHA;
    context.drawImage(layer.canvas, 0, 0, canvasWidth / SHIMMER_RESOLUTION, canvasHeight / SHIMMER_RESOLUTION);
    context.restore();
  }

  private drawSurf(context: CanvasRenderingContext2D, width: number, height: number, now: number): void {
    const position = (now / SURF_STEP_MS) % this.surf.length;
    const current = Math.floor(position);
    const blend = position - current;
    context.save();
    for (const [index, weight] of [
      [current, 1 - blend],
      [(current + 1) % this.surf.length, blend],
    ] as const) {
      const image = this.surf[index];
      if (image && isImageReady(image)) {
        context.globalAlpha = SURF_ALPHA * weight;
        context.drawImage(image, 0, 0, width, height);
      }
    }
    context.restore();
  }
}
