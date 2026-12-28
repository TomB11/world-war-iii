import { GameConfig } from '../../../config/game.config';
import { MapPoint, ViewTransform } from '../../../interfaces/map-types';
import { pointInCopies } from '../interaction/map-wrap.util';
import { Region, RegionPoint } from '../../../models/region.model';
import { SeaZone } from '../../../models/sea-zone.model';

/** Sizes in screen units; divided by the zoom so the marker stays equally loud at every zoom level. */
const BADGE_RADIUS = 21;
const BADGE_OFFSET_Y = 52;
const LABEL_HEIGHT = 17;
const SPOTLIGHT_RADIUS = 85;

/** Center of a battle's badge: above the location, or below it when the top of the viewport would cut it off. */
function badgeCenter(position: RegionPoint, view: ViewTransform, config: GameConfig): MapPoint {
  const x = position.x * config.mapViewBoxWidth;
  const y = position.y * config.mapViewBoxHeight;
  const needed = BADGE_OFFSET_Y + BADGE_RADIUS + LABEL_HEIGHT + 8;
  const isCutOff = y * view.scale + view.panY < needed;
  return { x, y: y + (isCutOff ? BADGE_OFFSET_Y : -BADGE_OFFSET_Y) / view.scale };
}

/** Which battle's badge (if any) is under a normalized map point, so the big marker itself opens the battle. */
export function hitTestBattleMarker(
  locations: readonly (Region | SeaZone)[],
  point: RegionPoint,
  view: ViewTransform,
  config: GameConfig,
): string | null {
  const x = point.x * config.mapViewBoxWidth;
  const y = point.y * config.mapViewBoxHeight;
  const hit = locations.find((location) => {
    const center = badgeCenter(location.position, view, config);
    return Math.hypot(center.x - x, center.y - y) <= BADGE_RADIUS / view.scale;
  });
  return hit?.id ?? null;
}

/** Darkens the whole map except a circle around each unresolved battle. */
export function drawBattleSpotlight(
  context: CanvasRenderingContext2D,
  locations: readonly (Region | SeaZone)[],
  scale: number,
  config: GameConfig,
): void {
  const { mapViewBoxWidth: w, mapViewBoxHeight: h } = config;
  context.save();
  // Clipping to "everything but this circle" once per battle keeps overlapping circles open, which one even-odd fill would not.
  // Near the edge a circle reaches into the next copy of the map, so each copy leaves out its neighbors' circles too.
  for (const position of locations.flatMap((location) => pointInCopies(location.position))) {
    context.beginPath();
    context.rect(0, 0, w, h);
    context.arc(position.x * w, position.y * h, SPOTLIGHT_RADIUS / scale, 0, Math.PI * 2);
    context.clip('evenodd');
  }
  context.fillStyle = 'rgba(4, 6, 12, 0.55)';
  context.fillRect(0, 0, w, h);
  context.restore();
}

/**
 * The loudest thing on the map during the Attack Phase: shockwave rings
 * around every unresolved battle and a large pulsing crossed-swords badge
 * naming it. Drawn after all units so nothing can cover it.
 */
export function drawBattleMarkers(
  context: CanvasRenderingContext2D,
  locations: readonly (Region | SeaZone)[],
  view: ViewTransform,
  now: number,
  config: GameConfig,
): void {
  const { scale } = view;
  const pulse = 0.5 + 0.5 * Math.sin(now / 200);
  for (const location of locations) {
    const x = location.position.x * config.mapViewBoxWidth;
    const y = location.position.y * config.mapViewBoxHeight;
    const badge = badgeCenter(location.position, view, config);
    const direction = badge.y < y ? -1 : 1;
    const radius = (BADGE_RADIUS + 3 * pulse) / scale;

    context.save();
    for (const offset of [0, 1 / 3, 2 / 3]) {
      const t = (now / 1500 + offset) % 1;
      context.beginPath();
      context.arc(x, y, (18 + (SPOTLIGHT_RADIUS - 18) * t) / scale, 0, Math.PI * 2);
      context.lineWidth = (5 - 3 * t) / scale;
      context.strokeStyle = `rgba(255, 59, 48, ${0.9 * (1 - t)})`;
      context.stroke();
    }

    // Pointer from the badge to the location.
    context.beginPath();
    context.moveTo(badge.x - 9 / scale, badge.y - (direction * 14) / scale);
    context.lineTo(badge.x + 9 / scale, badge.y - (direction * 14) / scale);
    context.lineTo(badge.x, badge.y - (direction * 34) / scale);
    context.closePath();
    context.fillStyle = '#ffffff';
    context.fill();

    context.shadowColor = 'rgba(255, 59, 48, 1)';
    context.shadowBlur = 20 + 25 * pulse;
    context.beginPath();
    context.arc(badge.x, badge.y, radius, 0, Math.PI * 2);
    context.fillStyle = pulse > 0.5 ? '#ff3b30' : '#d8241b';
    context.fill();
    context.shadowBlur = 0;
    context.lineWidth = 3 / scale;
    context.strokeStyle = '#ffffff';
    context.stroke();

    context.fillStyle = '#ffffff';
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.font = `${27 / scale}px Segoe UI Symbol, Segoe UI, sans-serif`;
    context.fillText('⚔', badge.x, badge.y + 1 / scale);

    const name = 'name' in location ? location.name : `Sea Zone ${location.label}`;
    const text = `BATTLE · ${name}`;
    context.font = `800 ${11 / scale}px Segoe UI, Roboto, sans-serif`;
    const labelWidth = context.measureText(text).width + 14 / scale;
    const labelHeight = LABEL_HEIGHT / scale;
    const labelY = badge.y + (direction * (BADGE_RADIUS + 6 + LABEL_HEIGHT / 2)) / scale;
    context.fillStyle = '#ffffff';
    context.fillRect(badge.x - labelWidth / 2, labelY - labelHeight / 2, labelWidth, labelHeight);
    context.fillStyle = '#b3150d';
    context.fillText(text, badge.x, labelY + 0.5 / scale);
    context.restore();
  }
}
