import { TestBed } from '@angular/core/testing';
import { Trainer } from './services/trainer';
import { VocabularyComponent } from './vocabulary';
import { ProgressComponent } from './progress';
import { ExportPdfService, vocabularyRows } from './services/export-pdf.service';

describe('Meine Vokabeln', () => {
  function collection(size: number, history = {}) {
    const words = Array.from({ length: size }, (_, i) => ({
      id: i + 1,
      lang: 'fr',
      term_text: i === 6 ? 'légume' : 'mot ' + (i + 1),
    }));
    const vegetable = { id: 100, lang: 'de', term_text: 'Gemüse' };
    const shared = { id: 101, lang: 'de', term_text: 'Wort' };
    const translations = new Map([
      [7, [vegetable]],
      [vegetable.id, words.slice(6, 7)],
      [1, [shared]],
      [2, [shared]],
      [shared.id, words.slice(0, 2)],
    ]);
    const trainer = {
      learning: { history: () => history },
      vocabulary: () => ({ words, gaps: [] }),
      course: () => ({ translations }),
    };
    TestBed.configureTestingModule({ providers: [{ provide: Trainer, useValue: trainer }] });
    const fixture = TestBed.createComponent(VocabularyComponent);
    fixture.componentRef.setInput('searching', false);
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    const find = (selector: string) => root.querySelector<HTMLButtonElement>(selector)!;
    const next = () => {
      find('[aria-label="Nächste Seite"]').click();
      fixture.detectChanges();
    };
    const filter = (value: string) => {
      const field = root.querySelector('input')!;
      field.value = value;
      field.dispatchEvent(new Event('input'));
      fixture.detectChanges();
    };
    return { root, next, filter, find };
  }

  it('zählt richtige Antworten beider Richtungen auch nach einem Fehler und beim Filtern', () => {
    const { find, filter } = collection(7, {
      7: { attempts: 4, correct: 2, streak: 0 },
      100: { attempts: 1, correct: 1 },
    });
    expect(find('li').textContent).toContain('0× richtig');
    filter('Gemüse');
    expect(find('li').textContent).toContain('3× richtig');
  });

  it('ordnet eine gemeinsame Übersetzung nur dem jeweils geübten Wort zu', () => {
    const { root } = collection(2, {
      101: { correct: 5, correctByCue: { 1: 2, 2: 1 } },
    });
    const rows = root.querySelectorAll('li');
    expect(rows[0].textContent).toContain('2× richtig');
    expect(rows[1].textContent).toContain('1× richtig');
  });

  it('füllt sechs Segmente und behält den Haken und die Gesamtzahl nach dem sechsten Treffer', () => {
    const { root } = collection(4, {
      2: { correct: 5 },
      3: { correct: 6 },
      4: { correct: 8 },
    });
    const rings = Array.from(root.querySelectorAll('word-progress svg'));
    expect(rings.map((r) => r.querySelectorAll('.stroke-amber-400').length)).toEqual([0, 5, 6, 6]);
    expect(rings.map((r) => r.querySelectorAll('path').length)).toEqual([6, 6, 7, 7]);
    expect(root.querySelector('li:last-child')?.textContent).toContain('8× richtig');
  });

  it('exportiert die ganze Sammlung unabhängig von Filter und Seite', () => {
    const { filter, find } = collection(13);
    const pdf = spyOn(TestBed.inject(ExportPdfService), 'exportVocab').and.resolveTo();
    filter('Gemüse');
    find('[aria-label="Meine Vokabeln als PDF"]').click();
    const [words, translations] = pdf.calls.first().args;
    expect(words.length).toBe(13);
    expect(vocabularyRows(words, translations)).toContain(['légume', 'Gemüse']);
    expect(vocabularyRows(translations.get(7)!, translations)).toEqual([['légume', 'Gemüse']]);
  });

  it('bietet für eine leere Sammlung keinen PDF-Export an', () => {
    expect(collection(0).root.querySelector('[aria-label*="PDF"]')).toBeNull();
  });

  it('blättert in Sechsergruppen und begrenzt die Navigation an beiden Enden', () => {
    const { root, next, find } = collection(13);
    expect(root.querySelectorAll('li').length).toBe(6);
    expect(find('[aria-label="Vorherige Seite"]').disabled).toBeTrue();
    next();
    expect(find('li b').textContent).toContain('légume');
    next();
    expect(root.querySelectorAll('li').length).toBe(1);
    expect(find('[aria-label="Nächste Seite"]').disabled).toBeTrue();
  });

  it('filtert über alle Seiten auch nach Übersetzung und setzt die Seite zurück', () => {
    const { root, next, filter, find } = collection(13);
    next();
    filter('GEMUSE');
    expect(find('li b').textContent).toContain('légume');
    expect(root.querySelector('nav')).toBeNull();
    filter('legume');
    expect(find('li b').textContent).toContain('légume');
    filter('xyz');
    expect(root.textContent).toContain('Keine passenden Vokabeln');
    filter('');
    expect(find('nav').textContent).toContain('Seite 1 von 3');
  });

  it('zeigt bei einer Seite weder Filter noch Seitennavigation', () => {
    expect(collection(6).root.querySelector('input,nav')).toBeNull();
  });
});

describe('Fortschritt', () => {
  it('fasst den Lernstand zusammen und zählt fällige Wörter nur einmal', () => {
    const term = { id: 1 };
    const trainer = {
      course: () => ({
        byId: new Map([
          [1, term],
          [2, { id: 2 }],
        ]),
      }),
      now: () => Date.UTC(2026, 11, 14),
      learning: {
        history: () => ({
          1: { attempts: 3, correct: 2 },
          2: { attempts: 1, correct: 1 },
          99: { attempts: 5, correct: 0 },
        }),
        activity: () => ({}),
        hasUndated: () => false,
      },
      reviews: () => [{ term }, { term }],
      review: jasmine.createSpy('review'),
    };
    TestBed.configureTestingModule({ providers: [{ provide: Trainer, useValue: trainer }] });
    const fixture = TestBed.createComponent(ProgressComponent);
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    const totals = root.querySelectorAll('[aria-label="Gesamtstatistik"] b');
    expect(Array.from(totals, (el) => el.textContent?.trim())).toEqual(['2', '1', '75 %']);
    expect(root.querySelector('ul, [role="list"]')).toBeNull();
    root.querySelector<HTMLButtonElement>(':scope > button')!.click();
    expect(trainer.review).toHaveBeenCalledTimes(1);
  });
});
