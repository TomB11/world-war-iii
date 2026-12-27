import { FACTION_ACCENTS } from '../../../../screens/game-screen/faction-accents.constants';
import { MapPoint } from '../../../../interfaces/map-types';
import { Region } from '../../../../models/region.model';
import { VICTORY_STAR, VICTORY_STAR_COLORS, VICTORY_STAR_SITES } from './victory-star.constants';

/** The victory stars as medals ringed in the color of whoever holds them. */
export function drawVictoryStars(context: CanvasRenderingContext2D, regions: readonly Region[]): void {
  for (const { site, color } of heldStars(regions)) {
    drawMedal(context, site, color, 1);
  }
}

/** The same over everything else, large and pulsing on a darkened map: shown along with the victory conditions. */
export function drawVictoryStarOverview(
  context: CanvasRenderingContext2D,
  regions: readonly Region[],
  mapWidth: number,
  mapHeight: number,
  now: number,
): void {
  const { discRadius, shownGrowth, pulseMs, pulseReach } = VICTORY_STAR;
  const pulse = (now % pulseMs) / pulseMs;
  context.fillStyle = VICTORY_STAR_COLORS.veil;
  context.fillRect(0, 0, mapWidth, mapHeight);
  for (const { site, color } of heldStars(regions)) {
    context.save();
    context.globalAlpha = 1 - pulse;
    context.strokeStyle = color;
    context.lineWidth = 1.6;
    context.beginPath();
    context.arc(site.x, site.y, discRadius * shownGrowth * (1 + pulse * pulseReach), 0, Math.PI * 2);
    context.stroke();
    context.restore();
    drawMedal(context, site, color, shownGrowth);
  }
}

function heldStars(regions: readonly Region[]): readonly { readonly site: MapPoint; readonly color: string }[] {
  return regions.flatMap(({ id, isVictoryStar, ownerId }) => {
    const site = VICTORY_STAR_SITES[id];
    return isVictoryStar && site ? [{ site, color: FACTION_ACCENTS[ownerId ?? ''] ?? VICTORY_STAR_COLORS.neutral }] : [];
  });
}

function drawMedal(context: CanvasRenderingContext2D, { x, y }: MapPoint, color: string, growth: number): void {
  const { discRadius, starRadius, ringWidth } = VICTORY_STAR;
  context.beginPath();
  context.arc(x, y, discRadius * growth, 0, Math.PI * 2);
  context.fillStyle = VICTORY_STAR_COLORS.disc;
  context.fill();
  context.strokeStyle = color;
  context.lineWidth = ringWidth * growth;
  context.stroke();
  context.beginPath();
  for (let corner = 0; corner < 10; corner += 1) {
    const radius = starRadius * growth * (corner % 2 === 0 ? 1 : 0.42);
    const angle = (corner / 10) * Math.PI * 2 - Math.PI / 2;
    context.lineTo(x + Math.cos(angle) * radius, y + Math.sin(angle) * radius);
  }
  context.fillStyle = VICTORY_STAR_COLORS.star;
  context.fill();
}
