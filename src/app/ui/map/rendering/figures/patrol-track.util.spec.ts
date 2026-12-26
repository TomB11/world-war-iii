import { CellGrid, buildTrack, depthsOf, mainPiece, poseOnTrack, traceEdge } from './patrol-track.util';

function grid(...rows: readonly string[]): CellGrid {
  return { columns: rows[0]?.length ?? 0, rows: rows.length, inside: [...rows.join('')].map((cell) => cell === '#') };
}

describe('patrol tracks', () => {
  it('measures how deep inside a region each cell lies', () => {
    const depths = depthsOf(grid('#####', '#####', '#####', '#####', '#####'));
    expect(depths[0]).toBe(1);
    expect(depths[12]).toBe(3);
  });

  it('keeps to the island with the flag unless that one is tiny', () => {
    const islands = grid('##...###', '##...###', '.....###');
    expect(mainPiece(islands, { x: 0, y: 0 }).inside.filter(Boolean).length).toBe(4);
    const speck = grid('#....###', '.....###', '.....###');
    expect(mainPiece(speck, { x: 0, y: 0 }).inside.filter(Boolean).length).toBe(9);
  });

  it('walks once around the edge without leaving the region', () => {
    const land = grid('.####.', '######', '##..##', '##..##');
    const edge = traceEdge(land);
    expect(edge.every(({ x, y }) => land.inside[y * land.columns + x])).toBeTrue();
    expect(edge).toContain({ x: 0, y: 3 });
    expect(edge).toContain({ x: 5, y: 3 });
    expect(edge.length).toBeLessThan(24);
  });

  it('copes with a region of a single cell', () => {
    expect(traceEdge(grid('...', '.#.', '...'))).toEqual([{ x: 1, y: 1 }]);
    expect(traceEdge(grid('...'))).toEqual([]);
    expect(poseOnTrack(buildTrack([{ x: 1, y: 1 }]), 7)).toEqual(jasmine.objectContaining({ x: 1, y: 1 }));
  });

  it('goes round and round, and the other way when told to', () => {
    const square = buildTrack([{ x: 0, y: 0 }, { x: 40, y: 0 }, { x: 40, y: 40 }, { x: 0, y: 40 }]);
    const once = poseOnTrack(square, 5);
    const again = poseOnTrack(square, 5 + square.length);
    expect(again.x).toBeCloseTo(once.x);
    expect(again.y).toBeCloseTo(once.y);
    const back = poseOnTrack(square, -5, true);
    expect(back.x).toBeCloseTo(once.x);
    expect(Math.cos(back.heading - once.heading)).toBeCloseTo(-1);
  });
});
