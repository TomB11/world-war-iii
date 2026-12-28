import { AiContext } from '../../interfaces/ai-context';
import {
  AiAttackPlan,
  AiCyberPlan,
  AiPlacement,
  AiPurchasePlan,
  AiStrikePlan,
  AiTacticalMove,
  AiTransportOrder,
} from '../../models/ai-plan.model';
import { UnitDefinition } from '../../models/unit.model';
import { UnitInstance } from '../../models/unit-instance.model';
import { AiAttackPlanner } from './ai-attack-planner';
import { chooseCasualtyUnit } from './ai-casualty-choice.util';
import { pickHackTarget, pickMissileTarget, planCyberAction } from './ai-cyber-planner';
import { bestStrike, pickMissile } from './ai-missile.util';
import { planEscort, planTransportOrder } from './ai-fleet-planner';
import { AiPositionBoard } from './ai-position-board';
import { AiReinforcementPlanner } from './ai-reinforcement-planner';
import { isTransport } from './ai-situation.util';
import { BattleOdds } from './battle-odds';

/**
 * Solo Command Mode's decision engine: pure TypeScript, zero Angular/DOM.
 * It first reads the situation on the map (AiThreatMap: what can hit us;
 * AiPositionBoard: what our units protect and threaten) and derives every
 * decision of the turn from it — spending, attacks, landings, movement,
 * placement and cyber actions. It never mutates state or rolls dice itself
 * (that stays in Commands, to keep GameState.randomSeed the sole source of
 * determinism); services/ai-turn.service.ts carries the plans out through the
 * stores' normal public methods. All weights live in data/ai-strategy.json.
 */
export class AiDecisionEngine {
  private odds: BattleOdds | null = null;

  /** Battle odds are cached for as long as the unit catalog stays the same. */
  oddsFor(unitCatalog: Readonly<Record<string, UnitDefinition>>): BattleOdds {
    if (!this.odds?.isFor(unitCatalog)) {
      this.odds = new BattleOdds(unitCatalog);
    }
    return this.odds;
  }

  planPurchases(context: AiContext): AiPurchasePlan {
    return new AiReinforcementPlanner(context).planPurchases();
  }

  planPlacements(context: AiContext): readonly AiPlacement[] {
    return new AiReinforcementPlanner(context).planPlacements();
  }

  /** How many attacks this doctrine makes per turn at most, given good enough targets. */
  attackLimit(context: AiContext): number {
    const { attack } = context.strategy;
    return (
      attack.attacksPerTurn +
      context.doctrine.extraAttacks +
      (context.state.aiConfig?.totalWarActive ? attack.totalWarExtraAttacks : 0)
    );
  }

  planAttack(
    context: AiContext,
    excludedTargetIds: ReadonlySet<string>,
    neutralCapturesThisTurn: number,
  ): AiAttackPlan | null {
    return new AiAttackPlanner(context, neutralCapturesThisTurn).bestAttack(excludedTargetIds);
  }

  /** The next missile strike worth launching without a ground attack, or null to keep the missiles. */
  planStrike(context: AiContext): AiStrikePlan | null {
    return bestStrike(context);
  }

  pickMissile(context: AiContext): string | null {
    return pickMissile(context);
  }

  planCyberAction(context: AiContext): AiCyberPlan | null {
    return planCyberAction(context);
  }

  pickHackTarget(context: AiContext): string | null {
    return pickHackTarget(context);
  }

  pickMissileTarget(context: AiContext): string | null {
    return pickMissileTarget(context);
  }

  /** Moves for every land and air unit that would be more useful elsewhere, each taking the earlier ones into account. */
  planTacticalMoves(context: AiContext): readonly AiTacticalMove[] {
    const { state, playerId, rules, unitCatalog, factions, strategy } = context;
    const board = new AiPositionBoard(context);
    const moves: AiTacticalMove[] = [];
    for (const unit of state.units) {
      if (
        unit.ownerId !== playerId ||
        unit.transportedBy !== null ||
        unit.hasFoughtThisTurn ||
        unit.movesRemaining <= 0 ||
        unitCatalog[unit.unitId]?.category === 'naval'
      ) {
        continue;
      }
      board.remove(unit, unit.regionId);
      let regionId = unit.regionId;
      let bestGain = board.gainOf(unit, regionId) + strategy.positioning.minimumMoveGain;
      for (const candidateId of rules.getTacticalMoveDestinations(state, unit, unitCatalog, factions)) {
        const gain = board.gainOf(unit, candidateId);
        if (gain > bestGain) {
          regionId = candidateId;
          bestGain = gain;
        }
      }
      board.add(unit, regionId);
      if (regionId !== unit.regionId) {
        moves.push({ unitId: unit.id, regionId });
      }
    }
    return moves;
  }

  planTransportOrder(context: AiContext, ship: UnitInstance): AiTransportOrder | null {
    return planTransportOrder(context, ship, new AiPositionBoard(context));
  }

  /** Where a warship should sail during Tactical Moves, or null to stay. */
  planEscort(context: AiContext, ship: UnitInstance): string | null {
    return isTransport(context, ship) ? null : planEscort(context, ship);
  }

  pickCasualtyUnit(
    candidates: readonly UnitInstance[],
    unitCatalog: Readonly<Record<string, UnitDefinition>>,
    protectCapturer: boolean,
  ): string {
    return chooseCasualtyUnit(candidates, unitCatalog, protectCapturer);
  }
}
