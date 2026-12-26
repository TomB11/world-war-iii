import { buildColumn, groupFigures } from './figure-groups.util';

describe('figure groups', () => {
  it('puts equal units of one owner together and leaves out units without a miniature', () => {
    const groups = groupFigures([
      { unitId: 'infantry', ownerId: 'usa' },
      { unitId: 'tank', ownerId: 'usa' },
      { unitId: 'infantry-airborne', ownerId: 'usa' },
      { unitId: 'infantry', ownerId: 'russia' },
      { unitId: 'missile-a', ownerId: 'usa' },
    ]);
    expect(groups).toEqual([
      { kind: 'tank', ownerId: 'usa', units: 1 },
      { kind: 'soldier', ownerId: 'russia', units: 1 },
      { kind: 'soldier', ownerId: 'usa', units: 2 },
    ]);
  });

  it('lines attackers up one behind another, a squad for every infantry unit', () => {
    const { members, length } = buildColumn([
      { unitId: 'infantry', ownerId: 'usa' },
      { unitId: 'tank', ownerId: 'usa' },
      { unitId: 'fighter', ownerId: 'usa' },
    ]);
    expect(members.map(({ kind }) => kind)).toEqual(['jet', 'tank', 'soldier', 'soldier', 'soldier']);
    members.slice(1).forEach((member, index) => expect(member.behind).toBeGreaterThan(members[index]?.behind ?? Infinity));
    expect(length).toBeGreaterThan(members[4]?.behind ?? Infinity);
  });
});
