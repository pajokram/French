import { Component, computed, inject, output } from '@angular/core';
import { MatIcon } from '@angular/material/icon';
import { EnterMotion } from '../../shared/motion';
import { GapCard } from '../../shared/gap-card';
import { categories, Trainer } from './services/trainer';

@Component({
  selector: 'app-practice',
  imports: [GapCard, MatIcon, EnterMotion],
  templateUrl: './practice.html',
  host: {
    class: 'mx-auto my-auto flex min-h-0 w-full max-w-[488px] max-h-[632px] flex-1 flex-col py-1',
  },
})
export class PracticeComponent {
  readonly trainer = inject(Trainer);
  readonly openWord = output<number>();
  readonly categories = categories;
  readonly special = computed(() => (this.trainer.kind() === 'Pack' ? '' : this.trainer.kind()));
}
