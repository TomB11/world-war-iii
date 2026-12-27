import { TestBed } from '@angular/core/testing';
import { mapPicturePaths } from '../ui/map/rendering/map-pictures';
import { MapPicturesService } from './map-pictures.service';

describe('MapPicturesService', () => {
  it('finishes at full progress even when pictures fail to load', async () => {
    const service = TestBed.inject(MapPicturesService);
    spyOn(HTMLImageElement.prototype, 'decode').and.rejectWith(new Error('missing'));

    expect(service.progress()).toBe(0);
    await service.load();

    expect(service.progress()).toBe(1);
  });

  it('lists every picture once, the map picture first', () => {
    const paths = mapPicturePaths(['usa']);

    expect(paths[0]).toBe('assets/maps/world-map.png');
    expect(paths).toContain('assets/flags/usa.png');
    expect(new Set(paths).size).toBe(paths.length);
  });
});
