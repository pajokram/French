import { Component, input } from '@angular/core';

@Component({
  selector: 'word-progress',
  host: { class: 'inline-flex shrink-0 items-center gap-1.5' },
  templateUrl: './word-progress.html',
})
export class WordProgress {
  readonly correct = input.required<number>();
  readonly segments = [0, 60, 120, 180, 240, 300];
}
