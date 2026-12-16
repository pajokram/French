import { levels, parseLevel } from '../../../../../shared/levels';
import { CommonModule } from '@angular/common';
import { Component, computed, HostListener, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';

import { EditorAudio } from '../audio-button/editor-audio';
import { EditorStore } from '../../../services/editor-store.service';
import { TermPickerComponent } from '../../view-editor-sentences/term-picker/term-picker.component';
import { TermLabel } from '../../../../../shared/term-label';
import { IllustrationPicker } from '../illustration-picker';
import {
  categoryLabels,
  termCategories,
  Genus,
  Lang,
  TermCategory,
  TermRow,
} from '../../../../../shared/contract/contract';
import { reverseLanguage } from '../../../../../shared/helpers/language';

type OverlayPosition = { x: number; y: number };

@Component({
  standalone: true,
  selector: 'app-term-editor',
  imports: [
    TermLabel,
    IllustrationPicker,
    CommonModule,
    FormsModule,
    TermPickerComponent,
    EditorAudio,
  ],
  templateUrl: './term-editor.component.html',
})
export class TermEditorComponent {
  private readonly editorStore = inject(EditorStore);

  readonly levels = levels;
  readonly parseLevel = parseLevel;
  navigate = output<number>();
  termId = input<number | null>(null);

  translationOverlayOpen = signal(false);
  translationOverlayPosition = signal<OverlayPosition>({ x: 24, y: 24 });

  readonly categories = termCategories;
  readonly categoryLabel = categoryLabels;
  readonly genusOptionsByLanguage: Record<Lang, Genus[]> = {
    fr: ['m', 'f', 'mpl', 'fpl', 'pl', 'm/f'], // no neuter in French
    de: ['m', 'f', 'n', 'mpl', 'fpl', 'npl', 'pl', 'm/f'],
  };

  readonly genusLabel: Record<Genus, string> = {
    m: 'Maskulin',
    f: 'Feminin',
    n: 'Neutrum',
    mpl: 'Plural maskulin',
    fpl: 'Plural feminin',
    pl: 'Plural',
    npl: 'Plural neutrum',
    'm/f': 'Maskulin oder feminin',
  };

  readonly selectedTerm = computed((): TermRow | null => {
    const selectedTermId = this.termId();
    if (selectedTermId == null) {
      return null;
    }
    return this.editorStore.termById().get(selectedTermId) ?? null;
  });

  readonly isNoun = computed((): boolean => {
    const termRow = this.selectedTerm();
    return (termRow?.category ?? '') === 'noun';
  });

  readonly availableGenusOptions = computed(() => {
    const termRow = this.selectedTerm();
    if (!termRow || !this.isNoun()) {
      return [];
    }
    return this.genusOptionsByLanguage[termRow.lang];
  });

  readonly linkedTerms = computed(() => {
    const termRow = this.selectedTerm();
    if (!termRow) {
      return [];
    }
    return this.editorStore.course().translations.get(termRow.id) ?? [];
  });

  readonly excludedTranslationIds = computed(() => {
    const termRow = this.selectedTerm();
    if (!termRow) {
      return [];
    }

    const alreadyLinkedTermIds =
      this.editorStore
        .course()
        .translations.get(termRow.id)
        ?.map((term) => term.id) ?? [];
    return [termRow.id, ...alreadyLinkedTermIds];
  });

  readonly oppositeLanguage = computed<Lang | null>(() => {
    const termRow = this.selectedTerm();
    if (!termRow) {
      return null;
    }
    return reverseLanguage(termRow.lang);
  });

  readonly isCategoryMissing = computed(() => {
    const termRow = this.selectedTerm();
    return !(termRow?.category ?? '').trim();
  });

  readonly isGenusMissing = computed(() => {
    const termRow = this.selectedTerm();
    if (!termRow) {
      return false;
    }
    if (termRow.category !== 'noun') {
      return false;
    }
    return !(termRow.genus ?? '').trim();
  });

  readonly isTermInvalid = computed(() => {
    return this.isCategoryMissing() || this.isGenusMissing();
  });

  readonly topics = computed(() => this.editorStore.course().topicNames);
  readonly inherited = computed(() => {
    const term = this.selectedTerm();
    return term
      ? this.editorStore
          .course()
          .topics.get(term.id)
          ?.filter((t) => !term.tags?.includes(t))
      : [];
  });

  updateTerm(patch: Partial<TermRow>) {
    const selectedTermId = this.termId();
    if (selectedTermId == null) {
      return;
    }
    this.editorStore.updateTerm(selectedTermId, patch);
  }

  addTopics(input: HTMLInputElement) {
    const values = input.value
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);
    const tags = [...(this.selectedTerm()?.tags ?? [])];
    for (const value of values) {
      const match = this.topics().find((name) => name.toLowerCase() === value.toLowerCase());
      if (!tags.includes(match ?? value)) tags.push(match ?? value);
    }
    if (values.length) this.updateTerm({ tags });
    input.value = '';
  }

  removeTag(tagToRemove: string) {
    const termRow = this.selectedTerm();
    if (!termRow?.tags) {
      return;
    }
    const newTags = termRow.tags.filter((tag) => tag !== tagToRemove);
    this.updateTerm({ tags: newTags.length > 0 ? newTags : undefined });
  }

  onCategoryChanged(newCategory: string) {
    const normalizedCategory = (newCategory || undefined) as TermCategory | undefined;

    if (normalizedCategory !== 'noun') {
      this.updateTerm({
        category: normalizedCategory,
        genus: undefined,
      });
      return;
    }

    this.updateTerm({
      category: normalizedCategory,
    });
  }

  autoDetectVowel(displayValue: string) {
    const normalizedDisplay = (displayValue ?? '').trim().toLowerCase();
    const firstCharacter = normalizedDisplay.normalize('NFD')[0];
    const beginsWithVowel = !!firstCharacter && 'aeiouyhœ'.includes(firstCharacter);

    this.updateTerm({
      needsVowelArticle: beginsWithVowel,
    });
  }

  openTranslationOverlay(mouseEvent: MouseEvent) {
    mouseEvent.stopPropagation();

    const panelWidth = 520;
    const panelHeight = 520;
    const padding = 12;

    const anchorRect = (mouseEvent.currentTarget as HTMLElement).getBoundingClientRect();

    const targetLeft = Math.max(
      padding,
      Math.min(anchorRect.left, window.innerWidth - panelWidth - padding),
    );

    const targetTop = Math.max(
      padding,
      Math.min(anchorRect.bottom + 8, window.innerHeight - panelHeight - padding),
    );

    this.translationOverlayPosition.set({ x: targetLeft, y: targetTop });
    this.translationOverlayOpen.set(true);
  }

  closeTranslationOverlay() {
    this.translationOverlayOpen.set(false);
  }

  onTranslationChosen(selectedTermRow: TermRow) {
    const baseTermRow = this.selectedTerm();
    if (!baseTermRow) {
      return;
    }
    if (baseTermRow.lang === selectedTermRow.lang) {
      return;
    }

    this.editorStore.addLinkBetween(baseTermRow, selectedTermRow);
    this.closeTranslationOverlay();
  }

  removeTranslation(linkedTermRow: TermRow) {
    const baseTermRow = this.selectedTerm();
    if (!baseTermRow) {
      return;
    }
    this.editorStore.removeLinkBetween(baseTermRow, linkedTermRow);
  }

  @HostListener('document:keydown', ['$event'])
  onEscapeKeyPressed(keyboardEvent: KeyboardEvent) {
    if (keyboardEvent.key === 'Escape') {
      this.closeTranslationOverlay();
    }
  }
}
