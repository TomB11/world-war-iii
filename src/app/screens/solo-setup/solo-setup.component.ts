import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { AiDifficulty, AiDoctrine } from '../../models/ai-config.model';
import { SoloSetupStore } from '../../state/solo-setup/solo-setup.store';
import { SetupScreenComponent } from '../../ui/shared/setup-screen/setup-screen.component';
import { DIFFICULTY_OPTIONS, DOCTRINE_OPTIONS } from './solo-setup.constants';

/**
 * Second half of Solo Command Mode's pre-game setup (app.routes.ts path
 * 'solo-setup', reached from ChooseSideComponent only for solo-ai mode):
 * pick an AI Doctrine and Difficulty for every faction the player did not
 * select for human control (including the whole opposing alliance).
 */
@Component({
  selector: 'wwiii-solo-setup',
  standalone: true,
  imports: [SetupScreenComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './solo-setup.component.html',
  styleUrl: './solo-setup.component.scss',
})
export class SoloSetupComponent {
  private readonly router = inject(Router);
  private readonly soloSetup = inject(SoloSetupStore);

  protected readonly doctrines = DOCTRINE_OPTIONS;
  protected readonly difficulties = DIFFICULTY_OPTIONS;

  protected readonly selectedDoctrine = signal<AiDoctrine | null>(null);
  protected readonly selectedDifficulty = signal<AiDifficulty | null>(null);

  protected canContinue(): boolean {
    return this.selectedDoctrine() !== null && this.selectedDifficulty() !== null;
  }

  protected back(): void {
    void this.router.navigateByUrl('/choose-side');
  }

  protected continue(): void {
    const doctrine = this.selectedDoctrine();
    const difficulty = this.selectedDifficulty();
    const humanTeamId = this.soloSetup.humanTeamId();
    const humanFactionIds = this.soloSetup.humanFactionIds();
    if (!doctrine || !difficulty || !humanTeamId || humanFactionIds.length === 0) {
      return;
    }
    this.soloSetup.setSelection({ humanTeamId, humanFactionIds, doctrine, difficulty });
    void this.router.navigateByUrl('/game');
  }
}
