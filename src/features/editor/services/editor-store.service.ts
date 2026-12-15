import { parseLevel } from '../../../shared/levels';
import {parseSentenceMarkup,representativeText} from '../helpers/sentence-markup';
import { parseCSV, toBool, toCSV, toNum } from '../helpers/csv-utils';
import { computed, Injectable, signal } from '@angular/core';
import { GroupRow, Lang, SentenceRow, TermLinkRow, TermRow, UnitRow } from '../../../shared/contract/contract';
import { buildCourse, Example, Extras, loadExtras, exportExtras, Relation } from '../../../shared/course';

export const DATA_SERVER = 'http://localhost:3001';

type AudioLang = 'fr' | 'de';

@Injectable({ providedIn: 'root' })
export class EditorStore {
  readonly groups = signal<GroupRow[]>([]);
  readonly units = signal<UnitRow[]>([]);
  readonly terms = signal<TermRow[]>([]);
  readonly links = signal<TermLinkRow[]>([]);
  readonly sentences = signal<SentenceRow[]>([]);

  readonly extras = signal<Extras>({relations:[],disabled:[]});
  // Edits replace individual rows, so unchanged sentences can reuse both parsed sides.
  private readonly parsed = new WeakMap<SentenceRow, Example>();
  readonly course = computed(() =>
    buildCourse(this.terms(), this.links(), this.sentences(), this.extras(), this.parsed),
  );
  readonly selectedTerm = signal<number|null>(null);
  readonly selectedSentence = signal<number|null>(null);

  toggleGap(key:string) {
    this.extras.update(data => ({...data,disabled:data.disabled.includes(key) ?
      data.disabled.filter(k => k !== key) : [...data.disabled,key]}));
  }

  relate(source:number,target:number,kind:string) {
    if (source === target || this.course().related.get(source)?.some(r => r.term.id === target && r.relation.kind === kind)) return;
    this.extras.update(data => ({...data,relations:[...data.relations,{source,target,kind}]}));
  }

  unlink(relation:Relation) {
    this.extras.update(data => ({...data,relations:data.relations.filter(r => r !== relation)}));
  }

  readonly termById = computed(() => {
    const termMap = new Map<number, TermRow>();
    for (const term of this.terms()) {
      termMap.set(term.id, term);
    }
    return termMap;
  });

  readonly unitById = computed(() => {
    const unitMap = new Map<number, UnitRow>();
    for (const unit of this.units()) {
      unitMap.set(unit.id, unit);
    }
    return unitMap;
  });

  readonly linksByFrenchId = computed(() => {
    const linksForFrenchId = new Map<number, TermLinkRow[]>();

    for (const linkRow of this.links()) {
      const existingLinks = linksForFrenchId.get(linkRow.fr_id);
      if (!existingLinks) {
        linksForFrenchId.set(linkRow.fr_id, [linkRow]);
      } else {
        existingLinks.push(linkRow);
      }
    }

    for (const [frenchId, linkRows] of linksForFrenchId.entries()) {
      linkRows.sort((a, b) => (a.priority ?? 9999) - (b.priority ?? 9999) || a.de_id - b.de_id);
      linksForFrenchId.set(frenchId, linkRows);
    }

    return linksForFrenchId;
  });

  readonly linksByGermanId = computed(() => {
    const linksForGermanId = new Map<number, TermLinkRow[]>();

    for (const linkRow of this.links()) {
      const existingLinks = linksForGermanId.get(linkRow.de_id);
      if (!existingLinks) {
        linksForGermanId.set(linkRow.de_id, [linkRow]);
      } else {
        existingLinks.push(linkRow);
      }
    }

    for (const [germanId, linkRows] of linksForGermanId.entries()) {
      linkRows.sort((a, b) => (a.priority ?? 9999) - (b.priority ?? 9999) || a.fr_id - b.fr_id);
      linksForGermanId.set(germanId, linkRows);
    }

    return linksForGermanId;
  });

  /**
   * sentenceAudioByKey:
   * - Key: "fr:123" / "de:123"
   * - Value: has_audio_(lang) from sentences.csv
   */
  readonly sentenceAudioByKey = computed(() => {
    const map = new Map<string, boolean>();
    for (const sentence of this.sentences() as any[]) {
      map.set(`fr:${sentence.id}`, !!sentence.has_audio_fr);
      map.set(`de:${sentence.id}`, !!sentence.has_audio_de);
    }
    return map;
  });

  /**
   * termAudioByKey:
   * - Key: "fr:123" / "de:123"
   * - Value: has_audio from terms.csv
   */
  readonly termAudioByKey = computed(() => {
    const map = new Map<string, boolean>();
    for (const term of this.terms() as any[]) {
      map.set(`${term.lang}:${term.id}`, !!term.has_audio);
    }
    return map;
  });

  hasSentenceAudio(lang: AudioLang, sentenceId: number): boolean {
    return this.sentenceAudioByKey().get(`${lang}:${sentenceId}`) ?? false;
  }

  hasTermAudio(lang: AudioLang, termId: number): boolean {
    return this.termAudioByKey().get(`${lang}:${termId}`) ?? false;
  }

  markSentenceHasAudio(lang: AudioLang, sentenceId: number, hasAudio: boolean) {
    this.sentences.set(
      this.sentences().map((sentence) => {
        if (sentence.id !== sentenceId) {
          return sentence;
        }

        if (lang === 'fr') {
          return { ...sentence, has_audio_fr: hasAudio };
        }

        return { ...sentence, has_audio_de: hasAudio };
      }),
    );
  }

  markTermHasAudio(lang: AudioLang, termId: number, hasAudio: boolean) {
    this.terms.set(
      this.terms().map((term) => {
        if (term.id !== termId || term.lang !== lang) {
          return term;
        }
        return { ...term, has_audio: hasAudio };
      }),
    );
  }

  async loadAll(): Promise<void> {
    // The local Angular server serves the same files as the learner app, without
    // making seven parallel requests to the Python process that handles TTS.
    const base = '/data/';
    const read = async (file: string) => {
      const response = await fetch(base + file, {cache: 'no-store'});
      if (!response.ok || response.headers.get('content-type')?.includes('text/html')) {
        throw new Error('Datei nicht verfügbar: ' + file);
      }
      return response.text();
    };
    // Publish only a complete snapshot, never a mix of old and freshly loaded tables.
    const [groups, units, terms, links, sentences, extras] = await Promise.all([
      read('groups.csv'), read('units.csv'), read('terms.csv'),
      read('term_links.csv'), read('sentences.csv'), loadExtras(base)
    ]);
    this.groups.set(this.parseGroups(groups));
    this.units.set(this.parseUnits(units));
    this.terms.set(this.parseTerms(terms));
    this.links.set(this.parseLinks(links));
    this.sentences.set(this.parseSentences(sentences));
    this.extras.set(extras);
  }

  private parseGroups(csv: string): GroupRow[] {
    const csvRows = parseCSV(csv);
    const parsedGroups: GroupRow[] = [];

    for (const row of csvRows) {
      const id = toNum(row['id']);
      if (!id) {
        continue;
      }

      const name = (row['name'] || '').trim();
      if (!name) {
        continue;
      }

      parsedGroups.push({
        id,
        name,
        date: (row['date'] || '').trim() || undefined,
      });
    }

    parsedGroups.sort((a, b) => a.id - b.id);
    return parsedGroups;
  }

  private parseUnits(csv: string): UnitRow[] {
    const csvRows = parseCSV(csv);
    const parsedUnits: UnitRow[] = [];

    for (const row of csvRows) {
      const id = toNum(row['id']);
      if (!id) {
        continue;
      }

      const group_id = toNum(row['group_id']);
      const name = (row['name'] || '').trim();
      if (!group_id || !name) {
        continue;
      }

      parsedUnits.push({
        id,
        group_id,
        name,
        date: (row['date'] || '').trim() || undefined,
        order: toNum(row['order']) ?? undefined,
      });
    }

    parsedUnits.sort((a, b) =>
      (a.group_id - b.group_id) ||
      ((a.order ?? 9999) - (b.order ?? 9999)) ||
      (a.id - b.id),
    );

    return parsedUnits;
  }

  private parseTerms(csv: string): TermRow[] {
    const csvRows = parseCSV(csv);
    const parsedTerms: TermRow[] = [];

    for (const row of csvRows) {
      const id = toNum(row['id']);
      const lang = (row['lang'] || '').trim() as Lang;
      const term_text = (row['term_text'] || '').trim();

      if (!id || (lang !== 'fr' && lang !== 'de')) {
        continue;
      }

      const tagsRaw = (row['tags'] || '').trim();
      const tags = tagsRaw
        ? tagsRaw.split(',').map((tag) => tag.trim()).filter((tag) => tag.length > 0)
        : undefined;

      const has_audio = row['has_audio'] === 'true';

      parsedTerms.push({
        id,
        lang,
        term_text,
        level: parseLevel(row['level']),
        image: row['image']?.trim() || undefined,
        category: (row['category'] || '').trim() as any || undefined,
        genus: (row['genus'] || '').trim() as any || undefined,
        needsVowelArticle: toBool(row['needs_vowel_article']),
        unitId: toNum(row['unit_id']) ?? undefined,
        ref: (row['ref'] || '').trim() || undefined,
        tags,
        has_audio,
      } as any);
    }

    parsedTerms.sort((a, b) => a.id - b.id);
    return parsedTerms;
  }

  private parseLinks(csv: string): TermLinkRow[] {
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

    parsedLinks.sort((a, b) => (a.fr_id - b.fr_id) || (a.de_id - b.de_id));
    return parsedLinks;
  }

  private parseSentences(csv: string): SentenceRow[] {
    const csvRows = parseCSV(csv);
    const parsedSentences: SentenceRow[] = [];

    for (const row of csvRows) {
      const id = toNum(row['id']);
      const unitId = toNum(row['unit_id']);
      const fr = (row['fr'] || '').trim();
      const de = (row['de'] || '').trim();

      // Partially written examples must survive an autosave and reload.
      if (!id || !unitId) {
        continue;
      }

      const has_audio_fr = row['has_audio_fr'] === 'true';
      const has_audio_de = row['has_audio_de'] === 'true';

      parsedSentences.push({
        id,
        unitId,
        fr,
        de,
        note: (row['note'] || '').trim() || undefined,
        has_audio_fr,
        has_audio_de,
        image: row['image']?.trim() || undefined,
      } as any);
    }

    parsedSentences.sort((a, b) => a.id - b.id);
    return parsedSentences;
  }

  createSentence(unitId:number, term?:TermRow) {
    const id = Math.max(0,...this.sentences().map(s => s.id)) + 1;
    const row:SentenceRow = {id,unitId,fr:'',de:''};
    if (term) {
      const surface = term.term_text.replace(/\{[^{}]*\}/g,'').trim();
      if (surface) row[term.lang] = '{' + surface + '|#' + term.id + '}';
    }
    this.sentences.update(rows => [...rows,row]);
    this.selectedSentence.set(id);
  }

  updateSentenceText(sentenceId: number, lang: Lang, text: string) {
    this.sentences.set(
      this.sentences().map((sentence) => {
        if (sentence.id !== sentenceId) {
          return sentence;
        }
        const changed = representativeText(parseSentenceMarkup(sentence[lang])) !== representativeText(parseSentenceMarkup(text));
        return lang === 'fr' ? { ...sentence, fr:text, has_audio_fr:!changed && sentence.has_audio_fr }
          : { ...sentence, de:text, has_audio_de:!changed && sentence.has_audio_de };
      }),
    );
  }

  setSentenceImage(id: number, image?: string) {
    this.sentences.update(rows => rows.map(row => row.id === id ? { ...row, image } : row));
  }

  updateTerm(id: number, patch: Partial<TermRow>) {
    const old = this.termById().get(id);
    const changed = old && ['term_text','genus','needsVowelArticle','category'].some(key =>
      key in patch && patch[key as keyof TermRow] !== old[key as keyof TermRow]);
    this.terms.update(terms => terms.map(term => term.id === id ?
      { ...term, ...patch, has_audio: changed ? false : term.has_audio } : term));
  }

  createTerm(partial: Omit<TermRow, 'id'>): TermRow {
    const nextId = Math.max(0, ...this.terms().map((term) => term.id)) + 1;
    const newTerm: TermRow = { id: nextId, ...partial };
    this.terms.set([...this.terms(), newTerm].sort((a, b) => a.id - b.id));
    return newTerm;
  }

  searchTerms(lang: Lang, query: string, limit = 50): TermRow[] {
    return this.course().search(query).filter(t => t.lang === lang).slice(0,limit);
  }

  addLink(frenchId: number, germanId: number, priority?: number) {
    const exists = this.links().some((link) => link.fr_id === frenchId && link.de_id === germanId);
    if (exists) {
      return;
    }

    this.links.set(
      [...this.links(), { fr_id: frenchId, de_id: germanId, priority }]
        .sort((a, b) => (a.fr_id - b.fr_id) || (a.de_id - b.de_id)),
    );
  }

  removeLink(frenchId: number, germanId: number) {
    this.links.set(this.links().filter((link) => !(link.fr_id === frenchId && link.de_id === germanId)));
  }

  getLinkedTermIds(termId: number, termLanguage: Lang): number[] {
    if (termLanguage === 'fr') {
      const linkRows = this.linksByFrenchId().get(termId) ?? [];
      return linkRows.map((row) => row.de_id);
    }

    const linkRows = this.linksByGermanId().get(termId) ?? [];
    return linkRows.map((row) => row.fr_id);
  }

  getLinkedTerms(termId: number, termLanguage: Lang): TermRow[] {
    const termMap = this.termById();
    const linkedTermIds = this.getLinkedTermIds(termId, termLanguage);

    const linkedTerms: TermRow[] = [];
    for (const linkedTermId of linkedTermIds) {
      const linkedTermRow = termMap.get(linkedTermId);
      if (linkedTermRow) {
        linkedTerms.push(linkedTermRow);
      }
    }

    return linkedTerms;
  }

  getTranslationCount(termId: number, termLanguage: Lang): number {
    return this.getLinkedTermIds(termId, termLanguage).length;
  }

  hasLinkBetween(frenchId: number, germanId: number): boolean {
    return this.links().some((linkRow) => linkRow.fr_id === frenchId && linkRow.de_id === germanId);
  }

  addLinkBetween(termA: TermRow, termB: TermRow, priority?: number) {
    if (termA.lang === termB.lang) {
      return;
    }

    const frenchTerm = (termA.lang === 'fr') ? termA : termB;
    const germanTerm = (termA.lang === 'de') ? termA : termB;

    if (this.hasLinkBetween(frenchTerm.id, germanTerm.id)) {
      return;
    }

    this.addLink(frenchTerm.id, germanTerm.id, priority);
  }

  removeLinkBetween(termA: TermRow, termB: TermRow) {
    if (termA.lang === termB.lang) {
      return;
    }

    const frenchTerm = (termA.lang === 'fr') ? termA : termB;
    const germanTerm = (termA.lang === 'de') ? termA : termB;

    this.removeLink(frenchTerm.id, germanTerm.id);
  }

  /**
   * Call your TTS service elsewhere; on success call this.
   * Keeping this method as a convenient central place.
   */
  markSentenceAudioGenerated(lang: AudioLang, sentenceId: number) {
    this.markSentenceHasAudio(lang, sentenceId, true);
  }

  markTermAudioGenerated(lang: AudioLang, termId: number) {
    this.markTermHasAudio(lang, termId, true);
  }

  exportCSVs(): Record<string, string> {
    const groupsCsv = toCSV(
      this.groups().map((group) => ({
        id: group.id,
        name: group.name,
        date: group.date ?? '',
      })),
      ['id', 'name', 'date'],
    );

    const unitsCsv = toCSV(
      this.units().map((unit) => ({
        id: unit.id,
        group_id: unit.group_id,
        name: unit.name,
        date: unit.date ?? '',
        order: unit.order ?? '',
      })),
      ['id', 'group_id', 'name', 'date', 'order'],
    );

    const termsCsv = toCSV(
      this.terms().map((termRow: any) => ({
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
      ['id', 'lang', 'term_text', 'category', 'genus', 'needs_vowel_article', 'unit_id', 'ref', 'tags', 'has_audio', 'level', 'image'],
    );

    const linksCsv = toCSV(
      this.links().map((link) => ({
        fr_id: link.fr_id,
        de_id: link.de_id,
        priority: link.priority ?? '',
      })),
      ['fr_id', 'de_id', 'priority'],
    );

    const sentencesCsv = toCSV(
      this.sentences().map((sentence: any) => ({
        id: sentence.id,
        unit_id: sentence.unitId,
        fr: sentence.fr,
        de: sentence.de,
        note: sentence.note ?? '',
        has_audio_fr: sentence.has_audio_fr ? 'true' : 'false',
        has_audio_de: sentence.has_audio_de ? 'true' : 'false',
        image: sentence.image ?? '',
      })),
      ['id', 'unit_id', 'fr', 'de', 'note', 'has_audio_fr', 'has_audio_de', 'image'],
    );

    return {
      ...exportExtras(this.extras()),
      'groups.csv': groupsCsv,
      'units.csv': unitsCsv,
      'terms.csv': termsCsv,
      'term_links.csv': linksCsv,
      'sentences.csv': sentencesCsv,
    };
  }
}
