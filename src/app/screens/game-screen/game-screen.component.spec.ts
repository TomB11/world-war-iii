import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { testState } from '../../engine/test-fixtures';
import { MapPicturesService } from '../../services/map-pictures.service';
import { SaveGameService } from '../../services/save-game.service';
import { DataLoaderService } from '../../services/data-loader.service';
import { GameScreenComponent } from './game-screen.component';

describe('GameScreenComponent', () => {
  it('does not keep a save for the next game when it is left while the map loads', () => {
    TestBed.configureTestingModule({
      providers: [
        { provide: MapPicturesService, useValue: { progress: signal(0), load: () => new Promise<void>(() => undefined) } },
        { provide: DataLoaderService, useValue: {} },
      ],
    });
    TestBed.overrideComponent(GameScreenComponent, { set: { imports: [], template: '' } });
    const saves = TestBed.inject(SaveGameService);
    saves.setPendingLoad(testState());

    const fixture = TestBed.createComponent(GameScreenComponent);
    fixture.detectChanges();
    fixture.destroy();

    expect(saves.consumePendingLoad()).toBeNull();
  });
});
