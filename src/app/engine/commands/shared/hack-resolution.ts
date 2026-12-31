import { rollDie } from '../../random';
import { DICE_SIDES } from '../../constants/dice.constants';

export interface HackResolution {
  readonly attackRoll: number;
  readonly succeeded: boolean;
  readonly moneyStolen: number;
  readonly nextSeed: number;
}

/**
 * Shared hack roll/resolve math (PROJECT_RULES.md section 6): roll a d6
 * against the attacker's own Hack Level — on success (roll <= that level),
 * `lootDice` more d6 are rolled, and their sum transfers (clamped to what the
 * target actually has). Shared by HackCommand (the normal, cost-charging
 * Cyber Attack action a human/AI spends their turn's slot on) and
 * AiFreeCyberAttackCommand (Solo Command Mode's Threat Track / Nightmare
 * difficulty bonus, which skips the cost and the once-per-turn slot).
 */
export function resolveHack(seed: number, attackerHackLevel: number, targetTreasury: number, lootDice: number): HackResolution {
  const attackRoll = rollDie(seed, DICE_SIDES);
  const succeeded = attackRoll.result <= attackerHackLevel;

  let moneyStolen = 0;
  let nextSeed = attackRoll.nextSeed;
  if (succeeded) {
    let loot = 0;
    for (let die = 0; die < lootDice; die += 1) {
      const lootRoll = rollDie(nextSeed, DICE_SIDES);
      nextSeed = lootRoll.nextSeed;
      loot += lootRoll.result;
    }
    moneyStolen = Math.max(0, Math.min(loot, targetTreasury));
  }

  return { attackRoll: attackRoll.result, succeeded, moneyStolen, nextSeed };
}
