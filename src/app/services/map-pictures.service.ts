import { Injectable, computed, signal } from '@angular/core';
import { FACTION_ACCENTS } from '../screens/game-screen/faction-accents.constants';
import { loadImage } from '../ui/map/rendering/ambience/ambience-images';
import { mapPicturePaths } from '../ui/map/rendering/map-pictures';
import { MAP_PICTURE_WEIGHT } from './map-pictures.constants';

/**
 * Fetches and decodes every picture of the map ahead of time, so that the map
 * appears complete.
 */
@Injectable({ providedIn: 'root' })
export class MapPicturesService {
  private readonly loadedWeight = signal(0);
  private readonly totalWeight = signal(1);
  private loading: Promise<void> | null = null;

  /** 0 to 1. */
  readonly progress = computed(() => this.loadedWeight() / this.totalWeight());

  /** Safe to call any number of times. A picture that fails to load is skipped: the map does without it. */
  load(): Promise<void> {
    this.loading ??= this.loadAll();
    return this.loading;
  }

  private async loadAll(): Promise<void> {
    const paths = mapPicturePaths(Object.keys(FACTION_ACCENTS));
    const weightOf = (index: number): number => (index === 0 ? MAP_PICTURE_WEIGHT : 1);
    this.totalWeight.set(paths.length - 1 + MAP_PICTURE_WEIGHT);
    await Promise.all(
      paths.map(async (path, index) => {
        await loadImage(path)
          .decode()
          .catch(() => undefined);
        this.loadedWeight.update((weight) => weight + weightOf(index));
      }),
    );
  }
}
