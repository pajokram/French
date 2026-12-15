import { Lang, SentenceRow, TermLinkRow, TermRow } from './contract/contract';
import { getSortableText } from './helpers/term-display-markup';
import { getArticle } from '../features/app/helpers/utils';
import {
  parseSentenceMarkup,
  previewSegments,
  representativeText,
} from '../features/editor/helpers/sentence-markup';
import { parseCSV, toCSV } from '../features/editor/helpers/csv-utils';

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
}

export async function loadExtras(base = 'data/'): Promise<Extras> {
  const read = async (file: string, header: string) => {
    const response = await fetch(base + file);
    const csv = await response.text();
    if (!response.ok || !csv.trim().startsWith(header)) {
      throw new Error('Kursdatei nicht verfügbar: ' + file + '. Ggf. Datenserver neu starten.');
    }
    return parseCSV(csv);
  };
  const [relations, overrides] = await Promise.all([
    read('term_relations.csv', 'source;target;kind'),
    read('exercise_overrides.csv', 'sentence;term'),
  ]);
  return {
    relations: relations.map((r) => ({
      source: +r['source'],
      target: +r['target'],
      kind: r['kind'],
    })),
    disabled: overrides.map((r) => r['sentence'] + '/' + r['term']),
  };
}

export function exportExtras(extras: Extras) {
  return {
    'term_relations.csv': toCSV(
      extras.relations.map((r) => ({ ...r })),
      ['source', 'target', 'kind'],
    ),
    'exercise_overrides.csv': toCSV(
      extras.disabled.map((key) => {
        const [sentence, term] = key.split('/');
        return { sentence, term };
      }),
      ['sentence', 'term'],
    ),
  };
}

export function articlePrefix(term: TermRow): string {
  if (term.category !== 'noun' || !term.genus) return '';
  const article = getArticle(term.lang, term.genus, term.needsVowelArticle);
  return !article || article === "l'" ? article : article + ' ';
}

export function label(term: TermRow) {
  const word = term.term_text.replace(/[{}]/g, '').trim();
  return word ? articlePrefix(term) + word : '';
}

export function fold(value: string) {
  return value
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/œ/g, 'oe')
    .replace(/ß/g, 'ss')
    .replace(/’/g, "'");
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
  key: string;
  example: Example;
  term: TermRow;
  cue: TermRow;
  answer: string;
  before: string;
  after: string;
  disabled: boolean;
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

const article = /^(?:(?:le|la|les|der|die|das|un|une|des|ein|eine)\s+|l')(?=.)/;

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
        if (gap) gaps.push(gap);
      }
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
  // Build each search index only when its view needs it.
  let lookup: ReturnType<typeof createDictionary> | undefined;
  function dictionary(query: string) {
    if (!query.trim()) return [];
    lookup ??= createDictionary(terms, translations, forms);
    return lookup(query);
  }

  // The editor also needs to locate a target by translation and topic.
  let fields: Map<number, string[]> | undefined;
  function search(query: string, pool = terms) {
    const q = fold(query);
    if (!q) return pool;
    fields ??= new Map(
      terms.map((t) => [
        t.id,
        [
          fold(getSortableText(t.term_text)),
          fold(label(t)),
          ...(forms.get(t.id) ?? []),
          ...(t.tags ?? []).map(fold),
        ],
      ]),
    );
    const index = fields;
    const bare = q.replace(article, '');
    function rank(id: number) {
      const values = index.get(id) ?? [];
      if (values.includes(q) || values.includes(bare)) return 0;
      if (values.some((v) => v.startsWith(bare))) return 1;
      return values.some((v) => v.includes(bare)) ? 2 : 9;
    }
    return pool
      .map((t) => ({
        t,
        score: Math.min(
          rank(t.id),
          ...(translations.get(t.id) ?? []).map((other) => 3 + rank(other.id)),
        ),
      }))
      .filter((x) => x.score < 9)
      .sort((a, b) => a.score - b.score)
      .map((x) => x.t);
  }
  return {
    byId,
    translations,
    related,
    examples,
    bySentence,
    topics,
    topicNames,
    gaps,
    invalid,
    unresolved,
    search,
    dictionary,
  };
}

export type Course = ReturnType<typeof buildCourse>;

function createDictionary(
  terms: TermRow[],
  translations: Map<number, TermRow[]>,
  forms: Map<number, string[]>,
) {
  const entries = terms.map((term) => ({
    term,
    text: fold(getSortableText(term.term_text)),
    display: fold(term.term_text.replace(/[{}]/g, '')),
    forms: forms.get(term.id) ?? [],
  }));

  return (query: string) => {
    const input = fold(query);
    if (!input) return [];
    const bare = input.replace(article, '');
    const matches: TermRow[][] = [[], [], [], []];
    for (const { term, text, display, forms } of entries) {
      if (text === bare || display === input || text === input) matches[0].push(term);
      else if (forms.includes(bare)) matches[1].push(term);
      else if (text.startsWith(bare) || display.startsWith(input + ' ')) matches[2].push(term);
      else if (
        text.includes(bare) ||
        (input.includes(' ') && display.includes(input)) ||
        forms.some((form) => form.includes(bare))
      )
        matches[3].push(term);
    }

    // Cognates may match on both sides. Show the better match once.
    const hidden = new Set<number>();
    return matches.flat().filter((term) => {
      if (hidden.has(term.id)) return false;
      for (const other of translations.get(term.id) ?? []) hidden.add(other.id);
      return true;
    });
  };
}
