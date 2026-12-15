import { afterRenderEffect, Component, ElementRef, viewChildren } from '@angular/core';
import { reducedMotion } from './motion';

@Component({
  selector: 'course-loader',
  host: {
    role: 'status',
    class:
      'pointer-events-none absolute inset-0 grid place-items-center motion-safe:transition-opacity motion-safe:duration-100',
  },
  templateUrl: './course-loader.html',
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
