import { Component, computed, inject, input, signal } from '@angular/core';
import { GapCard } from '../../../shared/gap-card';
import { EditorStore } from '../services/editor-store.service';

@Component({
  selector: 'gap-preview',
  imports: [GapCard],
  templateUrl: './gap-preview.html',
})
export class GapPreview {
  store = inject(EditorStore);
  sentence = input.required<number>();
  term = input<number | null>(null);
  show = signal('');
  gaps = computed(() =>
    (this.store.course().gapsBySentence.get(this.sentence()) ?? []).filter(
      (g) => !this.term() || this.term() === g.term.id,
    ),
  );
}
