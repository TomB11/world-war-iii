import { AttackTrajectory, MapPoint } from '../../../../interfaces/map-types';
import { Faction } from '../../../../models/faction.model';
import { clamp } from '../../../../core/utils/math.util';
import { COLUMN, FIGURE_COLORS, FIGURE_TRAITS } from './figure.constants';
import { buildColumn } from './figure-groups.util';
import { FigurePainter } from './figure-painter';

/** The attacking units, marching one behind another along their arrow, over and over. */
export class AttackColumnRenderer {
  constructor(private readonly painter: FigurePainter) {}

  draw(
    context: CanvasRenderingContext2D,
    units: AttackTrajectory['units'],
    from: MapPoint,
    to: MapPoint,
    factions: Readonly<Record<string, Faction>>,
    scale: number,
    now: number,
  ): void {
    const distance = Math.hypot(to.x - from.x, to.y - from.y) * scale;
    const heading = Math.atan2(to.y - from.y, to.x - from.x);
    const { members, length } = buildColumn(units);
    // The front sets off again once the last one has left, or has arrived on a long arrow.
    const lap = Math.max(distance, length);
    if (distance === 0) {
      return;
    }
    // Back to front, so whoever is ahead stays in view.
    [...members].reverse().forEach((member, index) => {
      const along = (((now / 1000) * COLUMN.speed - member.behind) % lap + lap) % lap;
      const visible = clamp(Math.min(along, distance - along) / COLUMN.fade, 0, 1);
      if (visible === 0) {
        return;
      }
      const share = along / distance;
      const pose = { x: from.x + (to.x - from.x) * share, y: from.y + (to.y - from.y) * share, heading };
      const look = { kind: member.kind, color: factions[member.ownerId]?.color ?? FIGURE_COLORS.neutral };
      const size = (FIGURE_TRAITS[member.kind].size * COLUMN.sizePerUnit) / scale;
      this.painter.draw(context, look, pose, size, visible, now, index);
    });
  }
}
