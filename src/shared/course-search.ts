import { TermRow } from './contract/contract';
import { getSortableText } from './helpers/term-display-markup';
import { fold, label } from './term-display';
import verbForms from './verb-forms.json';

const conjugations = new Map(
  Object.entries(verbForms).map(([lemma, forms]) => [lemma, new Set(forms.map(fold))]),
);

function formsFor(term: TermRow) {
  if (term.lang === 'fr' && term.category === 'verb')
    return conjugations.get(getSortableText(term.term_text));
  return undefined;
}

const article = /^(?:(?:le|la|les|der|die|das|un|une|des|ein|eine)\s+|l')(?=.)/;

export function createSearch(
  terms: TermRow[],
  translations: Map<number, TermRow[]>,
  forms: Map<number, string[]>,
) {
  // Build each search index only when its view needs it.
  let lookup: ReturnType<typeof createDictionary> | undefined;
  function dictionary(query: string) {
    if (!query.trim()) return [];
    lookup ??= createDictionary(terms, translations, forms);
    return lookup(query);
  }

  // The editor also needs to locate a target by translation and topic.
  let fields: Map<number, { values: string[]; conjugated?: Set<string> }> | undefined;
  function search(query: string, pool = terms) {
    const q = fold(query);
    if (!q) return pool;
    if (!fields) {
      fields = new Map(
        terms.map((t) => [
          t.id,
          {
            conjugated: formsFor(t),
            values: [
              fold(getSortableText(t.term_text)),
              fold(label(t)),
              ...(forms.get(t.id) ?? []),
              ...(t.tags ?? []).map(fold),
            ],
          },
        ]),
      );
    }
    const index = fields;
    const bare = q.replace(article, '');
    function rank(term: TermRow) {
      const entry = index.get(term.id);
      if (!entry) return 9;
      const { values, conjugated } = entry;
      if (values.includes(q) || values.includes(bare) || conjugated?.has(q)) return 0;
      if (values.some((v) => v.startsWith(bare))) return 1;
      return values.some((v) => v.includes(bare)) ? 2 : 9;
    }
    return pool
      .map((t) => ({
        t,
        score: Math.min(rank(t), ...(translations.get(t.id) ?? []).map((other) => 3 + rank(other))),
      }))
      .filter((x) => x.score < 9)
      .sort((a, b) => a.score - b.score)
      .map((x) => x.t);
  }
  return { dictionary, search };
}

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
    conjugated: formsFor(term),
  }));

  return (query: string) => {
    const input = fold(query);
    if (!input) return [];
    const bare = input.replace(article, '');
    const matches: TermRow[][] = [[], [], [], []];
    for (const { term, text, display, forms, conjugated } of entries) {
      if (text === bare || display === input || text === input) matches[0].push(term);
      else if (forms.includes(bare) || conjugated?.has(input)) matches[1].push(term);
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
