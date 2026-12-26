/** How much of a location's units the map shows: one number, numbers per kind, or every unit type. */
export type UnitDetail = 'token' | 'summary' | 'full';

export type UnitGroupKind = 'land' | 'air' | 'naval';

export interface UnitGroupCount {
  readonly kind: UnitGroupKind;
  readonly count: number;
}

export interface UnitOwnerCount {
  readonly ownerId: string;
  readonly count: number;
}
