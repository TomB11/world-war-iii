import { Injectable, effect, inject, signal } from '@angular/core';
import { NavigationEnd, Router } from '@angular/router';
import { CombatStore } from '../state/combat/combat.store';
import { MUSIC_MUTED_LOCAL_STORAGE_KEY } from './audio.constants';

type MusicTrack = 'menu' | 'tactical-map' | 'battle';

const TRACK_SOURCES: Record<MusicTrack, string> = {
  menu: 'assets/sounds/main-menu.mp3',
  'tactical-map': 'assets/sounds/tactical-map.mp3',
  battle: 'assets/sounds/battle.mp3',
};

const MUSIC_VOLUME = 0.5;

/**
 * Background music, one loop at a time: main-menu.mp3 on every pre-game
 * screen ('/', '/game-mode', '/choose-side', '/solo-setup'), tactical-map.mp3
 * once the player reaches '/game', and battle.mp3 instead of tactical-map.mp3
 * for as long as CombatStore.combatRegionId() is set (the Attack Phase
 * combat board/"battlefield" is open) — reverting to tactical-map.mp3 the
 * instant CombatStore.closeCombat() runs. One <audio> element per track,
 * paused rather than recreated, so a track resumes where it left off next
 * time it's selected. The player can switch the music off (MusicToggleComponent);
 * that choice is remembered in localStorage. Instantiated once from AppComponent so it's alive for
 * the whole app lifetime (see root AppComponent constructor).
 */
@Injectable({ providedIn: 'root' })
export class AudioService {
  private readonly router = inject(Router);
  private readonly combatStore = inject(CombatStore);

  private readonly mutedSignal = signal(this.readStoredMuted());
  /** Whether the player switched the music off. */
  readonly muted = this.mutedSignal.asReadonly();

  private readonly currentUrl = signal(this.router.url);
  private readonly players: Record<MusicTrack, HTMLAudioElement> = {
    menu: this.createPlayer(TRACK_SOURCES.menu),
    'tactical-map': this.createPlayer(TRACK_SOURCES['tactical-map']),
    battle: this.createPlayer(TRACK_SOURCES.battle),
  };

  constructor() {
    this.router.events.subscribe((event) => {
      if (event instanceof NavigationEnd) {
        this.currentUrl.set(event.urlAfterRedirects);
      }
    });

    effect(() => {
      const track = this.resolveTrack(this.currentUrl(), this.combatStore.combatRegionId() !== null);
      if (this.muted()) {
        this.pauseAll();
      } else {
        this.play(track);
      }
    });

    // Autoplay is blocked by most browsers until the user interacts with the
    // page at least once — retry whichever track should currently be playing
    // on the first click/keypress so the menu music doesn't stay silent.
    const resumeOnInteraction = (): void => {
      if (this.muted()) {
        return;
      }
      const track = this.resolveTrack(this.currentUrl(), this.combatStore.combatRegionId() !== null);
      void this.players[track].play().catch(() => undefined);
    };
    window.addEventListener('pointerdown', resumeOnInteraction, { once: true });
    window.addEventListener('keydown', resumeOnInteraction, { once: true });
  }

  toggleMuted(): void {
    const muted = !this.muted();
    this.mutedSignal.set(muted);
    try {
      localStorage.setItem(MUSIC_MUTED_LOCAL_STORAGE_KEY, String(muted));
    } catch {
      // Storage unavailable (e.g. blocked by the browser) — the choice still applies until the page is reloaded.
    }
  }

  private readStoredMuted(): boolean {
    try {
      return localStorage.getItem(MUSIC_MUTED_LOCAL_STORAGE_KEY) === 'true';
    } catch {
      return false;
    }
  }

  private pauseAll(): void {
    for (const audio of Object.values(this.players)) {
      audio.pause();
    }
  }

  private createPlayer(src: string): HTMLAudioElement {
    const audio = new Audio(src);
    audio.loop = true;
    audio.volume = MUSIC_VOLUME;
    return audio;
  }

  private resolveTrack(url: string, inCombat: boolean): MusicTrack {
    const isGameScreen = url === '/game' || url.startsWith('/game?') || url.startsWith('/game#') || url.startsWith('/game/');
    if (!isGameScreen) {
      return 'menu';
    }
    return inCombat ? 'battle' : 'tactical-map';
  }

  private play(track: MusicTrack): void {
    for (const [key, audio] of Object.entries(this.players) as [MusicTrack, HTMLAudioElement][]) {
      if (key !== track && !audio.paused) {
        audio.pause();
      }
    }
    const target = this.players[track];
    if (target.paused) {
      void target.play().catch(() => undefined);
    }
  }
}
