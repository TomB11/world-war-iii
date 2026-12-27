import { UnitCategory } from '../../../models/unit.model';
import { UnitGroupKind } from '../../../interfaces/unit-display';

/** Below this zoom a location shows one number; the plates would cover the whole map. */
export const SUMMARY_FROM_SCALE = 1.6;
/** From this zoom on there is room for an icon of every unit type. */
export const FULL_FROM_SCALE = 2.8;

/**
 * The card drawn over a region's printed flag, name and values when zoomed
 * out, in map units: measured off the map picture, so nothing printed there
 * peeks out from under it.
 */
export const REGION_CARD = { left: -9.8, top: -9, width: 32, flagHeight: 18, barHeight: 11.5 } as const;

/** The number under a sea zone's circle, in screen pixels. */
export const SEA_TOKEN = { height: 14, minWidth: 22, paddingX: 6, overlap: 5 } as const;

/** One silhouette with its number in the middle zoom, in screen pixels. */
export const SUMMARY_CHIP = { iconWidth: 17, iconHeight: 15, numberWidth: 14, gap: 5, paddingX: 6, height: 20 } as const;

export const UNIT_GROUP_ORDER: readonly UnitGroupKind[] = ['infantry', 'vehicle', 'air', 'naval'];

export const UNIT_GROUP_BY_CATEGORY: Readonly<Record<UnitCategory, UnitGroupKind>> = {
  land: 'vehicle',
  support: 'vehicle',
  air: 'air',
  naval: 'naval',
  transport: 'naval',
  missile: 'vehicle',
};

/** Soldiers on foot, whatever their category: they never count as vehicles or aircraft. */
export const FOOT_UNIT_IDS: readonly string[] = ['infantry', 'infantry-airborne'];

export const UNIT_DISPLAY_COLORS = {
  plate: 'rgba(11, 14, 20, 0.82)',
  border: 'rgba(230, 233, 240, 0.5)',
  movable: '#4fd2ff',
  neutral: '#5b626e',
  neutralFlag: '#343b47',
  empty: '#1a1f29',
  emptyText: '#7d8695',
  silhouette: '#f1f5fa',
  text: '#ffffff',
  textOutline: 'rgba(0, 0, 0, 0.75)',
} as const;
