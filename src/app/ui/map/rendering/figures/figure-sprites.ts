import { FigureKind, FigureLook } from '../../../../interfaces/unit-figure';
import { isImageReady, loadImage } from '../ambience/ambience-images';
import { FACTION_PAINT, FIGURE_COLORS, FIGURE_TRAITS, MAX_CACHED_SHEETS, MAX_HALVINGS, SHEET_PAINT_PAUSE_MS, figureSheetPath, sheetOf } from './figure.constants';
import { nearestView } from './figure-view.util';

/** One picture of a miniature, seen from the side that suits its heading: a square cut out of a sheet. */
export interface FigureSprite {
  readonly sheet: HTMLCanvasElement;
  readonly x: number;
  readonly y: number;
  readonly side: number;
  /** What is left to turn, in radians, since there are only so many views. */
  readonly turn: number;
}

/**
 * The miniatures, cut out of sheets rendered from 3D models: a row of walking
 * steps per view, all of it lit from the upper left. The lower half of a sheet
 * marks the painted parts, which take on the faction's color.
 *
 * Whole sheets are painted and shrunk, not single figures: drawing from a few
 * large pictures is much faster than from hundreds of small ones.
 */
export class FigureSprites {
  private readonly images = new Map<FigureKind, HTMLImageElement>();
  /** Least recently used first. */
  private readonly sheets = new Map<string, HTMLCanvasElement>();
  private lastPaintedAt = 0;
  private lastMissedAt = 0;
  /** None until the map is shown: before that nobody sees it stutter. */
  private paintPauseMs = 0;

  /**
   * Null until the sheet is ready. `pixels` is how long the figure will be on the
   * canvas: shrinking the full picture that far in one go makes it grainy.
   */
  get(look: FigureLook, pixels: number, heading: number, step = 0): FigureSprite | null {
    const { columns, views, steps, length } = sheetOf(look.kind);
    const halvings = Math.min(MAX_HALVINGS, Math.max(0, Math.floor(Math.log2(length / Math.max(1, pixels)))));
    const sheet = this.sheet(look, halvings);
    if (!sheet) {
      return null;
    }
    const { view, turn } = nearestView(heading, views);
    const cell = view * steps + step;
    // The sheet at hand may be of another size than asked for.
    const side = sheet.width / columns;
    return { sheet, x: (cell % columns) * side, y: Math.floor(cell / columns) * side, side, turn };
  }

  /** From now on sheets are painted one per frame. */
  paintGradually(): void {
    this.paintPauseMs = SHEET_PAINT_PAUSE_MS;
  }

  /** Whether a sheet asked for since then was not painted yet. */
  missedSince(time: number): boolean {
    return this.lastMissedAt >= time;
  }

  /** The same picture in plain black, for the shadow an aircraft casts far below. */
  getShadow(look: FigureLook, pixels: number, heading: number): FigureSprite | null {
    return this.get({ kind: look.kind, color: FIGURE_COLORS.shadow }, pixels, heading);
  }

  /** Once the map is shown, at most one sheet is painted per frame, so that zooming does not stutter; until its turn another size stands in. */
  private sheet(look: FigureLook, halvings: number): HTMLCanvasElement | null {
    const known = this.recall(look, halvings);
    if (known) {
      return known;
    }
    const image = this.images.get(look.kind) ?? loadImage(figureSheetPath(look.kind));
    this.images.set(look.kind, image);
    const now = performance.now();
    if (!isImageReady(image) || now - this.lastPaintedAt < this.paintPauseMs) {
      this.lastMissedAt = now;
      return this.anySize(look);
    }
    this.lastPaintedAt = now;
    const painted = paintSheet(image, look, halvings);
    this.sheets.set(sheetKey(look, halvings), painted);
    if (this.sheets.size > MAX_CACHED_SHEETS) {
      const [oldest] = this.sheets.keys();
      this.sheets.delete(oldest);
    }
    return painted;
  }

  private anySize(look: FigureLook): HTMLCanvasElement | null {
    for (let halvings = 0; halvings <= MAX_HALVINGS; halvings += 1) {
      const sheet = this.recall(look, halvings);
      if (sheet) {
        return sheet;
      }
    }
    return null;
  }

  private recall(look: FigureLook, halvings: number): HTMLCanvasElement | null {
    const key = sheetKey(look, halvings);
    const sheet = this.sheets.get(key);
    if (!sheet) {
      return null;
    }
    this.sheets.delete(key);
    this.sheets.set(key, sheet);
    return sheet;
  }
}

function sheetKey({ kind, color }: FigureLook, halvings: number): string {
  return `${kind}:${color}:${halvings}`;
}

function paintSheet(image: HTMLImageElement, { kind, color }: FigureLook, halvings: number): HTMLCanvasElement {
  const width = image.naturalWidth;
  const height = image.naturalHeight / 2;
  const figures = createCanvas(width, height);
  const context = figures.getContext('2d');
  const paint = createCanvas(width, height);
  const paintContext = paint.getContext('2d');
  if (!context || !paintContext) {
    return figures;
  }
  context.drawImage(image, 0, 0);
  if (color === FIGURE_COLORS.shadow) {
    fillShape(context, color);
  } else {
    const { base, share } = FACTION_PAINT[FIGURE_TRAITS[kind].medium];
    paintContext.drawImage(image, 0, -height);
    fillShape(paintContext, `color-mix(in srgb, ${color} ${share * 100}%, ${base})`);
    context.globalCompositeOperation = 'multiply';
    context.drawImage(paint, 0, 0);
  }
  let sheet = figures;
  for (let halving = 0; halving < halvings; halving += 1) {
    sheet = halve(sheet);
  }
  return sheet;
}

function fillShape(context: CanvasRenderingContext2D, color: string): void {
  context.globalCompositeOperation = 'source-in';
  context.fillStyle = color;
  context.fillRect(0, 0, context.canvas.width, context.canvas.height);
}

function halve(picture: HTMLCanvasElement): HTMLCanvasElement {
  const half = createCanvas(Math.ceil(picture.width / 2), Math.ceil(picture.height / 2));
  half.getContext('2d')?.drawImage(picture, 0, 0, half.width, half.height);
  return half;
}

function createCanvas(width: number, height: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas;
}
