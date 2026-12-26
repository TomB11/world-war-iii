import { Injectable, signal } from '@angular/core';
import { UNIT_SOUNDS_MUTED_LOCAL_STORAGE_KEY, UNIT_SOUND_VOLUME, unitSoundPath } from './audio.constants';
import { readStoredFlag, storeFlag } from '../core/utils/stored-flag.util';

/** The short sound of a unit type, played when the player clicks on it; independent of the music (AudioService). */
@Injectable({ providedIn: 'root' })
export class UnitSoundService {
  private readonly mutedSignal = signal(readStoredFlag(UNIT_SOUNDS_MUTED_LOCAL_STORAGE_KEY));
  readonly muted = this.mutedSignal.asReadonly();

  private readonly players = new Map<string, HTMLAudioElement>();
  private playing: HTMLAudioElement | null = null;

  /** Starts over if the same unit is clicked again; only one unit is heard at a time. */
  play(unitId: string): void {
    this.playing?.pause();
    if (this.muted()) {
      return;
    }
    const player = this.players.get(unitId) ?? new Audio(unitSoundPath(unitId));
    this.players.set(unitId, player);
    this.playing = player;
    player.volume = UNIT_SOUND_VOLUME;
    player.currentTime = 0;
    // Rejected when the next click interrupts it or the file is missing: then there is simply no sound.
    void player.play().catch(() => undefined);
  }

  toggleMuted(): void {
    const muted = !this.muted();
    this.mutedSignal.set(muted);
    storeFlag(UNIT_SOUNDS_MUTED_LOCAL_STORAGE_KEY, muted);
    if (muted) {
      this.playing?.pause();
    }
  }
}
