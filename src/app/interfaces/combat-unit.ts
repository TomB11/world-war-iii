/** A unit as the combat board displays it. */
export interface CombatUnit {
  readonly instanceId: string;
  readonly unitId: string;
  readonly unitName: string;
  readonly ownerId: string | null;
  readonly color: string;
}
