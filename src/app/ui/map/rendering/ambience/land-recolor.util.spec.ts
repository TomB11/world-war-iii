import { recolorLand } from './land-recolor.util';

describe('recolorLand', () => {
  it('gives dark land the dark end of the new colors and bright land the bright end, and skips transparent pixels', () => {
    const pixels = new Uint8ClampedArray([10, 0, 0, 255, 200, 0, 0, 255, 90, 90, 90, 0]);
    recolorLand(pixels, ['#000000', '#0000ff']);
    expect([pixels[0], pixels[1]]).toEqual([0, 0]);
    expect([pixels[4], pixels[5]]).toEqual([0, 0]);
    expect(pixels[2]).toBeLessThan(pixels[6] ?? 0);
    expect([...pixels.slice(8)]).toEqual([90, 90, 90, 0]);
  });
});
