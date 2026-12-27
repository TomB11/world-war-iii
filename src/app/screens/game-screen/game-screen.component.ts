import { ChangeDetectionStrategy, Component, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
import { WorldMapComponent } from '../../ui/map/world-map/world-map.component';
import { RegionInfoPanelComponent } from '../../ui/panels/region-info-panel/region-info-panel.component';
import { EconomyPanelComponent } from '../../ui/panels/economy-panel/economy-panel.component';
import { VictoryProgressComponent } from '../../ui/panels/victory-progress/victory-progress.component';
import { TurnPanelComponent } from '../../ui/panels/turn-panel/turn-panel.component';
import { MovementPanelComponent } from '../../ui/panels/movement-panel/movement-panel.component';
import { AdvancePhaseBarComponent } from '../../ui/panels/advance-phase-bar/advance-phase-bar.component';
import { CitizenSatisfactionTrackComponent } from '../../ui/panels/citizen-satisfaction-track/citizen-satisfaction-track.component';
import { ThreatTrackComponent } from '../../ui/panels/threat-track/threat-track.component';
import { HackLevelIndicatorComponent } from '../../ui/panels/hack-level-indicator/hack-level-indicator.component';
import { CyberAttackPanelComponent } from '../../ui/panels/cyber-attack-panel/cyber-attack-panel.component';
import { PhaseStepperComponent } from '../../ui/panels/phase-stepper/phase-stepper.component';
import { PhaseGuideComponent } from '../../ui/overlays/phase-guide/phase-guide.component';
import { PhaseGuideStore } from '../../state/phase-guide/phase-guide.store';
import { VictoryTourComponent } from '../../ui/overlays/victory-tour/victory-tour.component';
import { VictoryStore } from '../../state/victory/victory.store';
import { VictoryBannerComponent } from '../../ui/overlays/victory-banner/victory-banner.component';
import { CombatBoardComponent } from '../../ui/overlays/combat-board/combat-board.component';
import { ToastHostComponent } from '../../ui/overlays/toast-host/toast-host.component';
import { AiTurnSummaryComponent } from '../../ui/overlays/ai-turn-summary/ai-turn-summary.component';
import { RebelCapitalAlertComponent } from '../../ui/overlays/rebel-capital-alert/rebel-capital-alert.component';
import { SubmarineEncounterComponent } from '../../ui/overlays/submarine-encounter/submarine-encounter.component';
import { MapLoadingComponent } from '../../ui/overlays/map-loading/map-loading.component';
import { UnitQuantityPickerComponent } from '../../ui/overlays/unit-quantity-picker/unit-quantity-picker.component';
import { TreasuryOverviewComponent } from '../../ui/panels/treasury-overview/treasury-overview.component';
import { SaveLoadPanelComponent } from '../../ui/panels/save-load-panel/save-load-panel.component';
import { SoundToggleComponent } from '../../ui/shared/sound-toggle/sound-toggle.component';
import { GameCoreStore } from '../../state/core/game-core.store';
import { AiPlaybackStore } from '../../state/ai-playback/ai-playback.store';
import { AiPlaybackComponent } from '../../ui/overlays/ai-playback/ai-playback.component';
import { AiStore } from '../../state/ai/ai.store';
import { CombatStore } from '../../state/combat/combat.store';
import { EconomyStore } from '../../state/economy/economy.store';
import { MapUiStore } from '../../state/map/map-ui.store';
import { AiTurnService } from '../../services/ai-turn.service';
import { MapPicturesService } from '../../services/map-pictures.service';
import { SaveGameService } from '../../services/save-game.service';
import { RulesEngine } from '../../engine/rules-engine';
import { FACTION_ACCENTS } from './faction-accents.constants';

@Component({
  selector: 'wwiii-game-screen',
  standalone: true,
  imports: [
    WorldMapComponent,
    RegionInfoPanelComponent,
    EconomyPanelComponent,
    TurnPanelComponent,
    VictoryProgressComponent,
    MovementPanelComponent,
    AdvancePhaseBarComponent,
    CitizenSatisfactionTrackComponent,
    ThreatTrackComponent,
    HackLevelIndicatorComponent,
    CyberAttackPanelComponent,
    PhaseStepperComponent,
    PhaseGuideComponent,
    VictoryTourComponent,
    VictoryBannerComponent,
    CombatBoardComponent,
    ToastHostComponent,
    AiPlaybackComponent,
    AiTurnSummaryComponent,
    RebelCapitalAlertComponent,
    SubmarineEncounterComponent,
    UnitQuantityPickerComponent,
    MapLoadingComponent,
    SaveLoadPanelComponent,
    TreasuryOverviewComponent,
    SoundToggleComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './game-screen.component.html',
  styleUrl: './game-screen.component.scss',
})
export class GameScreenComponent implements OnInit, OnDestroy {
  protected readonly gameCoreStore = inject(GameCoreStore);
  protected readonly phaseGuideStore = inject(PhaseGuideStore);
  protected readonly aiStore = inject(AiStore);
  protected readonly aiPlayback = inject(AiPlaybackStore);
  protected readonly victoryStore = inject(VictoryStore);
  private readonly combatStore = inject(CombatStore);
  private readonly economyStore = inject(EconomyStore);
  protected readonly mapUiStore = inject(MapUiStore);
  private readonly saveGameService = inject(SaveGameService);
  /** Injecting also forces AiTurnService's constructor (and its state-watching effect) to run for the lifetime of a game, exactly like GameCoreStore itself is force-instantiated here. */
  private readonly aiTurnService = inject(AiTurnService);

  protected readonly mapPictures = inject(MapPicturesService);

  /** False until this screen's own game is in the store, which may still hold the previous one. */
  protected readonly isGameStarted = signal(false);
  protected readonly isMapPrepared = signal(false);
  private isDestroyed = false;

  /** The map fills the screen and its panels are away while the camera shows something. */
  protected readonly isCinematic = computed(() => this.victoryStore.isTouring() || this.aiPlayback.isPlaying());

  private readonly rules = new RulesEngine();

  /** The interface wears the color of the human who is playing; during AI turns it keeps the human's. */
  protected readonly accent = computed(() => {
    const state = this.gameCoreStore.state();
    const active = this.gameCoreStore.activePlayer();
    if (!state || !active) {
      return null;
    }
    const factions = this.gameCoreStore.factions();
    const isHuman = (playerId: string): boolean => !this.rules.isAiControlled(state, playerId, factions);
    const wearer = isHuman(active.id) ? active : (state.players.find((player) => isHuman(player.id)) ?? active);
    return FACTION_ACCENTS[wearer.factionId] ?? null;
  });

  /** A save handed off from the main menu (Continue / Import) takes priority over building a fresh GameState. */
  async ngOnInit(): Promise<void> {
    // The feature stores are root-scoped, so UI state from a previous game (an open combat board, a selection, an armed deploy) would otherwise leak into this one.
    this.combatStore.closeCombat();
    this.victoryStore.reset();
    this.aiStore.beginAiTurnLog();
    this.aiStore.dismissAiTurnSummary();
    this.economyStore.setWindowOpen(true);
    this.mapUiStore.setSelected(null);
    this.mapUiStore.setVictoryStarsShown(false);
    this.mapUiStore.clearPendingAction();
    this.mapUiStore.endExternalDrag();
    // The game starts only once its map can be shown, so nothing happens behind the loading screen.
    await this.mapPictures.load();
    if (this.isDestroyed) {
      return;
    }
    const pendingLoad = this.saveGameService.consumePendingLoad();
    const data = pendingLoad ? await this.gameCoreStore.loadGame(pendingLoad) : await this.gameCoreStore.initialize();
    if (data) {
      this.aiStore.setStaticAiData(data);
    }
    this.mapUiStore.focusActiveCapital();
    this.isGameStarted.set(true);
  }

  protected onMapPrepared(): void {
    this.isMapPrepared.set(true);
    this.aiPlayback.setMapReady(true);
  }

  ngOnDestroy(): void {
    this.isDestroyed = true;
    this.aiPlayback.setMapReady(false);
    this.aiTurnService.stop();
  }
}
