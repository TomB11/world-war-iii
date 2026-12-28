/** A move that can be reversed before leaving the phase: any Tactical Move, and during Attack Moves sailing and boarding a ship. */
export interface TacticalMoveRecord {
  readonly unitInstanceId: string;
  readonly fromRegionId: string;
  readonly toRegionId: string;
  readonly movesBefore: number;
  /** Only when the unit boarded a ship: which one. */
  readonly boardedTransportId?: string;
  /** Only when the unit landed peacefully off a ship: which one, so cancelling puts it back on board. */
  readonly leftTransportId?: string;
}
