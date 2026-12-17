import { TermRow } from '../../../shared/contract/contract';
import { Course, Example } from '../../../shared/course';
import { EditorRecordings } from '../services/editor-recordings';

export const openTasks = 'issues';

// The default queue is for editing. A search also finds finished entries.
export function activeQuality(quality: string, query: string) {
  return quality === openTasks && query.trim() ? '' : quality;
}

export function missingDetails(term: TermRow) {
  return !term.term_text.trim() || !term.category || (term.category === 'noun' && !term.genus);
}

export function termTask(term: TermRow, course: Course, recordings?: EditorRecordings) {
  if (missingDetails(term)) return 'Angaben fehlen';
  const translations = course.translations.get(term.id);
  if (!translations?.length) return 'Ohne Übersetzung';
  const examples = course.examples.get(term.id);
  if (!examples?.length && !course.readingWords.has(term.id)) return 'Ohne Beispiel';
  const opposite = term.lang === 'fr' ? 'de' : 'fr';
  if (
    examples?.length &&
    !examples.some((ex) =>
      ex[opposite].refs.some((ref) => translations.some((t) => ref.id === t.id)),
    )
  ) {
    return 'Verweis fehlt';
  }
  if (term.has_audio) return '';
  return recordings?.has({ kind: 'term', id: term.id, lang: term.lang })
    ? 'Audio veraltet'
    : 'Audio fehlt';
}

export function sentenceStats(example: Example, course: Course, recordings?: EditorRecordings) {
  const { fr, de, row } = example;
  const refs = [...fr.refs, ...de.refs];
  const unlinkedCount =
    fr.unlinkedCount +
    de.unlinkedCount +
    Number(!fr.refs.length && !fr.unlinkedCount) +
    Number(!de.refs.length && !de.unlinkedCount);
  const invalidLinkedCount = refs.filter((ref) => {
    const term = course.byId.get(ref.id);
    return !term || missingDetails(term);
  }).length;
  const invalid = course.invalid.has(row.id);
  const paired = fr.refs.some((ref) =>
    course.translations
      .get(ref.id)
      ?.some((translation) => de.refs.some((other) => other.id === translation.id)),
  );
  const unresolved = !!unlinkedCount || !paired;
  const audio = !row.has_audio_fr || !row.has_audio_de;
  const staleFr =
    !row.has_audio_fr && !!recordings?.has({ kind: 'sentence', id: row.id, lang: 'fr' });
  const staleDe =
    !row.has_audio_de && !!recordings?.has({ kind: 'sentence', id: row.id, lang: 'de' });
  const stale = staleFr || staleDe;
  function firstTask() {
    if (!fr.text.trim() || !de.text.trim()) return 'Text fehlt';
    if (invalid) return 'Ungültiger Verweis';
    if (unresolved) return 'Verweis fehlt';
    if (invalidLinkedCount) return 'Wort prüfen';
    if (stale) return 'Audio veraltet';
    if (audio) return 'Audio fehlt';
    return '';
  }
  const task = firstTask();
  const affected = [
    (stale ? staleFr : !row.has_audio_fr) && 'FR',
    (stale ? staleDe : !row.has_audio_de) && 'DE',
  ]
    .filter(Boolean)
    .join(' + ');
  return {
    frRep: fr.text || '—',
    deRep: de.text || '—',
    linkedCount: refs.length,
    unlinkedCount,
    invalidLinkedCount,
    invalid,
    unresolved,
    audio,
    stale,
    task,
    description:
      task === 'Audio veraltet'
        ? 'Audio ' + affected + ' veraltet'
        : task === 'Audio fehlt'
          ? 'Audio ' + affected + ' fehlt'
          : task,
  };
}
