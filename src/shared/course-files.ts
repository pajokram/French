import { parseLevel } from './levels';
import { TermRow, TermLinkRow, SentenceRow } from './contract/contract';
import { parseCSV, toNum, toBool } from './helpers/csv-utils';
import type { Extras } from './course';

async function readFile(base: string, file: string, header: string, editor: boolean) {
  const response = await fetch(base + file, editor ? { cache: 'no-store' } : {});
  const csv = (await response.text()).replace(/^\uFEFF/, '');
  if (!response.ok || !csv.startsWith(header))
    throw new Error('Kursdatei nicht verfügbar: ' + file);
  return csv;
}

// The editor only needs the ID sequence when a learning stage is selected.
export async function loadReadingIds() {
  const csv = await readFile('/data/', 'reading.csv', 'fr_id;forms', true);
  const ids = parseCSV(csv).map((row) => Number(row['fr_id']));
  if (!ids.length || ids.some((id) => !Number.isSafeInteger(id) || id < 1))
    throw new Error('Ungültiger Leseindex');
  return ids;
}

// Load a complete snapshot before exposing any table. Only the editor retains unfinished drafts.
export async function loadCourse(mode: 'app' | 'editor' = 'app') {
  const editor = mode === 'editor';
  const base = editor ? '/data/' : 'data/';
  const read = (file: string, header: string) => readFile(base, file, header, editor);
  const [terms, links, sentences, relations, overrides, reading] = await Promise.all([
    read('terms.csv', 'id;lang;term_text').then(parseTerms),
    read('term_links.csv', 'fr_id;de_id').then(parseLinks),
    read('sentences.csv', 'id;unit_id;fr;de').then(parseSentences),
    read('term_relations.csv', 'source;target;kind').then(parseCSV),
    read('exercise_overrides.csv', 'sentence;term').then(parseCSV),
    editor ? [] : read('reading.csv', 'fr_id;forms').then(parseCSV),
  ]);
  const extras: Extras = {
    reading: new Map(reading.map((r) => [+r['fr_id'], r['forms']])),
    relations: relations.map((r) => ({
      source: +r['source'],
      target: +r['target'],
      kind: r['kind'],
    })),
    disabled: overrides.map((r) => r['sentence'] + '/' + r['term']),
  };
  return {
    terms: editor ? terms : terms.filter((t) => t.term_text),
    links,
    sentences: editor ? sentences : sentences.filter((s) => s.fr && s.de),
    extras,
  };
}

function parseTerms(csv: string): TermRow[] {
  const csvRows = parseCSV(csv);
  const parsedTerms: TermRow[] = [];

  for (const row of csvRows) {
    const id = toNum(row['id']);
    const lang = row['lang'];
    const term_text = row['term_text'] ?? '';

    if (!id || (lang !== 'fr' && lang !== 'de')) {
      continue;
    }

    const tagsRaw = (row['tags'] || '').trim();
    const tags = tagsRaw
      ? tagsRaw
          .split(',')
          .map((tag) => tag.trim())
          .filter((tag) => tag.length > 0)
      : undefined;

    const has_audio = toBool(row['has_audio']) ?? false;

    parsedTerms.push({
      id,
      lang,
      term_text,
      level: parseLevel(row['level']),
      image: row['image']?.trim() || undefined,
      category: (row['category'] || undefined) as TermRow['category'],
      genus: (row['genus'] || undefined) as TermRow['genus'],
      needsVowelArticle: toBool(row['needs_vowel_article']),
      unitId: toNum(row['unit_id']) ?? undefined,
      ref: (row['ref'] || '').trim() || undefined,
      tags,
      has_audio,
    });
  }

  parsedTerms.sort((a, b) => a.id - b.id);
  return parsedTerms;
}

function parseLinks(csv: string): TermLinkRow[] {
  const csvRows = parseCSV(csv);
  const parsedLinks: TermLinkRow[] = [];

  for (const row of csvRows) {
    const frenchId = toNum(row['fr_id']);
    const germanId = toNum(row['de_id']);
    if (!frenchId || !germanId) {
      continue;
    }

    parsedLinks.push({
      fr_id: frenchId,
      de_id: germanId,
      priority: toNum(row['priority']) ?? undefined,
    });
  }

  parsedLinks.sort((a, b) => a.fr_id - b.fr_id || a.de_id - b.de_id);
  return parsedLinks;
}

function parseSentences(csv: string): SentenceRow[] {
  const csvRows = parseCSV(csv);
  const parsedSentences: SentenceRow[] = [];

  for (const row of csvRows) {
    const id = toNum(row['id']);
    const unitId = toNum(row['unit_id']);
    const fr = (row['fr'] || '').trim();
    const de = (row['de'] || '').trim();

    // Partially written examples must survive an autosave and reload.
    if (!id) {
      continue;
    }

    const has_audio_fr = toBool(row['has_audio_fr']) ?? false;
    const has_audio_de = toBool(row['has_audio_de']) ?? false;

    parsedSentences.push({
      id,
      unitId: unitId ?? undefined,
      fr,
      de,
      note: (row['note'] || '').trim() || undefined,
      has_audio_fr,
      has_audio_de,
      image: row['image']?.trim() || undefined,
    });
  }

  parsedSentences.sort((a, b) => a.id - b.id);
  return parsedSentences;
}
