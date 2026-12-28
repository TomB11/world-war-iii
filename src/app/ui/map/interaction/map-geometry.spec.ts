import { GAME_CONFIG } from '../../../config/game.config';
import { region, unitInstance } from '../../../engine/test-fixtures';
import { UNIT_ICON_SPACING_PX } from '../rendering/unit-icon-config';
import { MapGeometry } from './map-geometry';

describe('MapGeometry', () => {
  const geometry = new MapGeometry(GAME_CONFIG);
  const position = { x: 0.5, y: 0.5 };
  const home = { ...region({ id: 'home' }), position };

  it('finds a region by the count bar of its card, below the plain flag', () => {
    const bar = geometry.cardBarRect(home);
    const point = {
      x: (bar.x + bar.width - 1) / GAME_CONFIG.mapViewBoxWidth,
      y: (bar.y + bar.height - 1) / GAME_CONFIG.mapViewBoxHeight,
    };
    expect(geometry.hitTestCard([home], point)?.id).toBe('home');
    expect(geometry.hitTestRegion([home], point)).toBeNull();
  });

  it('keeps an unfolded plate open while the pointer is on its icons, and only there', () => {
    const units = [unitInstance({ id: 'u', unitId: 'tank', ownerId: 'usa', regionId: 'home' })];
    const anchor = geometry.iconAnchorFor('home', { home }, {}, 1);
    const onIcon = { x: (anchor?.x ?? 0) / GAME_CONFIG.mapViewBoxWidth, y: (anchor?.y ?? 0) / GAME_CONFIG.mapViewBoxHeight };
    expect(geometry.isOnUnitPlate(onIcon, 'home', units, { home }, {}, 1)).toBeTrue();
    expect(geometry.isOnUnitPlate({ x: 0.7, y: 0.5 }, 'home', units, { home }, {}, 1)).toBeFalse();
    expect(geometry.isOnUnitPlate(onIcon, 'home', [], { home }, {}, 1)).toBeFalse();
  });

  it('gives each side of a battle its own icon for the same unit type', () => {
    const units = [
      unitInstance({ id: 'enemy', unitId: 'tank', ownerId: 'china', regionId: 'home' }),
      unitInstance({ id: 'mine-1', unitId: 'tank', ownerId: 'usa', regionId: 'home' }),
      unitInstance({ id: 'mine-2', unitId: 'tank', ownerId: 'usa', regionId: 'home' }),
    ];
    const anchor = geometry.iconAnchorFor('home', { home }, {}, 1) ?? { x: 0, y: 0 };
    const idsAt = (rowsDown: number) => {
      const point = {
        x: anchor.x / GAME_CONFIG.mapViewBoxWidth,
        y: (anchor.y + rowsDown * UNIT_ICON_SPACING_PX) / GAME_CONFIG.mapViewBoxHeight,
      };
      expect(geometry.isOnUnitPlate(point, 'home', units, { home }, {}, 1)).toBeTrue();
      return geometry.hitTestUnitIcon(point, { home: units }, { home }, {}, 1)?.entry.instanceIds;
    };
    expect(idsAt(0)).toEqual(['enemy']);
    expect(idsAt(1)).toEqual(['mine-1', 'mine-2']);
  });
});
