import { Lang, SentenceRow, TermLinkRow, TermRow } from './contract/contract';
import { createSearch } from './course-search';
import { articlePrefix, fold } from './term-display';
import {
  parseSentenceMarkup,
  previewSegments,
  representativeText,
} from './helpers/sentence-markup';

export { articlePrefix, fold, label } from './term-display';

export const languages: Lang[] = ['fr', 'de'];
export const relationKinds = ['Synonym', 'Gegenteil', 'Wortfamilie', 'Thema', 'Ausdruck'];
export interface Relation {
  source: number;
  target: number;
  kind: string;
}
export interface Extras {
  relations: Relation[];
  disabled: string[];
  reading?: Map<number, string>;
}

export interface Part {
  text: string;
  id?: number;
}
function side(raw: string) {
  const nodes = parseSentenceMarkup(raw);
  const segments = previewSegments(nodes);
  const parts: Part[] = segments.map((seg) => {
    if (seg.kind === 'text') return { text: seg.text };
    if (seg.kind === 'ann') return { text: seg.surface, id: seg.termId };
    return { text: seg.kind === 'altStart' ? '(' : seg.kind === 'altEnd' ? ')' : ' / ' };
  });
  const unlinkedCount = segments.filter((s) => s.kind === 'ann' && !s.termId).length;
  return {
    parts,
    text: representativeText(nodes),
    refs: parts.filter((p): p is Part & { id: number } => !!p.id),
    unlinkedCount,
  };
}
export interface Example {
  row: SentenceRow;
  fr: ReturnType<typeof side>;
  de: ReturnType<typeof side>;
}
export interface Gap {
  wordOnly?: boolean;
  key: string;
  example: Example;
  term: TermRow;
  cue: TermRow;
  answer: string;
  before: string;
  after: string;
  disabled: boolean;
}

// Reading cards reuse the letter exercise. Their negative keys never enter the
// sentence index, source list, editor exports or audio catalogue.
function readingCard(fr: TermRow, de: TermRow): Gap[] {
  const display = (term: TermRow) => {
    const word = term.term_text.replace(/[{}]/g, '');
    const ref = { id: term.id, text: word };
    const article = articlePrefix(term);
    return {
      parts: article ? [{ text: article }, ref] : [ref],
      text: article + word,
      refs: [ref],
      unlinkedCount: 0,
    };
  };
  const french = display(fr);
  const german = display(de);
  const row = { id: -fr.id, fr: french.text, de: german.text };
  const example = { row, fr: french, de: german };
  return [fr, de].map((term) => ({
    wordOnly: true,
    key: row.id + '/' + term.id,
    term,
    cue: term === fr ? de : fr,
    example,
    answer: example[term.lang].refs[0].text,
    before: articlePrefix(term),
    after: '',
    disabled: false,
  }));
}

// Alternatives, repeated references and phrases remain navigable examples.
function createGap(
  example: Example,
  term: TermRow,
  part: Part,
  translations: TermRow[],
  disabled: ReadonlySet<string>,
): Gap | undefined {
  const { row } = example;
  const { parts, refs } = example[term.lang];
  if (/[\[\]]/.test(row.fr + row.de) || refs.filter((ref) => ref.id === term.id).length !== 1)
    return;
  const answer = part.text.normalize('NFC');
  const word = /^\p{L}+(?:[-'’]\p{L}+)*$/u;
  if (!word.test(answer) || (answer.match(/\p{L}/gu)?.length ?? 0) < 3) return;

  const opposite = example[term.lang === 'fr' ? 'de' : 'fr'];
  const matches = opposite.refs.filter((ref) => translations.some((t) => t.id === ref.id));
  if (matches.length !== 1) return;
  const cue = translations.find((t) => t.id === matches[0].id);
  if (!cue) return;

  const index = parts.indexOf(part);
  const before = parts
    .slice(0, index)
    .map((p) => p.text)
    .join('');
  const after = parts
    .slice(index + 1)
    .map((p) => p.text)
    .join('');
  if (/\p{L}$/u.test(before) || /^\p{L}/u.test(after)) return;
  const key = row.id + '/' + term.id;
  return { key, example, term, cue, answer, before, after, disabled: disabled.has(key) };
}

export function readingRanks(ids: Iterable<number>, byId: ReadonlyMap<number, TermRow>) {
  const ranks = new Map<number, number>();
  for (const id of ids) {
    if (byId.get(id)?.lang === 'fr' && !ranks.has(id)) ranks.set(id, ranks.size);
  }
  return ranks;
}

export function buildCourse(
  terms: TermRow[],
  links: TermLinkRow[],
  sentences: SentenceRow[],
  extras: Extras,
  parsed?: WeakMap<SentenceRow, Example>,
) {
  const byId = new Map(terms.map((t) => [t.id, t]));
  const translations = new Map<number, TermRow[]>();
  const examples = new Map<number, Example[]>();
  const bySentence = new Map<number, Example>();
  const related = new Map<number, { term: TermRow; relation: Relation }[]>();
  const forms = new Map<number, string[]>();
  const gaps: Gap[] = [];
  const sentenceExercises = { fr: new Set<number>(), de: new Set<number>() };
  const gapsBySentence = new Map<number, Gap[]>();
  const invalid = new Set<number>();
  const unresolved = new Set<number>();
  function add<T>(map: Map<number, T[]>, id: number, item: T) {
    const list = map.get(id) ?? [];
    list.push(item);
    map.set(id, list);
  }
  for (const l of [...links].sort((a, b) => (a.priority ?? 999) - (b.priority ?? 999))) {
    const fr = byId.get(l.fr_id),
      de = byId.get(l.de_id);
    if (fr?.lang !== 'fr' || de?.lang !== 'de') continue;
    add(translations, fr.id, de);
    add(translations, de.id, fr);
  }
  for (const relation of extras.relations) {
    const a = byId.get(relation.source),
      b = byId.get(relation.target);
    if (!a || !b) continue;
    add(related, a.id, { term: b, relation });
    add(related, b.id, { term: a, relation });
  }
  const disabled = new Set(extras.disabled);
  for (const row of sentences) {
    const example = parsed?.get(row) ?? { row, fr: side(row.fr), de: side(row.de) };
    parsed?.set(row, example);
    bySentence.set(row.id, example);
    const seen = new Set<number>();
    for (const lang of languages) {
      const { refs } = example[lang];
      if (example[lang].unlinkedCount) {
        unresolved.add(row.id);
      }
      for (const part of refs) {
        const term = byId.get(part.id);
        if (!term || term.lang !== lang) {
          invalid.add(row.id);
          continue;
        }
        add(forms, term.id, fold(part.text));
        if (!seen.has(term.id)) add(examples, term.id, example);
        seen.add(term.id);

        const gap = createGap(example, term, part, translations.get(term.id) ?? [], disabled);
        if (gap) {
          gaps.push(gap);
          sentenceExercises[lang].add(lang === 'fr' ? term.id : gap.cue.id);
          add(gapsBySentence, row.id, gap);
        }
      }
    }
  }
  const readingOrder = readingRanks(extras.reading?.keys() ?? [], byId);
  for (const [id, variants] of extras.reading ?? []) {
    if (variants && readingOrder.has(id)) {
      forms.set(id, [...new Set([...(forms.get(id) ?? []), ...fold(variants).split(' ')])]);
    }
  }
  const readingWords = new Set<number>();
  for (const fr of terms) {
    if (fr.lang !== 'fr' || !fr.tags?.includes('Lesewortschatz')) continue;
    const partners = translations.get(fr.id);
    if (partners?.length !== 1) continue;
    const de = partners[0];
    if (![fr, de].every((t) => /^\p{L}+(?:-\p{L}+)*$/u.test(t.term_text))) continue;
    if (sentenceExercises.fr.has(fr.id) && sentenceExercises.de.has(fr.id)) continue;
    for (const card of readingCard(fr, de)) {
      if (sentenceExercises[card.term.lang].has(fr.id)) continue;
      readingWords.add(card.term.id);
      gaps.push(card);
    }
  }
  // A translation shares its partner's topics without duplicating them in the CSV.
  const topics = new Map(
    terms.map((t) => [
      t.id,
      [
        ...new Set([
          ...(t.tags ?? []),
          ...(translations.get(t.id) ?? []).flatMap((other) => other.tags ?? []),
        ]),
      ],
    ]),
  );
  const topicNames = [...new Set(terms.flatMap((t) => t.tags ?? []))].sort((a, b) =>
    a.localeCompare(b, 'de'),
  );
  return {
    byId,
    readingOrder,
    readingWords,
    translations,
    related,
    examples,
    bySentence,
    topics,
    topicNames,
    gaps,
    gapsBySentence,
    invalid,
    unresolved,
    ...createSearch(terms, translations, forms),
  };
}

export type Course = ReturnType<typeof buildCourse>;
