import { region } from '../../../../engine/test-fixtures';
import { Region } from '../../../../models/region.model';
import { CONQUEST_DURATION_MS } from './ambience.constants';
import { RegionShapes } from './region-shapes';
import { TerritoryRenderer } from './territory-renderer';

const WIDTH = 1200;
const HEIGHT = 620;
/** Open steppe in the middle of the region "russia". */
const SPOT = { x: 605, y: 121 };

describe('TerritoryRenderer', () => {
  let renderer: TerritoryRenderer;
  let context: CanvasRenderingContext2D;
  let map: HTMLImageElement;

  const russia = (ownerId: string | null): Region => ({
    ...region({ id: 'russia', ownerId }),
    position: { x: 0.545, y: 0.249 },
  });
  /** Red minus blue at SPOT: positive on Russian land, negative on EUTO land, zero where nothing was painted. */
  function draw(ownerId: string, now: number, animated = true, covered = false): number {
    context.clearRect(0, 0, WIDTH, HEIGHT);
    renderer.draw(context, map, [russia(ownerId)], animated, covered, now);
    const [red = 0, , blue = 0] = context.getImageData(SPOT.x, SPOT.y, 1, 1).data;
    return red - blue;
  }

  beforeEach(async () => {
    renderer = new TerritoryRenderer(WIDTH, HEIGHT, new RegionShapes());
    const canvas = document.createElement('canvas');
    canvas.width = WIDTH;
    canvas.height = HEIGHT;
    context = canvas.getContext('2d', { willReadFrequently: true }) as CanvasRenderingContext2D;
    map = new Image();
    map.src = 'assets/maps/world-map.png';
    const shapes = new Image();
    shapes.src = 'assets/ambience/regions.png';
    await Promise.all([map.decode(), shapes.decode()]);
    await new Promise((resolve) => setTimeout(resolve, 50));
  });

  it('leaves a region with its printed owner alone', () => {
    expect(draw('russia', 0)).toBe(0);
  });

  it('shows a conquered region in the new color once the flood is over', () => {
    draw('russia', 0);
    draw('euto', 100);
    draw('euto', 100 + CONQUEST_DURATION_MS);
    expect(draw('euto', 200 + CONQUEST_DURATION_MS)).toBeLessThan(0);
  });

  it('waits with the flood until the battle window is closed', () => {
    draw('russia', 0);
    draw('euto', 100, true, true);
    expect(draw('euto', 9000, true, true)).toBe(0);
    draw('euto', 9100);
    expect(draw('euto', 9200 + CONQUEST_DURATION_MS)).toBeLessThan(0);
  });

  it('switches at once without animation', () => {
    draw('russia', 0, false);
    expect(draw('euto', 1, false)).toBeLessThan(0);
  });
});
