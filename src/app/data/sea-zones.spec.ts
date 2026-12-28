import seaZonesFile from './sea-zones.json';

describe('sea-zones.json', () => {
  const zones = new Map(seaZonesFile.seaZones.map((zone) => [zone.id, zone]));

  it('connects every zone both ways, and none with itself', () => {
    const mistakes = [...zones.values()].flatMap(({ id, neighbors }) =>
      neighbors
        .filter((neighborId) => neighborId === id || !zones.get(neighborId)?.neighbors.includes(id))
        .map((neighborId) => `${id} -> ${neighborId}`),
    );
    expect(mistakes).toEqual([]);
  });
});
