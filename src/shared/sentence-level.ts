import type { TermRow } from './contract/contract';
import type { Example } from './course';
import { getSortableText } from './helpers/term-display-markup';
import { Stage, termStage } from './learning-categories';

export type SentenceLevel = 'A1' | 'A2' | 'B1' | 'B2' | 'C1' | 'C2';
const stageLevels: Record<Stage, SentenceLevel> = {
  start: 'A1',
  everyday: 'A2',
  conversation: 'B1',
  reports: 'B2',
  nuance: 'C1',
  reading: 'C1',
  specialist: 'C2',
};

// For unmarked text only. An explicit reference takes precedence over a homograph.
const basicForms = new Set(
  (
    'à au aux de d du des en sur sous dans par pour avec sans chez et ou mais ' +
    'un une le la l les ce cet cette ces c ça il ils elle elles on je j tu nous vous ' +
    'me m te t se s lui leur leurs mon ma mes ton ta tes son sa ses notre nos votre vos ' +
    'ne n pas que qu qui quoi où quand comment pourquoi est suis es sommes êtes sont ' +
    'ai as a avons avez ont y oui non très plus aussi bien ici là voilà est-ce toi moi voici devant quelle quelles quel quels deux trois quatre cinq six sept huit neuf dix'
  ).split(' '),
);

function normalize(text: string) {
  return text.toLowerCase().normalize('NFC').replace(/’/g, "'").replace(/œ/g, 'oe');
}

function structureLevel(text: string, literary: boolean, length: number): SentenceLevel {
  const clauses = text
    .replace(/(?:qu')?est-ce (?:que |qu'|qui )/g, '')
    .replace(/(?:autant|plus|moins|aussi) (?:que|qu')(?= (?:moi|toi|lui|nous|vous|eux)\b)/g, '');
  const subordinators =
    clauses.match(
      /\b(?:lorsque|puisque|quoique|si|quand|qui|dont|que)\b|\b(?:lorsqu|puisqu|quoiqu|qu)'/g,
    )?.length ?? 0;
  if (
    literary ||
    length > 40 ||
    subordinators >= 4 ||
    /\b(?:fut|furent|mourut|vécurent|naquit|eût|fût)\b/u.test(text)
  )
    return 'C1';
  if (
    length > 26 ||
    subordinators >= 3 ||
    /(?:\bquoique\b|\bquoiqu'|\bbien qu|à moins qu|\bpourvu qu|\bencore faut-il)/u.test(text)
  )
    return 'B2';
  if (
    length > 17 ||
    subordinators >= 2 ||
    /\b(?:dont|auquel|laquelle|lesquels|aurais|aurait|auraient|serais|serait|seraient)\b|\b(?:il faut|afin|avant|pour) qu/u.test(
      text,
    ) ||
    /\bsi (?:j'|tu |on |vous |nous |elles? |ils? )(?:avais|avait|aviez|avions|avaient|étais|était|étiez|étions|étaient)\b/u.test(
      text,
    )
  )
    return 'B1';
  // A short direct question such as “Qui est là ?” has no subordinate clause.
  if (
    length > 9 ||
    (/[,;:]/.test(text) && length > 6) ||
    /\b(?:parce qu|lorsqu|puisqu|pendant qu)|\S\s+(?:qui|que|qu'|quand|si)\b/u.test(clauses)
  )
    return 'A2';
  return 'A1';
}

export function sentenceLevels(
  terms: ReadonlyMap<number, TermRow>,
  order: ReadonlyMap<number, number>,
  reading: ReadonlyMap<number, string> | undefined,
  translations: ReadonlyMap<number, TermRow[]>,
) {
  const frenchLevels = new Map<number, SentenceLevel>();
  for (const term of terms.values()) {
    if (term.lang === 'fr' && (term.level || term.tags?.includes('Lesewortschatz'))) {
      frenchLevels.set(term.id, stageLevels[termStage(term, order)]);
    }
  }

  function forWord(term: TermRow): SentenceLevel | undefined {
    if (term.lang === 'fr') return frenchLevels.get(term.id);
    // A German headword can be shared by several French synonyms.
    return (translations.get(term.id) ?? []).map((t) => frenchLevels.get(t.id)).sort()[0];
  }

  function indexForms() {
    const index = new Map<string, SentenceLevel>();
    for (const [id, level] of frenchLevels) {
      const lemma = normalize(getSortableText(terms.get(id)!.term_text));
      for (const form of [lemma, ...(reading?.get(id)?.split(' ') ?? [])]) {
        if (!form) continue;
        const key = normalize(form);
        if (!index.has(key) || level < index.get(key)!) index.set(key, level);
      }
    }
    return index;
  }

  let forms: ReturnType<typeof indexForms> | undefined;
  const ratings = new WeakMap<Example, SentenceLevel>();
  function forSentence(example: Example): SentenceLevel {
    const cached = ratings.get(example);
    if (cached) return cached;
    forms ??= indexForms();
    const text = normalize(example.fr.text);
    const length = text.match(/\p{L}+(?:['-]\p{L}+)*/gu)?.length ?? 0;
    let level = structureLevel(
      text,
      /passé simple|littéraire/i.test(example.row.note ?? ''),
      length,
    );
    const surnames = new Set(
      Array.from(
        example.fr.text.matchAll(/\b(?:[Mm]adame|[Mm]onsieur|Mme|M\.)\s+(\p{Lu}\p{L}+)/gu),
        (m) => normalize(m[1]),
      ),
    );
    let unknown = 0;
    for (const part of example.fr.parts) {
      const marked = part.id === undefined ? undefined : frenchLevels.get(part.id);
      if (marked) {
        if (marked > level) level = marked;
        continue;
      }
      for (const match of part.text.matchAll(/\p{L}+(?:-\p{L}+)*/gu)) {
        const word = normalize(match[0]).replace(
          /-(?:t-)?(?:il|elle|on|tu|vous|nous|ils|elles)$/,
          '',
        );
        if (basicForms.has(word) || surnames.has(word)) continue;
        const found = forms.get(word);
        if (found) {
          if (found > level) level = found;
        } else {
          unknown++;
        }
      }
    }
    if (unknown && level < 'A2') level = 'A2';
    if (unknown >= 3 && level < 'B1') level = 'B1';
    ratings.set(example, level);
    return level;
  }

  function suitable(example: Example, term: TermRow) {
    const limit = forWord(term);
    return !limit || forSentence(example) <= limit;
  }

  return { forSentence, forWord, suitable };
}
