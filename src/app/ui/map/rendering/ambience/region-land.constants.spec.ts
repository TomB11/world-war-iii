import { Region } from '../../../../models/region.model';
import { LAND_COLORS, PRINTED_OWNERS, REGION_SHAPE_IDS } from './region-land.constants';

describe('region land constants', () => {
  it('match the regions and starting owners in countries.json, which the map picture shows', async () => {
    const response = await fetch('/data/countries.json');
    const { regions } = (await response.json()) as { regions: readonly Region[] };
    expect(REGION_SHAPE_IDS).toEqual(regions.map((region) => region.id));
    for (const region of regions) {
      expect(PRINTED_OWNERS[region.id] ?? 'neutral').withContext(region.id).toBe(region.ownerId ?? 'neutral');
    }
    expect(Object.values(PRINTED_OWNERS).every((owner) => owner in LAND_COLORS)).toBeTrue();
  });
});
