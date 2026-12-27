import { Faction } from '../../../../models/faction.model';
import { MapPoint } from '../../../../interfaces/map-types';
import { WATCHTOWER } from './border.constants';
import { BorderKind, Fence, RegionBorder, Watchtower } from '../../../../interfaces/region-border';

type OwnerOf = (regionId: string) => string | null;

/** Enemies fortify the border between them; neutral countries are only fenced off, and allies leave it open. */
export function borderKind(ownerA: string | null, ownerB: string | null, factions: Readonly<Record<string, Faction>>): BorderKind {
  if (ownerA === ownerB) {
    return 'open';
  }
  if (ownerA === null || ownerB === null) {
    return 'fence';
  }
  const team = factions[ownerA]?.teamId;
  // Rebels belong to no team, so they are everyone's enemy.
  return team !== undefined && team === factions[ownerB]?.teamId ? 'open' : 'front';
}

export function fencesOf(
  borders: readonly RegionBorder[],
  ownerOf: OwnerOf,
  factions: Readonly<Record<string, Faction>>,
): readonly Fence[] {
  return borders
    .map(({ regionIds: [a, b], line }) => ({ kind: borderKind(ownerOf(a), ownerOf(b), factions), points: toPoints(line) }))
    .filter(({ kind }) => kind !== 'open');
}

/** Towers along the fortified borders, moved along where they would cover something. */
export function watchtowersOf(fences: readonly Fence[], isFree: (point: MapPoint) => boolean): readonly Watchtower[] {
  const towers: Watchtower[] = [];
  for (const { points } of fences.filter(({ kind }) => kind === 'front')) {
    const length = points.reduce((sum, point, index) => sum + distance(point, points[index - 1] ?? point), 0);
    if (length < WATCHTOWER.minBorder) {
      continue;
    }
    let untilNext = Math.min(length, WATCHTOWER.gap) / 2;
    points.forEach((point, index) => {
      const previous = points[index - 1] ?? point;
      untilNext -= distance(point, previous);
      const hasRoom = towers.every((tower) => distance(tower, point) >= WATCHTOWER.minDistance);
      if (untilNext <= 0 && hasRoom && isFree(point)) {
        towers.push({ ...point, facing: Math.atan2(point.y - previous.y, point.x - previous.x) + Math.PI / 2 });
        untilNext = WATCHTOWER.gap;
      }
    });
  }
  return towers;
}

function toPoints(line: readonly number[]): readonly MapPoint[] {
  return Array.from({ length: Math.floor(line.length / 2) }, (_, index) => ({
    x: line[index * 2] ?? 0,
    y: line[index * 2 + 1] ?? 0,
  }));
}

function distance(a: MapPoint, b: MapPoint): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}
