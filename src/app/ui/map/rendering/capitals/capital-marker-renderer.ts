import { MapRect } from '../../../../interfaces/map-types';
import { CAPITAL_MARKER, CAPITAL_MARKER_COLORS, CROWN_BAND, CROWN_JEWELS, CROWN_POINTS } from './capital-marker.constants';

/** Sets a capital apart from every other region: a gilded frame around its flag, a dark "CAPITAL" plate on top and a crown over it. */
export function drawCapitalMarker(context: CanvasRenderingContext2D, flag: MapRect, scale: number): void {
  const height = Math.max(CAPITAL_MARKER.height, CAPITAL_MARKER.minHeightPx / scale);
  const line = height * CAPITAL_MARKER.lineShare;

  context.save();
  context.lineJoin = 'round';
  drawFrame(context, flag, line);

  context.font = `700 ${height * CAPITAL_MARKER.fontShare}px "Barlow Condensed", "Segoe UI", sans-serif`;
  context.letterSpacing = `${height * CAPITAL_MARKER.letterSpacingShare}px`;
  const textWidth = context.measureText(CAPITAL_MARKER.label).width;
  const width = Math.max(textWidth + height * CAPITAL_MARKER.paddingShare * 2, flag.width + line * 4);
  const center = flag.x + flag.width / 2;
  const plate: MapRect = { x: center - width / 2, y: flag.y - line - height, width, height };
  drawPlate(context, plate, line);

  context.fillStyle = gilding(context, plate.y + height * 0.2, plate.y + height * 0.8);
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  // The spacing behind the last letter would push the word off center.
  context.fillText(CAPITAL_MARKER.label, center + (height * CAPITAL_MARKER.letterSpacingShare) / 2, plate.y + height * 0.56);

  const crownWidth = height * CAPITAL_MARKER.crownWidthShare;
  const crownHeight = crownWidth * CAPITAL_MARKER.crownAspect;
  const crownTop = plate.y - crownHeight + line;
  drawCrown(context, { x: center - crownWidth / 2, y: crownTop, width: crownWidth, height: crownHeight }, line);
  context.restore();
}

/** Fades out downwards, where the region's name or its unit count stands. */
function drawFrame(context: CanvasRenderingContext2D, { x, y, width, height }: MapRect, line: number): void {
  const { light, middle, outline, clear } = CAPITAL_MARKER_COLORS;
  for (const [color, lineWidth] of [
    [outline, line * 2.4],
    [middle, line],
  ] as const) {
    const fade = context.createLinearGradient(0, y, 0, y + height);
    fade.addColorStop(0, color === middle ? light : color);
    fade.addColorStop(0.55, color);
    fade.addColorStop(1, clear);
    context.strokeStyle = fade;
    context.lineWidth = lineWidth;
    context.beginPath();
    context.moveTo(x - line / 2, y + height);
    context.lineTo(x - line / 2, y - line / 2);
    context.lineTo(x + width + line / 2, y - line / 2);
    context.lineTo(x + width + line / 2, y + height);
    context.stroke();
  }
}

/** Dark like the unit counts below the flag, with cut corners and a gilded edge. */
function drawPlate(context: CanvasRenderingContext2D, { x, y, width, height }: MapRect, line: number): void {
  const { plateTop, plateBottom, outline } = CAPITAL_MARKER_COLORS;
  const cut = height * CAPITAL_MARKER.cutShare;
  context.beginPath();
  context.moveTo(x + cut, y);
  context.lineTo(x + width - cut, y);
  context.lineTo(x + width, y + cut);
  context.lineTo(x + width, y + height - cut);
  context.lineTo(x + width - cut, y + height);
  context.lineTo(x + cut, y + height);
  context.lineTo(x, y + height - cut);
  context.lineTo(x, y + cut);
  context.closePath();
  context.strokeStyle = outline;
  context.lineWidth = line * 2.6;
  context.stroke();
  const fill = context.createLinearGradient(0, y, 0, y + height);
  fill.addColorStop(0, plateTop);
  fill.addColorStop(1, plateBottom);
  context.fillStyle = fill;
  context.fill();
  context.strokeStyle = gilding(context, y, y + height);
  context.lineWidth = line;
  context.stroke();
}

function drawCrown(context: CanvasRenderingContext2D, { x, y, width, height }: MapRect, line: number): void {
  const { outline, shade } = CAPITAL_MARKER_COLORS;
  const crown = new Path2D();
  CROWN_POINTS.forEach(([px, py], index) => {
    if (index === 0) {
      crown.moveTo(x + px * width, y + py * height);
    } else {
      crown.lineTo(x + px * width, y + py * height);
    }
  });
  crown.closePath();
  const radius = width * CAPITAL_MARKER.jewelShare;
  for (const [px, py] of CROWN_JEWELS) {
    crown.moveTo(x + px * width + radius, y + py * height);
    crown.arc(x + px * width, y + py * height, radius, 0, Math.PI * 2);
  }
  context.strokeStyle = outline;
  context.lineWidth = line * 2;
  context.stroke(crown);
  context.fillStyle = gilding(context, y, y + height);
  context.fill(crown);
  // The band the points rise from.
  context.fillStyle = shade;
  context.fillRect(x + CROWN_BAND.left * width, y + CROWN_BAND.top * height, CROWN_BAND.width * width, CROWN_BAND.height * height);
}

/** Aged gold, lit from above like the coins next to the flag. */
function gilding(context: CanvasRenderingContext2D, top: number, bottom: number): CanvasGradient {
  const { light, middle, shade } = CAPITAL_MARKER_COLORS;
  const gradient = context.createLinearGradient(0, top, 0, bottom);
  gradient.addColorStop(0, light);
  gradient.addColorStop(0.55, middle);
  gradient.addColorStop(1, shade);
  return gradient;
}
