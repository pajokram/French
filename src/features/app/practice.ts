import { PathChooser } from './path-chooser';
import { Component, computed, inject, output } from '@angular/core';
import { MatIcon } from '@angular/material/icon';
import { EnterMotion } from '../../shared/motion';
import { PackPreview } from './pack-preview';
import { GapCard } from '../../shared/gap-card';
import { categoryLabels as categories } from '../../shared/contract/contract';
import { Trainer } from './services/trainer';

@Component({
  selector: 'app-practice',
  imports: [GapCard, PackPreview, MatIcon, EnterMotion, PathChooser],
  templateUrl: './practice.html',
  host: {
    '(document:keydown)': 'onEnter($event)',
    class: 'mx-auto my-auto flex min-h-0 w-full max-w-[488px] max-h-[632px] flex-1 flex-col py-1',
  },
})
export class PracticeComponent {
  readonly trainer = inject(Trainer);
  readonly openWord = output<number>();
  readonly categories = categories;
  readonly retry = computed(
    () =>
      !this.special() &&
      !!this.trainer.stage() &&
      this.trainer.pack()?.ids.some((id) => !this.trainer.learning.seen().has(id)),
  );
  readonly special = computed(() => (this.trainer.kind() === 'Pack' ? '' : this.trainer.kind()));

  readonly hasNextPack = computed(
    () =>
      !this.special() &&
      !this.trainer.state().finished &&
      this.trainer.packIndex() < this.trainer.state().current,
  );

  onEnter(event: KeyboardEvent) {
    if (
      event.key !== 'Enter' ||
      event.defaultPrevented ||
      event.repeat ||
      event.isComposing ||
      event.ctrlKey ||
      event.metaKey ||
      event.altKey ||
      event.shiftKey ||
      this.trainer.tab() !== 'Üben' ||
      this.trainer.searchQuery().trim() ||
      document.querySelector('dialog[open]')
    )
      return;
    const target = event.target;
    if (
      target instanceof HTMLElement &&
      (target.isContentEditable || target.closest('input, textarea, select, button, a'))
    )
      return;
    if (this.trainer.preview()) {
      event.preventDefault();
      this.trainer.startQuestions();
    } else if (!this.trainer.current() && this.retry()) {
      event.preventDefault();
      this.trainer.openPack(this.trainer.packIndex());
    } else if (!this.trainer.current() && this.hasNextPack()) {
      event.preventDefault();
      this.trainer.openPack(this.trainer.state().current);
    }
  }
}
