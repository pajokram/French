import { CdkVirtualScrollViewport, ScrollingModule } from '@angular/cdk/scrolling';
import { activeQuality, missingDetails, openTasks, termTask } from '../editor-tasks';
import { revealRow } from '../editor-list';
import { CommonModule } from '@angular/common';
import {
  Component,
  computed,
  ElementRef,
  HostListener,
  inject,
  signal,
  output,
  ViewChild,
} from '@angular/core';
import { FormsModule } from '@angular/forms';

import { EditorAutosave } from '../../services/editor-autosave';
import { EditorStore } from '../../services/editor-store.service';
import {
  Lang,
  TermRow,
  termCategories,
  categoryLabels,
} from '../../../../shared/contract/contract';
import { getSortableText } from '../../../../shared/helpers/term-display-markup';
import { TermLabel } from '../../../../shared/term-label';
import { TermTranslations } from '../../../../shared/term-translations';
import { label, languages, fold, relationKinds } from '../../../../shared/course';
import { GapPreview } from '../gap-preview';
import { CategoryFilter } from '../shared/category-filter';
import { TermEditorComponent } from '../shared/term-editor/term-editor.component';
import { AudioBatchComponent } from '../shared/audio-batch/audio-batch.component';
import { Recording } from '../../services/editor-recordings';

type SortKey = 'id' | 'display' | 'count';

@Component({
  standalone: true,
  selector: 'app-all-terms-translations',
  imports: [
    CategoryFilter,
    TermLabel,
    TermTranslations,
    ScrollingModule,
    CommonModule,
    FormsModule,
    TermEditorComponent,
    AudioBatchComponent,
    GapPreview,
  ],
  templateUrl: './view-editor-terms.component.html',
})
export class ViewEditorTermsComponent {
  readonly store = inject(EditorStore);
  private readonly autosave = inject(EditorAutosave);
  openSentence = output<number>();
  selectedTermId = this.store.selectedTerm;
  selected = computed(() => this.store.termById().get(this.selectedTermId() ?? -1));
  readonly examples = computed(() => {
    const term = this.selected();
    return term ? this.store.course().examplesFor(term, true) : [];
  });
  languages = languages;
  kinds = relationKinds;
  label = label;
  adding = signal(false);
  relatedQuery = signal('');
  query = signal('');
  quality = signal<string>(openTasks);
  readonly activeQuality = computed(() => activeQuality(this.quality(), this.query()));
  category = signal('');
  topic = signal('');
  categories = termCategories;
  categoryLabels = categoryLabels;
  checks = [
    'Ohne Übersetzung',
    'Ohne Beispiel',
    'Verweis fehlt',
    'Ohne Übung',
    'Audio fehlt oder veraltet',
    'Audio veraltet',
    'Angaben fehlen',
    'Mögliche Dubletten',
    'Ohne Thema',
  ];
  languageFilter = signal<Lang | 'all'>('all');
  sortKey = signal<SortKey>('display');
  @ViewChild('searchInput') searchInput?: ElementRef<HTMLInputElement>;

  @ViewChild(CdkVirtualScrollViewport) viewport!: CdkVirtualScrollViewport;
  readonly rowHeight = 92;
  readonly trackTerm = (_: number, term: TermRow) => term.id;

  suggestions = computed(() => {
    const t = this.selected();
    if (!t || !this.relatedQuery().trim()) return [];
    return this.store
      .course()
      .search(this.relatedQuery())
      .filter((o) => o.lang === t.lang && o.id !== t.id)
      .slice(0, 8);
  });
  translation(t: TermRow) {
    return this.store.course().translations.get(t.id)?.map(label).join(' · ');
  }
  create(lang: string, text: string) {
    if (!text.trim()) return;
    void this.store.categories.select('');
    const term = this.store.createTerm({
      lang: lang === 'fr' ? 'fr' : 'de',
      term_text: text.trim(),
      has_audio: false,
    });
    this.selectedTermId.set(term.id);
    this.adding.set(false);
  }

  private readonly duplicates = computed(() => {
    const seen = new Set<string>();
    const repeated = new Set<string>();
    for (const term of this.store.terms()) {
      const key = term.lang + fold(term.term_text);
      if (seen.has(key)) repeated.add(key);
      seen.add(key);
    }
    return repeated;
  });

  private readonly alphabetical = computed(() =>
    this.store
      .terms()
      .map((term) => ({ term, text: getSortableText(term.term_text) }))
      .sort((a, b) => a.text.localeCompare(b.text) || a.term.id - b.term.id)
      .map((entry) => entry.term),
  );

  readonly tasks = computed(() => {
    const course = this.store.course();
    return new Map(
      this.store.terms().map((t) => [t.id, termTask(t, course, this.store.recordings)]),
    );
  });

  readonly filteredTerms = computed(() => {
    const course = this.store.course();
    const query = this.query().trim();
    const sort = this.sortKey();
    const quality = this.activeQuality();
    const language = this.languageFilter();
    const category = this.category();
    const topic = this.topic();
    const categoryWords = this.store.categories.words();
    const eligible =
      quality === 'Ohne Übung'
        ? new Set(course.gaps.filter((g) => !g.disabled).map((g) => g.term.id))
        : null;
    const pool = !query && sort === 'display' ? this.alphabetical() : course.search(query);
    const visible = pool.filter((t) => {
      if (categoryWords && !categoryWords.has(t.id)) return false;
      if (language !== 'all' && language !== t.lang) return false;
      if (category && category !== t.category) return false;
      if (topic && !course.topics.get(t.id)?.includes(topic)) return false;
      switch (quality) {
        case openTasks:
          return !!this.tasks().get(t.id);
        case 'Verweis fehlt':
          return this.tasks().get(t.id) === quality;
        case 'Ohne Übersetzung':
          return !course.translations.has(t.id);
        case 'Ohne Thema':
          return !course.topics.get(t.id)?.length;
        case 'Ohne Beispiel':
          return !course.examples.has(t.id);
        case 'Ohne Übung':
          return !eligible?.has(t.id);
        case 'Audio veraltet':
          return (
            !t.has_audio && this.store.recordings.has({ kind: 'term', id: t.id, lang: t.lang })
          );
        case 'Audio fehlt oder veraltet':
          return !t.has_audio;
        case 'Angaben fehlen':
          return missingDetails(t);
        case 'Mögliche Dubletten':
          return this.duplicates().has(t.lang + fold(t.term_text));
        default:
          return true;
      }
    });
    if (sort === 'id') return visible.sort((a, b) => a.id - b.id);
    if (sort === 'count')
      return visible.sort(
        (a, b) =>
          (course.translations.get(b.id)?.length ?? 0) -
            (course.translations.get(a.id)?.length ?? 0) || a.id - b.id,
      );
    if (quality === openTasks) {
      // Surface unfinished content before the much larger recording backlog.
      const tasks = this.tasks();
      const audioOnly = (term: TermRow) => Number(tasks.get(term.id) === 'Audio fehlt');
      visible.sort((a, b) => audioOnly(a) - audioOnly(b));
    }
    return visible;
  });

  readonly filteredRecordings = computed(() =>
    this.filteredTerms().map(({ id, lang }): Recording => ({ kind: 'term', id, lang })),
  );

  // 1) Toggle: click same row closes editor
  selectTerm(termId: number) {
    const currentSelectedTermId = this.selectedTermId();
    if (currentSelectedTermId === termId) {
      this.selectedTermId.set(null);
      return;
    }
    this.selectedTermId.set(termId);
  }

  private setSelectionByOffset(offset: number) {
    const list = this.filteredTerms();
    if (!list.length) {
      this.selectedTermId.set(null);
      return;
    }

    const currentId = this.selectedTermId();
    const currentIndex =
      currentId == null ? -1 : list.findIndex((termRow) => termRow.id === currentId);

    const nextIndexUnclamped =
      currentIndex < 0 ? (offset > 0 ? 0 : list.length - 1) : currentIndex + offset;
    const nextIndex = Math.max(0, Math.min(list.length - 1, nextIndexUnclamped));

    const nextId = list[nextIndex]?.id ?? null;
    this.selectedTermId.set(nextId);

    revealRow(this.viewport, nextIndex, this.rowHeight);
  }

  // 2) Keyboard workflow
  @HostListener('document:keydown', ['$event'])
  onDocumentKeydown(keyboardEvent: KeyboardEvent) {
    const target = keyboardEvent.target as HTMLElement | null;
    const isTyping =
      !!target &&
      (['BUTTON', 'SELECT', 'INPUT'].includes(target.tagName) ||
        target.tagName === 'TEXTAREA' ||
        target.getAttribute('contenteditable') === 'true');
    if (isTyping) {
      return;
    }

    if (keyboardEvent.key === 'Escape') {
      this.selectedTermId.set(null);
      return;
    }

    if (keyboardEvent.key === 'ArrowDown' || keyboardEvent.key.toLowerCase() === 's') {
      keyboardEvent.preventDefault();
      this.setSelectionByOffset(+1);
      return;
    }

    if (keyboardEvent.key === 'ArrowUp' || keyboardEvent.key.toLowerCase() === 'w') {
      keyboardEvent.preventDefault();
      this.setSelectionByOffset(-1);
      return;
    }

    if (keyboardEvent.key === 'Enter') {
      keyboardEvent.preventDefault();
      if (this.selectedTermId() != null) {
        this.selectedTermId.set(null);
      } else {
        this.setSelectionByOffset(+1);
      }
      return;
    }

    if (
      (keyboardEvent.ctrlKey || keyboardEvent.metaKey) &&
      keyboardEvent.key.toLowerCase() === 'f'
    ) {
      keyboardEvent.preventDefault();
      this.searchInput?.nativeElement?.focus();
      this.searchInput?.nativeElement?.select();
      return;
    }
  }

  // Multiselect für Term-Merge
  selectedTermIds = signal<Set<number>>(new Set());

  toggleTermSelection(termId: number) {
    const set = new Set(this.selectedTermIds());
    if (set.has(termId)) {
      set.delete(termId);
    } else {
      set.add(termId);
    }
    this.selectedTermIds.set(set);
  }

  clearTermSelection() {
    this.selectedTermIds.set(new Set());
  }

  async mergeSelectedTerms() {
    const ids = Array.from(this.selectedTermIds());
    if (ids.length < 2) return;
    if (new Set(ids.map((id) => this.store.termById().get(id)?.lang)).size !== 1) {
      alert('Nur Einträge derselben Sprache können zusammengeführt werden.');
      return;
    }
    if (!confirm(`${ids.length} Einträge zusammenführen?`)) return;
    if (await this.autosave.merge(ids)) this.clearTermSelection();
  }
}
