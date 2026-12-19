import { buildCourse } from './course';
import { SentenceRow, TermRow } from './contract/contract';
import { vocabularyFor } from '../features/app/services/trainer';

const words: TermRow[] = [
  { id: 1, lang: 'fr', term_text: 'pain', level: 'A', has_audio: false },
  { id: 2, lang: 'de', term_text: 'Brot', level: 'A', has_audio: false },
  { id: 3, lang: 'fr', term_text: 'approvisionner', level: 'C', has_audio: false },
  { id: 4, lang: 'de', term_text: 'versorgen', level: 'C', has_audio: false },
];
const links = [
  { fr_id: 1, de_id: 2 },
  { fr_id: 3, de_id: 4 },
];
const reading = new Map([
  [1, 'pains'],
  [3, 'approvisionne approvisionnent'],
]);
const hard = {
  id: 1,
  fr: 'On {approvisionne|#3} la ville en {pain|#1}.',
  de: 'Wir {versorgen|#4} die Stadt mit {Brot|#2}.',
};
const easy = { id: 2, fr: 'Du {pain|#1} ?', de: 'Etwas {Brot|#2}?' };

describe('Satzniveau', () => {
  it('wählt in beiden Sprachen nach dem Zielwort und erhält alle Verwendungen', () => {
    const c = buildCourse(words, links, [hard, easy], { relations: [], disabled: [], reading });
    for (const word of words.slice(0, 2)) {
      expect(c.examplesFor(word).map((e) => e.row.id)).toEqual([2]);
      expect(c.examplesFor(word, true).map((e) => e.row.id)).toEqual([2, 1]);
      expect(c.examples.get(word.id)?.length).toBe(2);
      expect(vocabularyFor(c, new Set([word.id])).gaps.map((g) => g.example.row.id)).toEqual([
        2, 2,
      ]);
    }
    expect(c.examplesFor(words[2]).map((e) => e.row.id)).toEqual([1]);
    expect(
      c
        .practiceGaps()
        .filter((g) => g.example.row.id === 1)
        .map((g) => g.term.id),
    ).toEqual([3, 4]);
  });

  it('erkennt unmarkierte Flexionsformen, Nebensätze und literarische Vergangenheitsformen', () => {
    const rows = [
      { ...easy, fr: 'Ils approvisionnent la ville en {pain|#1}.' },
      { ...easy, id: 3, fr: 'Bien qu’il aime le {pain|#1}, il attend.' },
      { ...easy, id: 4, fr: 'Il mangea du {pain|#1}.', note: 'Littéraire · Passé simple' },
      { ...easy, id: 5, fr: 'Est-ce que tu as du {pain|#1} ?' },
    ];
    const c = buildCourse(words, links, rows, { relations: [], disabled: [], reading });
    expect([...c.bySentence.values()].map((e) => c.difficulty.forSentence(e))).toEqual([
      'C1',
      'B2',
      'C1',
      'A1',
    ]);
  });

  it('nutzt bei ausschließlich schweren Übungssätzen eine Wortkarte und respektiert gesperrte Übungen', () => {
    const terms = [{ ...words[0], term_text: 'pain de mie' }, ...words.slice(1)];
    const c = buildCourse(terms, links, [hard], { relations: [], disabled: ['1/2'], reading });
    expect(c.examplesFor(terms[0])).toEqual([]);
    const card = c.practiceGaps().find((g) => g.term.id === 1)!;
    expect(card.wordOnly).toBeTrue();
    expect(card.answer).toBe('pain');
    expect(card.after).toBe(' de mie');
    expect(c.practiceGaps().some((g) => g.term.id === 2)).toBeFalse();
    expect(c.gapsBySentence.get(1)?.length).toBe(4);
  });

  it('berechnet das Niveau bei geänderten Wortdaten auch für bereits geparste Sätze neu', () => {
    const cache = new WeakMap();
    const row: SentenceRow = { ...easy, fr: 'Du {pain|#1}.' };
    const extras = { relations: [], disabled: [], reading };
    const a = buildCourse(words, links, [row], extras, cache);
    const b = buildCourse(
      [{ ...words[0], level: 'C' }, ...words.slice(1)],
      links,
      [row],
      extras,
      cache,
    );
    expect(a.difficulty.forSentence(a.bySentence.get(2)!)).toBe('A1');
    expect(b.difficulty.forSentence(b.bySentence.get(2)!)).toBe('C1');
  });
});
