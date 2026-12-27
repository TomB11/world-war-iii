import { REGION_SHAPE_STEP, REGION_SHAPES_PATH } from './ambience.constants';
import { isImageReady, loadImage } from './ambience-images';
import { REGION_SHAPE_IDS } from './region-land.constants';

/** One region cut out of the shapes picture: its box there, and a canvas that is opaque inside the region. */
export interface RegionShape {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly mask: HTMLCanvasElement;
}

interface LevelBox {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/** The outline of every region on the map picture. */
export class RegionShapes {
  private readonly picture = loadImage(REGION_SHAPES_PATH);
  private levels: ImageData | null = null;
  private readonly boxes = new Map<number, LevelBox>();

  get width(): number {
    return this.picture.naturalWidth;
  }

  get height(): number {
    return this.picture.naturalHeight;
  }

  get ready(): boolean {
    return isImageReady(this.picture);
  }

  /** Null for a region that has no shape on the picture. */
  cutOut(regionId: string): RegionShape | null {
    const level = (REGION_SHAPE_IDS.indexOf(regionId) + 1) * REGION_SHAPE_STEP;
    this.levels ??= this.read();
    if (level === 0 || !this.levels) {
      return null;
    }
    const { width, data } = this.levels;
    const box = this.boxes.get(level);
    if (!box) {
      return null;
    }
    const { left, top, right, bottom } = box;
    const mask = document.createElement('canvas');
    mask.width = right - left + 1;
    mask.height = bottom - top + 1;
    const context = mask.getContext('2d');
    const pixels = context?.createImageData(mask.width, mask.height);
    if (!context || !pixels) {
      return null;
    }
    for (let y = 0; y < mask.height; y += 1) {
      for (let x = 0; x < mask.width; x += 1) {
        if (data[((y + top) * width + x + left) * 4] === level) {
          pixels.data[(y * mask.width + x) * 4 + 3] = 255;
        }
      }
    }
    context.putImageData(pixels, 0, 0);
    return { x: left, y: top, width: mask.width, height: mask.height, mask };
  }

  /** The region at this pixel of the shapes picture; null at sea, on a border, under something printed, or while loading. */
  regionIdAt(x: number, y: number): string | null {
    this.levels ??= this.read();
    if (!this.levels || x < 0 || y < 0 || x >= this.levels.width || y >= this.levels.height) {
      return null;
    }
    const level = this.levels.data[(Math.floor(y) * this.levels.width + Math.floor(x)) * 4] ?? 0;
    return REGION_SHAPE_IDS[level / REGION_SHAPE_STEP - 1] ?? null;
  }

  private read(): ImageData | null {
    if (!this.ready) {
      return null;
    }
    const canvas = document.createElement('canvas');
    canvas.width = this.width;
    canvas.height = this.height;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    context?.drawImage(this.picture, 0, 0);
    const levels = context?.getImageData(0, 0, canvas.width, canvas.height) ?? null;
    if (levels) {
      this.measure(levels);
    }
    return levels;
  }

  /** Finds the box around every region in a single pass over the picture. */
  private measure({ width, height, data }: ImageData): void {
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        const level = data[(y * width + x) * 4] ?? 0;
        if (level === 0) {
          continue;
        }
        const box = this.boxes.get(level);
        if (box) {
          box.left = Math.min(box.left, x);
          box.right = Math.max(box.right, x);
          box.bottom = y;
        } else {
          this.boxes.set(level, { left: x, top: y, right: x, bottom: y });
        }
      }
    }
  }
}
