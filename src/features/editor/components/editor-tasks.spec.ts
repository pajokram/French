import { buildCourse } from '../../../shared/course';
import { TermRow } from '../../../shared/contract/contract';
import { activeQuality, sentenceStats, termTask } from './editor-tasks';

describe('Offene Aufgaben', () => {
  const fr: TermRow = {
    id: 1,
    lang: 'fr',
    term_text: 'chat',
    category: 'noun',
    genus: 'm',
    has_audio: true,
  };
  const de: TermRow = {
    id: 2,
    lang: 'de',
    term_text: 'Katze',
    category: 'noun',
    genus: 'f',
    has_audio: true,
  };
  const pair = {
    id: 1,
    fr: 'Le {chat|#1}.',
    de: 'Die {Katze|#2}.',
    has_audio_fr: true,
    has_audio_de: true,
  };
  const course = buildCourse(
    [fr, de],
    [{ fr_id: 1, de_id: 2 }],
    [
      pair,
      { ...pair, id: 2, fr: '' },
      { ...pair, id: 3, fr: 'Le {chat|#42}.' },
      { ...pair, id: 4, has_audio_de: false },
    ],
    { relations: [], disabled: [] },
  );
  it('durchsucht standardmäßig auch fertige Einträge und behält gezielte Filter', () => {
    expect(activeQuality('issues', ' ')).toBe('issues');
    expect(activeQuality('issues', 'chat')).toBe('');
    expect(activeQuality('audio', 'chat')).toBe('audio');
  });
  it('verlangt keine optionalen Bilder, Themen oder zusätzlichen Übungen', () => {
    expect(termTask(fr, course)).toBe('');
    expect(termTask({ ...fr, genus: undefined, has_audio: false }, course)).toBe('Angaben fehlen');
    expect(termTask({ ...fr, has_audio: false }, course)).toBe('Audio fehlt');
    expect(termTask({ ...fr, id: 10 }, course)).toBe('Ohne Übersetzung');
  });
  it('erkennt leere Texte, defekte Verweise und einseitig fehlende Aufnahmen', () => {
    const tasks = [...course.bySentence.values()].map((ex) => sentenceStats(ex, course).task);
    expect(tasks).toEqual(['', 'Text fehlt', 'Ungültiger Verweis', 'Audio fehlt']);
  });

  it('akzeptiert vollständige Wortkarten in beiden Sprachen und meldet fehlendes Audio', () => {
    const card = { ...fr, tags: ['Lesewortschatz'] };
    const reading = buildCourse([card, de], [{ fr_id: 1, de_id: 2 }], [], {
      relations: [],
      disabled: [],
    });
    expect(termTask(card, reading)).toBe('');
    expect(termTask(de, reading)).toBe('');
    expect(termTask({ ...card, has_audio: false }, reading)).toBe('Audio fehlt');
  });
});
