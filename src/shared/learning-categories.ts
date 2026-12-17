import { TermRow } from './contract/contract';
import { levels, Level } from './levels';
import plan from './reading-plan.json';

export const stages = [
  { id: 'start', label: 'Erste Wörter', level: 'A1', hint: 'bonjour, famille, demain' },
  {
    id: 'everyday',
    label: 'Alltag',
    level: 'A2',
    hint: 'élève, chemin, printemps',
  },
  {
    id: 'conversation',
    label: 'Gespräche',
    level: 'B1',
    hint: 'doute, hésiter, débat',
  },
  {
    id: 'reports',
    label: 'Berichte',
    level: 'B2',
    hint: 'reportage, enquêter, sondage',
  },
  {
    id: 'nuance',
    label: 'Feine Unterschiede',
    level: 'C1',
    hint: 'évoquer, subtilité, ambiguïté',
  },
  {
    id: 'reading',
    label: 'Lesewortschatz',
    level: 'C1+',
    hint: 'Wortkarten mit comte, redresser, contretemps',
  },
  {
    id: 'specialist',
    label: 'Vertiefung',
    level: 'C2',
    hint: 'Wortkarten mit soupape, filetage, pictogramme',
  },
] as const;

export const collections = [
  { id: 'spoken', label: 'Umgangssprache', tags: ['Umgangssprache', 'Derbe Sprache'] },
  { id: 'stories', label: 'Erzählen', tags: ['Ausdruck & Verhalten', 'Bewegung & Veränderung'] },
  { id: 'connectors', label: 'Satzbau', tags: ['Satzbau'] },
  { id: 'verbs', label: 'Grundverben', tags: ['Grundverben'] },
  { id: 'home', label: 'Zu Hause', tags: ['Familie', 'Wohnen', 'Alltag'] },
  { id: 'travel', label: 'Unterwegs', tags: ['Reisen', 'Verkehr', 'Stadtleben'] },
  { id: 'food', label: 'Essen & Einkaufen', tags: ['Essen & Trinken', 'Einkaufen'] },
  { id: 'work', label: 'Schule & Beruf', tags: ['Bildung', 'Beruf'] },
  { id: 'nature', label: 'Natur & Tiere', tags: ['Natur', 'Tiere', 'Wetter & Klima'] },
  { id: 'health', label: 'Körper & Gefühle', tags: ['Gesundheit', 'Sport', 'Gefühle'] },
] as const;

export type Stage = (typeof stages)[number]['id'];
export type Collection = (typeof collections)[number];
export type PackFilter = Stage | Level | Collection['id'];
export const selections = [...stages, ...collections, ...levels];

export function parsePackFilter(value: unknown): PackFilter | undefined {
  return selections.find((item) => item.id === value)?.id;
}

// The index is ordered by the French lemma. A German synonym can have a different level.
export function termStage(
  term: TermRow,
  wordOnly: boolean,
  order: ReadonlyMap<number, number>,
): Stage {
  const position = order.get(term.id) ?? Infinity;
  if (wordOnly) return position < plan.specialist.from ? 'reading' : 'specialist';
  if (term.level === 'A') return position < plan.everyday.from ? 'start' : 'everyday';
  if (term.level === 'B') return position < plan.reports.from ? 'conversation' : 'reports';
  return 'nuance';
}

export function inCollection(term: TermRow, collection: Collection) {
  return (
    (collection.id !== 'verbs' || term.category === 'verb') &&
    collection.tags.some((tag) => term.tags?.includes(tag))
  );
}
