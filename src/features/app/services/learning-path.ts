import { Gap } from '../../../shared/course';
import { levels, parseLevel, Level } from '../../../shared/levels';

export const stages = [
  { id: 'start', label: 'Erste Wörter', level: 'A1', hint: 'Begrüßen, Familie, Essen und Zeit' },
  {
    id: 'everyday',
    label: 'Alltag',
    level: 'A2',
    hint: 'Häufige Wörter für unterwegs und zu Hause',
  },
  {
    id: 'conversation',
    label: 'Gespräche',
    level: 'B1',
    hint: 'Meinungen, Erlebnisse und Zusammenhänge',
  },
  {
    id: 'reports',
    label: 'Berichte',
    level: 'B2',
    hint: 'Längere Sätze und genauere Beschreibungen',
  },
  { id: 'nuance', label: 'Feine Unterschiede', level: 'C1', hint: 'Seltener Wortschatz im Satz' },
  {
    id: 'reading',
    label: 'Lesewortschatz',
    level: 'C1+',
    hint: 'Zusätzliche Wortkarten nach Häufigkeit',
  },
  {
    id: 'specialist',
    label: 'Vertiefung',
    level: 'C2',
    hint: 'Wortkarten mit seltenen und speziellen Begriffen',
  },
] as const;

export const collections = [
  { id: 'spoken', label: 'Umgangssprache', tags: ['Umgangssprache', 'Derbe Sprache'] },
  { id: 'stories', label: 'Erzählen', tags: ['Ausdruck & Verhalten', 'Bewegung & Veränderung'] },
  { id: 'connectors', label: 'Satzbau', tags: ['Satzbau'] },
  { id: 'verbs', label: 'Grundverben', tags: ['Grundverben'] },
] as const;

export type Stage = (typeof stages)[number]['id'];
export type PackFilter = Stage | Level | (typeof collections)[number]['id'];
export const selections = [...stages, ...collections, ...levels];

export function parsePackFilter(value: unknown): PackFilter | undefined {
  return selections.find((item) => item.id === value)?.id;
}

export function frenchTerm(gap: Gap) {
  return gap.term.lang === 'fr' ? gap.term : gap.cue;
}

// The index is ordered by the French lemma. A German synonym can have a different level.
export function stageFor(gap: Gap, order: ReadonlyMap<number, number>): Stage {
  const term = frenchTerm(gap);
  const position = order.get(term.id) ?? Infinity;
  if (gap.wordOnly) return position < 14500 ? 'reading' : 'specialist';
  if (term.level === 'A') return position < 320 ? 'start' : 'everyday';
  if (term.level === 'B') return position < 4200 ? 'conversation' : 'reports';
  return 'nuance';
}

export function filterPackGaps(
  gaps: Gap[],
  filter?: PackFilter,
  order = new Map<number, number>(),
) {
  if (!filter) return gaps;
  if (parseLevel(filter)) return gaps.filter((gap) => gap.term.level === filter);
  const collection = collections.find((item) => item.id === filter);
  if (collection) {
    return gaps.filter((gap) => {
      const term = frenchTerm(gap);
      return (
        (filter !== 'verbs' || term.category === 'verb') &&
        collection.tags.some((tag) => term.tags?.includes(tag))
      );
    });
  }
  return gaps.filter((gap) => stageFor(gap, order) === filter);
}

export function pathProgress(gaps: Gap[], order: Map<number, number>, seen: ReadonlySet<number>) {
  const words = new Map(stages.map(({ id }) => [id, new Set<number>()]));
  for (const gap of gaps) {
    if (!gap.disabled) words.get(stageFor(gap, order))!.add(gap.term.id);
  }
  return stages.map((stage) => {
    const ids = words.get(stage.id)!;
    let done = 0;
    for (const id of ids) if (seen.has(id)) done++;
    return { ...stage, done, total: ids.size };
  });
}
