import { Faction } from '../../../../models/faction.model';
import { REBEL_OWNER_ID } from '../../../../core/constants/synthetic-owner-ids.constants';
import { borderKind, fencesOf, watchtowersOf } from './border-fronts.util';
import { REGION_BORDERS } from './region-borders.constants';
import { REGION_SHAPE_IDS } from '../ambience/region-land.constants';

const faction = (id: string, teamId: string): Faction => ({ id, name: id, color: '#000000', capitalRegionId: id, teamId, startTreasury: 0 });
const FACTIONS = { usa: faction('usa', 'west'), euto: faction('euto', 'west'), russia: faction('russia', 'east') };
const LINE = Array.from({ length: 41 }, (_, index) => [index * 3, 0]).flat();

describe('border fronts', () => {
  it('fortifies borders between enemies, fences off neutrals and leaves allies open', () => {
    expect(borderKind('usa', 'russia', FACTIONS)).toBe('front');
    expect(borderKind('usa', REBEL_OWNER_ID, FACTIONS)).toBe('front');
    expect(borderKind('usa', null, FACTIONS)).toBe('fence');
    expect(borderKind('usa', 'euto', FACTIONS)).toBe('open');
    expect(borderKind('usa', 'usa', FACTIONS)).toBe('open');
    expect(borderKind(null, null, FACTIONS)).toBe('open');
  });

  it('moves the front when a region changes hands', () => {
    const borders = [{ regionIds: ['a', 'b'], line: LINE }] as const;
    const owners: Record<string, string> = { a: 'usa', b: 'russia' };

    expect(fencesOf(borders, (id) => owners[id] ?? null, FACTIONS).length).toBe(1);
    owners['b'] = 'usa';
    expect(fencesOf(borders, (id) => owners[id] ?? null, FACTIONS).length).toBe(0);
  });

  it('puts towers only on fronts and never where they would cover something', () => {
    const [front] = fencesOf([{ regionIds: ['a', 'b'], line: LINE }], (id) => (id === 'a' ? 'usa' : 'russia'), FACTIONS);
    if (!front) {
      throw new Error('expected a front');
    }
    const towers = watchtowersOf([front], ({ x }) => x > 60);

    expect(towers.length).toBeGreaterThan(0);
    expect(towers.every(({ x }) => x > 60)).toBeTrue();
    expect(watchtowersOf([{ ...front, kind: 'fence' }], () => true)).toEqual([]);
  });

  it('only knows regions of the map', () => {
    expect(REGION_BORDERS.flatMap(({ regionIds }) => regionIds).filter((id) => !REGION_SHAPE_IDS.includes(id))).toEqual([]);
  });
});
