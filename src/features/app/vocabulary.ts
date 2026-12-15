import {
  afterRenderEffect,
  ElementRef,
  Component,
  computed,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { CdkVirtualScrollViewport, ScrollingModule } from '@angular/cdk/scrolling';
import { NgTemplateOutlet } from '@angular/common';
import { MatIcon } from '@angular/material/icon';
import { TermLabel, TermTranslations } from '../../shared/term-label';
import { fold, label } from '../../shared/course';
import { TermRow } from '../../shared/contract/contract';
import { EnterMotion } from '../../shared/motion';
import { RecordingButton } from '../../shared/recording-button';
import { termRecording } from '../../shared/voice';
import { WordProgress } from './word-progress';
import { ExportPdfService } from './services/export-pdf.service';
import { Trainer } from './services/trainer';

@Component({
  selector: 'add-word',
  imports: [MatIcon],
  host: { class: 'inline-flex shrink-0' },
  template: `
    @if (trainer.vocabulary().included.has(term().id)) {
      <span
        class="grid size-10 place-items-center text-neutral-500"
        role="img"
        aria-label="In meinen Vokabeln"
        title="In meinen Vokabeln"
        ><mat-icon>check</mat-icon></span
      >
    } @else {
      <button
        class="grid size-10 place-items-center rounded-xl bg-amber-300 hover:bg-amber-200 active:bg-amber-400"
        [attr.aria-label]="label(term()) + ' zu meinen Vokabeln hinzufügen'"
        title="Zu meinen Vokabeln hinzufügen"
        (click)="trainer.learning.addWord(term().id)"
      >
        <mat-icon>add</mat-icon>
      </button>
    }
  `,
})
export class AddWord {
  readonly trainer = inject(Trainer);
  readonly term = input.required<TermRow>();
  readonly label = label;
}

@Component({
  selector: 'app-vocabulary',
  imports: [
    MatIcon,
    EnterMotion,
    RecordingButton,
    WordProgress,
    AddWord,
    ScrollingModule,
    NgTemplateOutlet,
    TermLabel,
    TermTranslations,
  ],
  templateUrl: './vocabulary.html',
  host: {
    class: 'flex min-h-0 flex-1 flex-col',
    '(document:pointerdown)': 'closeOutside($event)',
    '(document:focusin)': 'closeOutside($event)',
    '(keydown.escape)': 'closeSearch($event)',
  },
})
export class VocabularyComponent {
  readonly trainer = inject(Trainer);
  readonly searching = input.required<boolean>();
  readonly openWord = output<number>();
  readonly openSearch = output<void>();
  readonly query = this.trainer.searchQuery;
  private readonly host = inject(ElementRef<HTMLElement>);
  private readonly field = viewChild<ElementRef<HTMLInputElement>>('field');
  readonly termRecording = termRecording;
  private readonly viewport = viewChild(CdkVirtualScrollViewport);
  readonly results = computed(() => this.trainer.course().dictionary(this.query()));

  constructor() {
    afterRenderEffect(() => {
      const viewport = this.viewport();
      if (!viewport || !this.results().length) return;
      // The panel grows when a shorter query yields more matches.
      viewport.checkViewportSize();
      viewport.scrollToOffset(0);
    });
  }

  private readonly pdf = inject(ExportPdfService);
  readonly exporting = signal(false);
  readonly exportFailed = signal(false);

  async exportPdf() {
    this.exporting.set(true);
    this.exportFailed.set(false);
    try {
      await this.pdf.exportVocab(this.words(), this.trainer.course().translations);
    } catch {
      this.exportFailed.set(true);
    } finally {
      this.exporting.set(false);
    }
  }

  readonly pageSize = 6;
  readonly page = signal(0);
  readonly filter = signal('');
  readonly words = computed(() => this.trainer.vocabulary().words);
  readonly filtered = computed(() => {
    const query = fold(this.filter());
    if (!query) return this.words();
    const translations = this.trainer.course().translations;
    return this.words().filter((term) =>
      [term, ...(translations.get(term.id) ?? [])].some((word) =>
        fold(label(word)).includes(query),
      ),
    );
  });
  readonly pages = computed(() => Math.ceil(this.filtered().length / this.pageSize));
  readonly visibleWords = computed(() => {
    const start = this.page() * this.pageSize;
    return this.filtered().slice(start, start + this.pageSize);
  });

  filterWords(query: string) {
    this.filter.set(query);
    this.page.set(0);
  }

  readonly trackWord = (_: number, term: TermRow) => term.id;

  focusSearch() {
    this.field()?.nativeElement.focus();
  }

  closeOutside(event: Event) {
    if (!this.searching() || !this.query() || document.querySelector('dialog[open]')) return;
    if (!this.host.nativeElement.contains(event.target as Node)) this.closeSearch();
  }

  closeSearch(event?: Event) {
    if (!this.searching()) return;
    event?.preventDefault();
    this.query.set('');
    this.field()?.nativeElement.blur();
  }

  search(value: string) {
    this.query.set(value);
  }

  correctCount(id: number) {
    const history = this.trainer.learning.history();
    const translations = this.trainer.course().translations;
    let count = history[id]?.correct ?? 0;
    for (const other of translations.get(id) ?? []) {
      const reverse = history[other.id];
      if (!reverse) continue;
      // Older attempts have no cue. Only attribute them when the translation is unique.
      count +=
        translations.get(other.id)?.length === 1
          ? reverse.correct
          : (reverse.correctByCue?.[id] ?? 0);
    }
    return count;
  }
}
