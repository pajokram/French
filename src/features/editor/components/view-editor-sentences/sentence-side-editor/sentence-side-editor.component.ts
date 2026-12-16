import { Component, computed, HostListener, inject, input, output, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { TermPickerComponent } from '../term-picker/term-picker.component';
import { EditorAudio } from '../../shared/audio-button/editor-audio';
import {
  editableSentence,
  parseSentenceMarkup,
  PreviewSeg,
  previewSegments,
  replaceFirstExact,
  representativeText,
} from '../../../../../shared/helpers/sentence-markup';
import { EditorStore } from '../../../services/editor-store.service';
import { Lang, TermRow } from '../../../../../shared/contract/contract';

type OverlayPosition = { x: number; y: number };

@Component({
  standalone: true,
  selector: 'app-sentence-side-editor',
  imports: [CommonModule, FormsModule, TermPickerComponent, EditorAudio],
  templateUrl: './sentence-side-editor.component.html',
})
export class SentenceSideEditorComponent {
  private readonly store = inject(EditorStore);

  sentenceId = input.required<number>();
  lang = input.required<Lang>();
  selectedTermId = input<number | null>(null);

  editTerm = output<number>();

  // Overlay state
  overlayOpen = signal(false);
  overlayPos = signal<OverlayPosition>({ x: 12, y: 12 });

  pendingAnnRaw = signal<string | null>(null); // e.g. "{pomme}"
  pendingSurface = signal<string | null>(null); // e.g. "pomme"

  // Derived
  sentence = computed(() => {
    const selectedSentenceId = this.sentenceId();
    return (
      this.store.sentences().find((sentenceRow) => sentenceRow.id === selectedSentenceId) ?? null
    );
  });

  rawText = computed(() => {
    const currentSentence = this.sentence();
    if (!currentSentence) {
      return '';
    }

    return this.lang() === 'fr' ? currentSentence.fr : currentSentence.de;
  });

  markup = signal(false);
  plain = computed(() => editableSentence(this.rawText()));
  selection: { start: number; end: number; id: number; raw: string } | null = null;
  message = signal('');

  selectText(area: HTMLTextAreaElement, event: MouseEvent) {
    const text = area.value.slice(area.selectionStart, area.selectionEnd);
    const surface = text.trim();
    if (!surface || /[{}|\[\]]/.test(surface)) {
      this.message.set('Bitte markiere ein Wort oder eine Wortgruppe im Satz.');
      return;
    }
    this.message.set('');
    const start = area.selectionStart + text.indexOf(surface);
    this.selection = {
      start,
      end: start + surface.length,
      id: this.sentenceId(),
      raw: this.rawText(),
    };
    this.pendingSurface.set(surface);
    this.openOverlayAtClick(event);
  }

  ast = computed(() => parseSentenceMarkup(this.rawText()));
  rep = computed(() => representativeText(this.ast()));
  segs = computed(() => previewSegments(this.ast()));

  @HostListener('document:keydown', ['$event'])
  onDocumentKeydown(keyboardEvent: KeyboardEvent) {
    if (keyboardEvent.key === 'Escape') {
      this.closeOverlay();
    }
  }

  // =========================================================
  // Editing sentence text
  // =========================================================

  setText(nextText: string) {
    const currentSentence = this.sentence();
    if (!currentSentence) {
      return;
    }

    this.store.updateSentenceText(
      currentSentence.id,
      this.lang(),
      this.markup() ? nextText : this.plain().edit(nextText),
    );
    this.closeOverlay();
  }

  // =========================================================
  // Preview interactions
  // =========================================================

  onClickAnn(annotationSegment: Extract<PreviewSeg, { kind: 'ann' }>, clickEvent: MouseEvent) {
    clickEvent.stopPropagation();

    if (annotationSegment.termId) {
      this.editTerm.emit(annotationSegment.termId);
      return;
    }

    // Unresolved -> open picker overlay
    this.pendingAnnRaw.set(annotationSegment.raw);
    this.pendingSurface.set(annotationSegment.surface);

    this.openOverlayAtClick(clickEvent);
  }

  onPickTerm(selectedTerm: TermRow) {
    const pendingRaw = this.pendingAnnRaw();
    const pendingSurface = this.pendingSurface();

    if ((!pendingRaw && !this.selection) || !pendingSurface) {
      return;
    }

    const currentSentence = this.sentence();
    if (!currentSentence) {
      return;
    }

    // Replace first exact "{surface}" with "{surface|#id}"
    const replacement = `{${pendingSurface}|#${selectedTerm.id}}`;
    const range = this.selection;
    if (range && (range.id !== this.sentenceId() || range.raw !== this.rawText())) {
      this.closeOverlay();
      return;
    }
    const updatedText = range
      ? this.plain().replace(range.start, range.end, replacement)
      : replaceFirstExact(this.rawText(), pendingRaw!, replacement);

    this.store.updateSentenceText(currentSentence.id, this.lang(), updatedText);
    this.editTerm.emit(selectedTerm.id);
    this.closeOverlay();
  }

  // =========================================================
  // Overlay positioning (viewport / fixed)
  // =========================================================

  private openOverlayAtClick(clickEvent: MouseEvent) {
    const anchorElement = clickEvent.currentTarget as HTMLElement | null;

    // Panel sizing assumptions (match your HTML)
    const panelWidthPx = 520;
    const estimatedPanelHeightPx = 520; // rough estimate; the HTML also has max-height as fallback
    const viewportPaddingPx = 12;

    // Default position: near click
    let proposedLeftPx = Math.round(clickEvent.clientX);
    let proposedTopPx = Math.round(clickEvent.clientY + 12);

    // Better: anchor to element rect if possible
    if (anchorElement) {
      const anchorRect = anchorElement.getBoundingClientRect();
      proposedLeftPx = Math.round(anchorRect.left);
      proposedTopPx = Math.round(anchorRect.bottom + 8);
    }

    // Clamp horizontally: ensure panel stays within viewport with padding on both sides
    const minLeftPx = viewportPaddingPx;
    const maxLeftPx = window.innerWidth - panelWidthPx - viewportPaddingPx;
    const clampedLeftPx = Math.max(minLeftPx, Math.min(proposedLeftPx, maxLeftPx));

    // Clamp vertically: ensure panel stays within viewport with padding on both sides
    const minTopPx = viewportPaddingPx;
    const maxTopPx = window.innerHeight - estimatedPanelHeightPx - viewportPaddingPx;
    const clampedTopPx = Math.max(minTopPx, Math.min(proposedTopPx, maxTopPx));

    this.overlayPos.set({ x: clampedLeftPx, y: clampedTopPx });
    this.overlayOpen.set(true);
  }

  closeOverlay() {
    this.overlayOpen.set(false);
    this.selection = null;
    this.pendingAnnRaw.set(null);
    this.pendingSurface.set(null);
  }

  // =========================================================
  // Styling
  // =========================================================

  annClass(termId?: number) {
    if (!termId) return 'underline decoration-dashed decoration-sky-500 underline-offset-4';
    return termId === this.selectedTermId()
      ? 'rounded bg-amber-300 px-1'
      : 'underline decoration-neutral-300 underline-offset-4 hover:decoration-neutral-700';
  }
}
