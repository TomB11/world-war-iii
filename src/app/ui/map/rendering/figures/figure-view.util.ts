import { CAMERA_TILT } from './figure.constants';

/** The rendered view closest to a heading, and how far the heading is still off from it. */
export function nearestView(heading: number, views: number): { readonly view: number; readonly turn: number } {
  const step = (Math.PI * 2) / views;
  const nearest = Math.round(heading / step);
  return { view: ((nearest % views) + views) % views, turn: heading - nearest * step };
}

/** How long something of length 1 lying on the ground looks from the tilted camera, when it points this way on screen. */
export function foreshortening(heading: number): number {
  return 1 / Math.hypot(Math.cos(heading), Math.sin(heading) / CAMERA_TILT);
}
