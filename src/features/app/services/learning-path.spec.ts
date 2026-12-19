import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { TermRow } from '../../../shared/contract/contract';
import { buildCourse } from '../../../shared/course';
import { GapCard } from '../../../shared/gap-card';
import { Voice } from '../../../shared/voice';
import { Trainer } from './trainer';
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
      tags: ['Lesewortschatz', 'Verkehr'],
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
  it('wiederholt aufgedeckte Wörter vor dem Wechsel zur nächsten offenen Stufe', () => {
    spyOn(Storage.prototype, 'getItem').and.returnValue(null);
    spyOn(Storage.prototype, 'setItem');
    TestBed.configureTestingModule({ providers: [provideRouter([]), Trainer] });
    const trainer = TestBed.inject(Trainer);
    trainer.course.set(sample());
    trainer.changeLevel('conversation');
    trainer.startQuestions();
    const first = trainer.current()!;
    trainer.grade(first, false);
    trainer.solve(first);
    trainer.next();
    expect(trainer.learning.vocabulary().has(first.term.id)).toBeTrue();
    expect(trainer.state().finished).toBeFalse();
    trainer.openPack(trainer.state().current);
    const second = trainer.current()!;
    expect(trainer.preview()).toBeFalse();
    expect(second.term.id).toBe(first.term.id);
    expect(second.example.row.id).not.toBe(first.example.row.id);
    trainer.grade(second, true);
    trainer.solve(second);
    trainer.next();
    expect(trainer.state().finished).toBeTrue();
    expect(trainer.nextStage()?.id).toBe('nuance');
    trainer.changeLevel(trainer.nextStage()!.id);
    expect(trainer.current()?.term.term_text).toBe('fanfaronner');
  });

  it('spielt bei Wortkarten in beiden Richtungen die vorhandene französische Wortaufnahme ab', () => {
    const course = sample();
    course.byId.get(5)!.has_audio = true;
    const play = spyOn(TestBed.inject(Voice), 'play');
    const fixture = TestBed.createComponent(GapCard);
    for (const gap of course.gaps.filter((g) => g.wordOnly)) {
      fixture.componentRef.setInput('gap', gap);
      fixture.detectChanges();
      expect(fixture.componentInstance.recording('de')).toBeUndefined();
      expect(fixture.componentInstance.recording('fr')).toBe('sounds/term_fr5.mp3');
      fixture.componentInstance.reveal();
      expect(play).toHaveBeenCalledOnceWith('sounds/term_fr5.mp3');
      play.calls.reset();
    }
  });

  it('übt Suchtreffer außerhalb des Lernwegs ohne vorheriges Speichern', () => {
    spyOn(Storage.prototype, 'getItem').and.returnValue(null);
    TestBed.configureTestingModule({ providers: [provideRouter([]), Trainer] });
    const trainer = TestBed.inject(Trainer);
    trainer.course.set(sample());
    const result = trainer.course().dictionary('peter')[0];
    trainer.practiceWord(trainer.wordExercises(result.id));
    expect(trainer.kind()).toBe('Einzelübung');
    expect(trainer.current()?.term.term_text).toBe('péter');
    expect(trainer.learning.level()).toBe('start');
    expect(trainer.learning.vocabulary().size).toBe(0);
    expect(trainer.wordExercises(5)[0].wordOnly).toBeTrue();
  });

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
    expect(filterPackGaps(course.gaps, 'travel')).toEqual(cards);
    expect(filterPackGaps(course.gaps, 'food')).toEqual([]);
    expect(cards.every((g) => g.wordOnly && !course.bySentence.has(g.example.row.id))).toBeTrue();
    expect(cards[0].example.fr.text).toBe('la passerelle');
    expect(cards[0].example.de.text).toBe('der Steg');
    expect(course.examples.has(5)).toBeFalse();
  });
  it('behält Beispiele und übt jede Richtung der späteren Stufen mit einer passenden Lücke', () => {
    const terms = [...sample().byId.values()].filter((term) => term.id >= 5);
    const links = [{ fr_id: 5, de_id: 6 }];
    const examples = [
      { id: 8, fr: 'La {passerelle|#5} est fermée.', de: 'Der Übergang ist gesperrt.' },
    ];
    const extras = { relations: [], disabled: [] };
    const first = buildCourse(terms, links, examples, extras);
    expect(first.examples.get(5)?.[0].row.id).toBe(8);
    expect(first.gaps.every((gap) => gap.wordOnly)).toBeTrue();
    examples.push({ id: 9, fr: 'La {passerelle|#5} est libre.', de: '{Der Steg|#6} ist frei.' });
    const course = buildCourse(terms, links, examples, extras);
    const order = new Map([[5, 14500]]);
    const exercises = filterPackGaps(course.gaps, 'specialist', order);
    expect(exercises.map((g) => [g.term.id, !!g.wordOnly])).toEqual([
      [5, false],
      [6, true],
    ]);
    expect(filterPackGaps(course.gaps, 'nuance', order)).toEqual([]);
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
    ] as const) {
      const profile = readProfile(
        JSON.stringify({ history: {}, level, seen: [3], vocabulary: [5] }),
      );
      expect(profile.level).toBe(level);
      expect(profile.seen).toEqual([3]);
      expect(profile.vocabulary).toEqual([5]);
    }
  });
});
