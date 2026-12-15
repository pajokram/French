import { afterRenderEffect, Component, ElementRef, viewChildren } from '@angular/core';
import { reducedMotion } from './motion';

@Component({
  selector: 'course-loader',
  host: {
    role: 'status',
    class:
      'pointer-events-none absolute inset-0 grid place-items-center motion-safe:transition-opacity motion-safe:duration-100',
  },
  template: `
    <div
      class="flex flex-col items-center gap-4 text-sm text-neutral-600 motion-safe:transition-opacity motion-safe:delay-100 motion-safe:duration-200 starting:opacity-0"
    >
      <div class="flex gap-1.5" aria-hidden="true">
        @for (color of ['bg-neutral-950', 'bg-amber-300', 'bg-neutral-950']; track $index) {
          <span #card class="h-7 w-5 rounded-md" [class]="color"></span>
        }
      </div>
      <ng-content />
    </div>
  `,
})
export class CourseLoader {
  private readonly cards = viewChildren<ElementRef<HTMLElement>>('card');

  constructor() {
    afterRenderEffect((onCleanup) => {
      if (reducedMotion()) return;
      this.cards().forEach((card, index) => {
        const wave = card.nativeElement.animate(
          [
            { transform: 'none', easing: 'ease-in-out' },
            { transform: 'translateY(-7px)', offset: 0.24, easing: 'ease-in-out' },
            { transform: 'none', offset: 0.48 },
            { transform: 'none' },
          ],
          { duration: 1200, delay: index * 110, iterations: Infinity },
        );
        onCleanup(() => wave.cancel());
      });
    });
  }
}
