import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { AiDifficulty, AiDoctrine } from '../../models/ai-config.model';
import { SoloSetupStore } from '../../state/solo-setup/solo-setup.store';

interface DoctrineOption {
  readonly id: AiDoctrine;
  readonly name: string;
  readonly description: string;
}

interface DifficultyOption {
  readonly id: AiDifficulty;
  readonly name: string;
  readonly description: string;
}

const DOCTRINE_OPTIONS: readonly DoctrineOption[] = [
  {
    id: 'aggressor',
    name: 'Aggressor',
    description: 'Slightly favors additional, favorable attacks without committing to losing battles.',
  },
  {
    id: 'fortress',
    name: 'Fortress',
    description: 'Slightly favors reinforcing exposed borders while still taking viable attacks.',
  },
  {
    id: 'cyberState',
    name: 'Cyber State',
    description: 'Slightly favors cyber operations and neutral influence without neglecting the front.',
  },
];

const DIFFICULTY_OPTIONS: readonly DifficultyOption[] = [
  { id: 'easy', name: 'Easy', description: 'AI starts with -5 money.' },
  { id: 'normal', name: 'Normal', description: 'Standard rules.' },
  { id: 'hard', name: 'Hard', description: 'AI gains +3 money each turn.' },
  { id: 'nightmare', name: 'Nightmare', description: 'AI gains +5 money each turn and a free cyber attack every second turn.' },
];

/**
 * Second half of Solo Command Mode's pre-game setup (app.routes.ts path
 * 'solo-setup', reached from ChooseSideComponent): pick an AI Doctrine and
 * Difficulty for every faction the player did not select for human control
 * (including the whole opposing alliance). "Skip" bypasses AI setup entirely
 * and preserves full hotseat play (every faction human-controlled).
 */
@Component({
  selector: 'wwiii-solo-setup',
  standalone: true,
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

  protected selectDoctrine(id: AiDoctrine): void {
    this.selectedDoctrine.set(id);
  }

  protected selectDifficulty(id: AiDifficulty): void {
    this.selectedDifficulty.set(id);
  }

  protected canContinue(): boolean {
    return this.selectedDoctrine() !== null && this.selectedDifficulty() !== null;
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

  protected skip(): void {
    this.soloSetup.setSelection(null);
    void this.router.navigateByUrl('/game');
  }
}
