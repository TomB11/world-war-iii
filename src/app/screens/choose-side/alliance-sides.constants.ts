export type AllianceSide = 'west' | 'east';

export interface AllianceFactionOption {
  readonly id: string;
  readonly name: string;
}

export interface AllianceOption {
  readonly side: AllianceSide;
  readonly teamId: string;
  readonly name: string;
  readonly factions: readonly AllianceFactionOption[];
}

export const ALLIANCE_OPTIONS: readonly AllianceOption[] = [
  {
    side: 'west',
    teamId: 'team-west',
    name: 'Western Allies',
    factions: [
      { id: 'euto', name: 'EUTO' },
      { id: 'usa', name: 'United States' },
      { id: 'seato', name: 'SEATO' },
    ],
  },
  {
    side: 'east',
    teamId: 'team-east',
    name: 'Eurasian Pact',
    factions: [
      { id: 'russia', name: 'Russian Federation' },
      { id: 'china', name: 'China' },
      { id: 'arabia-league', name: 'Arabia League' },
    ],
  },
];
