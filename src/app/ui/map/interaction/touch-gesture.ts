import { MapPoint, TouchStep } from '../../../interfaces/map-types';

/**
 * Follows the fingers on the map: one pans, two pan and zoom together. Pure
 * bookkeeping in client pixels; the caller moves the camera by what `move`
 * returns. Fingers that never leave the spot are a tap, not a gesture.
 */
export class TouchGesture {
  private readonly fingers = new Map<number, MapPoint>();
  private start: MapPoint | null = null;
  private moved = false;

  constructor(private readonly tapTolerancePx: number) {}

  down(pointerId: number, point: MapPoint): void {
    if (this.fingers.size === 0) {
      this.start = point;
      this.moved = false;
    } else {
      this.moved = true;
    }
    this.fingers.set(pointerId, point);
  }

  move(pointerId: number, point: MapPoint): TouchStep | null {
    if (!this.fingers.has(pointerId)) {
      return null;
    }
    if (!this.moved && this.start && Math.hypot(point.x - this.start.x, point.y - this.start.y) <= this.tapTolerancePx) {
      return null;
    }
    this.moved = true;
    const before = this.span();
    this.fingers.set(pointerId, point);
    const after = this.span();
    return {
      from: before.center,
      to: after.center,
      factor: before.distance > 0 && after.distance > 0 ? after.distance / before.distance : 1,
    };
  }

  /** Returns whether the fingers moved the map since the first one came down. */
  up(pointerId: number): boolean {
    this.fingers.delete(pointerId);
    return this.moved;
  }

  /** The middle between the first two fingers and how far apart they are; 0 for a single one. */
  private span(): { readonly center: MapPoint; readonly distance: number } {
    const [first = { x: 0, y: 0 }, second = first] = this.fingers.values();
    return {
      center: { x: (first.x + second.x) / 2, y: (first.y + second.y) / 2 },
      distance: Math.hypot(first.x - second.x, first.y - second.y),
    };
  }
}
