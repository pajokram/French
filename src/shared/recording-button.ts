import { Component, computed, inject, input } from '@angular/core';
import { MatIcon } from '@angular/material/icon';
import { Voice } from './voice';

@Component({
  selector: 'recording-button',
  imports: [MatIcon],
  host: { class: 'inline-flex shrink-0 align-middle' },
  template: `
    <button
      type="button"
      class="grid size-9 place-items-center rounded-xl enabled:hover:bg-neutral-100 disabled:cursor-not-allowed disabled:text-neutral-300"
      [disabled]="!available()"
      [attr.aria-label]="description()"
      [title]="description()"
      (click)="voice.play(src())"
    >
      <mat-icon>volume_up</mat-icon>
    </button>
  `,
})
export class RecordingButton {
  readonly voice = inject(Voice);
  readonly src = input.required<string | undefined>();
  readonly label = input('Wort anhören');
  readonly available = computed(() => this.voice.available(this.src()));
  readonly description = computed(() =>
    this.available() ? this.label() : this.label() + ' – keine Aufnahme verfügbar',
  );
}
