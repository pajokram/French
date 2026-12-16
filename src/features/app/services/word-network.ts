import { categoryLabels, TermRow } from '../../../shared/contract/contract';
import { Course } from '../../../shared/course';
import { parseCSV } from '../../../shared/helpers/csv-utils';
import { getSortableText } from '../../../shared/helpers/term-display-markup';

export interface Neighbor {
  term: TermRow;
  reason: string;
}

export type Associations = Map<string, string[]>;

export async function loadAssociations(): Promise<Associations> {
  const response = await fetch('data/word_neighbors.csv');
  if (!response.ok) throw new Error('Wortnetz nicht verfügbar');
  const rows = parseCSV(await response.text());
  if (!rows[0]?.['word'] || !rows[0]['neighbors']) throw new Error('Ungültiges Wortnetz');
  return new Map(rows.map((row) => [row['word'], row['neighbors'].split(' ')]));
}

function groupBy(terms: TermRow[], keys: (term: TermRow) => string[]) {
  const index = new Map<string, TermRow[]>();
  for (const term of terms) {
    for (const key of keys(term)) {
      if (!key) continue;
      const group = index.get(key) ?? [];
      group.push(term);
      index.set(key, group);
    }
  }
  return index;
}

function lemma(term: TermRow) {
  return getSortableText(term.term_text);
}

// Only the visible neighborhood is expanded. Even a topic with thousands of words
// needs one list of members, never an edge between every pair of members.
export class WordNetwork {
  readonly terms: TermRow[];
  readonly topics: Map<string, TermRow[]>;
  readonly categories: Map<string, TermRow[]>;
  private readonly words: Map<string, TermRow[]>;

  constructor(
    private readonly course: Course,
    private readonly associations: Associations,
  ) {
    this.terms = [...course.byId.values()].filter((term) => term.lang === 'fr');
    this.words = groupBy(this.terms, (term) => [lemma(term)]);
    this.topics = groupBy(this.terms, (term) => course.topics.get(term.id) ?? []);
    this.categories = groupBy(this.terms, (term) =>
      term.category ? [categoryLabels[term.category]] : [],
    );
  }

  french(id: number) {
    const term = this.course.byId.get(id);
    return term?.lang === 'fr' ? term : this.course.translations.get(id)?.[0];
  }

  start() {
    return this.words.get('chat')?.[0] ?? this.terms[0];
  }

  group(filter: string) {
    if (filter.startsWith('topic:')) return this.topics.get(filter.slice(6));
    if (filter.startsWith('category:')) return this.categories.get(filter.slice(9));
    return undefined;
  }

  private connections(center: TermRow) {
    const links = new Map<number, Neighbor>();
    const add = (term: TermRow | undefined, reason: string) => {
      if (term?.lang !== 'fr' || term.id === center.id || links.has(term.id)) return;
      links.set(term.id, { term, reason });
    };
    for (const { term, relation } of this.course.related.get(center.id) ?? []) {
      add(term, relation.kind);
    }
    const translations = this.course.translations.get(center.id) ?? [];
    for (const translation of translations) {
      // A German relationship may have several possible French translations.
      for (const { term, relation } of this.course.related.get(translation.id) ?? []) {
        for (const candidate of this.course.translations.get(term.id) ?? []) {
          add(candidate, relation.kind + ' (Deutsch)');
        }
      }
    }
    for (const translation of translations) {
      for (const other of this.course.translations.get(translation.id) ?? []) {
        add(other, 'Gleiche Übersetzung');
      }
    }
    for (const word of this.associations.get(lemma(center)) ?? []) {
      for (const term of this.words.get(word) ?? []) add(term, 'Ähnlicher Kontext');
    }
    for (const example of this.course.examples.get(center.id) ?? []) {
      for (const ref of example.fr.refs) add(this.course.byId.get(ref.id), 'Gemeinsamer Satz');
    }
    return links;
  }

  neighbors(center: TermRow, filter: string): Neighbor[] {
    const pool = this.group(filter);
    const links = this.connections(center);
    if (pool) {
      for (const [id, { term }] of links) {
        const matches = filter.startsWith('topic:')
          ? this.course.topics.get(id)?.includes(filter.slice(6))
          : term.category && categoryLabels[term.category] === filter.slice(9);
        if (!matches) links.delete(id);
      }
    }

    // Only bridge sparse neighborhoods. A shared tag doesn't turn its entire
    // membership into a clique, or make unrelated nouns direct neighbors.
    function supplement(group: TermRow[] | undefined, reason: string) {
      if (!group || links.size >= 3) return;
      const start = group.indexOf(center);
      for (let step = 1; step < group.length && links.size < 3; step++) {
        const term = group[(start + step) % group.length];
        if (!links.has(term.id)) links.set(term.id, { term, reason });
      }
    }
    if (pool) {
      supplement(pool, filter.startsWith('topic:') ? 'Gleiches Thema' : 'Gleiche Wortart');
    } else {
      for (const topic of this.course.topics.get(center.id) ?? []) {
        if (topic !== 'Grundwortschatz' && topic !== 'Grundverben')
          supplement(this.topics.get(topic), topic);
      }
      if (!links.size && center.category) {
        supplement(this.categories.get(categoryLabels[center.category]), 'Gleiche Wortart');
      }
    }
    return [...links.values()];
  }
}
