/** A move that can be reversed before leaving the phase: any Tactical Move, and boarding a ship during Attack Moves too. */
export interface TacticalMoveRecord {
  readonly unitInstanceId: string;
  readonly fromRegionId: string;
  readonly toRegionId: string;
  readonly movesBefore: number;
  /** Only when the unit boarded a ship: which one. */
  readonly boardedTransportId?: string;
}
