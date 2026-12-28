import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { player, testState } from '../../engine/test-fixtures';
import { DataLoaderService } from '../../services/data-loader.service';
import { SaveGameService } from '../../services/save-game.service';
import { MainMenuComponent } from './main-menu.component';

describe('MainMenuComponent', () => {
  const menu = async (fitsCurrentGame: () => Promise<boolean>): Promise<string> => {
    const saves = {
      loadFromLocalStorage: () => testState({ players: [player({ id: 'p1' })], activePlayerId: 'p1' }),
      fitsCurrentGame,
    };
    TestBed.configureTestingModule({
      imports: [MainMenuComponent],
      providers: [
        provideRouter([]),
        { provide: SaveGameService, useValue: saves },
        // Only so that the sound button in the corner can be created; the menu itself loads nothing.
        { provide: DataLoaderService, useValue: {} },
      ],
    });
    const fixture: ComponentFixture<MainMenuComponent> = TestBed.createComponent(MainMenuComponent);
    await fixture.whenStable();
    fixture.detectChanges();
    const element: HTMLElement = fixture.nativeElement;
    return element.querySelector('.menu__actions')?.textContent ?? '';
  };

  it('offers to continue a save that fits the game', async () => {
    const text = await menu(() => Promise.resolve(true));
    expect(text).toContain('Continue');
    expect(text).not.toContain('different version');
  });

  it('explains why a save of a different version is not offered', async () => {
    const text = await menu(() => Promise.resolve(false));
    expect(text).not.toContain('Continue');
    expect(text).toContain('different version');
  });

  it('still offers the save when the game data could not be checked', async () => {
    expect(await menu(() => Promise.reject(new Error('offline')))).toContain('Continue');
  });
});
