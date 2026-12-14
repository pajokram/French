import { Component, computed, inject, output } from '@angular/core';
import { MatIcon } from '@angular/material/icon';
import { DialogMotion, EnterMotion } from '../../shared/motion';
import { GapCard } from '../../shared/gap-card';
import { categories, packNumber, Trainer } from './services/trainer';
import { ExportPdfService } from './services/export-pdf.service';
import { WordService } from './services/word.service';

@Component({
  selector: 'app-practice',
  imports: [GapCard, MatIcon, EnterMotion, DialogMotion],
  templateUrl: './practice.html',
  host: {
    class: 'mx-auto my-auto flex min-h-0 w-full max-w-[488px] max-h-[632px] flex-1 flex-col py-1',
  },
})
export class PracticeComponent {
  private readonly pdf = inject(ExportPdfService);
  private readonly words = inject(WordService);
  readonly trainer = inject(Trainer);
  readonly openWord = output<number>();
  readonly categories = categories;
  readonly packNumber = packNumber;
  readonly special = computed(() => (this.trainer.kind() === 'Pack' ? '' : this.trainer.kind()));
  readonly completed = computed(
    () => this.trainer.pack()?.ids.filter((id) => this.trainer.learning.seen().has(id)).length ?? 0,
  );

  exportPdf() {
    // WordService returns the front of a card, packs are grouped by the answer.
    const ids = new Set(this.trainer.pack()?.ids);
    const direction = this.trainer.mode() === 'de-fr' ? 'fr-de' : 'de-fr';
    const cards = this.words.forDirection(direction).filter((card) => ids.has(card.id));
    const index = this.trainer.packIndex();
    this.pdf.exportVocab(cards, {
      type: 'pack',
      id: index + 1,
      label: 'Pack ' + packNumber(index),
    });
  }
}
