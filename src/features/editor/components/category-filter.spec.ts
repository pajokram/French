import { TestBed } from '@angular/core/testing';
import { EditorStore } from '../services/editor-store.service';
import { EditorAutosave } from '../services/editor-autosave';
import { TTSService } from '../services/tts.service';
import { ViewEditorSentencesComponent } from './view-editor-sentences/view-editor-sentences.component';
import { ViewEditorTermsComponent } from './view-editor-terms/view-editor-terms.component';

describe('Lernweg im Editor', () => {
  function setup() {
    TestBed.configureTestingModule({ providers: [EditorAutosave, TTSService] });
    const store = TestBed.inject(EditorStore);
    store.terms.set([
      {
        id: 1,
        lang: 'fr',
        term_text: 'bosser',
        category: 'verb',
        tags: ['Umgangssprache'],
        level: 'B',
        has_audio: false,
      },
      { id: 2, lang: 'de', term_text: 'arbeiten', category: 'verb', level: 'A', has_audio: false },
      {
        id: 3,
        lang: 'fr',
        term_text: 'travailler',
        category: 'verb',
        tags: ['Beruf'],
        level: 'A',
        has_audio: false,
      },
      {
        id: 4,
        lang: 'fr',
        term_text: 'gare',
        category: 'noun',
        genus: 'f',
        tags: ['Verkehr'],
        level: 'A',
        has_audio: false,
      },
      {
        id: 5,
        lang: 'fr',
        term_text: 'pont',
        category: 'noun',
        genus: 'm',
        tags: ['Lesewortschatz'],
        level: 'C',
        has_audio: false,
      },
      {
        id: 6,
        lang: 'de',
        term_text: 'Brücke',
        category: 'noun',
        genus: 'f',
        level: 'B',
        has_audio: false,
      },
      { id: 7, lang: 'fr', term_text: 'demain', has_audio: false },
    ]);
    store.links.set([
      { fr_id: 1, de_id: 2 },
      { fr_id: 3, de_id: 2 },
      { fr_id: 5, de_id: 6 },
    ]);
    store.sentences.set([
      { id: 10, fr: 'Je {bosse|#1} à la {gare|#4}.', de: 'Ich {arbeite|#2} am Bahnhof.' },
      { id: 11, fr: 'Je {travaille|#3}.', de: 'Ich {arbeite|#2}.' },
      { id: 12, fr: '{Demain|#7}.', de: '' },
    ]);
    return store;
  }

  it('übernimmt die Auswahl beim Listenwechsel und vermeidet Treffer über fremde Synonyme', async () => {
    const store = setup();
    const request = spyOn(window, 'fetch').and.rejectWith(new Error('Kein Netz'));
    const terms = TestBed.createComponent(ViewEditorTermsComponent);
    terms.detectChanges();
    const select = terms.nativeElement.querySelector(
      'editor-category-filter select',
    ) as HTMLSelectElement;
    expect(select.querySelectorAll('optgroup').length).toBe(3);
    select.value = 'spoken';
    select.dispatchEvent(new Event('change'));
    terms.detectChanges();
    const words = terms.componentInstance;
    expect(words.filteredTerms().map((t) => t.id)).toEqual([2, 1]);
    words.languageFilter.set('de');
    expect(words.filteredTerms().map((t) => t.id)).toEqual([2]);
    terms.destroy();

    const sentences = TestBed.createComponent(ViewEditorSentencesComponent);
    sentences.detectChanges();
    await sentences.whenStable();
    const view = sentences.componentInstance;
    expect(sentences.nativeElement.querySelector('editor-category-filter select').value).toBe(
      'spoken',
    );
    expect(view.filteredSentences().map((s) => s.id)).toEqual([10]);
    view.wordClass.set('noun');
    expect(view.filteredSentences()).toEqual([]);
    await store.categories.select('travel');
    expect(view.filteredSentences().map((s) => s.id)).toEqual([10]);
    view.topic.set('Beruf');
    expect(view.filteredSentences()).toEqual([]);
    view.createSentence();
    expect(store.categories.selected()).toBe('');
    expect(view.filteredSentences().length).toBe(4);
    expect(request).not.toHaveBeenCalled();
  });

  it('lädt den Index einmal und berücksichtigt Wortkarten, Änderungen und die eigene Niveauangabe', async () => {
    const store = setup();
    const request = spyOn(window, 'fetch').and.resolveTo(new Response('fr_id;forms\n3;\n1;\n5;'));
    const filter = store.categories;
    await filter.select('start');
    expect(filter.words()).toEqual(new Set([3, 2]));
    await filter.select('everyday');
    expect(filter.words()).toEqual(new Set([4]));
    await filter.select('conversation');
    expect(filter.words()).toEqual(new Set([1, 2]));
    store.updateTerm(1, { level: 'C' });
    expect(filter.words()?.size).toBe(0);
    await filter.select('reading');
    expect(filter.words()).toEqual(new Set([5, 6]));
    store.sentences.update((rows) => [
      ...rows,
      { id: 13, fr: 'Le {pont|#5} est fermé.', de: 'Die {Brücke|#6} ist gesperrt.' },
    ]);
    expect(filter.words()).toEqual(new Set([5, 6]));
    expect(store.course().readingWords.has(5)).toBeFalse();
    expect(request).toHaveBeenCalledOnceWith('/data/reading.csv', { cache: 'no-store' });
    expect(store.exportCSVs()['reading.csv']).toBeUndefined();
    await filter.select('B');
    expect(filter.words()).toEqual(new Set([6]));
    await filter.select('unassigned');
    expect(filter.words()).toEqual(new Set([7]));
    await filter.select('');
    expect(filter.words()).toBeNull();
  });

  it('lässt andere Filter nach einem Ladefehler nutzbar und erlaubt einen neuen Versuch', async () => {
    const filter = setup().categories;
    const request = spyOn(window, 'fetch').and.resolveTo(new Response('', { status: 404 }));
    await filter.select('start');
    expect(filter.failed()).toBeTrue();
    await filter.select('work');
    expect(filter.failed()).toBeFalse();
    expect(filter.words()).toEqual(new Set([3, 2]));
    request.and.resolveTo(new Response('fr_id;forms\n3;'));
    await filter.select('start');
    expect(filter.failed()).toBeFalse();
    expect(filter.words()).toEqual(new Set([3, 2]));
  });
});
