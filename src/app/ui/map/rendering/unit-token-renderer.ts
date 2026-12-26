import { Faction } from '../../../models/faction.model';
import { UnitCategory } from '../../../models/unit.model';
import { UnitInstance } from '../../../models/unit-instance.model';
import { MapPoint, MapRect } from '../../../interfaces/map-types';
import { pathRoundedRect } from './canvas-shapes';
import { UnitIconLookup } from './unit-icon-renderer';
import { SEA_TOKEN, SUMMARY_CHIP, UNIT_DISPLAY_COLORS, UNIT_GROUP_ICON } from './unit-display.constants';
import { countUnitGroups, countUnitOwners } from './unit-display.util';

const FONT_FAMILY = 'Segoe UI, Roboto, sans-serif';

/** The unit count filling `rect` in the owner's color, split between the sides when several are here. */
export function drawUnitToken(
  context: CanvasRenderingContext2D,
  rect: MapRect,
  units: readonly UnitInstance[],
  factions: Readonly<Record<string, Faction>>,
  scale: number,
  isMovable: boolean,
): void {
  const owners = countUnitOwners(units);
  const radius = Math.min(rect.height * 0.25, 3 / scale);

  context.save();
  pathRoundedRect(context, rect.x, rect.y, rect.width, rect.height, radius);
  context.fillStyle = UNIT_DISPLAY_COLORS.empty;
  context.fill();
  context.save();
  context.clip();
  const share = rect.width / Math.max(1, owners.length);
  owners.forEach((owner, index) => {
    context.fillStyle = factions[owner.ownerId]?.color ?? UNIT_DISPLAY_COLORS.neutral;
    context.fillRect(rect.x + index * share, rect.y, share, rect.height);
  });
  context.restore();

  if (owners.length === 0) {
    drawNumber(context, '0', rect.x + rect.width / 2, rect.y + rect.height / 2, rect.height * 0.75, true);
  }
  owners.forEach((owner, index) => {
    drawNumber(
      context,
      String(owner.count),
      rect.x + (index + 0.5) * share,
      rect.y + rect.height / 2,
      rect.height * 0.92,
      false,
    );
  });

  pathRoundedRect(context, rect.x, rect.y, rect.width, rect.height, radius);
  context.lineWidth = (isMovable ? 2.2 : 1) / scale;
  context.strokeStyle = isMovable ? UNIT_DISPLAY_COLORS.movable : 'rgba(0, 0, 0, 0.8)';
  context.stroke();
  context.restore();
}

/** Where the count of a sea zone goes: overlapping the bottom of its circle. */
export function seaTokenRect(center: MapPoint, circleRadius: number, units: readonly UnitInstance[], scale: number): MapRect {
  const owners = countUnitOwners(units);
  const width = Math.max(SEA_TOKEN.minWidth, owners.length * (SEA_TOKEN.paddingX * 2 + 6)) / scale;
  return {
    x: center.x - width / 2,
    y: center.y + circleRadius - SEA_TOKEN.overlap / scale,
    width,
    height: SEA_TOKEN.height / scale,
  };
}

/** The plate of drawUnitSummary around its top-center icon anchor. */
export function unitSummaryRect(
  anchor: MapPoint,
  units: readonly UnitInstance[],
  categoryOf: (unitId: string) => UnitCategory | undefined,
  scale: number,
): MapRect {
  const chips = countUnitGroups(units, categoryOf).length;
  const { iconWidth, numberWidth, gap, paddingX, height } = SUMMARY_CHIP;
  const width = (chips * (iconWidth + numberWidth) + (chips - 1) * gap + paddingX * 2) / scale;
  return { x: anchor.x - width / 2, y: anchor.y - height / 2 / scale, width, height: height / scale };
}

/** A silhouette and a number for land, air and naval units, on a plate edged in the owner's color. */
export function drawUnitSummary(
  context: CanvasRenderingContext2D,
  rect: MapRect,
  units: readonly UnitInstance[],
  categoryOf: (unitId: string) => UnitCategory | undefined,
  factions: Readonly<Record<string, Faction>>,
  scale: number,
  isMovable: boolean,
  getUnitIcon: UnitIconLookup,
): void {
  const { iconWidth, iconHeight, numberWidth, gap, paddingX } = SUMMARY_CHIP;
  const owners = countUnitOwners(units);
  const centerY = rect.y + rect.height / 2;

  context.save();
  pathRoundedRect(context, rect.x, rect.y, rect.width, rect.height, 4 / scale);
  context.fillStyle = UNIT_DISPLAY_COLORS.plate;
  context.fill();
  context.save();
  context.clip();
  owners.forEach((owner, index) => {
    const share = rect.width / owners.length;
    context.fillStyle = factions[owner.ownerId]?.color ?? UNIT_DISPLAY_COLORS.neutral;
    context.fillRect(rect.x + index * share, rect.y + rect.height - 3 / scale, share, 3 / scale);
  });
  context.restore();

  countUnitGroups(units, categoryOf).forEach((group, index) => {
    const left = rect.x + (paddingX + index * (iconWidth + numberWidth + gap)) / scale;
    const icon = getUnitIcon(UNIT_GROUP_ICON[group.kind], null, UNIT_DISPLAY_COLORS.silhouette);
    if (icon && icon.width > 0) {
      const fit = Math.min(iconWidth / icon.width, iconHeight / icon.height) / scale;
      const width = icon.width * fit;
      const height = icon.height * fit;
      context.drawImage(icon, left + (iconWidth / scale - width) / 2, centerY - 1 / scale - height / 2, width, height);
    }
    drawNumber(
      context,
      String(group.count),
      left + (iconWidth + numberWidth / 2 + 1) / scale,
      centerY - 1 / scale,
      12.5 / scale,
      false,
    );
  });

  pathRoundedRect(context, rect.x, rect.y, rect.width, rect.height, 4 / scale);
  context.lineWidth = (isMovable ? 2 : 1) / scale;
  context.strokeStyle = isMovable ? UNIT_DISPLAY_COLORS.movable : UNIT_DISPLAY_COLORS.border;
  context.stroke();
  context.restore();
}

function drawNumber(
  context: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  size: number,
  isFaint: boolean,
): void {
  context.font = `bold ${size}px ${FONT_FAMILY}`;
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.lineJoin = 'round';
  context.lineWidth = size * 0.2;
  context.strokeStyle = UNIT_DISPLAY_COLORS.textOutline;
  context.strokeText(text, x, y + size * 0.05);
  context.fillStyle = isFaint ? UNIT_DISPLAY_COLORS.emptyText : UNIT_DISPLAY_COLORS.text;
  context.fillText(text, x, y + size * 0.05);
}
