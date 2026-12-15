import { toCSV } from '../../../shared/helpers/csv-utils';
import { TermRow, TermLinkRow, SentenceRow } from '../../../shared/contract/contract';
import type { Extras } from '../../../shared/course';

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

export function exportTerms(terms: TermRow[]) {
  return toCSV(
    terms.map((termRow) => ({
      id: termRow.id,
      lang: termRow.lang,
      term_text: termRow.term_text,
      category: termRow.category ?? '',
      genus: termRow.genus ?? '',
      needs_vowel_article: termRow.needsVowelArticle ?? '',
      unit_id: termRow.unitId ?? '',
      ref: termRow.ref ?? '',
      tags: termRow.tags?.join(',') ?? '',
      has_audio: termRow.has_audio ? 'true' : 'false',
      level: termRow.level ?? '',
      image: termRow.image ?? '',
    })),
    [
      'id',
      'lang',
      'term_text',
      'category',
      'genus',
      'needs_vowel_article',
      'unit_id',
      'ref',
      'tags',
      'has_audio',
      'level',
      'image',
    ],
  );
}
export function exportLinks(links: TermLinkRow[]) {
  return toCSV(
    links.map((link) => ({
      fr_id: link.fr_id,
      de_id: link.de_id,
      priority: link.priority ?? '',
    })),
    ['fr_id', 'de_id', 'priority'],
  );
}
export function exportSentences(sentences: SentenceRow[]) {
  return toCSV(
    sentences.map((sentence) => ({
      id: sentence.id,
      unit_id: sentence.unitId ?? '',
      fr: sentence.fr,
      de: sentence.de,
      note: sentence.note ?? '',
      has_audio_fr: sentence.has_audio_fr ? 'true' : 'false',
      has_audio_de: sentence.has_audio_de ? 'true' : 'false',
      image: sentence.image ?? '',
    })),
    ['id', 'unit_id', 'fr', 'de', 'note', 'has_audio_fr', 'has_audio_de', 'image'],
  );
}
