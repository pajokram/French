import { Component, input } from '@angular/core';

@Component({
  selector: 'word-progress',
  host: { class: 'inline-flex shrink-0 items-center gap-1.5' },
  template: `
    <span
      class="text-right text-xs tabular-nums text-neutral-600"
      title="Beim ersten Versuch richtig gelöst · beide Lernrichtungen"
    >
      <b class="text-sm text-neutral-950 max-[400px]:block">{{ correct() }}×</b> richtig
    </span>
    <svg
      viewBox="0 0 36 36"
      class="size-8"
      fill="none"
      role="img"
      [attr.aria-label]="
        correct() >= segments.length
          ? 'Lernziel erreicht'
          : 'Lernziel: ' + correct() + ' von ' + segments.length
      "
    >
      @for (angle of segments; track angle) {
        <path
          d="M 19.3 3.06 A 15 15 0 0 1 30.29 9.4"
          [attr.transform]="'rotate(' + angle + ' 18 18)'"
          stroke-width="4.5"
          class="motion-safe:transition-colors motion-safe:duration-300 motion-safe:starting:stroke-neutral-200"
          [class]="$index < correct() ? 'stroke-amber-400' : 'stroke-neutral-200'"
          [style.transition-delay.ms]="$index * 65"
        />
      }
      @if (correct() >= segments.length) {
        <path
          d="m11.5 18 4.5 4.5 8.5-9"
          stroke="currentColor"
          stroke-width="2.8"
          stroke-linecap="round"
          stroke-linejoin="round"
          class="motion-safe:transition-opacity motion-safe:delay-500 motion-safe:duration-200 motion-safe:starting:opacity-0"
        />
      }
    </svg>
  `,
})
export class WordProgress {
  readonly correct = input.required<number>();
  readonly segments = [0, 60, 120, 180, 240, 300];
}
