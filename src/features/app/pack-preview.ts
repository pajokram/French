import {
  afterRenderEffect,
  Component,
  ElementRef,
  input,
  output,
  viewChild,
  viewChildren,
} from '@angular/core';
import { MatIcon } from '@angular/material/icon';
import { gsap } from 'gsap';
import { Gap } from '../../shared/course';
import { reducedMotion } from '../../shared/motion';
import { TermLabel } from '../../shared/term-label';

@Component({
  selector: 'pack-preview',
  imports: [MatIcon, TermLabel],
  templateUrl: './pack-preview.html',
  host: {
    class: 'flex min-h-0 flex-1 flex-col gap-4 [@media(max-height:740px)]:gap-2',
  },
})
export class PackPreview {
  readonly words = input.required<Gap[]>();
  readonly start = output<void>();
  private readonly rows = viewChildren<ElementRef<HTMLElement>>('row');
  private readonly list = viewChild.required<ElementRef<HTMLElement>>('list');

  constructor() {
    afterRenderEffect((onCleanup) => {
      const rows = this.rows().map((row) => row.nativeElement);
      this.list().nativeElement.scrollTop = 0;
      if (reducedMotion() || !rows.length) return;

      const entrance = gsap.from(rows, {
        x: -6,
        opacity: 0,
        ease: 'power2.out',
        duration: 0.32,
        stagger: 0.09,
      });
      onCleanup(() => entrance.revert());
    });
  }
}
