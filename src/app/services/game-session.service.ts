import { Injectable, inject } from '@angular/core';
import { GameState } from '../models/game-state.model';
import { AiStore } from '../state/ai/ai.store';
import { CombatStore } from '../state/combat/combat.store';
import { GameCoreStore } from '../state/core/game-core.store';
import { CyberAttackStore } from '../state/cyber/cyber-attack.store';
import { EconomyStore } from '../state/economy/economy.store';
import { MapUiStore } from '../state/map/map-ui.store';
import { MovementStore } from '../state/movement/movement.store';
import { VictoryStore } from '../state/victory/victory.store';
import { AiTurnService } from './ai-turn.service';

/** Starts a new game or a saved one, whether from the menus or in the middle of another game. */
@Injectable({ providedIn: 'root' })
export class GameSessionService {
  private readonly gameCoreStore = inject(GameCoreStore);
  private readonly aiStore = inject(AiStore);
  private readonly combatStore = inject(CombatStore);
  private readonly cyberAttackStore = inject(CyberAttackStore);
  private readonly economyStore = inject(EconomyStore);
  private readonly mapUiStore = inject(MapUiStore);
  private readonly movementStore = inject(MovementStore);
  private readonly victoryStore = inject(VictoryStore);
  private readonly aiTurnService = inject(AiTurnService);

  /**
   * The feature stores are root-scoped, so the previous game's open battle,
   * selection, half-made move or AI turn would otherwise carry over.
   */
  reset(): void {
    this.aiTurnService.stop();
    this.aiStore.beginAiTurnLog();
    this.aiStore.dismissAiTurnSummary();
    this.combatStore.reset();
    this.cyberAttackStore.reset();
    this.economyStore.reset();
    this.movementStore.reset();
    this.victoryStore.reset();
    this.mapUiStore.setSelected(null);
    this.mapUiStore.setHovered(null);
    this.mapUiStore.setVictoryStarsShown(false);
    this.mapUiStore.clearPendingAction();
    this.mapUiStore.endExternalDrag();
  }

  /** Returns false when the game data could not be loaded (GameCoreStore.loadError); the previous game is then still in place. */
  async start(saved: GameState | null): Promise<boolean> {
    const data = saved ? await this.gameCoreStore.loadGame(saved) : await this.gameCoreStore.initialize();
    if (!data) {
      return false;
    }
    // Only now, so a game that could not be replaced goes on undisturbed.
    this.reset();
    this.aiStore.setStaticAiData(data);
    this.mapUiStore.focusActiveCapital();
    return true;
  }
}
