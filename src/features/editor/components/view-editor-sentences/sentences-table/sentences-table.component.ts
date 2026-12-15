import { CommonModule } from '@angular/common';
import {
  Component,
  ElementRef,
  HostListener,
  inject,
  input,
  output,
  signal,
  ViewChild,
  computed,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { SentenceRow, TermRow } from '../../../../../shared/contract/contract';
import { CdkVirtualScrollViewport, ScrollingModule } from '@angular/cdk/scrolling';
import { revealRow } from '../../editor-list';
import { EditorStore } from '../../../services/editor-store.service';
import { SentenceAudioButtonComponent } from '../../shared/audio-button/sentence-audio-button.component';

@Component({
  standalone: true,
  selector: 'app-sentences-table',
  imports: [ScrollingModule, CommonModule, FormsModule, SentenceAudioButtonComponent],
  templateUrl: './sentences-table.component.html',
})
export class SentencePairsTableComponent {
  private readonly store = inject(EditorStore);

  // Inputs
  sentences = input.required<SentenceRow[]>();
  selectedSentenceId = input<number | null>(null);

  // Outputs
  selectSentence = output<number>();
  clearSelection = output<void>();
  @ViewChild(CdkVirtualScrollViewport) viewport!: CdkVirtualScrollViewport;
  readonly rowHeight = 136;
  readonly trackRow = (_: number, row: { sentence: SentenceRow }) => row.sentence.id;

  // UI
  query = signal('');
  onlyIssues = signal(false);
  onlyMissingAudio = signal(false);

  @ViewChild('searchInput') searchInput?: ElementRef<HTMLInputElement>;

  private isInvalidTerm(termRow: TermRow | null | undefined): boolean {
    if (!termRow) {
      return true;
    }
    const categoryMissing = !(termRow.category ?? '').trim();
    const isNoun = (termRow.category ?? '') === 'noun';
    const genusMissing = isNoun && !(termRow.genus ?? '').trim();
    return categoryMissing || genusMissing;
  }

  private readonly rows = computed(() => {
    const { bySentence, byId } = this.store.course();
    return this.sentences().map((sentence) => {
      const { fr, de } = bySentence.get(sentence.id)!;
      const refs = [...fr.refs, ...de.refs];
      return {
        sentence,
        search: [sentence.fr, sentence.de, sentence.note].join(' ').toLowerCase(),
        stats: {
          frRep: fr.text || '—',
          deRep: de.text || '—',
          linkedCount: refs.length,
          unlinkedCount: fr.unlinkedCount + de.unlinkedCount,
          invalidLinkedCount: refs.filter((ref) => this.isInvalidTerm(byId.get(ref.id))).length,
          missingAudio: !sentence.has_audio_fr || !sentence.has_audio_de,
        },
      };
    });
  });

  readonly filteredRows = computed(() => {
    const query = this.query().trim().toLowerCase();
    const issues = this.onlyIssues();
    const missingAudio = this.onlyMissingAudio();
    return this.rows().filter(({ stats, search }) => {
      if (query && !search.includes(query)) return false;
      if (missingAudio && !stats.missingAudio) return false;
      return !issues || stats.unlinkedCount || stats.invalidLinkedCount || stats.missingAudio;
    });
  });

  onRowClick(id: number) {
    this.selectSentence.emit(id);
  }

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
