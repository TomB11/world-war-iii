import { AiContext } from '../../interfaces/ai-context';
import { rollDie } from '../random';
import { NOISE_STEPS } from './ai.constants';

/**
 * How much the AI over- or underestimates one thing this turn, as a factor
 * around 1. The size depends on difficulty: Easy misjudges a lot, Nightmare
 * not at all. Derived from the current seed without consuming it, so asking
 * twice gives the same answer and never changes the dice still to come.
 */
export function misjudgement(context: AiContext, subject: string): number {
  const difficulty = context.state.aiConfig?.difficulty ?? 'normal';
  const spread = context.strategy.misjudgementByDifficulty[difficulty];
  if (spread === 0) {
    return 1;
  }
  let hash = context.state.turnNumber;
  for (const character of `${context.playerId}:${subject}`) {
    hash = (Math.imul(hash, 31) + character.charCodeAt(0)) | 0;
  }
  const roll = rollDie(context.state.randomSeed ^ hash, NOISE_STEPS).result;
  return 1 + spread * ((2 * (roll - 1)) / (NOISE_STEPS - 1) - 1);
}
