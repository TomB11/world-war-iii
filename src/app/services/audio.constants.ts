/** localStorage key remembering whether the player switched the music off (AudioService). */
export const MUSIC_MUTED_LOCAL_STORAGE_KEY = 'wwiii-music-muted';

export const UNIT_SOUNDS_MUTED_LOCAL_STORAGE_KEY = 'wwiii-unit-sounds-muted';
export const UNIT_SOUND_VOLUME = 0.75;

export function unitSoundPath(unitId: string): string {
  return `assets/sounds/units/${unitId}.mp3`;
}
