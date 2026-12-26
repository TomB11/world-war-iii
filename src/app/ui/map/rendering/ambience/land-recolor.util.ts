/** Twelve or so colors from dark to bright, stretched to one for every rank from 0 to 255. */
export function spreadColors(stops: readonly string[]): Uint8ClampedArray {
  const table = new Uint8ClampedArray(256 * 3);
  const channels = stops.map((stop) => [1, 3, 5].map((start) => Number.parseInt(stop.slice(start, start + 2), 16)));
  for (let rank = 0; rank < 256; rank += 1) {
    const position = (rank / 255) * (channels.length - 1);
    const index = Math.floor(position);
    const from = channels[index] ?? [];
    const to = channels[index + 1] ?? from;
    for (let channel = 0; channel < 3; channel += 1) {
      const start = from[channel] ?? 0;
      table[rank * 3 + channel] = start + ((to[channel] ?? start) - start) * (position - index);
    }
  }
  return table;
}

/**
 * Repaints land in another owner's printed colors, in place. Each pixel gets
 * the color its brightness ranks at within the region, so mountains and
 * valleys stay and only the owner changes. Transparent pixels don't count.
 */
export function recolorLand(pixels: Uint8ClampedArray, stops: readonly string[]): void {
  const counts = new Uint32Array(256);
  let total = 0;
  for (let at = 0; at < pixels.length; at += 4) {
    if ((pixels[at + 3] ?? 0) > 0) {
      const brightness = brightnessAt(pixels, at);
      counts[brightness] = (counts[brightness] ?? 0) + 1;
      total += 1;
    }
  }
  const ranks = new Uint8Array(256);
  let below = 0;
  counts.forEach((count, brightness) => {
    ranks[brightness] = total > 0 ? ((below + count / 2) / total) * 255 : 0;
    below += count;
  });
  const colors = spreadColors(stops);
  for (let at = 0; at < pixels.length; at += 4) {
    if ((pixels[at + 3] ?? 0) > 0) {
      const color = (ranks[brightnessAt(pixels, at)] ?? 0) * 3;
      pixels[at] = colors[color] ?? 0;
      pixels[at + 1] = colors[color + 1] ?? 0;
      pixels[at + 2] = colors[color + 2] ?? 0;
    }
  }
}

function brightnessAt(pixels: Uint8ClampedArray, at: number): number {
  return Math.round(((pixels[at] ?? 0) * 77 + (pixels[at + 1] ?? 0) * 151 + (pixels[at + 2] ?? 0) * 28) / 256);
}
