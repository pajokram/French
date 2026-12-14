import {CommonModule} from '@angular/common';
import {Component, computed, ElementRef, HostListener, inject, signal, output, ViewChild} from '@angular/core';
import {FormsModule} from '@angular/forms';

import {EditorAutosave} from '../../services/editor-autosave';
import {EditorStore} from '../../services/editor-store.service';
import {Lang, TermRow} from '../../../../shared/contract/contract';
import {getSortableText} from '../../../../shared/helpers/term-display-markup';
import {label, languages, fold, relationKinds} from '../../../../shared/course';
import {GapPreview} from '../gap-preview';
import {TermEditorComponent} from '../shared/term-editor/term-editor.component';

type SortKey = 'id' | 'display' | 'count';

@Component({
  standalone: true,
  selector: 'app-all-terms-translations',
  imports: [CommonModule, FormsModule, TermEditorComponent, GapPreview],
  templateUrl: './view-editor-terms.component.html',
})
export class ViewEditorTermsComponent {
  readonly store = inject(EditorStore);
  private readonly autosave = inject(EditorAutosave);
  openSentence = output<number>();
  selectedTermId = this.store.selectedTerm;
  selected = computed(() => this.store.termById().get(this.selectedTermId() ?? -1));
  languages = languages;
  kinds = relationKinds;
  label = label;
  adding = signal(false);
  relatedQuery = signal('');
  query = signal('');
  quality = signal('');
  category = signal('');
  topic = signal('');
  categories = ['noun','verb','adjective','expression','other'];
  checks = ['Ohne Übersetzung','Ohne Beispiel','Ohne Übung','Audio fehlt oder veraltet','Angaben fehlen','Mögliche Dubletten','Ohne Thema'];
  languageFilter = signal<Lang | 'all'>('all');
  sortKey = signal<SortKey>('display');
  @ViewChild('searchInput') searchInput?: ElementRef<HTMLInputElement>;

  suggestions = computed(() => {
    const t = this.selected();
    if (!t || !this.relatedQuery().trim()) return [];
    return this.store.course().search(this.relatedQuery()).filter(o => o.lang === t.lang && o.id !== t.id).slice(0,8);
  });
  translation(t:TermRow) {return this.store.course().translations.get(t.id)?.map(label).join(' · ');}
  getTranslationCount(t:TermRow) {return this.store.getTranslationCount(t.id,t.lang);}
  create(lang:string,text:string) {
    if (!text.trim()) return;
    const term = this.store.createTerm({lang:lang === 'fr' ? 'fr' : 'de',term_text:text.trim(),has_audio:false});
    this.selectedTermId.set(term.id);
    this.adding.set(false);
  }

  filteredTerms = computed(() => {
    const course = this.store.course();
    const eligible = new Set(course.gaps.filter(g => !g.disabled).map(g => g.term.id));
    const key = (t:TermRow) => t.lang + fold(t.term_text);
    const counts = new Map<string,number>();
    for (const t of this.store.terms()) counts.set(key(t),(counts.get(key(t)) ?? 0)+1);
    const visibleTerms = course.search(this.query()).filter(t => {
      if (this.languageFilter() !== 'all' && this.languageFilter() !== t.lang) return false;
      if (this.category() && this.category() !== t.category) return false;
      if (this.topic() && !course.topics.get(t.id)?.includes(this.topic())) return false;
      switch (this.quality()) {
        case 'Ohne Übersetzung': return !course.translations.has(t.id);
        case 'Ohne Thema': return !course.topics.get(t.id)?.length;
        case 'Ohne Beispiel': return !course.examples.has(t.id);
        case 'Ohne Übung': return !eligible.has(t.id);
        case 'Audio fehlt oder veraltet': return !t.has_audio;
        case 'Angaben fehlen': return !t.category || (t.category === 'noun' && !t.genus);
        case 'Mögliche Dubletten': return counts.get(key(t))! > 1;
        default: return true;
      }
    });
    if (this.query().trim() && this.sortKey() === 'display') return visibleTerms;
    const selectedSortKey = this.sortKey();
    return [...visibleTerms].sort((leftTermRow, rightTermRow) => {
      if (selectedSortKey === 'id') {
        return leftTermRow.id - rightTermRow.id;
      }
      if (selectedSortKey === 'display') {
        const leftSortText = getSortableText(leftTermRow.term_text);
        const rightSortText = getSortableText(rightTermRow.term_text);
        return leftSortText.localeCompare(rightSortText) || (leftTermRow.id - rightTermRow.id);
      }

      const leftCount = this.getTranslationCount(leftTermRow);
      const rightCount = this.getTranslationCount(rightTermRow);
      return (rightCount - leftCount) || (leftTermRow.id - rightTermRow.id);
    });
  });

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
    const currentIndex = currentId == null ? -1 : list.findIndex((termRow) => termRow.id === currentId);

    const nextIndexUnclamped = currentIndex < 0 ? (offset > 0 ? 0 : list.length - 1) : currentIndex + offset;
    const nextIndex = Math.max(0, Math.min(list.length - 1, nextIndexUnclamped));

    const nextId = list[nextIndex]?.id ?? null;
    this.selectedTermId.set(nextId);

    if (nextId != null) {
      requestAnimationFrame(() => {
        const el = document.querySelector(`[data-term-row="${nextId}"]`) as HTMLElement | null;
        el?.scrollIntoView({ block: 'nearest' });
      });
    }
  }

  // 2) Keyboard workflow
  @HostListener('document:keydown', ['$event'])
  onDocumentKeydown(keyboardEvent: KeyboardEvent) {
    const target = keyboardEvent.target as HTMLElement | null;
    const isTyping = !!target && (['BUTTON','SELECT','INPUT'].includes(target.tagName) || target.tagName === 'TEXTAREA' || target.getAttribute('contenteditable') === 'true');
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

    if ((keyboardEvent.ctrlKey || keyboardEvent.metaKey) && keyboardEvent.key.toLowerCase() === 'f') {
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
    if (new Set(ids.map(id => this.store.termById().get(id)?.lang)).size !== 1) {
      alert('Nur Einträge derselben Sprache können zusammengeführt werden.');
      return;
    }
    if (!confirm(`${ids.length} Einträge zusammenführen?`)) return;
    if (await this.autosave.merge(ids)) this.clearTermSelection();
  }
}
