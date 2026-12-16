import { Component, computed, inject, input } from '@angular/core';
import { MatIcon } from '@angular/material/icon';
import { Voice } from './voice';

@Component({
  selector: 'recording-button',
  imports: [MatIcon],
  host: { class: 'inline-flex shrink-0 align-middle' },
  templateUrl: './recording-button.html',
})
export class RecordingButton {
  readonly voice = inject(Voice);
  readonly src = input.required<string | undefined>();
  readonly label = input('Wort anhören');
  readonly available = computed(() => this.voice.available(this.src()));
  readonly description = computed(
    () => this.label() + (this.available() ? ' – KI-Stimme' : ' – keine Aufnahme verfügbar'),
  );
}
