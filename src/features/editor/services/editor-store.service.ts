import { loadCourse } from '../../../shared/course-files';
import { exportExtras, exportTerms, exportLinks, exportSentences } from './course-export';
import { parseSentenceMarkup, representativeText } from '../../../shared/helpers/sentence-markup';
import { computed, Injectable, signal } from '@angular/core';
import { Lang, SentenceRow, TermLinkRow, TermRow } from '../../../shared/contract/contract';
import { buildCourse, Example, Extras, Relation } from '../../../shared/course';
import { EditorRecordings, Recording } from './editor-recordings';
import { EditorCategories } from './editor-categories';

export const DATA_SERVER = 'http://localhost:3001';
export const DATA_SERVER_HINT =
  'Datenserver auf Port 3001 nicht erreichbar. Starte im Projektordner ./tools/data_server/start_server.sh';

@Injectable({ providedIn: 'root' })
export class EditorStore {
  readonly terms = signal<TermRow[]>([]);
  readonly links = signal<TermLinkRow[]>([]);
  readonly sentences = signal<SentenceRow[]>([]);

  readonly extras = signal<Extras>({ relations: [], disabled: [] });
  // Edits replace individual rows, so unchanged sentences can reuse both parsed sides.
  private readonly parsed = new WeakMap<SentenceRow, Example>();
  readonly course = computed(() =>
    buildCourse(this.terms(), this.links(), this.sentences(), this.extras(), this.parsed),
  );
  readonly categories = new EditorCategories(this.course, (reading) =>
    this.extras.update((extras) => ({ ...extras, reading })),
  );
  readonly selectedTerm = signal<number | null>(null);
  readonly selectedSentence = signal<number | null>(null);

  toggleGap(key: string) {
    this.extras.update((data) => ({
      ...data,
      disabled: data.disabled.includes(key)
        ? data.disabled.filter((k) => k !== key)
        : [...data.disabled, key],
    }));
  }

  relate(source: number, target: number, kind: string) {
    if (
      source === target ||
      this.course()
        .related.get(source)
        ?.some((r) => r.term.id === target && r.relation.kind === kind)
    )
      return;
    this.extras.update((data) => ({
      ...data,
      relations: [...data.relations, { source, target, kind }],
    }));
  }

  unlink(relation: Relation) {
    this.extras.update((data) => ({
      ...data,
      relations: data.relations.filter((r) => r !== relation),
    }));
  }

  readonly termById = computed(() => {
    const termMap = new Map<number, TermRow>();
    for (const term of this.terms()) {
      termMap.set(term.id, term);
    }
    return termMap;
  });

  readonly recordings = new EditorRecordings();

  audioStatus(recording: Recording) {
    const { kind, lang, id } = recording;
    const approved =
      kind === 'term' ? this.hasTermAudio(lang, id) : this.hasSentenceAudio(lang, id);
    if (approved) return 'current';
    return this.recordings.has(recording) ? 'stale' : 'missing';
  }

  hasTermAudio(lang: Lang, id: number) {
    const term = this.termById().get(id);
    return term?.lang === lang && term.has_audio;
  }
  hasSentenceAudio(lang: Lang, id: number) {
    const row = this.course().bySentence.get(id)?.row;
    return (lang === 'fr' ? row?.has_audio_fr : row?.has_audio_de) ?? false;
  }
  approveRecording(recording: Recording) {
    if (this.audioStatus(recording) !== 'stale') return;
    this.setRecordingApproval(recording, true);
  }

  unapproveRecording(recording: Recording) {
    if (this.audioStatus(recording) !== 'current') return;
    this.setRecordingApproval(recording, false);
  }

  private setRecordingApproval(recording: Recording, approved: boolean) {
    const { kind, id, lang } = recording;
    if (kind === 'term') {
      this.terms.update((terms) =>
        terms.map((term) =>
          term.id === id && term.lang === lang ? { ...term, has_audio: approved } : term,
        ),
      );
    } else {
      const key = lang === 'fr' ? 'has_audio_fr' : 'has_audio_de';
      this.sentences.update((rows) =>
        rows.map((row) => (row.id === id ? { ...row, [key]: approved } : row)),
      );
    }
  }

  async loadAll() {
    const [{ terms, links, sentences, extras }, files] = await Promise.all([
      loadCourse('editor'),
      this.recordings.load(DATA_SERVER),
    ]);
    this.recordings.reset(files, terms, sentences);
    this.terms.set(terms);
    this.links.set(links);
    this.sentences.set(sentences);
    this.extras.set(extras);
  }
  createSentence(term?: TermRow) {
    void this.categories.select('');
    const id = this.sentences().reduce((max, row) => Math.max(max, row.id), 0) + 1;
    const row: SentenceRow = { id, fr: '', de: '' };
    if (term) {
      const surface = term.term_text.replace(/\{[^{}]*\}/g, '').trim();
      if (surface) row[term.lang] = '{' + surface + '|#' + term.id + '}';
    }
    this.sentences.update((rows) => [...rows, row]);
    this.selectedSentence.set(id);
  }

  updateSentenceText(sentenceId: number, lang: Lang, text: string) {
    this.sentences.set(
      this.sentences().map((sentence) => {
        if (sentence.id !== sentenceId) {
          return sentence;
        }
        const changed =
          representativeText(parseSentenceMarkup(sentence[lang])) !==
          representativeText(parseSentenceMarkup(text));
        return lang === 'fr'
          ? { ...sentence, fr: text, has_audio_fr: !changed && sentence.has_audio_fr }
          : { ...sentence, de: text, has_audio_de: !changed && sentence.has_audio_de };
      }),
    );
  }

  setSentenceImage(id: number, image?: string) {
    this.sentences.update((rows) => rows.map((row) => (row.id === id ? { ...row, image } : row)));
  }

  updateTerm(id: number, patch: Partial<TermRow>) {
    const old = this.termById().get(id);
    const changed =
      old &&
      ['term_text', 'genus', 'needsVowelArticle', 'category'].some(
        (key) => key in patch && patch[key as keyof TermRow] !== old[key as keyof TermRow],
      );
    this.terms.update((terms) =>
      terms.map((term) =>
        term.id === id ? { ...term, ...patch, has_audio: changed ? false : term.has_audio } : term,
      ),
    );
  }

  createTerm(partial: Omit<TermRow, 'id'>): TermRow {
    const nextId = this.terms().reduce((max, row) => Math.max(max, row.id), 0) + 1;
    const newTerm: TermRow = { id: nextId, ...partial };
    this.terms.set([...this.terms(), newTerm]);
    return newTerm;
  }

  addLink(frenchId: number, germanId: number, priority?: number) {
    const exists = this.links().some((link) => link.fr_id === frenchId && link.de_id === germanId);
    if (exists) {
      return;
    }

    this.links.set(
      [...this.links(), { fr_id: frenchId, de_id: germanId, priority }].sort(
        (a, b) => a.fr_id - b.fr_id || a.de_id - b.de_id,
      ),
    );
  }

  removeLink(frenchId: number, germanId: number) {
    this.links.set(
      this.links().filter((link) => !(link.fr_id === frenchId && link.de_id === germanId)),
    );
  }

  addLinkBetween(termA: TermRow, termB: TermRow, priority?: number) {
    if (termA.lang === termB.lang) {
      return;
    }

    const frenchTerm = termA.lang === 'fr' ? termA : termB;
    const germanTerm = termA.lang === 'de' ? termA : termB;

    this.addLink(frenchTerm.id, germanTerm.id, priority);
  }

  removeLinkBetween(termA: TermRow, termB: TermRow) {
    if (termA.lang === termB.lang) {
      return;
    }

    const frenchTerm = termA.lang === 'fr' ? termA : termB;
    const germanTerm = termA.lang === 'de' ? termA : termB;

    this.removeLink(frenchTerm.id, germanTerm.id);
  }

  // Unchanged tables retain their serialized value across edits.
  private readonly termsFile = computed(() => exportTerms(this.terms()));
  private readonly linksFile = computed(() => exportLinks(this.links()));
  private readonly sentencesFile = computed(() => exportSentences(this.sentences()));
  private readonly extraFiles = computed(() => exportExtras(this.extras()));

  exportCSVs(): Record<string, string> {
    return {
      ...this.extraFiles(),
      'terms.csv': this.termsFile(),
      'term_links.csv': this.linksFile(),
      'sentences.csv': this.sentencesFile(),
    };
  }
}
