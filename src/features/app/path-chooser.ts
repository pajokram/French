import {
  afterRenderEffect,
  Component,
  computed,
  ElementRef,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { MatIcon } from '@angular/material/icon';
import { DialogMotion } from '../../shared/motion';
import { levels } from '../../shared/levels';
import { collections, selections } from '../../shared/learning-categories';
import { Trainer } from './services/trainer';

@Component({
  selector: 'path-chooser',
  templateUrl: './path-chooser.html',
  host: { class: 'min-w-0' },
  imports: [MatIcon, DialogMotion],
})
export class PathChooser {
  readonly trainer = inject(Trainer);
  readonly visible = signal(false);
  private readonly picker = viewChild<ElementRef<HTMLDialogElement>>('picker');

  constructor() {
    afterRenderEffect(() => this.picker()?.nativeElement.showModal());
  }

  readonly collections = collections;
  readonly filters = [...levels, { id: '', label: 'Gemischt' }];
  readonly current = computed(() => this.trainer.learning.level() ?? '');
  readonly title = computed(
    () => selections.find((s) => s.id === this.current())?.label ?? 'Gemischt',
  );

  choose(dialog: HTMLDialogElement, id: string) {
    dialog.close();
    if (this.current() !== id) this.trainer.changeLevel(id);
  }
}
