import { signal } from '@angular/core';
import { gsap } from 'gsap';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { buildCourse } from '../../shared/course';
import { TermRow } from '../../shared/contract/contract';
import { AppComponent } from './app';
import { Learning } from './services/learning';
import { Trainer } from './services/trainer';

describe('Übergänge der Lern-App', () => {
  function setup(reduced: boolean, pairs = 1) {
    spyOn(window, 'matchMedia').and.returnValue({ matches: reduced } as MediaQueryList);
    spyOn(Trainer.prototype, 'load').and.resolveTo();
    const links = Array.from({ length: pairs }, (_, index) => ({
      fr_id: 2 * index + 1,
      de_id: 2 * index + 2,
    }));
    const terms = links.flatMap<TermRow>(({ fr_id, de_id }) => [
      { id: fr_id, lang: 'fr', term_text: 'chat', level: 'A', has_audio: false },
      { id: de_id, lang: 'de', term_text: 'Katze', level: 'A', has_audio: false },
    ]);
    const learning = {
      level: signal<string | undefined>(undefined),
      chooseLevel: (level?: string) => learning.level.set(level),
      addWord: jasmine.createSpy(),
      packSeed: () => 789,
      history: () => ({}),
      seen: signal(new Set<number>()),
      previewed: signal(new Set([1, 2])),
      rememberPreview: (ids: number[]) => learning.previewed.set(new Set(ids)),
      unavailable: () => false,
      vocabulary: () => new Set(),
      record: jasmine.createSpy(),
      complete: jasmine.createSpy(),
    };
    TestBed.configureTestingModule({
      providers: [provideRouter([]), { provide: Learning, useValue: learning }],
    });
    const fixture = TestBed.createComponent(AppComponent);
    const trainer = fixture.componentInstance.trainer;
    trainer.course.set(
      buildCourse(
        terms,
        links,
        links.map(({ fr_id, de_id }, index) => ({
          id: index + 1,
          fr: 'Le {chat|#' + fr_id + '} ' + index + '.',
          de: 'Die {Katze|#' + de_id + '} ' + index + '.',
        })),
        { relations: [], disabled: [] },
      ),
    );
    const root: HTMLElement = fixture.nativeElement;
    const find = (selector: string) => root.querySelector<HTMLElement>(selector)!;
    const render = () => {
      fixture.detectChanges();
      TestBed.tick();
    };
    const load = () => {
      trainer.openPack(0);
      trainer.loading.set(false);
      render();
    };
    render();
    return { find, load, render, trainer, learning };
  }

  it('behält beim schnellen Menüwechsel die angefangene Antwort und beendet die vorige Animation', () => {
    const { find, load, render } = setup(false);
    expect(find('course-loader').getAttribute('role')).toBe('status');
    load();
    const card = find('gap-card');
    find('gap-card .touch-manipulation').click();
    render();
    const answer = find('gap-card [aria-live]').textContent;
    expect(answer?.trim()).toBeTruthy();
    const animate = spyOn(find('main'), 'animate').and.callThrough();
    find('header nav button:nth-child(2)').click();
    render();
    const first = animate.calls.mostRecent().returnValue;
    const cancel = spyOn(first, 'cancel').and.callThrough();
    find('header nav button:first-child').click();
    render();
    expect(cancel).toHaveBeenCalled();
    expect(animate).toHaveBeenCalledTimes(2);
    expect(find('gap-card')).toBe(card);
    expect(find('gap-card [aria-live]').textContent).toBe(answer);
  });

  it('öffnet die Suche über der laufenden Karte und schließt sie mit Escape', () => {
    const { find, load, render, trainer } = setup(true);
    load();
    const card = find('gap-card');
    const field = find('header input[type=search]') as HTMLInputElement;
    expect(find('header [role=list]')).toBeNull();
    field.value = 'chat';
    field.dispatchEvent(new Event('input'));
    render();
    expect(find('header [role=list]')).toBeTruthy();
    expect(trainer.tab()).toBe('Üben');
    field.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    render();
    expect(field.value).toBe('');
    expect(find('header [role=list]')).toBeNull();
    expect(find('gap-card')).toBe(card);
  });

  it('begrenzt nur die Packs auf das gewählte Niveau und erlaubt den Wechsel zurück', () => {
    const { load, trainer, render, find } = setup(true);
    load();
    trainer.changeLevel('C');
    render();
    expect(trainer.packs()).toEqual([]);
    expect(find('gap-card')).toBeNull();
    expect(trainer.course().dictionary('chat').length).toBe(1);
    trainer.changeLevel('A');
    render();
    expect(trainer.current()?.term.id).toBe(1);
    trainer.changeLevel('');
    expect(trainer.learning.level()).toBeUndefined();
  });

  it('animiert die nächste Karte genau einmal und lässt sofort Tastatureingaben zu', () => {
    const { find, load, render, trainer, learning } = setup(false);
    load();
    const card = find('gap-card');
    const animate = spyOn(card, 'animate').and.callThrough();
    find('[aria-label="Übungsrichtung wechseln"]').click();
    render();
    expect(trainer.current()?.answer).toBe('Katze');
    expect(find('gap-card')).toBe(card);
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'K' }));
    render();
    expect(find('gap-card [aria-live]').textContent).toContain('K');
    expect(animate).toHaveBeenCalledTimes(1);
    expect(learning.record).not.toHaveBeenCalled();
  });

  it('zeigt ein neues Pack vor der ersten Frage und merkt sich die Vorschau getrennt vom Lernstand', () => {
    const { find, load, render, trainer, learning } = setup(false);
    learning.previewed.set(new Set());
    load();
    const frame = find('pack-preview').parentElement!;
    expect(find('pack-preview dt').textContent).toBe('chat');
    expect(find('pack-preview dd').textContent).toBe('Katze');
    expect(find('app-practice').textContent).toContain('0 / 1');
    expect(find('gap-card')).toBeNull();
    find('pack-preview button').click();
    render();
    expect(find('gap-card').parentElement).toBe(frame);
    expect(find('app-practice').textContent).toContain('1 / 1');
    expect(learning.record).not.toHaveBeenCalled();
    expect(learning.complete).not.toHaveBeenCalled();
    expect(learning.previewed().has(1)).toBeTrue();
    trainer.openPack(0);
    render();
    expect(find('pack-preview')).toBeNull();
  });

  it('lässt die Wortliste nach dem Einblenden stehen, bis die Übung gestartet wird', () => {
    const { find, load, render, trainer, learning } = setup(false, 8);
    learning.previewed.set(new Set());
    load();
    const list = find('pack-preview dl');
    const row = find('pack-preview dl > div');
    const [entrance] = gsap.getTweensOf(row);
    entrance.progress(1);
    render();
    expect(gsap.getTweensOf(list)).toEqual([]);
    expect(find('pack-preview [aria-label="Vorschau pausieren"]')).toBeNull();
    expect(find('pack-preview dl').children.length).toBe(8);
    expect(find('gap-card')).toBeNull();
    expect(learning.previewed().size).toBe(0);
    expect(trainer.preview()).toBeTrue();
    expect(learning.complete).not.toHaveBeenCalled();
  });

  it('zeigt bei reduzierter Bewegung eine ruhende Vorschau und überspringt sie bei Wiederholungen', () => {
    const { find, load, render, trainer, learning } = setup(true);
    learning.previewed.set(new Set());
    load();
    expect(find('pack-preview dt')).toBeTruthy();
    expect(find('[aria-label="Vorschau pausieren"]')).toBeNull();
    learning.seen.set(new Set([1]));
    trainer.openPack(0);
    render();
    expect(find('pack-preview')).toBeNull();
    expect(find('gap-card')).toBeTruthy();
  });

  it('öffnet den Lernweg erst auf Wunsch und behält bei gleicher Auswahl die aktuelle Karte', () => {
    const { trainer, load, render, find } = setup(true);
    load();
    const card = trainer.current();
    find('path-chooser button').click();
    render();
    const dialog = find('path-chooser dialog') as HTMLDialogElement;
    expect(dialog.open).toBeTrue();
    expect(dialog.textContent).toContain('Umgangssprache');
    dialog.querySelector<HTMLButtonElement>('button[aria-pressed=true]')!.click();
    render();
    expect(dialog.open).toBeFalse();
    expect(trainer.current()).toBe(card);
  });

  it('setzt ein bekanntes Pack direkt ohne Packmenü und PDF-Download fort', () => {
    const { find, load } = setup(false);
    load();
    expect(find('gap-card')).toBeTruthy();
    expect(find('app-practice dialog')).toBeNull();
    expect(find('app-practice').textContent).not.toMatch(/Meine Packs|Pack\s+\d/);
    expect(find('app-practice [aria-label*="PDF"]')).toBeNull();
  });

  it('behält beim Abschluss und Wiederholen den Kartenrahmen und den vollen Fortschritt', () => {
    const { find, load, render, trainer } = setup(true);
    load();
    const frame = find('gap-card').parentElement!;
    const gap = trainer.current()!;
    trainer.grade(gap, true);
    trainer.solve(gap);
    trainer.next();
    render();
    expect(frame.querySelector('h1')?.textContent).toContain('Pack geschafft!');
    expect(frame.textContent).toContain('1 von 1 direkt richtig');
    expect(find('app-practice').textContent).toContain('1 / 1');
    frame.querySelector('button')!.click();
    render();
    expect(find('gap-card').parentElement).toBe(frame);
  });

  it('öffnet mit Enter das nächste Pack und startet die Fragen erst mit einem weiteren Enter', () => {
    const { trainer, learning, load, render, find } = setup(true, 9);
    load();
    trainer.startQuestions();
    learning.seen.set(new Set(trainer.pack().ids));
    trainer.index.set(trainer.round().length);
    render();
    expect(find('[aria-keyshortcuts="Enter"]')).toBeTruthy();
    const press = (repeat = false) =>
      document.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Enter', repeat, cancelable: true }),
      );
    press(true);
    trainer.searchQuery.set('chat');
    press();
    trainer.searchQuery.set('');
    trainer.navigate('Vokabeln');
    press();
    expect(trainer.packIndex()).toBe(0);
    trainer.navigate('Üben');
    press();
    render();
    expect(trainer.packIndex()).toBe(1);
    expect(find('pack-preview')).toBeTruthy();
    press(true);
    trainer.searchQuery.set('chat');
    press();
    trainer.searchQuery.set('');
    trainer.navigate('Vokabeln');
    press();
    trainer.navigate('Üben');
    render();
    expect(trainer.preview()).toBeTrue();
    press();
    render();
    expect(find('gap-card')).toBeTruthy();
    expect(learning.record).not.toHaveBeenCalled();
  });

  it('überspringt Animationen bei reduzierter Bewegung', () => {
    const animate = spyOn(Element.prototype, 'animate').and.callThrough();
    const { find, load, render } = setup(true);
    load();
    find('[aria-label="Übungsrichtung wechseln"]').click();
    render();
    find('header nav button:nth-child(2)').click();
    render();
    expect(find('app-vocabulary input')).toBeTruthy();
    expect(animate).not.toHaveBeenCalled();
  });
});
