import {
  filterPackGaps,
  makePacks,
  packSize,
  packState,
  pending,
} from '../features/app/services/packs';
import { TestBed } from '@angular/core/testing';
import { TermRow, SentenceRow } from './contract/contract';
import { exportExtras } from '../features/editor/services/course-export';
import { buildCourse, label } from './course';
import { editableSentence } from './helpers/sentence-markup';
import { grade, planRound, readProfile } from '../features/app/services/learning';
import { EditorStore } from '../features/editor/services/editor-store.service';
import { TermLabel } from './term-label';
import { illustrationUrl } from './card-illustration';
import { GapCard, letters } from './gap-card';
import { sentenceRecording, termRecording, Voice } from './voice';
import { vocabularyFor } from '../features/app/services/trainer';

const terms: TermRow[] = [
  { id: 20, lang: 'fr', term_text: 'légume', category: 'noun', genus: 'm', has_audio: false },
  { id: 17, lang: 'de', term_text: 'Gemüse', category: 'noun', genus: 'n', has_audio: false },
];
const example: SentenceRow = { id: 4, unitId: 1, fr: 'Des {légumes|#20}.', de: '{Gemüse|#17}.' };
function course(rows = [example], disabled: string[] = []) {
  return buildCourse(terms, [{ fr_id: 20, de_id: 17 }], rows, { relations: [], disabled });
}

describe('Anzeige der Vokabeln', () => {
  it('setzt Artikel und Zusätze ab und erhält Apostrophe und Abstände', () => {
    const fixture = TestBed.createComponent(TermLabel);
    const render = (term: TermRow, hints: string[]) => {
      fixture.componentRef.setInput('term', term);
      fixture.detectChanges();
      const host: HTMLElement = fixture.nativeElement;
      expect(host.textContent).toBe(label(term));
      expect(Array.from(host.querySelectorAll('span'), (span) => span.textContent)).toEqual(hints);
    };
    render(terms[1], ['das ']);
    render({ ...terms[0], term_text: 'ami', needsVowelArticle: true }, ["l'"]);
    render({ ...terms[0], category: 'verb', term_text: "{s'}inscrire {à qc.}" }, ["s'", 'à qc.']);
  });

  it('lädt nur einzelne SVG- und PNG-Dateien aus dem Zeichnungsordner', () => {
    expect(illustrationUrl('Été #2.PNG')).toBe('illustrations/%C3%89t%C3%A9%20%232.PNG');
    expect(illustrationUrl('chat.svg')).toBe('illustrations/chat.svg');
    for (const file of [
      undefined,
      '../chat.svg',
      'https://test.de/a.png',
      'a.jpg',
      '/chat.svg',
      'a.svg?x',
    ]) {
      expect(illustrationUrl(file)).toBeUndefined();
    }
  });
});

describe('Wortschatz im Kontext', () => {
  it('findet Artikel, Formen und Gegenrichtung unabhängig von Akzenten', () => {
    const index = course();
    expect(index.search('LES LEGUMES')[0].id).toBe(20);
    expect(index.search('das Gemuse')).toEqual([terms[1], terms[0]]);
    expect(label(terms[0])).toBe('le légume');
    expect(index.examples.get(20)?.[0].row.id).toBe(4);
  });
  it('verwendet exakt die Satzform und die richtige Position in beiden Richtungen', () => {
    const [fr, de] = course().gaps;
    expect([fr.before, fr.answer, fr.after]).toEqual(['Des ', 'légumes', '.']);
    expect(de.answer).toBe('Gemüse');
    expect(fr.cue.id).toBe(de.term.id);
  });
  it('lässt mehrteilige, wiederholte oder alternative Ziele als Verweise stehen', () => {
    for (const fr of [
      '{des légumes|#20}',
      '{légume|#20} et {légume|#20}',
      '[{légume|#20}|autre]',
    ]) {
      const index = course([{ ...example, fr }]);
      expect(index.gaps.some((g) => g.term.lang === 'fr')).toBeFalse();
      expect(index.examples.get(20)?.length).toBe(1);
    }
    expect(course([{ ...example, fr: '{mot|#88}' }]).invalid.has(4)).toBeTrue();
  });
  it('sperrt nur die ausgewählte Satz- und Wortkombination', () => {
    const gaps = course([example], ['4/20']).gaps;
    expect(planRound(gaps, {}, 0).map((g) => g.term.id)).toEqual([17]);
    expect(exportExtras({ relations: [], disabled: ['4/20'] })['exercise_overrides.csv']).toContain(
      '4;20',
    );
  });
  it('erhält Links bei Klartextänderungen und trifft das zweite gleiche Wort', () => {
    const plain = editableSentence('{ici|#1} et ici');
    expect(plain.replace(7, 10, '{ici|#2}')).toBe('{ici|#1} et {ici|#2}');
    expect(plain.edit('ici et là')).toBe('{ici|#1} et là');
    expect(plain.edit('là et ici')).toBe('là et ici');
  });
  it('mischt Buchstaben einschließlich Akzenten und Duplikaten ohne Satzzeichen', () => {
    expect(letters("l'été-là").sort()).toEqual([...'létélà'].sort());
  });
  it('wechselt das Beispiel, bevorzugt Fälliges und behält die Formen getrennt', () => {
    const gaps = course([example, { ...example, id: 5, fr: 'Un {légume|#20}.' }]).gaps;
    const first = grade(undefined, gaps[0], false, 0);
    expect(first.due).toBe(600000);
    const round = planRound(gaps, { 20: first }, 600001);
    expect(round.length).toBe(2);
    expect(round[0].key).toBe('5/20');
    const next = grade(first, round[0], true, 0);
    expect(next.attempts).toBe(2);
    expect(next.correct).toBe(1);
    expect(next.correctByCue).toEqual({ 17: 1 });
    expect(grade(next, round[0], false, 1).correctByCue).toEqual({ 17: 1 });
    expect(next.forms.length).toBe(2);
    expect(next.due).toBe(86400000);
  });
  it('wertet Fehler mit späterer Korrektur nur einmal und setzt die Folgeaufgabe zurück', () => {
    const play = jasmine.createSpy('play');
    TestBed.configureTestingModule({
      providers: [{ provide: Voice, useValue: { play, available: () => false } }],
    });
    const fixture = TestBed.createComponent(GapCard);
    const card = fixture.componentInstance;
    const [fr, de] = course().gaps;
    fixture.componentRef.setInput('gap', fr);
    fixture.detectChanges();
    const results: boolean[] = [];
    card.graded.subscribe((ok) => results.push(ok));
    card.tiles().forEach((_, i) => card.pick(i));
    expect(results).toEqual([false]);
    expect(play).not.toHaveBeenCalled();
    card.tiles().forEach(() => card.undo(0));
    for (const c of fr.answer)
      card.pick(card.tiles().findIndex((l, i) => l === c && !card.selected().includes(i)));
    expect(card.done()).toBeTrue();
    expect(play).not.toHaveBeenCalled();
    expect(results).toEqual([false]);
    fixture.componentRef.setInput('gap', de);
    fixture.detectChanges();
    expect(card.done()).toBeFalse();
    expect(card.selected()).toEqual([]);
    fixture.componentRef.setInput('preview', true);
    card.reveal();
    expect(results).toEqual([false]);
  });
});

describe('Vokabelverwaltung', () => {
  it('übernimmt Verknüpfungen und Ausnahmen in den CSV-Export', () => {
    const store = new EditorStore();
    store.terms.set([...terms, { ...terms[0], id: 99, term_text: 'marché' }]);
    store.relate(20, 99, 'Thema');
    store.relate(99, 20, 'Thema');
    expect(store.course().related.get(99)?.[0].term.id).toBe(20);
    store.toggleGap('4/20');
    const files = store.exportCSVs();
    expect(files['term_relations.csv']).toBe('source;target;kind\n20;99;Thema\n');
    expect(files['exercise_overrides.csv']).toContain('4;20');
    store.toggleGap('4/20');
    expect(store.extras().disabled).toEqual([]);
  });

  it('behält beim Verknüpfen die Aufnahme und markiert geänderten Text zur Neuaufnahme', () => {
    const store = new EditorStore();
    store.sentences.set([{ ...example, has_audio_fr: true, has_audio_de: true }]);
    store.updateSentenceText(4, 'fr', 'Des légumes.');
    expect(store.hasSentenceAudio('fr', 4)).toBeTrue();
    store.updateSentenceText(4, 'fr', 'Un légume.');
    expect(store.hasSentenceAudio('fr', 4)).toBeFalse();
    expect(store.hasSentenceAudio('de', 4)).toBeTrue();
    store.createSentence(terms[0]);
    expect(store.sentences()[1].fr).toBe('{légume|#20}');
  });
});

describe('Lernpacks', () => {
  const [fr, de] = course().gaps;
  const words = Array.from({ length: packSize + 2 }, (_, i) => ({
    ...fr,
    term: { ...fr.term, id: i + 100 },
    example: {
      ...fr.example,
      row: { ...fr.example.row, id: i + 1 },
      fr: { ...fr.example.fr, text: `Exemple ${i + 1}.` },
      de: { ...fr.example.de, text: `Beispiel ${i + 1}.` },
    },
  }));

  it('verwendet für Grundverben in beiden Richtungen genau die französische Vokabel', () => {
    const verb: TermRow = { ...fr.term, category: 'verb', tags: ['Grundverben'] };
    const forward = { ...fr, term: verb };
    const backward = { ...de, cue: verb };
    const noun = { ...fr, term: { ...fr.term, tags: ['Grundverben'] } };
    const pool = [fr, de, forward, backward, noun];
    expect(filterPackGaps(pool, 'verbs')).toEqual([forward, backward]);
    expect(filterPackGaps(pool)).toBe(pool);
    expect(readProfile(JSON.stringify({ history: {}, level: 'verbs' })).level).toBe('verbs');
  });

  it('mischt Packinhalte pro Profil und behält die Einteilung beim Neuladen', () => {
    const first = makePacks(words, 'fr', 12345);
    const other = makePacks(words, 'fr', 67890);
    expect(new Set(first[0].ids)).not.toEqual(new Set(other[0].ids));
    const profile = readProfile(
      JSON.stringify({
        packSeed: 12345,
        level: 'B',
        seen: [first[0].ids[0]],
        history: {},
      }),
    );
    expect(profile.level).toBe('B');
    const restored = makePacks([...words].reverse(), 'fr', profile.packSeed);
    expect(restored[0].ids).toEqual(first[0].ids);
    expect(pending(restored[0], new Set(profile.seen)).length).toBe(packSize - 1);
  });

  it('gruppiert verschiedene Formen derselben Vokabel und trennt die Richtungen', () => {
    const packs = makePacks(
      [de, ...words.slice().reverse(), words[0], { ...fr, disabled: true }],
      'fr',
    );
    expect(packs.map((p) => p.ids.length)).toEqual([packSize, 2]);
    expect(packs[0].gaps.length).toBe(packSize + 1);
    expect(packs[0].ids[0]).toBe(100);
    expect(makePacks([de, ...words], 'de')[0].ids).toEqual([17]);
  });

  it('gibt erst nach dem letzten Wort das nächste Pack frei und setzt am offenen Wort fort', () => {
    const packs = makePacks(words, 'fr');
    const seen = new Set(packs[0].ids.slice(1));
    expect(packState(packs, seen).current).toBe(0);
    expect(packState(packs, seen).unlocked.has(packs[1].ids[0])).toBeFalse();
    expect(pending(packs[0], seen).map((g) => g.term.id)).toEqual([100]);
    seen.add(100);
    const state = packState(packs, seen);
    expect(state.current).toBe(1);
    expect(state.finished).toBeFalse();
    expect(state.unlocked.size).toBe(words.length);
    expect(pending(packs[0], seen).length).toBe(packSize);
    packs[1].ids.forEach((id) => seen.add(id));
    expect(packState(packs, seen).finished).toBeTrue();
  });

  it('verschiebt Wörter mit demselben Satz und füllt freie Plätze mit anderen Wörtern', () => {
    const shared = { ...words[1], example: words[0].example };
    const pool = [words[0], shared, ...words.slice(2)];
    const packs = makePacks(pool, 'fr');
    expect(packs.map((p) => p.ids)).toEqual([
      [100, 102, 103, 104, 105, 106, 107, 108],
      [101, 109],
    ]);
    expect(makePacks([...pool].reverse(), 'fr').map((p) => p.ids)).toEqual(packs.map((p) => p.ids));
    const seen = new Set(packs[0].ids);
    expect(packState(packs, seen).current).toBe(1);
    expect(pending(packs[1], seen).map((g) => g.term.id)).toContain(101);
  });

  it('reserviert auch alternative Beispielsätze beim Fortsetzen und Wiederholen', () => {
    const alternative = { ...words[0], example: words[1].example };
    const packs = makePacks([words[0], alternative, words[1], words[2]], 'fr');
    expect(packs[0].ids).toEqual([100, 102]);
    expect(packs[1].ids).toEqual([101]);
    expect(pending(packs[0], new Set([100]))).toEqual([words[2]]);
    const history = { 100: grade(undefined, words[0], true, 0) };
    const replay = planRound(pending(packs[0], new Set([100, 102])), history, 10);
    expect(replay).toContain(alternative);
    expect(new Set(replay.map((g) => g.example.row.id)).size).toBe(2);
  });

  it('erkennt gleiche Satzpaare auch mit anderen IDs und abweichenden Leerzeichen', () => {
    const copy = {
      ...words[1],
      example: {
        ...words[0].example,
        row: words[1].example.row,
        fr: { ...words[0].example.fr, text: ' EXEMPLE   1. ' },
      },
    };
    expect(makePacks([words[0], copy], 'fr').length).toBe(2);
    expect(planRound([words[0], copy], {}, 0).length).toBe(1);
  });

  it('weicht in gemischten Runden auf einen freien Satz aus und behält fällige Wörter', () => {
    const shared = { ...words[1], example: words[0].example };
    const alternative = { ...words[0], example: words[2].example };
    const history = { 100: grade(undefined, alternative, false, 0) };
    expect(planRound([words[0], shared], history, 600001)).toEqual([words[0]]);
    expect(planRound([words[0], shared, alternative], history, 600001)).toEqual([
      alternative,
      shared,
    ]);
    expect(planRound([fr, de], {}, 0).length).toBe(1);
  });

  it('zeigt Themen auch an der Übersetzung und lässt leere Kurse zu', () => {
    const index = buildCourse(
      [{ ...terms[0], tags: ['Küche'] }, terms[1]],
      [{ fr_id: 20, de_id: 17 }],
      [example],
      { relations: [], disabled: [] },
    );
    expect(index.topics.get(17)).toEqual(['Küche']);
    expect(index.topicNames).toEqual(['Küche']);
    expect(packState([], new Set()).unlocked.size).toBe(0);
  });
});

describe('Suche und eigene Vokabeln', () => {
  it('findet nur passende Wörter und Formen, keine Themen oder Gegenübersetzungen', () => {
    const index = buildCourse(
      [{ ...terms[0], tags: ['Kochen'] }, terms[1]],
      [{ fr_id: 20, de_id: 17 }],
      [example],
      { relations: [], disabled: [] },
    );
    expect(index.dictionary('  ')).toEqual([]);
    expect(index.dictionary('Kochen')).toEqual([]);
    expect(index.dictionary('les legumes').map((t) => t.id)).toEqual([20]);
    expect(index.dictionary('Gemüse')).toEqual([terms[1]]);
    expect(index.dictionary('das gemuse')).toEqual([terms[1]]);
  });

  it('findet konjugierte Grundverben auch ohne ein passendes Beispiel', () => {
    const verb: TermRow = { ...terms[0], term_text: 'voir {qc.}', category: 'verb' };
    const noun: TermRow = { ...terms[0], id: 99, term_text: 'voir' };
    const index = buildCourse([verb, noun], [], [], { relations: [], disabled: [] });
    expect(index.dictionary('voyez')).toEqual([verb]);
    expect(index.search('voyez')).toEqual([verb]);
    expect(index.dictionary('voyiez')).toEqual([verb]);
    expect(index.gaps).toEqual([]);
  });

  it('zeigt gleich geschriebene Übersetzungspaare nur einmal', () => {
    const index = buildCourse(
      terms.map((t) => ({ ...t, term_text: 'Taxi' })),
      [{ fr_id: 20, de_id: 17 }],
      [],
      { relations: [], disabled: [] },
    );
    expect(index.dictionary('taxi').length).toBe(1);
  });

  it('übernimmt alte Sterne und getrennt davon den Packfortschritt', () => {
    const profile = readProfile(JSON.stringify({ history: {}, favorites: [17], seen: [20] }));
    expect(profile.vocabulary).toEqual([17]);
    expect(profile.seen).toEqual([20]);
    expect(readProfile(JSON.stringify(profile))).toEqual(profile);
    const saved = vocabularyFor(course(), new Set([...profile.vocabulary, ...profile.seen]));
    expect(saved.words.length).toBe(1);
    expect(saved.included).toEqual(new Set([17, 20]));
  });

  it('übt ein ausgewähltes Wort in beiden Richtungen unabhängig vom Pack', () => {
    const saved = vocabularyFor(course(), new Set([17]));
    expect(saved.gaps.map((g) => g.term.id)).toEqual([20, 17]);
    expect(
      vocabularyFor(course([example], ['4/20']), new Set([17])).gaps.map((g) => g.term.id),
    ).toEqual([17]);
    expect(vocabularyFor(course(), new Set()).gaps).toEqual([]);
  });
});

describe('Tastatur und Aufnahmen', () => {
  it('nutzt die vorhandenen Buchstaben, korrigiert und löst nur einmal aus', () => {
    const play = jasmine.createSpy('play');
    TestBed.configureTestingModule({
      providers: [{ provide: Voice, useValue: { play, available: () => false } }],
    });
    const fixture = TestBed.createComponent(GapCard);
    const card = fixture.componentInstance;
    const gap = course([{ ...example, has_audio_fr: true }]).gaps[0];
    fixture.componentRef.setInput('gap', gap);
    fixture.detectChanges();
    const press = (key: string, options: KeyboardEventInit = {}) =>
      document.dispatchEvent(new KeyboardEvent('keydown', { key, ...options }));
    press('l');
    expect(card.selected()).toEqual([]);
    fixture.componentRef.setInput('keyboard', true);
    fixture.detectChanges();
    press('x');
    press('l', { ctrlKey: true });
    const input = document.createElement('input');
    document.body.append(input);
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'l', bubbles: true }));
    input.remove();
    expect(card.selected()).toEqual([]);
    press('L');
    press('l');
    expect(card.selected().length).toBe(1);
    press('Backspace');
    expect(card.selected()).toEqual([]);
    for (const key of 'legumes') press(key);
    expect(card.done()).toBeTrue();
    expect(play).toHaveBeenCalledOnceWith('sounds/fr4.mp3');
    const next = jasmine.createSpy();
    card.advance.subscribe(next);
    press('Enter');
    expect(next).toHaveBeenCalledTimes(1);
  });

  it('stellt ausschließlich vorhandene Aufnahmen je Sprache bereit', () => {
    expect(termRecording(terms[0])).toBeUndefined();
    expect(termRecording({ ...terms[0], has_audio: true })).toBe('sounds/term_fr20.mp3');
    expect(sentenceRecording({ ...example, has_audio_de: true }, 'fr')).toBeUndefined();
    expect(sentenceRecording({ ...example, has_audio_de: true }, 'de')).toBe('sounds/de4.mp3');
    const voice = new Voice();
    expect(voice.available(undefined)).toBeFalse();
    expect(voice.available('sounds/fr4.mp3')).toBeTrue();
  });
});
