import { CommonModule } from '@angular/common';
import {
  Component,
  ElementRef,
  HostListener,
  inject,
  input,
  output,
  model,
  ViewChild,
  computed,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { SentenceRow } from '../../../../../shared/contract/contract';
import { CdkVirtualScrollViewport, ScrollingModule } from '@angular/cdk/scrolling';
import { activeQuality, openTasks, sentenceStats } from '../../editor-tasks';
import { fold } from '../../../../../shared/course';
import { revealRow } from '../../editor-list';
import { EditorStore } from '../../../services/editor-store.service';
import { EditorAudio } from '../../shared/audio-button/editor-audio';
import { AudioBatchComponent } from '../../shared/audio-batch/audio-batch.component';
import { Recording } from '../../../services/editor-recordings';

@Component({
  standalone: true,
  selector: 'app-sentences-table',
  imports: [ScrollingModule, CommonModule, FormsModule, EditorAudio, AudioBatchComponent],
  templateUrl: './sentences-table.component.html',
})
export class SentencePairsTableComponent {
  private readonly store = inject(EditorStore);
  readonly categories = this.store.categories;

  // Inputs
  sentences = input.required<SentenceRow[]>();
  quality = input<string>(openTasks);
  selectedSentenceId = input<number | null>(null);

  // Outputs
  selectSentence = output<number>();
  clearSelection = output<void>();
  @ViewChild(CdkVirtualScrollViewport) viewport!: CdkVirtualScrollViewport;
  readonly rowHeight = 136;
  readonly trackRow = (_: number, row: { sentence: SentenceRow }) => row.sentence.id;

  // UI
  query = model('');
  readonly activeQuality = computed(() => activeQuality(this.quality(), this.query()));
  scrollToStart() {
    this.viewport.scrollToIndex(0);
  }
  resetSearch() {
    this.query.set('');
    this.viewport.scrollToIndex(0);
  }

  @ViewChild('searchInput') searchInput?: ElementRef<HTMLInputElement>;

  private readonly rows = computed(() => {
    const course = this.store.course();
    return this.sentences()
      .map((sentence) => {
        const example = course.bySentence.get(sentence.id)!;
        return {
          sentence,
          search: fold(
            [
              sentence.id,
              example.fr.text,
              example.de.text,
              sentence.note,
              sentence.fr,
              sentence.de,
            ].join(' '),
          ),
          stats: sentenceStats(example, course, this.store.recordings),
        };
      })
      .sort((a, b) => b.sentence.id - a.sentence.id);
  });

  readonly filteredRows = computed(() => {
    const query = fold(this.query());
    const quality = this.activeQuality();
    const visible = this.rows().filter(({ search, stats }) => {
      if (query && !search.includes(query)) return false;
      switch (quality) {
        case openTasks:
          return !!stats.task;
        case 'invalid':
          return stats.invalid;
        case 'unresolved':
          return stats.unresolved;
        case 'stale':
          return stats.stale;
        case 'audio':
          return stats.audio;
        default:
          return true;
      }
    });
    if (quality === openTasks) {
      const audioOnly = (row: (typeof visible)[number]) => Number(row.stats.task === 'Audio fehlt');
      visible.sort((a, b) => audioOnly(a) - audioOnly(b));
    }
    return visible;
  });

  onRowClick(id: number) {
    this.selectSentence.emit(id);
  }

  readonly filteredRecordings = computed(() =>
    this.filteredRows().flatMap(({ sentence }): Recording[] => [
      { kind: 'sentence', id: sentence.id, lang: 'fr' },
      { kind: 'sentence', id: sentence.id, lang: 'de' },
    ]),
  );

  // keyboard workflow (like your term table)
  private setSelectionByOffset(offset: number) {
    const list = this.filteredRows();
    if (!list.length) {
      return;
    }

    const currentId = this.selectedSentenceId();
    const currentIndex =
      currentId == null ? -1 : list.findIndex((s) => s.sentence.id === currentId);

    const nextIndexUnclamped =
      currentIndex < 0 ? (offset > 0 ? 0 : list.length - 1) : currentIndex + offset;
    const nextIndex = Math.max(0, Math.min(list.length - 1, nextIndexUnclamped));

    this.selectSentence.emit(list[nextIndex].sentence.id);
    revealRow(this.viewport, nextIndex, this.rowHeight);
  }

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

    if (
      keyboardEvent.key === 'Escape' ||
      (keyboardEvent.key === 'Enter' && this.selectedSentenceId() != null)
    ) {
      this.clearSelection.emit();
      return;
    }
    const key = keyboardEvent.key.toLowerCase();
    if ((keyboardEvent.metaKey || keyboardEvent.ctrlKey) && key !== 'f') return;
    if (key === 'arrowdown' || key === 's' || key === 'enter') {
      keyboardEvent.preventDefault();
      this.setSelectionByOffset(+1);
      return;
    }

    if (key === 'arrowup' || key === 'w') {
      keyboardEvent.preventDefault();
      this.setSelectionByOffset(-1);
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
}
