import { POLE_SIDE_FLAG_PATHS, WIDE_FLAG_HEIGHT_PX } from './flag-picture.constants';

const wideFlags = new Map<string, HTMLCanvasElement>();

/**
 * The square flag picture made as wide as `aspect` without distorting it: the
 * picture keeps its shape and only its outermost column, which is plain cloth,
 * is drawn out to the sides.
 */
export function wideFlagOf(path: string, image: HTMLImageElement, aspect: number): HTMLCanvasElement {
  const known = wideFlags.get(path);
  if (known) {
    return known;
  }
  const side = WIDE_FLAG_HEIGHT_PX;
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(side * aspect);
  canvas.height = side;
  const context = canvas.getContext('2d');
  if (context) {
    context.imageSmoothingQuality = 'high';
    const left = POLE_SIDE_FLAG_PATHS.includes(path) ? 0 : Math.round((canvas.width - side) / 2);
    const right = left + side;
    context.drawImage(image, left, 0, side, side);
    // A pixel in from the edge, where the picture may be blended with nothing.
    if (left > 0) {
      context.drawImage(canvas, left + 1, 0, 1, side, 0, 0, left + 1, side);
    }
    context.drawImage(canvas, right - 2, 0, 1, side, right - 1, 0, canvas.width - right + 1, side);
  }
  wideFlags.set(path, canvas);
  return canvas;
}
