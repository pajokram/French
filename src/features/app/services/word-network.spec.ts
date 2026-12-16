import { TermRow } from '../../../shared/contract/contract';
import { buildCourse } from '../../../shared/course';
import { WordNetwork } from './word-network';

describe('Wortnetz', () => {
  const terms: TermRow[] = [
    'chat',
    'chaton',
    'chien',
    'souris',
    'dormir',
    'matou',
    'Katze',
    'maison',
  ].map((term_text, index) => ({
    id: index + 1,
    lang: index === 6 ? 'de' : 'fr',
    term_text,
    has_audio: false,
    category: index === 4 ? 'verb' : 'noun',
    tags: index < 4 ? ['Tiere'] : undefined,
  }));
  const course = buildCourse(
    terms,
    [
      { fr_id: 1, de_id: 7 },
      { fr_id: 6, de_id: 7 },
    ],
    [{ id: 1, fr: 'Le {chat|#1} {dort|#5}.', de: 'Die {Katze|#7} schläft.' }],
    { relations: [{ source: 2, target: 1, kind: 'Wortfamilie' }], disabled: [] },
  );
  const graph = new WordNetwork(
    course,
    new Map([
      ['chat', ['chaton', 'chien', 'chat', 'unknown']],
      ['chien', ['chaton']],
    ]),
  );

  it('priorisiert gepflegte Beziehungen und fasst mehrfache Verbindungen zusammen', () => {
    expect(graph.french(7)).toEqual(terms[0]);
    const neighbors = graph.neighbors(terms[0], '');
    expect(neighbors.map((n) => [n.term.id, n.reason])).toEqual([
      [2, 'Wortfamilie'],
      [6, 'Gleiche Übersetzung'],
      [3, 'Ähnlicher Kontext'],
      [5, 'Gemeinsamer Satz'],
    ]);
  });

  it('bleibt beim Erkunden im gewählten Bereich', () => {
    expect(graph.neighbors(terms[0], 'topic:Tiere').map((n) => n.term.id)).toEqual([2, 3, 4]);
    expect(
      graph.neighbors(terms[0], 'category:Substantiv').every((n) => n.term.category === 'noun'),
    ).toBeTrue();
    expect(graph.neighbors(terms[4], 'category:Verb')).toEqual([]);
  });

  it('behält bei fehlenden Vektordaten echte Beziehungen und eine beschriftete Ausweichmöglichkeit', () => {
    const fallback = new WordNetwork(course, new Map());
    expect(fallback.neighbors(terms[0], '')[0].reason).toBe('Wortfamilie');
    expect(fallback.neighbors(terms[7], '')[0].reason).toBe('Gleiche Wortart');
  });
});
