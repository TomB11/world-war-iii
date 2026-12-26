import { MapPoint } from '../../../../interfaces/map-types';
import { FigureKind, FigurePose } from '../../../../interfaces/unit-figure';
import { Faction } from '../../../../models/faction.model';
import { clamp } from '../../../../core/utils/math.util';
import { COLUMN, FIGURE_COLORS, FIGURE_TRAITS } from './figure.constants';
import { ColumnMember, FigureUnit, buildColumn } from './figure-groups.util';
import { FigurePainter } from './figure-painter';

/** The straight way a column takes, in map units. */
export interface ColumnRoute {
  readonly from: MapPoint;
  readonly to: MapPoint;
}

/** Someone in a column, right where they were just drawn. */
export interface MarchingFigure {
  readonly kind: FigureKind;
  readonly pose: FigurePose;
  /** Still to go to the end of the route, in screen pixels. */
  readonly ahead: number;
}

/** Units moving one behind another along a straight route. */
export class ColumnRenderer {
  constructor(private readonly painter: FigurePainter) {}

  /** Marches over and over, and tells who is on the way right now. */
  drawLoop(
    context: CanvasRenderingContext2D,
    units: readonly FigureUnit[],
    route: ColumnRoute,
    factions: Readonly<Record<string, Faction>>,
    scale: number,
    now: number,
  ): readonly MarchingFigure[] {
    const distance = lengthOf(route) * scale;
    const { members, length } = buildColumn(units);
    // The front sets off again once the last one has left, or has arrived on a long route.
    const lap = Math.max(distance, length);
    if (distance === 0) {
      return [];
    }
    return this.drawMembers(context, members, route, factions, scale, now, ({ behind }) =>
      ((((now / 1000) * COLUMN.speed - behind) % lap) + lap) % lap,
    );
  }

  /** Marches there once; `progress` runs from 0, when the first one sets off, to 1, when the last one has arrived. */
  drawOnce(
    context: CanvasRenderingContext2D,
    units: readonly FigureUnit[],
    route: ColumnRoute,
    factions: Readonly<Record<string, Faction>>,
    scale: number,
    now: number,
    progress: number,
  ): void {
    const { members, length } = buildColumn(units);
    const way = lengthOf(route) * scale + length;
    this.drawMembers(context, members, route, factions, scale, now, ({ behind }) => progress * way - behind);
  }

  private drawMembers(
    context: CanvasRenderingContext2D,
    members: readonly ColumnMember[],
    { from, to }: ColumnRoute,
    factions: Readonly<Record<string, Faction>>,
    scale: number,
    now: number,
    alongOf: (member: ColumnMember) => number,
  ): readonly MarchingFigure[] {
    const distance = lengthOf({ from, to }) * scale;
    const heading = Math.atan2(to.y - from.y, to.x - from.x);
    const drawn: MarchingFigure[] = [];
    // Back to front, so whoever is ahead stays in view.
    [...members].reverse().forEach((member, index) => {
      const along = alongOf(member);
      const visible = clamp(Math.min(along, distance - along) / COLUMN.fade, 0, 1);
      if (visible === 0) {
        return;
      }
      const share = along / distance;
      const pose = { x: from.x + (to.x - from.x) * share, y: from.y + (to.y - from.y) * share, heading };
      const look = { kind: member.kind, color: factions[member.ownerId]?.color ?? FIGURE_COLORS.neutral };
      this.painter.draw(context, look, pose, columnSize(member.kind, scale), visible, now, index);
      drawn.push({ kind: member.kind, pose, ahead: distance - along });
    });
    return drawn;
  }
}

/** A figure's length in map units while it is drawn at the size used on arrows. */
export function columnSize(kind: FigureKind, scale: number): number {
  return (FIGURE_TRAITS[kind].size * COLUMN.sizePerUnit) / scale;
}

function lengthOf({ from, to }: ColumnRoute): number {
  return Math.hypot(to.x - from.x, to.y - from.y);
}
