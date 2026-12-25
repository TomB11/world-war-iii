import { AiActionKind } from './ai-action-kind.model';

/** A unit type and how many of it an AI action involved. */
export interface AiActionUnits {
  readonly unitId: string;
  readonly quantity: number;
}

/** One AI action as AiTurnService reports it (AiStore.narrateAiAction). */
export interface AiTurnAction {
  readonly kind: AiActionKind;
  readonly message: string;
  /** Owner ids the action was aimed at — real players, or the synthetic neutral/rebel owners. */
  readonly targetOwnerIds?: readonly string[];
  /** Units bought, deployed or sent into the attack. */
  readonly units?: readonly AiActionUnits[];
}

/** An owner an AI action was aimed at, resolved for display. */
export interface AiActionTarget {
  readonly ownerId: string;
  readonly name: string;
  readonly color: string;
}

export interface AiTurnSummaryAction {
  readonly kind: AiActionKind;
  readonly message: string;
  readonly targets: readonly AiActionTarget[];
  readonly units: readonly AiActionUnits[];
}

/**
 * One AI faction's narrated actions from a completed turn (Solo Command
 * Mode), shown to the human player in a review modal after all consecutive
 * AI factions finish (AiStore.aiTurnSummary / AiTurnSummaryComponent) —
 * a calm, dismissable summary instead of transient toasts.
 */
export interface AiTurnSummaryEntry {
  readonly playerId: string;
  readonly playerName: string;
  readonly color: string;
  readonly actions: readonly AiTurnSummaryAction[];
}
