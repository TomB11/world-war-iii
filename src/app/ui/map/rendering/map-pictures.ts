import { GAME_CONFIG } from '../../../config/game.config';
import { getOwnerFlagPath } from '../../../core/utils/owner-flag.util';
import { REBEL_OWNER_ID } from '../../../core/constants/synthetic-owner-ids.constants';
import { FACTION_ICON_PATHS } from '../../shared/unit-faction-icons';
import { CLOUD_PATHS, REGION_SHAPES_PATH, SHIMMER_PATHS, SURF_PATHS, WATER_MASK_PATH } from './ambience/ambience.constants';
import { WATCHTOWER } from './borders/border.constants';
import { TOWN_SHEET } from './ambience/town.constants';
import { FIGURE_KINDS, figureSheetPath } from './figures/figure.constants';
import { MAP_BUILDINGS } from './map-building-catalog';
import { UNIT_ICON_IMAGE_PATHS } from './unit-icon-images';

/** Every picture the map can need, the big map picture first. */
export function mapPicturePaths(factionIds: readonly string[]): readonly string[] {
  return [
    ...new Set([
      GAME_CONFIG.mapImagePath,
      ...[null, REBEL_OWNER_ID, ...factionIds].map(getOwnerFlagPath),
      WATER_MASK_PATH,
      REGION_SHAPES_PATH,
      ...SHIMMER_PATHS,
      ...SURF_PATHS,
      ...CLOUD_PATHS,
      TOWN_SHEET.path,
      WATCHTOWER.path,
      ...FIGURE_KINDS.map(figureSheetPath),
      ...MAP_BUILDINGS.map(({ imagePath }) => imagePath),
      ...Object.values(UNIT_ICON_IMAGE_PATHS),
      ...FACTION_ICON_PATHS,
    ]),
  ];
}
