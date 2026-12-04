import { AiCyberAction } from './ai-cyber-action.model';
import { AiOrderAction } from './ai-order.model';

export interface AiDoctrineTuning {
  /** Additional attack attempts after the regular/Threat Track order, using fresh state each time. */
  readonly extraAttackAttempts: number;
  /** If set, the committing force's summed attack values must meet this ratio against defender defense values. */
  readonly minimumExpectedAttackRatio: number | null;
  /** Prefer factory destinations most exposed to hostile borders. */
  readonly reinforceBorders: boolean;
  /** Cyber action used when the normal action-table roll says "none" (null keeps none). */
  readonly noneRollFallback: AiCyberAction | null;
  /** Normal attack intent used for an otherwise doctrine-only order roll. */
  readonly doctrineOrderAttack: AiOrderAction | null;
}

/**
 * Solo Command Mode's "AI Attack Conditions" (rulebook section 3): the AI
 * only commits to attacking a DEFENDED region if at least one of these
 * numeric thresholds is met — an undefended region is always attacked
 * regardless (a free capture, no dice risk).
 */
export interface AiAttackConditionsData {
  /** "Has 2+ more units than defender" — the exact delta, tunable here. */
  readonly numericalAdvantageDelta: number;
  /** "Target region value is 5 or 6" — the exact thresholds, tunable here. */
  readonly highValueThresholds: readonly number[];
  /** Small, data-driven preferences for each Solo Command doctrine. */
  readonly doctrineTuning?: Readonly<Record<'aggressor' | 'fortress' | 'cyberState', AiDoctrineTuning>>;
}
