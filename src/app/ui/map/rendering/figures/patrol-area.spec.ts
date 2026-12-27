import { MapPoint } from '../../../../interfaces/map-types';
import { Region } from '../../../../models/region.model';
import { RegionShapes } from '../ambience/region-shapes';
import { regionPatrolArea } from './patrol-area';

const WIDTH = 1200;
const HEIGHT = 620;
/** Spots right behind a printed border, in pixels of the shapes picture; each once counted as part of the neighbor. */
const BORDER_SPOTS: readonly (readonly [number, number, string])[] = [
  [820, 60, 'nwest-russia'],
  [846, 142, 'nwest-russia'],
  [840, 165, 'cwest-russia'],
  [1060, 450, 'seast-russia'],
  [1083, 478, 'seast-russia'],
  [1112, 232, 'russia'],
  [1015, 590, 'great-iran'],
  [1005, 606, 'north-arabia'],
  [145, 730, 'east-samerica'],
  [130, 810, 'south-samerica'],
  [1345, 465, 'center-china'],
  [1355, 445, 'north-china'],
  [1257, 598, 'great-india'],
  [668, 640, 'nwest-africa'],
];

describe('regionPatrolArea', () => {
  const shapes = new RegionShapes();
  let regions: readonly Region[] = [];

  beforeAll(async () => {
    const response = await fetch('/data/countries.json');
    regions = ((await response.json()) as { regions: readonly Region[] }).regions;
    while (!shapes.ready) {
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
  });

  it('works from shapes that end at the borders printed on the map', () => {
    for (const [x, y, regionId] of BORDER_SPOTS) {
      expect(shapes.regionIdAt(x, y)).withContext(`${x}, ${y}`).toBe(regionId);
    }
    expect(shapes.regionIdAt(843, 100)).withContext('White Sea').toBeNull();
  });

  it('keeps every unit out of the neighboring regions', () => {
    const unitsPerPixel = { x: WIDTH / shapes.width, y: HEIGHT / shapes.height };
    const crossings = regions.flatMap(({ id, position }) => {
      const isForeign = ({ x, y }: MapPoint): boolean => {
        const found = shapes.regionIdAt(x / unitsPerPixel.x, y / unitsPerPixel.y);
        return found !== null && found !== id;
      };
      const shape = shapes.cutOut(id);
      const flag = { x: position.x * WIDTH, y: position.y * HEIGHT };
      const area = shape && regionPatrolArea(shape, unitsPerPixel, flag, isForeign);
      const tracks = area ? [...area.surface.map((track) => ['ground', track] as const), ['air', area.air] as const] : [];
      return tracks
        .map(([kind, track]) => ({ id, kind, count: track.points.filter(isForeign).length }))
        .filter(({ count }) => count > 0);
    });
    expect(crossings).toEqual([]);
  });
});
