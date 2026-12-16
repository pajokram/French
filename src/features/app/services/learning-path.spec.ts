import { TermRow } from '../../../shared/contract/contract';
import { buildCourse } from '../../../shared/course';
import { filterPackGaps, pathProgress, stageFor } from './learning-path';
import { makePacks, packState, pending } from './packs';
import { grade, planRound, readProfile } from './learning';

function sample() {
  const terms: TermRow[] = [
    {
      id: 1,
      lang: 'fr',
      term_text: 'péter',
      category: 'verb',
      level: 'B',
      tags: ['Umgangssprache'],
      has_audio: false,
    },
    { id: 2, lang: 'de', term_text: 'platzen', level: 'A', has_audio: false },
    {
      id: 3,
      lang: 'fr',
      term_text: 'fanfaronner',
      level: 'C',
      tags: ['Ausdruck & Verhalten'],
      has_audio: false,
    },
    { id: 4, lang: 'de', term_text: 'prahlen', level: 'C', has_audio: false },
    {
      id: 5,
      lang: 'fr',
      term_text: 'passerelle',
      category: 'noun',
      genus: 'f',
      level: 'C',
      tags: ['Lesewortschatz'],
      has_audio: false,
    },
    { id: 6, lang: 'de', term_text: 'Steg', category: 'noun', genus: 'm', has_audio: false },
  ];
  return buildCourse(
    terms,
    [
      { fr_id: 1, de_id: 2 },
      { fr_id: 3, de_id: 4 },
      { fr_id: 5, de_id: 6 },
    ],
    [
      {
        id: 1,
        fr: 'Le pneu a {pété|#1} dans le virage.',
        de: 'Der Reifen ist in der Kurve {geplatzt|#2}.',
      },
      { id: 2, fr: 'Le pneu a {pété|#1}.', de: 'Der Reifen ist {geplatzt|#2}.' },
      { id: 3, fr: 'Il {fanfaronne|#3}.', de: 'Er {prahlt|#4}.' },
    ],
    {
      relations: [],
      disabled: [],
      reading: new Map([
        [3, 'fanfaronnais'],
        [1, 'pète'],
        [5, 'passerelles'],
      ]),
    },
  );
}

describe('Lernweg', () => {
  it('findet Akzentvarianten und Formen auch ohne exaktes Satzbeispiel', () => {
    const { dictionary } = sample();
    expect(dictionary('peter')[0].id).toBe(1);
    expect(dictionary('Fanfaronner')[0].id).toBe(3);
    expect(dictionary('fanfaronnais')[0].id).toBe(3);
    expect(dictionary('passerelles')[0].id).toBe(5);
  });
  it('orientiert sich in beiden Richtungen am französischen Wort und wechselt das Beispiel', () => {
    const { gaps, readingOrder } = sample();
    const spoken = filterPackGaps(gaps, 'spoken');
    expect(spoken.length).toBe(4);
    expect(spoken.every((g) => stageFor(g, readingOrder) === 'conversation')).toBeTrue();
    expect(filterPackGaps(gaps, 'stories').map((g) => g.term.id)).toEqual([3, 4]);
    const pool = spoken.filter((g) => g.term.lang === 'fr');
    const first = planRound(pool, {}, 1, true)[0];
    expect(first.example.row.id).toBe(2);
    const history = { 1: grade(undefined, first, false, 1) };
    expect(planRound(pool, history, 2, true)[0].example.row.id).toBe(1);
  });
  it('zählt je Zielwort nur einmal und behält die Reihenfolge unabhängig vom Zufallswert', () => {
    const { gaps, readingOrder } = sample();
    const packs = makePacks(gaps, 'fr', 123, readingOrder);
    expect(packs[0].ids).toEqual([3, 1, 5]);
    expect(makePacks([...gaps].reverse(), 'fr', 456, readingOrder)[0].ids).toEqual(packs[0].ids);
    const seen = new Set([3, 5]);
    const steps = pathProgress(
      gaps.filter((g) => g.term.lang === 'fr'),
      readingOrder,
      seen,
    );
    expect(steps.find((s) => s.id === 'conversation')).toEqual(
      jasmine.objectContaining({ done: 0, total: 1 }),
    );
    expect(steps.find((s) => s.id === 'reading')?.done).toBe(1);
    expect(pending(packs[0], seen).every((g) => g.term.id === 1)).toBeTrue();
    expect(packState(packs, seen).finished).toBeFalse();
    seen.add(1);
    expect(packState(packs, seen).finished).toBeTrue();
  });
  it('übt reine Wortkarten in beiden Richtungen ohne erfundene Satzbelege', () => {
    const course = sample();
    const cards = filterPackGaps(course.gaps, 'reading', course.readingOrder);
    expect(cards.map((g) => g.answer)).toEqual(['passerelle', 'Steg']);
    expect(cards.every((g) => g.wordOnly && !course.bySentence.has(g.example.row.id))).toBeTrue();
    expect(cards[0].example.fr.text).toBe('la passerelle');
    expect(cards[0].example.de.text).toBe('der Steg');
    expect(course.examples.has(5)).toBeFalse();
  });
  it('lädt frühere Profile, den Lernweg und einzelne Themen ohne Verlust', () => {
    for (const level of [
      'A',
      'B',
      'C',
      'verbs',
      'start',
      'spoken',
      'stories',
      'specialist',
      undefined,
    ]) {
      const profile = readProfile(
        JSON.stringify({ history: {}, level, seen: [3], vocabulary: [5] }),
      );
      expect(profile.level).toBe(level);
      expect(profile.seen).toEqual([3]);
      expect(profile.vocabulary).toEqual([5]);
    }
  });
});
