import { afterRenderEffect, Directive, ElementRef, inject, input } from '@angular/core';

export const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const easing = 'cubic-bezier(0.22, 1, 0.36, 1)';

/** Let the browser keep native dialog focus, Escape and backdrop handling. */
@Directive({
  selector: 'dialog[appDialogMotion]',
  host: {
    class:
      'motion-safe:transition-[opacity,translate,display,overlay] motion-safe:transition-discrete motion-safe:duration-150 motion-safe:ease-out motion-safe:opacity-0 motion-safe:translate-y-2 motion-safe:open:opacity-100 motion-safe:open:translate-y-0 motion-safe:starting:open:opacity-0 motion-safe:starting:open:translate-y-2 motion-safe:backdrop:transition-opacity motion-safe:backdrop:duration-150 motion-safe:starting:open:backdrop:opacity-0',
  },
})
export class DialogMotion {}

const entrances = {
  page: { transform: 'translateY(8px)', duration: 230 },
  card: { transform: 'translateX(14px)', duration: 240 },
  list: { transform: 'translateX(8px)', duration: 180 },
  chart: { transform: 'scaleY(0.35)', duration: 320 },
};

/** Animate the new content after Angular renders it, without delaying the underlying action. */
@Directive({ selector: '[appEnter]' })
export class EnterMotion {
  readonly appEnter = input.required<unknown>();
  readonly enterAs = input<keyof typeof entrances>('page');
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  constructor() {
    let previous: unknown;
    afterRenderEffect((onCleanup) => {
      const key = this.appEnter();
      const kind = this.enterAs();
      const last = previous;
      previous = key;
      if (key == null || reducedMotion()) return;
      // List entries move only when paging, not when opening their parent dialog.
      if (kind === 'list' && last == null) return;

      const { transform, duration } = entrances[kind];
      const backwards = kind === 'list' && Number(key) < Number(last);
      const animation = this.host.nativeElement.animate(
        [
          { opacity: 0, transform: backwards ? 'translateX(-8px)' : transform },
          { opacity: 1, transform: 'none' },
        ],
        { duration, easing },
      );
      onCleanup(() => animation.cancel());
    });
  }
}

/** Move only the highlight. Its resting position always comes from the responsive button layout. */
@Directive({ selector: '[appSelection]' })
export class SelectionMotion {
  readonly appSelection = input.required<string>();
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  constructor() {
    let previous: HTMLElement | null = null;
    afterRenderEffect(() => {
      this.appSelection();
      const current = this.host.nativeElement.querySelector<HTMLElement>(
        ':is([aria-current="page"], [aria-pressed="true"]) > [data-marker]',
      );
      const last = previous;
      previous = current;
      if (!current || !last || current === last || reducedMotion()) return;

      // Sample an interrupted slide before cancelling it so rapid clicks stay continuous.
      const from = last.getBoundingClientRect();
      last.getAnimations().forEach((animation) => animation.cancel());
      const to = current.getBoundingClientRect();
      if (!to.width || !from.width) return;
      current.animate(
        [
          { transform: `translateX(${from.left - to.left}px) scaleX(${from.width / to.width})` },
          { transform: 'none' },
        ],
        { duration: 260, easing },
      );
    });
  }
}
